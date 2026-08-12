// --- HeroAI Frontend Application Logic --- //
const STORAGE_KEY_API_URL = "heroai_api_base_url";
const DEFAULT_API_URL = window.location.origin;

let apiBaseUrl = localStorage.getItem(STORAGE_KEY_API_URL) || DEFAULT_API_URL;
let sessionId = "session-" + Math.random().toString(36).substring(2, 9);

// Elements
const chatHistory = document.getElementById("chat-history");
const userInput = document.getElementById("user-input");
const statusPill = document.getElementById("status-pill");
const statusText = document.getElementById("status-text");
const settingsToggle = document.getElementById("settings-toggle");
const settingsDrawer = document.getElementById("settings-drawer");
const closeSettings = document.getElementById("close-settings");
const apiUrlInput = document.getElementById("api-url-input");
const saveSettingsBtn = document.getElementById("save-settings-btn");
const clearChatBtn = document.getElementById("clear-chat");

// Initialization
document.addEventListener("DOMContentLoaded", () => {
    apiUrlInput.value = apiBaseUrl;
    checkHealth();
    setupEventListeners();
    autoResizeTextarea();
});

function setupEventListeners() {
    // Settings Drawer
    settingsToggle.addEventListener("click", () => settingsDrawer.classList.toggle("open"));
    closeSettings.addEventListener("click", () => settingsDrawer.classList.remove("open"));
    
    saveSettingsBtn.addEventListener("click", () => {
        let val = apiUrlInput.value.trim().replace(/\/+$/, "");
        if (val) {
            apiBaseUrl = val;
            localStorage.setItem(STORAGE_KEY_API_URL, apiBaseUrl);
            settingsDrawer.classList.remove("open");
            checkHealth();
        }
    });

    // Clear Chat
    clearChatBtn.addEventListener("click", () => {
        const welcome = document.getElementById("welcome-card");
        chatHistory.innerHTML = "";
        if (welcome) chatHistory.appendChild(welcome);
        sessionId = "session-" + Math.random().toString(36).substring(2, 9);
    });

    // Suggestion chips
    document.addEventListener("click", (e) => {
        const chip = e.target.closest(".chip-btn");
        if (chip) {
            const query = chip.getAttribute("data-query");
            if (query) sendQuestion(query);
        }
    });

    // Auto-expand textarea on Enter (Shift+Enter for new line)
    userInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSend(e);
        }
    });

    userInput.addEventListener("input", autoResizeTextarea);
}

function autoResizeTextarea() {
    userInput.style.height = "auto";
    userInput.style.height = Math.min(userInput.scrollHeight, 120) + "px";
}

// Health Check
async function checkHealth() {
    statusPill.className = "status-indicator";
    statusText.innerText = "Connecting...";
    try {
        const res = await fetch(`${apiBaseUrl}/api/health`, { method: "GET" });
        if (res.ok) {
            statusPill.className = "status-indicator online";
            statusText.innerText = "HeroAI Server Online";
        } else {
            throw new Error(`HTTP ${res.status}`);
        }
    } catch (e) {
        statusPill.className = "status-indicator offline";
        statusText.innerText = "Server Unreachable";
    }
}

// Handle Form Submission
function handleSend(e) {
    if (e) e.preventDefault();
    const query = userInput.value.trim();
    if (!query) return;
    
    userInput.value = "";
    autoResizeTextarea();
    sendQuestion(query);
}

