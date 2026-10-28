"""Configuration shared by the HTTP worker and its child process."""

import os


def integer_setting(name: str, default: int, minimum: int, maximum: int) -> int:
    value = int(os.getenv(name, str(default)))
    if not minimum <= value <= maximum:
        raise ValueError(f"{name} must be between {minimum} and {maximum}")
    return value


# Zero disables business caps, but native-tool resource guards remain in place.
MAX_BYTES = integer_setting("PDF_OCR_MAX_BYTES", 0, 0, 2**53 - 1)
MAX_PAGES = integer_setting("PDF_OCR_MAX_PAGES", 0, 0, 2**53 - 1)
TIMEOUT_SECONDS = integer_setting("PDF_OCR_TIMEOUT_SECONDS", 120, 10, 180)
MAX_PAGE_PIXELS = 12_000_000
MAX_TEXT_CHARACTERS = 200_000
MAX_WORDS = 20_000
MAX_LAYOUT_BYTES = 8 * 1024 * 1024
MAX_TOOL_FILE_BYTES = 64 * 1024 * 1024
UPLOAD_TIMEOUT_SECONDS = 30
