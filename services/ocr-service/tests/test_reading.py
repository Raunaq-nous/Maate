import io
import shutil

import pytest
from PIL import Image, ImageDraw, ImageFont

from app.config import settings
from app.main import read_document
from app.pipeline import ocr_engine
from app.pipeline.ner_extractor import MedicalNERExtractor
from app.pipeline.postprocessor import PostProcessor

needs_tesseract = pytest.mark.skipif(not shutil.which("tesseract"), reason="tesseract missing")


def read(*lines, kind="other"):
    entities = MedicalNERExtractor().extract([(line, 0.95) for line in lines])
    return PostProcessor().structure(entities, kind)


def picture(lines):
    image = Image.new("RGB", (1400, 120 + 70 * len(lines)), "white")
    draw = ImageDraw.Draw(image)
    for i, line in enumerate(lines):
        draw.text((60, 50 + i * 70), line, fill="black", font=ImageFont.load_default(34))
    return image


def as_bytes(image, fmt, **kw):
    buf = io.BytesIO()
    image.save(buf, format=fmt, **kw)
    return buf.getvalue()


LAB = ["Hemoglobin 10.8 g/dL 12.0 - 15.5", "TSH 6.9 uIU/mL 0.4 - 4.0", "Creatinine 1.1 mg/dL 0.6 - 1.2"]


@pytest.mark.parametrize(
    "line,name,value,status",
    [
        ("Hemoglobin 10.8 g/dL 12.0 - 15.5", "Hemoglobin", "10.8", "LOW"),
        ("TSH 6.9 ulU/mL 0.4- 4.0", "TSH", "6.9", "HIGH"),
        ("Vitamin B12 250 pg/mL 200 - 900", "Vitamin B12", "250", "NORMAL"),
        ("Platelet Count 245 10^3/uL 150 - 450", "Platelet Count", "245", "NORMAL"),
        ("HbA1ic 7.8 % 4.0 - 5.6", "HbA1c", "7.8", "HIGH"),
        ("LDL Cholesterol: 96 mg/dL < 100", "LDL Cholesterol", "96", "NORMAL"),
        ("Hemoglobin 142 g/dL 12.0 - 15.5", "Hemoglobin", "142", "NEEDS_VERIFICATION"),
        ("Creatinine 09 mg/dL 0.6 - 1.2", "Creatinine", "09", "NEEDS_VERIFICATION"),
    ],
)
def test_lab_lines(line, name, value, status):
    (t,) = read(line)["tests"]
    assert (t["parameter"], t["value"], t["status"]) == (name, value, status)


def test_result_without_range_gets_no_verdict():
    (t,) = read("Glucose: 95 mg/dL")["tests"]
    assert "status" not in t


@pytest.mark.parametrize(
    "line",
    ["Patient: Test Person Age: 61 Collected: 12/12/2026", "Age: 61", "Phone 9876543210", "Page 1 of 3"],
)
def test_other_numbers_are_not_results(line):
    assert read(line)["metadata"]["count"] == 0


@pytest.mark.parametrize(
    "line,name,dosage,frequency,instructions",
    [
        ("Tab. Metformin 500mg 1-0-1 after food", "Metformin", "500mg", "1-0-1", "after food"),
        ("1) Tab Telmisartan 40 mg OD x 30 days", "Telmisartan", "40 mg", "OD", "x 30 days"),
        ("Cap. Pantoprazole 40mg before breakfast", "Pantoprazole", "40mg", "", "before breakfast"),
        ("Amlodipine 5mg twice daily", "Amlodipine", "5mg", "twice daily", ""),
    ],
)
def test_medicine_lines(line, name, dosage, frequency, instructions):
    (m,) = read(line)["medications"]
    assert (m["name"], m["dosage"], m["frequency"], m["instructions"]) == (
        name, dosage, frequency, instructions,
    )


def test_badly_read_medicine_is_left_out():
    entities = MedicalNERExtractor().extract([("Te. Telwisartan +0MG 1-0-0", 0.1)])
    assert entities == []


@pytest.mark.parametrize("unit", ["10^3/uL", "10*3/uL", "10%3/uL", "103/uL", "1043/uL"])
def test_power_units(unit):
    assert PostProcessor.normalize_unit(unit) == "10^3/uL"


