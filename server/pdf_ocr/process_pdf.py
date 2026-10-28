"""One disposable process per PDF; never reads database credentials or calls AI."""

import csv
import json
import math
from pathlib import Path
import re
import resource
import struct
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

import settings


class DocumentError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def run_tool(arguments: list[str], deadline: float) -> bytes:
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise DocumentError("PROCESSING_TIMEOUT", "PDF processing took too long.")
    try:
        result = subprocess.run(arguments, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=remaining, check=False)
    except subprocess.TimeoutExpired as error:
        raise DocumentError("PROCESSING_TIMEOUT", "PDF processing took too long.") from error
    if result.returncode != 0:
        raise DocumentError("UNREADABLE_PDF", "The PDF could not be read. It may be damaged, protected, or too complex.")
    return result.stdout


def read_text(path: Path) -> str:
    if path.stat().st_size > settings.MAX_TEXT_CHARACTERS * 4:
        raise DocumentError("EXTRACTION_LIMIT", "The document contains too much text to process safely.")
    return path.read_text(encoding="utf-8", errors="replace").strip()


def rectangle(left: float, top: float, right: float, bottom: float, width: float, height: float) -> dict:
    coordinates = (left, top, right, bottom, width, height)
    if not all(math.isfinite(value) for value in coordinates) or width <= 0 or height <= 0:
        raise DocumentError("UNREADABLE_PDF", "The PDF contains invalid page dimensions.")
    x1, y1 = max(0.0, min(1.0, left / width)), max(0.0, min(1.0, top / height))
    x2, y2 = max(x1, min(1.0, right / width)), max(y1, min(1.0, bottom / height))
    return {"left": round(x1, 6), "top": round(y1, 6), "width": round(x2 - x1, 6), "height": round(y2 - y1, 6)}


def embedded_words(path: Path) -> tuple[float, float, list[dict]]:
    if path.stat().st_size > settings.MAX_LAYOUT_BYTES:
        raise DocumentError("EXTRACTION_LIMIT", "The PDF layout is too large to process safely.")
    root = ET.parse(path).getroot()
    namespace = {"pdf": "http://www.w3.org/1999/xhtml"}
    page = root.find(".//pdf:page", namespace)
    if page is None:
        raise DocumentError("UNREADABLE_PDF", "The PDF page layout could not be read.")
    width, height = float(page.attrib["width"]), float(page.attrib["height"])
    # Validate even blank pages before using dimensions for rasterization.
    rectangle(0, 0, width, height, width, height)
    words = []
    for line_number, line in enumerate(page.findall(".//pdf:line", namespace), start=1):
        for word in line.findall("pdf:word", namespace):
            text = "".join(word.itertext()).strip()
            if not text:
                continue
            words.append({"text": text, "line": line_number, "confidence": None, **rectangle(
                float(word.attrib["xMin"]), float(word.attrib["yMin"]),
                float(word.attrib["xMax"]), float(word.attrib["yMax"]), width, height)})
            if len(words) > settings.MAX_WORDS:
                raise DocumentError("EXTRACTION_LIMIT", "The PDF contains too many words to process safely.")
    return width, height, words


def ocr_page(source: Path, page_number: int, width: float, height: float, deadline: float) -> tuple[str, list[dict]]:
    # Render at up to 300 DPI, lowering resolution for oversized pages. Refuse
    # pages that would exceed the pixel budget even at 72 DPI.
    if width * height > settings.MAX_PAGE_PIXELS:
        raise DocumentError("PAGE_TOO_LARGE", "A PDF page is too large to scan safely.")
    dpi = max(72, min(300, math.floor(72 * math.sqrt(settings.MAX_PAGE_PIXELS / (width * height)))))
    prefix = source.parent / f"page-{page_number}"
    image = prefix.with_suffix(".png")
    tsv = prefix.with_suffix(".tsv")
    try:
        run_tool(["pdftoppm", "-f", str(page_number), "-l", str(page_number), "-singlefile", "-r", str(dpi), "-png", str(source), str(prefix)], deadline)
        with image.open("rb") as stream:
            header = stream.read(24)
        if len(header) != 24 or header[:8] != b"\x89PNG\r\n\x1a\n":
            raise DocumentError("UNREADABLE_PDF", "The PDF page image could not be read.")
        pixel_width, pixel_height = struct.unpack(">II", header[16:24])
        if not pixel_width or not pixel_height or pixel_width * pixel_height > settings.MAX_PAGE_PIXELS + 20_000:
            raise DocumentError("PAGE_TOO_LARGE", "A PDF page image exceeds the processing limit.")
        run_tool(["tesseract", str(image), str(prefix), "-l", "eng", "--psm", "3", "tsv"], deadline)
        words, lines = [], {}
        with tsv.open(encoding="utf-8", newline="") as stream:
            for row in csv.DictReader(stream, delimiter="\t"):
                text = (row.get("text") or "").strip()
                if row.get("level") != "5" or not text:
                    continue
                line_key = (row["block_num"], row["par_num"], row["line_num"])
                if line_key not in lines:
                    lines[line_key] = []
                lines[line_key].append(text)
                left, top, word_width, word_height = (int(row[key]) for key in ("left", "top", "width", "height"))
                words.append({"text": text, "line": len(lines), "confidence": round(max(0.0, min(100.0, float(row["conf"]))) / 100, 4),
                              **rectangle(left, top, left + word_width, top + word_height, pixel_width, pixel_height)})
                if len(words) > settings.MAX_WORDS:
                    raise DocumentError("EXTRACTION_LIMIT", "The scanned page contains too many words.")
        return "\n".join(" ".join(line) for line in lines.values()), words
    finally:
        image.unlink(missing_ok=True)
        tsv.unlink(missing_ok=True)