// Main Send Question Function
async function sendQuestion(questionText) {
    // Hide welcome card if present
    const welcome = document.getElementById("welcome-card");
    if (welcome) welcome.style.display = "none";

    // 1. Render User Message
    appendMessage("user", questionText);

    // 2. Render Typing Indicator
    const typingId = "typing-" + Date.now();
    appendTypingIndicator(typingId);

    try {
        const res = await fetch(`${apiBaseUrl}/api/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ question: questionText, session_id: sessionId })
        });

        removeElement(typingId);

        if (!res.ok) {
            const errData = await res.json().catch(() => ({ detail: "Server Error" }));
            appendMessage("bot", `⚠️ Error: ${errData.detail || "Unable to retrieve policy standard."}`);
            return;
        }

        const data = await res.json();
        appendBotResponse(data);
        
    } catch (err) {
        removeElement(typingId);
        appendMessage("bot", `⚠️ Network Error: Unable to connect to backend at ${apiBaseUrl}. Ensure web_api.py or your Cloudflare Tunnel is active.`);
        checkHealth();
    }
}

// Render User Message
function appendMessage(sender, text) {
    const wrapper = document.createElement("div");
    wrapper.className = `msg-wrapper ${sender}`;

    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.innerText = sender === "user" ? "YOU" : "HAI";

    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";
    bubble.innerText = text;

    wrapper.appendChild(avatar);
    wrapper.appendChild(bubble);
    chatHistory.appendChild(wrapper);
    scrollToBottom();
}

// Render Bot Detailed Response (Answer, Sources, Escalation)
function appendBotResponse(data) {
    const wrapper = document.createElement("div");
    wrapper.className = "msg-wrapper bot";

    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.innerText = "HAI";

    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";

    let mainAnswerText = data.answer || "";
    let followups = Array.isArray(data.suggested_followups) && data.suggested_followups.length > 0
        ? [...data.suggested_followups]
        : [];

    // Safety net: Extract follow-up bullet lines if they leaked into the answer string
    const followupRegex = /(?:\n|^|\s*)(?:💡\s*|📌\s*|❓\s*)?(?:suggested\s+follow-?ups?|suggested\s+follow-?up\s+questions?|follow-?up\s+questions?):\s*/i;
    const match = followupRegex.exec(mainAnswerText);
    if (match) {
        const rawFollowupSection = mainAnswerText.slice(match.index + match[0].length);
        mainAnswerText = mainAnswerText.slice(0, match.index).trim();

        if (followups.length === 0) {
            const lines = rawFollowupSection.split("\n");
            lines.forEach(line => {
                const cleaned = line.replace(/^[•\-\*\d\.\s]+/, "").trim();
                if (cleaned.length > 5 && !cleaned.toLowerCase().startsWith("suggested")) {
                    followups.push(cleaned);
                }
            });
        }
    }

    // Main Answer
    const answerPara = document.createElement("p");
    answerPara.innerText = mainAnswerText;
    bubble.appendChild(answerPara);

    // Sources Chips
    if (data.sources && data.sources.length > 0) {
        const sourcesContainer = document.createElement("div");
        sourcesContainer.className = "msg-sources";

        const label = document.createElement("span");
        label.className = "sources-label";
        label.innerText = "POLICY SOURCES:";
        sourcesContainer.appendChild(label);

        data.sources.forEach(src => {
            const chip = document.createElement("span");
            chip.className = "source-chip";
            chip.innerText = src;
            sourcesContainer.appendChild(chip);
        });

        bubble.appendChild(sourcesContainer);
    }

    // Suggested Follow-up Questions Chips
    if (followups.length > 0) {
        const followupsContainer = document.createElement("div");
        followupsContainer.className = "msg-followups";

        const label = document.createElement("div");
        label.className = "followups-title";
        label.innerText = "💡 Suggested Follow-up Questions:";
        followupsContainer.appendChild(label);

        const grid = document.createElement("div");
        grid.className = "followups-grid";

        followups.forEach(f => {
            const chip = document.createElement("button");
            chip.className = "chip-btn followup-chip";
            chip.innerText = "💬 " + f;
            chip.setAttribute("data-query", f);
            grid.appendChild(chip);
        });

        followupsContainer.appendChild(grid);
        bubble.appendChild(followupsContainer);
    }

    // Escalation Banner
    if (data.escalated) {
        const escBanner = document.createElement("div");
        escBanner.className = "escalated-banner";
        escBanner.innerHTML = `<span>🔺</span> <span>Question escalated for official HR review.</span>`;
        bubble.appendChild(escBanner);
    }

    wrapper.appendChild(avatar);
    wrapper.appendChild(bubble);
    chatHistory.appendChild(wrapper);
    scrollToBottom();
}

// Typing Indicator
function appendTypingIndicator(id) {
    const wrapper = document.createElement("div");
    wrapper.className = "msg-wrapper bot";
    wrapper.id = id;

    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.innerText = "HAI";

    const bubble = document.createElement("div");
    bubble.className = "msg-bubble typing-bubble";
    bubble.innerHTML = `
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
    `;

    wrapper.appendChild(avatar);
    wrapper.appendChild(bubble);
    chatHistory.appendChild(wrapper);
    scrollToBottom();
}

function removeElement(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
}

function scrollToBottom() {
    const viewport = document.querySelector(".chat-viewport");
    viewport.scrollTop = viewport.scrollHeight;
}
