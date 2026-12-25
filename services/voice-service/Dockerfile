# ─── Models: downloaded once, checked, and turned into ONNX ───
FROM python:3.12-slim-bookworm AS models
WORKDIR /build
RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir torch==2.8.0 --index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir numpy onnx
RUN git clone https://github.com/myshell-ai/OpenVoice openvoice \
    && git -C openvoice checkout 74a1d147b17a8c3092dd5430504bd83ef6c7eb23
COPY tools/ ./tools/
RUN python tools/fetch_models.py openvoice /models

# ─── The service: no PyTorch ──────────────────────────────────
FROM python:3.12-slim-bookworm
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY --from=models /models /models
COPY --from=models /build/openvoice/LICENSE ./licenses/OpenVoice.txt
COPY NOTICE.md .
COPY app/ ./app/

RUN useradd -m appuser && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000
# One worker: the models are large, and one voice at a time is fastest
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
