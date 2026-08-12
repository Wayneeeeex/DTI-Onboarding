import os
from pathlib import Path

from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.document_loaders import PyPDFLoader
from langchain_ollama import OllamaEmbeddings
from langchain_chroma import Chroma
from langchain_core.documents import Document

import pytesseract
from pdf2image import convert_from_path

OLLAMA_SERVER_URL = os.getenv("OLLAMA_SERVER_URL", "http://127.0.0.1:11434")
LOCAL_DOCS_FOLDER = os.getenv("LOCAL_DOCS_FOLDER", "/Users/wayne/policy")
DB_DIR = os.getenv("DB_DIR", "./chroma_db")  # Database folder on your Mac disk
EMBED_MODEL = os.getenv("EMBED_MODEL", "nomic-embed-text")

# Heuristic: if average chars/page falls below this, treat as "no usable text layer"
MIN_CHARS_PER_PAGE = 20


def ocr_pdf(file_path: Path) -> list[Document]:
    """Fallback for scanned/image-only PDFs: rasterize each page and OCR it."""
    print(f"  ⚠️  Little/no text layer detected — falling back to OCR (this can be slow)...")
    images = convert_from_path(str(file_path))
    ocr_docs = []
    for i, img in enumerate(images):
        text = pytesseract.image_to_string(img)
        ocr_docs.append(
            Document(
                page_content=text,
                metadata={"source": str(file_path), "page": i},
            )
        )
    return ocr_docs


def load_pdf_with_fallback(file_path: Path) -> list[Document]:
    """Try native text extraction first; fall back to OCR if the text layer is empty/sparse."""
    pdf_loader = PyPDFLoader(str(file_path))
    loaded = pdf_loader.load()

    if not loaded:
        return loaded

    total_chars = sum(len(d.page_content.strip()) for d in loaded)
    avg_chars = total_chars / len(loaded)

    if avg_chars < MIN_CHARS_PER_PAGE:
        loaded = ocr_pdf(file_path)

    return loaded


def main():
    print(f"Reading document directory: {LOCAL_DOCS_FOLDER}")
    docs: list[Document] = []
    policy_path = Path(LOCAL_DOCS_FOLDER)

    pdf_files = list(policy_path.glob("**/*.pdf"))
    if not pdf_files:
        print("No PDF files found in the directory.")
        return

    for file_path in pdf_files:
        try:
            print(f"Ingesting: {file_path.name}")
            loaded = load_pdf_with_fallback(file_path)

            page_count = len(loaded)
            char_count = sum(len(d.page_content.strip()) for d in loaded)
            print(f"  → {page_count} pages, {char_count} total characters extracted")

            if char_count == 0:
                print(f"  ❌ No text could be extracted from {file_path.name} even after OCR. Skipping.")
                continue

            docs.extend(loaded)
        except Exception as e:
            print(f"Failed to read {file_path.name}: {e}")

    if not docs:
        print("No valid, readable PDFs found. Exiting.")
        return

    print(f"\nSuccessfully loaded {len(docs)} pages total. Breaking text blocks...")
    text_splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=50)
    all_splits = text_splitter.split_documents(docs)

    if not all_splits:
        print("❌ Text splitting produced 0 chunks. Aborting before writing to Chroma "
              "(this would otherwise create a broken/empty database).")
        return

    print(f"Generated {len(all_splits)} text chunks. Generating network embeddings...")
    embeddings = OllamaEmbeddings(base_url=OLLAMA_SERVER_URL, model=EMBED_MODEL)

    batch_size = 25
    total_batches = (len(all_splits) + batch_size - 1) // batch_size
    vectorstore = None

    for i in range(0, len(all_splits), batch_size):
        batch = all_splits[i:i + batch_size]
        batch_num = (i // batch_size) + 1
        print(f"  ⚡ Embedding batch {batch_num}/{total_batches} ({len(batch)} chunks)...")
        if vectorstore is None:
            vectorstore = Chroma.from_documents(
                documents=batch,
                embedding=embeddings,
                persist_directory=DB_DIR,
            )
        else:
            vectorstore.add_documents(batch)

    print(f"\n✅ Ingestion Complete! Vector database securely stored at '{DB_DIR}'.")


if __name__ == "__main__":
    main()