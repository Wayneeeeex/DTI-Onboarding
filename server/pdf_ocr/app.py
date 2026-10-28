"""Internal-only PDF/OCR HTTP transport. Public admin authorization comes later."""

import asyncio
from contextlib import asynccontextmanager
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import tempfile

from fastapi import FastAPI, HTTPException, Request

import settings


@asynccontextmanager
async def lifespan(application: FastAPI):
    for command in ("pdfinfo", "pdftotext", "pdftoppm", "tesseract"):
        if not shutil.which(command):
            raise RuntimeError(f"Required PDF tool is missing: {command}")
    languages = subprocess.run(["tesseract", "--list-langs"], capture_output=True, text=True, check=True, timeout=5)
    if "eng" not in languages.stdout.splitlines():
        raise RuntimeError("Tesseract English language data is missing")
    yield


app = FastAPI(title="Internal PDF OCR Worker", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
processing_lock = asyncio.Lock()


def failure(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message})


def kill_group(process: asyncio.subprocess.Process):
    try:
        os.killpg(process.pid, signal.SIGKILL)
    except ProcessLookupError:
        pass


async def process_pdf(source: Path, mode: str) -> dict:
    process = await asyncio.create_subprocess_exec(
        sys.executable, str(Path(__file__).with_name("process_pdf.py")), str(source), mode,
        cwd=str(source.parent), stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL,
        start_new_session=True,
    )
    communication = asyncio.create_task(process.communicate())
    try:
        output, _ = await asyncio.wait_for(asyncio.shield(communication), timeout=settings.TIMEOUT_SECONDS)
    except (TimeoutError, asyncio.CancelledError) as error:
        kill_group(process)
        await communication
        if isinstance(error, asyncio.CancelledError):
            raise
        raise failure(504, "PROCESSING_TIMEOUT", "PDF processing took too long.") from error
    try:
        result = json.loads(output)
    except (ValueError, UnicodeDecodeError) as error:
        raise failure(422, "PROCESSING_FAILED", "The PDF worker could not complete processing.") from error
    if process.returncode != 0 or "error" in result:
        detail = result.get("error", {})
        code = detail.get("code", "PROCESSING_FAILED")
        raise failure(504 if code == "PROCESSING_TIMEOUT" else 422, code, detail.get("message", "The PDF could not be processed."))
    return result


@app.get("/health")
async def health():
    return {"status": "ok", "service": "pdf-ocr", "limits": {
        "maxBytes": settings.MAX_BYTES, "maxPages": settings.MAX_PAGES,
        "timeoutSeconds": settings.TIMEOUT_SECONDS, "concurrency": 1,
    }}


@app.post("/extract")
async def extract(request: Request, ocr: str = "auto"):
    if ocr not in ("auto", "always"):
        raise failure(400, "INVALID_MODE", "OCR mode must be auto or always.")
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/pdf":
        raise failure(415, "PDF_REQUIRED", "Send one PDF as an application/pdf request body.")
    if request.headers.get("content-encoding", "identity").lower() != "identity":
        raise failure(415, "ENCODING_UNSUPPORTED", "Compressed request bodies are not supported.")
    try:
        length = int(request.headers.get("content-length", "0"))
    except ValueError as error:
        raise failure(400, "INVALID_LENGTH", "Invalid document length.") from error
    if length < 0 or (settings.MAX_BYTES and length > settings.MAX_BYTES):
        raise failure(413, "FILE_LIMIT", "The PDF exceeds the configured file-size limit.")
    if processing_lock.locked():
        raise failure(429, "WORKER_BUSY", "Another PDF is being processed. Please try again shortly.")
    await processing_lock.acquire()
    try:
        # No caller-provided filenames or persistent/shared upload directories.
        with tempfile.TemporaryDirectory(prefix="pdf-ocr-") as directory:
            source = Path(directory) / "source.pdf"
            size = 0
            try:
                async with asyncio.timeout(settings.UPLOAD_TIMEOUT_SECONDS):
                    with source.open("wb") as stream:
                        async for chunk in request.stream():
                            size += len(chunk)
                            if settings.MAX_BYTES and size > settings.MAX_BYTES:
                                raise failure(413, "FILE_LIMIT", "The PDF exceeds the configured file-size limit.")
                            stream.write(chunk)
            except TimeoutError as error:
                raise failure(408, "UPLOAD_TIMEOUT", "The PDF upload took too long.") from error
            with source.open("rb") as stream:
                signature = stream.read(1024).lstrip()
            if not size or not signature.startswith(b"%PDF-"):
                raise failure(400, "INVALID_PDF", "The document does not have a valid PDF signature.")
            return await process_pdf(source, ocr)
    finally:
        processing_lock.release()