def extract(source: Path, mode: str) -> dict:
    deadline = time.monotonic() + settings.TIMEOUT_SECONDS
    info = run_tool(["pdfinfo", str(source)], deadline).decode("utf-8", errors="replace")
    # Tool-owned summary fields follow document-supplied metadata. Use the last
    # occurrence so a metadata value containing newlines cannot spoof limits.
    encryption = re.findall(r"^Encrypted:\s+(yes|no)\b", info, re.MULTILINE | re.IGNORECASE)
    if encryption and encryption[-1].lower() == "yes":
        raise DocumentError("ENCRYPTED_PDF", "Password-protected PDFs are not supported.")
    counts = re.findall(r"^Pages:\s+(\d+)\s*$", info, re.MULTILINE)
    if not counts:
        raise DocumentError("UNREADABLE_PDF", "The PDF page count could not be determined.")
    page_count = int(counts[-1])
    if page_count < 1:
        raise DocumentError("PAGE_LIMIT", "Upload a PDF containing at least one page.")
    if settings.MAX_PAGES and page_count > settings.MAX_PAGES:
        raise DocumentError("PAGE_LIMIT", f"Upload a PDF containing at most {settings.MAX_PAGES} pages.")
    pages, warnings = [], []
    character_count = word_count = 0
    for page_number in range(1, page_count + 1):
        text_file = source.parent / f"embedded-{page_number}.txt"
        layout_file = source.parent / f"layout-{page_number}.html"
        page_args = ["-f", str(page_number), "-l", str(page_number), "-enc", "UTF-8"]
        try:
            run_tool(["pdftotext", *page_args, "-layout", str(source), str(text_file)], deadline)
            run_tool(["pdftotext", *page_args, "-bbox-layout", str(source), str(layout_file)], deadline)
            text = read_text(text_file)
            width, height, words = embedded_words(layout_file)
        finally:
            text_file.unlink(missing_ok=True)
            layout_file.unlink(missing_ok=True)
        # A text layer with a few header characters is not enough to skip OCR.
        usable_text = sum(character.isalnum() for character in text) >= 40 and len(words) >= 6 and "\ufffd" not in text
        method = "embedded"
        if mode == "always" or not usable_text:
            text, words = ocr_page(source, page_number, width, height, deadline)
            method = "ocr"
        character_count += len(text)
        word_count += len(words)
        if character_count > settings.MAX_TEXT_CHARACTERS or word_count > settings.MAX_WORDS:
            raise DocumentError("EXTRACTION_LIMIT", "The document contains too much text to process safely.")
        if not text.strip():
            warnings.append({"pageNumber": page_number, "code": "NO_TEXT", "message": "No readable text was found on this page."})
        pages.append({"pageNumber": page_number, "method": method, "text": text, "words": words})
    return {"pageCount": page_count, "ocrUsed": any(page["method"] == "ocr" for page in pages), "pages": pages, "warnings": warnings}


def main() -> int:
    # Native tools inherit this file limit. The parent HTTP process supplies a
    # wall-clock deadline and kills the entire child process group on timeout.
    resource.setrlimit(resource.RLIMIT_FSIZE, (settings.MAX_TOOL_FILE_BYTES, settings.MAX_TOOL_FILE_BYTES))
    resource.setrlimit(resource.RLIMIT_NOFILE, (64, 64))
    try:
        result = extract(Path(sys.argv[1]), sys.argv[2])
        print(json.dumps(result, ensure_ascii=True))
        return 0
    except DocumentError as error:
        print(json.dumps({"error": {"code": error.code, "message": str(error)}}))
        return 2
    except Exception:
        # Never log document contents, PDF metadata, or native tool stderr.
        print(json.dumps({"error": {"code": "PROCESSING_FAILED", "message": "The PDF could not be processed safely."}}))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
