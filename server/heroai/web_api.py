import os
import re
from datetime import datetime
from typing import Optional, List, Dict
from collections import defaultdict
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from fastapi.middleware.cors import CORSMiddleware
from langchain_ollama import OllamaEmbeddings, ChatOllama
from langchain_chroma import Chroma
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnablePassthrough
from langchain_core.output_parsers import StrOutputParser

app = FastAPI(title="HeroAI - DTI HR Policy Assistant API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve frontend static files
frontend_path = os.path.join(os.path.dirname(__file__), "frontend")
if os.path.exists(frontend_path):
    app.mount("/static", StaticFiles(directory=frontend_path), name="static")


@app.get("/")
async def serve_frontend():
    index_file = os.path.join(frontend_path, "index.html")
    if os.path.exists(index_file):
        return FileResponse(index_file)
    return {"message": "HeroAI API is operational. Connect using /api/chat."}

# --- Configuration ---
import json

CONFIG_FILE = os.path.join(os.path.dirname(__file__), "config.json")


def load_dynamic_config():
    config = {
        "OLLAMA_SERVER_URL": os.getenv("OLLAMA_SERVER_URL", "https://broadway-replace-guestbook-parts.trycloudflare.com"),
        "LLM_MODEL": os.getenv("LLM_MODEL", "llama3"),
        "EMBED_MODEL": os.getenv("EMBED_MODEL", "nomic-embed-text")
    }
    if os.path.exists(CONFIG_FILE):
        try:
            with open(CONFIG_FILE, "r") as f:
                saved = json.load(f)
                config.update({k: v for k, v in saved.items() if v})
        except Exception as e:
            print(f"Warning: Could not read config.json: {e}")
    return config


DYNAMIC_CONFIG = load_dynamic_config()
SERVER_IP = os.getenv("SERVER_IP", "192.168.1.24")
DEFAULT_DB_DIR = os.path.join(os.path.dirname(__file__), "chroma_db")
DB_DIR = os.getenv("DB_DIR", DEFAULT_DB_DIR)
HR_CONTACT_MESSAGE = (
    "I'm not able to confidently answer that from the policy documents I have. "
    "Please reach out to HR directly at hr@dti.gov.ph or your HR representative "
    "so they can assist you further."
)

from chromadb.config import Settings
import shutil


def prepare_vectorstore_dir() -> str:
    """Ensures Chroma DB path is writable (copies to /tmp on Vercel and enforces read-write permissions)."""
    is_vercel = os.getenv("VERCEL") == "1" or os.getenv("VERCEL_ENV") is not None
    if is_vercel or not os.access(DB_DIR, os.W_OK):
        tmp_db_dir = "/tmp/chroma_db"
        if not os.path.exists(tmp_db_dir) and os.path.exists(DEFAULT_DB_DIR):
            shutil.copytree(DEFAULT_DB_DIR, tmp_db_dir)
            # Make all copied files and subdirectories writable (chmod 777)
            for root, dirs, files in os.walk(tmp_db_dir):
                for d in dirs:
                    try:
                        os.chmod(os.path.join(root, d), 0o777)
                    except Exception:
                        pass
                for f in files:
                    try:
                        os.chmod(os.path.join(root, f), 0o777)
                    except Exception:
                        pass
            try:
                os.chmod(tmp_db_dir, 0o777)
            except Exception:
                pass
        return tmp_db_dir

    return DB_DIR


# --- Lazy Initialization for Vector dependencies ---
_embeddings = None
_vectorstore = None
_llm = None


def save_dynamic_config(new_config: dict):
    global DYNAMIC_CONFIG, _embeddings, _vectorstore, _llm
    DYNAMIC_CONFIG.update(new_config)
    try:
        with open(CONFIG_FILE, "w") as f:
            json.dump(DYNAMIC_CONFIG, f, indent=2)
    except Exception as e:
        print(f"Warning: Could not write config.json: {e}")
    _embeddings = None
    _vectorstore = None
    _llm = None


def get_embeddings(url_override: Optional[str] = None):
    global _embeddings
    url = url_override or DYNAMIC_CONFIG["OLLAMA_SERVER_URL"]
    model = DYNAMIC_CONFIG["EMBED_MODEL"]
    if url_override:
        return OllamaEmbeddings(base_url=url, model=model)
    if _embeddings is None:
        _embeddings = OllamaEmbeddings(base_url=url, model=model)
    return _embeddings


def get_vectorstore(url_override: Optional[str] = None):
    global _vectorstore
    if url_override:
        emb = get_embeddings(url_override=url_override)
        target_dir = prepare_vectorstore_dir()
        client_settings = Settings(anonymized_telemetry=False, is_persistent=True)
        return Chroma(persist_directory=target_dir, embedding_function=emb, client_settings=client_settings)
    if _vectorstore is None:
        emb = get_embeddings()
        target_dir = prepare_vectorstore_dir()
        client_settings = Settings(
            anonymized_telemetry=False,
            is_persistent=True
        )
        _vectorstore = Chroma(
            persist_directory=target_dir,
            embedding_function=emb,
            client_settings=client_settings
        )
    return _vectorstore


def get_llm(url_override: Optional[str] = None):
    global _llm
    url = url_override or DYNAMIC_CONFIG["OLLAMA_SERVER_URL"]
    model = DYNAMIC_CONFIG["LLM_MODEL"]
    if url_override:
        return ChatOllama(base_url=url, model=model, temperature=0.0)
    if _llm is None:
        _llm = ChatOllama(base_url=url, model=model, temperature=0.0)
    return _llm

# --- Session Management ---
# Memory-safe dictionary mapping session_id -> list of query-response interaction logs.
# Limits history per session to prevent memory leaks in production.
SESSION_HISTORY: Dict[str, List[dict]] = defaultdict(list)
MAX_HISTORY_LENGTH = 5


def add_to_history(session_id: str, question: str, answer: str, escalated: bool):
    history = SESSION_HISTORY[session_id]
    history.append({
        "question": question,
        "answer": answer,
        "escalated": escalated,
    })
    # Maintain maximum history length to prevent memory leak
    if len(history) > MAX_HISTORY_LENGTH:
        SESSION_HISTORY[session_id] = history[-MAX_HISTORY_LENGTH:]


def format_chat_history(chat_history: list) -> str:
    if not chat_history:
        return "None"
    formatted = []
    for turn in chat_history[-3:]:
        formatted.append(f"User: {turn['question']}\nHeroAI: {turn['answer']}")
    return "\n---\n".join(formatted)


# --- Prompt Engineering System Configuration ---
system_rules = (
    "You are HeroAI, a concise and precise DTI HR assistant.\n\n"
    "CRITICAL RULES:\n"
    "1. Keep your answer EXTREMELY SHORT, precise, and direct (1 to 2 short sentences maximum, under 40 words total).\n"
    "2. NEVER use filler intros or conversational fluff (e.g. NEVER say 'I'd be happy to help', 'Based on the context documents', 'From what I understand', 'As a Regional Director'). Start directly with the answer.\n"
    "3. Answer ONLY the specific question asked. Do NOT assume user roles (such as Regional Director or Division Chief) unless explicitly stated in the current question.\n"
    "4. Do NOT combine unrelated topics from past conversation history (e.g. RATA allowances) into an answer about a new topic (e.g. absence or leave).\n"
    "5. If exact details depend on position or are not in the text, state that in 1 short sentence.\n"
    "6. At the very end of your response, provide 2 short suggested follow-up questions.\n"
    "Format the end as:\n"
    "💡 Suggested follow-ups:\n"
    "• [Question 1]\n"
    "• [Question 2]"
)

prompt = ChatPromptTemplate.from_messages([
    ("system", system_rules),
    ("human", "Recent Conversation History:\n{history}\n\nContext Documents:\n{context}\n\nUser Question: {question}")
])


def normalize_query(text: str) -> str:
    """Normalizes query typos to ensure accurate vector retrieval and topic extraction."""
    t = text
    t = re.sub(r"\babseente+si[mn]\b", "absenteeism", t, flags=re.IGNORECASE)
    t = re.sub(r"\babseenti+sm\b", "absenteeism", t, flags=re.IGNORECASE)
    t = re.sub(r"\btardy+ness?\b", "tardiness", t, flags=re.IGNORECASE)
    t = re.sub(r"\bratta\b", "RATA", t, flags=re.IGNORECASE)
    t = re.sub(r"\bsalnn\b", "SALN", t, flags=re.IGNORECASE)
    return t


def clean_llm_answer(text: str) -> str:
    """Strips LLM meta-reflections, filler introductions, and prompt echoes."""
    # Remove leading 'Answer:' or 'Response:'
    text = re.sub(r"^(Answer|Response):\s*", "", text, flags=re.IGNORECASE).strip()
    
    # Strip conversational filler & robotic intro phrases
    text = re.sub(
        r"^(I'll answer your question directly\.?|I'd be happy to help( you with that)?!|I'm happy to help( you with that)?!|Hello! How can I help you with DTI HR policies today\??|Hello!|Hi!)\s*",
        "",
        text,
        flags=re.IGNORECASE
    ).strip()
    text = re.sub(
        r"^(based on the (provided )?context( documents)?|according to (the (provided )?context( documents)?|src\.?\s*\d+|section\s*\d+),?\s*)",
        "",
        text,
        flags=re.IGNORECASE
    ).strip()
    if text and text[0].islower():
        text = text[0].upper() + text[1:]
    
    # Remove meta-reflections like 'Remember to follow the system message...'
    lines = text.split("\n")
    cleaned_lines = []
    for line in lines:
        if re.search(r"\b(remember to follow|system message|length rule|guidelines|note:)\b", line, re.IGNORECASE):
            continue
        cleaned_lines.append(line)
    
    cleaned_text = "\n".join(cleaned_lines).strip()
        
    return cleaned_text if cleaned_text else NO_ANSWER_PHRASE


def parse_response_and_followups(raw_text: str):
    """Splits raw LLM output into main answer and suggested follow-up questions."""
    # Matches variations like: '💡 Suggested follow-ups:', 'Suggested follow-ups:', 'Suggested follow-up questions:'
    pattern = re.compile(
        r"(?:\n|^|\s*)(?:💡\s*|📌\s*|❓\s*)?(?:suggested\s+follow-?ups?|suggested\s+follow-?up\s+questions?|follow-?up\s+questions?):\s*",
        re.IGNORECASE
    )

    match = pattern.search(raw_text)
    if match:
        main_answer = raw_text[:match.start()].strip()
        followup_section = raw_text[match.end():].strip()

        followups = []
        for line in followup_section.split("\n"):
            cleaned = re.sub(r"^[•\-\*\d\.\s]+", "", line).strip()
            if cleaned and len(cleaned) > 5 and not re.match(r"^suggested", cleaned, re.IGNORECASE):
                followups.append(cleaned)

        cleaned_answer = clean_llm_answer(main_answer)
        return cleaned_answer, followups[:3]

    cleaned_answer = clean_llm_answer(raw_text)
    return cleaned_answer, []


OCR_TYPO_CORRECTIONS = {
    "fellewing": "following",
    "vielatien": "violation",
    "vielatiens": "violations",
    "censecutive": "consecutive",
    "menths": "months",
    "impesed": "imposed",
    "preceedings": "proceedings",
    "persennel": "personnel",
    "logbeek": "logbook",
    "bundy cleck": "bundy clock",
    "sueh": "such",
    "dealth": "dealt",
    "ageney": "agency",
    "eases": "cases",
    "c1arificatory": "clarificatory"
}


def clean_ocr_typos(text: str) -> str:
    cleaned = text
    for typo, correction in OCR_TYPO_CORRECTIONS.items():
        cleaned = re.sub(rf"\b{re.escape(typo)}\b", correction, cleaned, flags=re.IGNORECASE)
    return cleaned


def format_docs(docs):
    return "\n\n".join(clean_ocr_typos(doc.page_content) for doc in docs)


# --- Pre-retrieval Routing and Acronym Rules ---
ACRONYM_MAP = {
    "csc": "Civil Service Commission",
    "dbm": "Department of Budget and Management",
    "rata": "Representative and Transportation Allowance",
    "oic": "Officer-in-Charge",
    "dti": "Department of Trade and Industry"
}


def expand_acronyms(text: str) -> str:
    """Expands acronyms matching word boundaries while preserving original casing."""
    expanded = text
    for acronym, full_name in ACRONYM_MAP.items():
        pattern = re.compile(rf"\b{re.escape(acronym)}\b", re.IGNORECASE)

        def replace(match):
            original = match.group(0)
            return f"{original} ({full_name})"

        expanded = pattern.sub(replace, expanded)
    return expanded


def extract_topic(text: str) -> Optional[str]:
    """Extracts explicit topic area from text."""
    t = text.lower()
    if any(k in t for k in ["tardy", "tardiness", "absent", "absenteeism", "abseentesim", "abseentism", "late", "attendance"]):
        return "tardiness"
    if any(k in t for k in ["rata", "allowance", "representation", "transportation"]):
        return "rata"
    if any(k in t for k in ["remote", "telecommute", "wfh", "termination"]):
        return "remote_work"
    if any(k in t for k in ["leave", "vacation", "sick"]):
        return "leave"
    if any(k in t for k in ["saln", "asset", "liability", "net worth"]):
        return "saln"
    if any(k in t for k in ["travel", "eo 77", "per diem"]):
        return "travel"
    return None


def get_routing_pattern(search_query: str) -> Optional[re.Pattern]:
    """Scans the standalone search text for specific metadata routing criteria patterns.
    If query touches multiple domains (e.g. RATA + Absence), returns None to allow search across all sources.
    """
    query_lower = search_query.lower()
    
    has_rata = any(k in query_lower for k in ["rata", "allowance", "representation", "transportation"])
    has_csc = any(k in query_lower for k in ["csc", "civil service", "absent", "tardiness"])
    
    # Overlapping domain check: if query mentions both RATA and Absence/Leave, search all sources!
    if has_rata and has_csc:
        return None

    if "csc" in query_lower or "civil service" in query_lower:
        return re.compile(r"csc", re.IGNORECASE)
    elif "dbm" in query_lower or "budget" in query_lower or "nbc" in query_lower:
        return re.compile(r"(dbm|nbc|rata)", re.IGNORECASE)
    elif "cash gift" in query_lower or "year end" in query_lower or "year-end" in query_lower or "bonus" in query_lower:
        return re.compile(r"(2016\s*-\s*4|year\s*end|cash\s*gift)", re.IGNORECASE)
    elif "pei" in query_lower:
        return re.compile(r"2017-4", re.IGNORECASE)
    elif "remote" in query_lower or "telecommute" in query_lower or "termination" in query_lower:
        return re.compile(r"(remote|termination|company)", re.IGNORECASE)
    return None


def reformulate_question(chat_history: list, new_question: str) -> str:
    """Combines follow-up inputs into a self-contained search query, using already expanded acronyms."""
    if not chat_history:
        return new_question
    last_interaction = chat_history[-1]
    rewrite_prompt = (
        "Given the following conversation history and a follow-up question, "
        "re-write the follow-up question to be a standalone, search-friendly query "
        "that includes all necessary context (like the topic being discussed).\n"
        "Do NOT answer the question. Just output the rewritten question.\n\n"
        f"Last Question: {last_interaction['question']}\n"
        f"Last Answer: {last_interaction['answer']}\n"
        f"Follow-up Question: {new_question}\n\n"
        "Standalone version:"
    )
    try:
        rewritten = get_llm().invoke(rewrite_prompt)
        return rewritten.content.strip() if hasattr(rewritten, "content") else str(rewritten).strip()
    except Exception:
        return new_question


CHITCHAT_PATTERNS = [
    r"\bhi+\b", r"\bhello+\b", r"\bhe+y+\b", r"\bgreetings?\b", r"\bbisaya\b",
    r"\bthanks?\b", r"\bthank\s+you\b", r"\bgood\s+(morning|afternoon|evening)\b"
]
LAUGHTER_PATTERNS = [
    r"\b(ha)+h?\b", r"\b(he)+h?\b", r"\blol\b", r"\brofl\b", r"\blmao\b",
    r"\bfunny\b", r"\bcool\b", r"\bnice\b", r"\bawesome\b", r"\bgot it\b"
]


def is_laughter_or_reaction(text_lower: str) -> bool:
    for pattern in LAUGHTER_PATTERNS:
        if re.search(pattern, text_lower, re.IGNORECASE):
            return True
    return False


def has_chitchat_keyword(text_lower: str) -> bool:
    """Checks for standalone chitchat keywords using regex word boundaries to prevent false positives."""
    for pattern in CHITCHAT_PATTERNS:
        if re.search(pattern, text_lower):
            return True
    return False


class ChatQuery(BaseModel):
    question: str
    session_id: Optional[str] = Field(default="default", description="Unique identifier for the user session")
    ollama_server_url: Optional[str] = Field(default=None, description="Optional runtime override for Ollama server URL")


class ChatResponse(BaseModel):
    answer: str
    escalated: bool
    sources: List[str] = []
    suggested_followups: List[str] = []


class ClearSessionQuery(BaseModel):
    session_id: Optional[str] = Field(default="default", description="Session ID to clear")


class ConfigUpdateQuery(BaseModel):
    ollama_server_url: Optional[str] = Field(default=None, description="Ollama server URL")
    llm_model: Optional[str] = Field(default=None, description="LLM model name")


NO_ANSWER_PHRASE = "I cannot find that in the policy docs."


@app.get("/api/health")
async def health_check():
    return {"status": "ok"}


@app.get("/api/config")
async def get_config():
    return {
        "ollama_server_url": DYNAMIC_CONFIG["OLLAMA_SERVER_URL"],
        "llm_model": DYNAMIC_CONFIG["LLM_MODEL"],
        "embed_model": DYNAMIC_CONFIG["EMBED_MODEL"]
    }


@app.post("/api/config")
async def update_config(data: ConfigUpdateQuery):
    updates = {}
    if data.ollama_server_url and data.ollama_server_url.strip():
        updates["OLLAMA_SERVER_URL"] = data.ollama_server_url.strip()
    if data.llm_model and data.llm_model.strip():
        updates["LLM_MODEL"] = data.llm_model.strip()

    if updates:
        save_dynamic_config(updates)

    return {
        "status": "ok",
        "message": "Configuration updated successfully.",
        "config": {
            "ollama_server_url": DYNAMIC_CONFIG["OLLAMA_SERVER_URL"],
            "llm_model": DYNAMIC_CONFIG["LLM_MODEL"],
            "embed_model": DYNAMIC_CONFIG["EMBED_MODEL"]
        }
    }


@app.post("/api/clear_session")
async def clear_session(data: ClearSessionQuery):
    session_id = data.session_id or "default"
    if session_id in SESSION_HISTORY:
        del SESSION_HISTORY[session_id]
    return {"status": "ok", "message": f"Session '{session_id}' cleared successfully."}


@app.post("/api/chat", response_model=ChatResponse)
async def chat_with_policy(data: ChatQuery):
    question = data.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")
    question_lower = question.lower()
    session_id = data.session_id or "default"

    # 1. Spam & Gibberish Filter Guardrail
    if re.match(r"^[a-z\s]{4,}$", question_lower) and any(smash in question_lower for smash in ["asd", "qwe", "zxc", "jkl", "fgh"]):
        return ChatResponse(answer="I'm sorry, I didn't quite catch that. Could you please ask a specific question regarding DTI HR policies?", escalated=False)
    # NOTE: threshold raised from < 3 to < 4 so short inputs like "asd" (3 chars) are
    # caught here instead of slipping through both guardrails and reaching the LLM.
    if len(question_lower) < 4 and question_lower not in ["hi", "go"]:
        return ChatResponse(answer="Please enter a valid question about leave, benefits, or HR procedures.", escalated=False)

    # 2. Chit-Chat Guardrail Filter (handles 'heyyy', 'hiii', 'hellooo', etc.)
    if has_chitchat_keyword(question_lower):
        if "bisaya" in question_lower:
            return ChatResponse(answer="Yes, kaantigo ko mag-Bisaya! But please ask policy questions in English so I can search documents accurately.", escalated=False)
        return ChatResponse(answer="Hello! How can I help you with DTI HR policies today?", escalated=False)

    # 2b. Laughter & Conversational Reaction Guardrail Filter
    if is_laughter_or_reaction(question_lower):
        return ChatResponse(
            answer="Glad to help! Do you have any other questions regarding DTI HR policies, such as leave rules, RATA allowances, or tardiness guidelines?",
            escalated=False,
            sources=[]
        )

    # 2c. Personal, Emotional & Identity Queries Guardrail
    if any(phrase in question_lower for phrase in ["love you", "marry me", "who are you", "what are you", "are you human", "who made you", "your name", "tell me a joke", "how are you"]):
        return ChatResponse(
            answer="I am HeRO AI, your official DTI onboarding and HR policy assistant. I am here to help answer your questions about Civil Service rules, attendance, leave benefits, and requirements.",
            escalated=False,
            sources=[],
            suggested_followups=[
                "What is the policy on attendance & tardiness?",
                "How do vacation and sick leaves work?"
            ]
        )

    try:
        # Normalize typos and expand acronyms first
        question_norm = normalize_query(question)
        question_expanded = expand_acronyms(question_norm)
        chat_history = SESSION_HISTORY[session_id]

        # 2c. Check for topic switching or meta-complaints
        current_topic = extract_topic(question_norm)
        last_topic = extract_topic(chat_history[-1]["question"]) if len(chat_history) > 0 else None

        # Check if user is asking a correction/meta-complaint (e.g., 'i asked for absenteeism why are you...')
        is_meta_complaint = any(phrase in question_lower for phrase in [
            "why are you giving me", "that is outside of my question", "not what i asked",
            "wrong answer", "unrelated", "i asked for"
        ])
        if is_meta_complaint:
            if current_topic == "tardiness" or "absent" in question_lower:
                question_expanded = "Civil Service rules on habitual absenteeism and tardiness sanctions"
            elif current_topic == "rata":
                question_expanded = "Rules regarding RATA allowance Representation and Transportation Allowance"

        # 2d. Resolve 'the other one' / 'the other option' against history
        if any(phrase in question_lower for phrase in ["other one", "other option", "the other"]) and len(chat_history) > 0:
            last_ans = chat_history[-1].get("answer", "")
            if "tardiness" in last_ans.lower() or "tardy" in last_ans.lower():
                question_expanded = "general tardiness and absenteeism rules and guidelines"
            elif "rata" in last_ans.lower() or "allowance" in last_ans.lower():
                question_expanded = "reimbursable transportation and representation allowances"

        # Determine history string for LLM prompt:
        # If user explicitly switched topics (e.g. RATA -> Absenteeism) or is correcting a wrong answer, do not feed old topic history to LLM!
        if (current_topic and last_topic and current_topic != last_topic) or is_meta_complaint:
            history_str = "None (User switched topics)"
        else:
            history_str = format_chat_history(chat_history)

        # 3. Primary Retrieval: Direct Search on current question first
        url_override = data.ollama_server_url
        routing_pattern = get_routing_pattern(question_expanded)
        retrieval_k = 15 if routing_pattern else 6
        vectorstore = get_vectorstore(url_override=url_override)
        llm = get_llm(url_override=url_override)
        docs = vectorstore.similarity_search(question_expanded, k=retrieval_k)

        if routing_pattern:
            routed_docs = [
                doc for doc in docs
                if routing_pattern.search(doc.metadata.get("source", ""))
            ]
            if routed_docs:
                docs = routed_docs[:4]
            else:
                docs = docs[:4]
        else:
            docs = docs[:4]

        # 4. Fallback Search via Conversation History:
        # Only if direct search returned empty or if question is a short pronoun-based follow-up
        is_short_followup = len(question_expanded.split()) <= 4 and any(w in question_lower for w in ["that", "this", "it", "he", "she", "they", "more", "details"])
        if (not docs or is_short_followup) and len(chat_history) > 0 and not is_meta_complaint:
            search_query = reformulate_question(chat_history, question_expanded)
            print(f"DEBUG: Search Query via History -> '{search_query}'")
            history_docs = vectorstore.similarity_search(search_query, k=6)
            if history_docs:
                docs = history_docs[:4]

        suggested_followups = []
        # Invoke LLM if any docs are found
        if docs:
            context = format_docs(docs)
            raw_response = (prompt | llm | StrOutputParser()).invoke({
                "history": history_str,
                "context": context,
                "question": question
            })
            answer, suggested_followups = parse_response_and_followups(raw_response)
        else:
            answer = NO_ANSWER_PHRASE

        # 5. PASS 2 (FAILOVER): If primary check missed or states not addressed
        is_not_found = (
                NO_ANSWER_PHRASE.lower() in answer.lower() or
                "does not specifically address" in answer.lower() or
                "does not contain" in answer.lower()
        )
        user_wants_broad = any(w in question_lower for w in ["check", "csc", "other", "else", "government", "civil service"])
        if is_not_found or user_wants_broad:
            print("DEBUG: Primary check missed or user requested secondary sweep. Forcing alternate corpus search...")
            fallback_candidates = vectorstore.similarity_search(question_expanded, k=20)
            fallback_pattern = re.compile(r"(csc|circular|dbm|memorandum|rata)", re.IGNORECASE)
            fallback_docs = [
                doc for doc in fallback_candidates
                if fallback_pattern.search(doc.metadata.get("source", ""))
            ][:5]
            if fallback_docs:
                context = format_docs(fallback_docs)
                history_str = format_chat_history(chat_history)
                raw_response = (prompt | llm | StrOutputParser()).invoke({
                    "history": history_str,
                    "context": context,
                    "question": question
                })
                answer, suggested_followups = parse_response_and_followups(raw_response)
                docs = fallback_docs
            elif not docs:
                answer = NO_ANSWER_PHRASE

        # Check if the query or answer is out-of-scope, conversational deflection, or refusal
        refusal_markers = [
            "not capable", "expressing emotions", "personal conversation", "as per critical rules",
            "cannot find", "not in the policy", "does not contain", "does not mention",
            "does not specifically", "reach out to hr", "unable to find", "i am an ai",
            "i'm an ai", "i cannot answer", "no information", "outside the scope", "not related to",
            "not able to confidently answer", "i'm not a", "i am not a", "help with hr",
            "discuss hr policies", "instead of", "only answer", "only assist", "not an hr"
        ]
        is_refusal_or_generic = any(marker in answer.lower() for marker in refusal_markers)

        # Domain relevance check: Ensure query or answer actually touches DTI/government HR subjects
        hr_keywords = [
            "leave", "vacation", "sick", "tardy", "tardiness", "absent", "absenteeism",
            "attendance", "policy", "rule", "circular", "csc", "dbm", "dti", "rata",
            "allowance", "salary", "bonus", "pei", "cash gift", "benefit", "requirement",
            "onboard", "document", "form", "saln", "pds", "supervisor", "employee",
            "hours", "overtime", "per diem", "travel", "code of ethics", "conduct",
            "discipline", "sanction", "penalty", "dismissal", "suspension", "reprimand",
            "evaluation", "performance", "target", "milestone", "coaching", "meeting",
            "probationary", "regularization", "resignation", "retirement", "habitual"
        ]
        is_hr_relevant = any(kw in question_lower for kw in hr_keywords) or any(kw in answer.lower() for kw in hr_keywords)

        # Final Verification Path
        escalated = NO_ANSWER_PHRASE.lower() in answer.lower()
        if escalated:
            answer = HR_CONTACT_MESSAGE

        # Only cite documents if the AI actually answered an HR policy question from them!
        sources = sorted({
            os.path.basename(doc.metadata.get("source", "unknown"))
            for doc in docs
        }) if (not escalated and not is_refusal_or_generic and is_hr_relevant) else []

        # If out of scope or refusal, guide employee back to real HR policy topics
        if not sources and not escalated:
            suggested_followups = [
                "What is the policy on attendance & tardiness?",
                "How do vacation and sick leaves work?"
            ]

        # Save query interaction to session-scoped log
        add_to_history(session_id, question, answer, escalated)

        return ChatResponse(
            answer=answer,
            escalated=escalated,
            sources=sources,
            suggested_followups=suggested_followups if not escalated else []
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8002)