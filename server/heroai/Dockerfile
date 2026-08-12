FROM python:3.11-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    tesseract-ocr \
    poppler-utils \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8002

ENV PORT=8002
ENV OLLAMA_SERVER_URL=https://broadway-replace-guestbook-parts.trycloudflare.com
ENV LLM_MODEL=llama3

CMD ["python", "web_api.py"]
