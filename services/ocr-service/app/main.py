# ============================================
# MAATE OCR Service — FastAPI Application
# ============================================

from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import logging
import os
import re

from app.pipeline.preprocessor import ImagePreprocessor
from app.pipeline.ocr_engine import OCREngine, mean_confidence
from app.pipeline.ner_extractor import MedicalNERExtractor
from app.pipeline.paper_date import paper_date
from app.pipeline.postprocessor import PostProcessor
from app.pipeline.result_table import newest_first
from app.config import settings

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup & shutdown lifecycle."""
    logger.info("🔬 OCR Service starting...")
    yield
    logger.info("🔬 OCR Service shutting down...")


app = FastAPI(
    title="Maate OCR Service",
    description="Medical document OCR extraction pipeline",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# Some hospitals print the password of the online copy on every page. It has no business in a record.
SECRET = re.compile(r"\bpassword\b[^:\n]*:\s*\S+", re.I)
# Print scores 0.85 and more, handwriting about 0.6
UNCLEAR = 0.75


def read_document(
    content: bytes, content_type: str | None, document_type: str, allow_cloud: bool = False
) -> dict:
    """File → pages → lines → lab results and medicines."""
    engine = OCREngine(allow_cloud)
    lines: list[tuple[str, float]] = []
    # Lines from a table with dates are left out here: read as plain text, an old value looks new
    loose: list[tuple[str, float]] = []
    results: list[dict] = []
    needed_ocr = False
    unclear: list[int] = []
    for number, page in enumerate(ImagePreprocessor().pages(content, content_type), 1):
        found = [
            (SECRET.sub("", text), 1.0) for text in page.text.splitlines() if text.strip()
        ]
        if page.image:
            needed_ocr = True
            seen = engine.extract(page.image)
            if mean_confidence(seen) < UNCLEAR:
                unclear.append(number)
            # The scan holds the printed footer too
            found = seen or found
        lines += found
        if page.results is None:
            loose += found
        else:
            results += page.results
    if not lines:
        raise HTTPException(422, "Could not find readable text in this document")

    entities = MedicalNERExtractor().extract(loose)
    structured = PostProcessor().structure(entities, document_type)
    if results:
        newest, earlier = newest_first(results)
        structured["tests"] = [PostProcessor().lab_result(r) for r in newest] + structured["tests"]
        structured["history"] = [PostProcessor().lab_result(r) for r in earlier]
        structured["metadata"]["count"] += len(newest)
        structured["metadata"]["detected_type"] = "lab_report"
    structured["metadata"]["document_date"] = paper_date(lines)
    structured["metadata"]["unclear_pages"] = unclear
    return {
        "raw_text": "\n".join(text for text, _ in lines),
        "structured_data": structured,
        "confidence_score": mean_confidence(lines),
        "engine_used": engine.engine_name if needed_ocr else "pdf_text",
    }


@app.get("/health")
async def health_check():
    return {"status": "healthy", "service": "ocr-service"}


from pydantic import BaseModel
import httpx

class OCRExtractRequest(BaseModel):
    file_url: str
    document_id: str
    document_type: str = "lab_report"

@app.post("/api/v1/ocr/upload")
async def extract_upload(
    file: UploadFile = File(...),
    document_id: str = Form("unknown"),
    document_type: str = Form("lab_report"),
    allow_cloud: bool = Form(False),
):
    """
    Extract text from uploaded file.
    """
    try:
        content = await file.read()
        if not content:
            raise HTTPException(400, "Empty file uploaded")
        
        return {"data": await run_in_threadpool(read_document, content, file.content_type, document_type, allow_cloud)}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"OCR upload extraction failed: {e}")
        raise HTTPException(500, str(e))


@app.post("/api/v1/ocr/extract")
async def extract_document(request: OCRExtractRequest):
    """
    Extract text and structured data from medical documents via URL.

    Pipeline: Download → Preprocess → OCR → NER → Post-process → Structured JSON
    """
    try:
        # Step 0: Download file
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.get(request.file_url)
            if response.status_code != 200:
                raise HTTPException(400, f"Failed to fetch file from URL: {response.status_code}")
            content = response.content
            content_type = response.headers.get("content-type", "application/octet-stream")

        return {
            "data": await run_in_threadpool(
                read_document, content, content_type.split(";")[0], request.document_type
            )
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"OCR extraction failed for doc {request.document_id}: {e}")
        raise HTTPException(500, f"OCR extraction failed: {str(e)}")


@app.post("/api/v1/ocr/extract-batch")
async def extract_batch(files: list[UploadFile] = File(...)):
    """Batch extract multiple documents."""
    results = []
    for file in files[:10]:  # Max 10 files per batch
        try:
            content = await file.read()
            result = await run_in_threadpool(read_document, content, file.content_type, "other")

            results.append(
                {
                    "filename": file.filename,
                    "status": "completed",
                    "confidence": result["confidence_score"],
                    "text_length": len(result["raw_text"]),
                }
            )
        except Exception as e:
            results.append(
                {"filename": file.filename, "status": "failed", "error": str(e)}
            )

    return {"data": results}
