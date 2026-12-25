"""OCR Engine — Tesseract, with Google Vision for handwriting when a key is set."""
import base64
import io
import logging

from app.config import settings

logger = logging.getLogger(__name__)

# (line of text, confidence 0-1)
Line = tuple[str, float]

VISION_URL = "https://vision.googleapis.com/v1/images:annotate"


class OCREngine:
    """Reads one page image into lines, each with its own confidence."""

    def __init__(self, allow_cloud: bool = False):
        # Off unless the caller has checked consent: the page leaves our server
        self.allow_cloud = allow_cloud
        self.engine_name = "tesseract"
        # Tesseract cannot read handwriting: it scores about 0.6 on it, and 0.85+ on print
        self.confidence_threshold = 0.8

    def extract(self, image_data: bytes) -> list[Line]:
        lines = self._tesseract_extract(image_data)
        if (
            self.allow_cloud
            and settings.GOOGLE_VISION_API_KEY
            and mean_confidence(lines) < self.confidence_threshold
        ):
            try:
                lines = self._google_vision_extract(image_data)
                self.engine_name = "google_vision"
            except Exception as e:
                # No URL or body here: it could carry the key or patient data
                logger.error(f"Google Vision failed, keeping Tesseract result: {type(e).__name__}")
        return lines

    def _tesseract_extract(self, image_data: bytes) -> list[Line]:
        from PIL import Image
        import pytesseract

        data = pytesseract.image_to_data(
            Image.open(io.BytesIO(image_data)),
            lang=settings.TESSERACT_LANG,
            output_type=pytesseract.Output.DICT,
            # psm 6 keeps a table row on one line, so a value stays next to its test
            config="--dpi 300 --psm 6",
        )
        rows: dict[tuple, list[tuple[str, float]]] = {}
        for i, word in enumerate(data["text"]):
            conf = float(data["conf"][i])
            if word.strip() and conf >= 0:
                key = (data["block_num"][i], data["par_num"][i], data["line_num"][i])
                rows.setdefault(key, []).append((word, conf / 100))
        # A line is only as sure as its least sure word: one wrong digit is a wrong dose
        return [
            (" ".join(w for w, _ in words), min(c for _, c in words)) for words in rows.values()
        ]

    def _google_vision_extract(self, image_data: bytes) -> list[Line]:
        import httpx

        response = httpx.post(
            VISION_URL,
            headers={"X-Goog-Api-Key": settings.GOOGLE_VISION_API_KEY},
            json={
                "requests": [
                    {
                        "image": {"content": base64.b64encode(for_upload(image_data)).decode()},
                        "features": [{"type": "DOCUMENT_TEXT_DETECTION"}],
                    }
                ]
            },
            timeout=30,
        )
        response.raise_for_status()
        result = response.json()["responses"][0]
        if "error" in result:
            raise RuntimeError("vision error")
        annotation = result.get("fullTextAnnotation", {})
        scores = [p["confidence"] for p in annotation.get("pages", []) if "confidence" in p]
        # Vision is only asked about pages that are hard to read, so it never counts as sure:
        # a person has to confirm these before they become reminders
        confidence = min([0.79, *scores])
        return [(t, confidence) for t in annotation.get("text", "").splitlines() if t.strip()]


def for_upload(image_data: bytes) -> bytes:
    """Vision refuses requests over 10 MB, and a phone photo as PNG can be larger than that."""
    from PIL import Image

    image = Image.open(io.BytesIO(image_data))
    image.thumbnail((3000, 3000))
    buf = io.BytesIO()
    image.save(buf, format="JPEG", quality=90)
    return buf.getvalue()


def mean_confidence(lines: list[Line]) -> float:
    return sum(c for _, c in lines) / len(lines) if lines else 0.0