def test_type_comes_from_content_when_the_file_name_says_nothing():
    assert read(*LAB)["metadata"]["detected_type"] == "lab_report"
    assert read("Tab. Metformin 500mg 1-0-1")["metadata"]["detected_type"] == "prescription"
    assert read("MRI of the knee, normal study", kind="imaging")["metadata"]["detected_type"] == "imaging"


@needs_tesseract
def test_reads_photo_taken_sideways():
    exif = Image.Exif()
    exif[0x0112] = 6
    photo = as_bytes(picture(LAB).rotate(90, expand=True), "JPEG", exif=exif, quality=95)
    assert len(read_document(photo, "image/jpeg", "other")["structured_data"]["tests"]) == 3


@needs_tesseract
def test_reads_every_page_of_a_scanned_pdf():
    pdf = as_bytes(picture(LAB[:2]), "PDF", save_all=True, append_images=[picture(LAB[2:])], resolution=150)
    result = read_document(pdf, "application/pdf", "lab_report")
    assert [t["parameter"] for t in result["structured_data"]["tests"]] == ["Hemoglobin", "TSH", "Creatinine"]


class Reply:
    def __init__(self, body):
        self.body = body

    def raise_for_status(self):
        pass

    def json(self):
        return self.body


def test_vision_reading_always_needs_a_person(monkeypatch):
    body = {"fullTextAnnotation": {"text": "Tab. Metformin 500mg 1-0-1\n", "pages": [{"confidence": 0.99}]}}
    monkeypatch.setattr(settings, "GOOGLE_VISION_API_KEY", "k")
    monkeypatch.setattr("httpx.post", lambda *a, **k: Reply({"responses": [body]}))
    monkeypatch.setattr(ocr_engine.OCREngine, "_tesseract_extract", lambda *a: [("Tal Uelfn", 0.4)])
    result = read_document(as_bytes(picture(["x"]), "PNG"), "image/png", "prescription", allow_cloud=True)
    (m,) = result["structured_data"]["medications"]
    assert result["engine_used"] == "google_vision" and m["name"] == "Metformin" and m["confidence"] < 0.8


def test_vision_failure_keeps_the_first_reading(monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_VISION_API_KEY", "k")
    monkeypatch.setattr("httpx.post", lambda *a, **k: Reply({"responses": [{"error": {"code": 7}}]}))
    monkeypatch.setattr(ocr_engine.OCREngine, "_tesseract_extract", lambda *a: [("Tab. Real 5mg", 0.5)])
    result = read_document(as_bytes(picture(["x"]), "PNG"), "image/png", "prescription", allow_cloud=True)
    assert result["engine_used"] == "tesseract" and "Real" in result["raw_text"]


def test_nothing_goes_to_google_without_consent(monkeypatch):
    calls = []
    monkeypatch.setattr(settings, "GOOGLE_VISION_API_KEY", "k")
    monkeypatch.setattr("httpx.post", lambda *a, **k: calls.append(a))
    monkeypatch.setattr(ocr_engine.OCREngine, "_tesseract_extract", lambda *a: [("Tal Uelfn", 0.4)])
    result = read_document(as_bytes(picture(["x"]), "PNG"), "image/png", "prescription")
    assert calls == [] and result["engine_used"] == "tesseract"


@pytest.mark.parametrize("allow,engine", [("true", "google_vision"), ("false", "tesseract"), (None, "tesseract")])
def test_upload_endpoint_passes_consent_on(monkeypatch, allow, engine):
    from fastapi.testclient import TestClient

    from app.main import app

    sent = []
    body = {"fullTextAnnotation": {"text": "Tab. Metformin 500mg 1-0-1"}}

    def post(*args, **kwargs):
        sent.append(kwargs["json"]["requests"][0]["image"]["content"])
        return Reply({"responses": [body]})

    monkeypatch.setattr(settings, "GOOGLE_VISION_API_KEY", "k")
    monkeypatch.setattr("httpx.post", post)
    monkeypatch.setattr(ocr_engine.OCREngine, "_tesseract_extract", lambda *a: [("Tal Uelfn", 0.4)])
    # Noise is the worst case for size: a 12 megapixel photo
    photo = as_bytes(Image.effect_noise((4000, 3000), 60), "JPEG", quality=70)
    data = {"document_type": "prescription", **({"allow_cloud": allow} if allow else {})}
    response = TestClient(app).post(
        "/api/v1/ocr/upload", files={"file": ("a.jpg", photo, "image/jpeg")}, data=data
    )
    assert response.json()["data"]["engine_used"] == engine
    assert all(len(content) < 10_000_000 for content in sent)
