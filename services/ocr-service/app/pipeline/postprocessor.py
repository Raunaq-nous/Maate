"""Post-processing — Structure extracted entities into JSON."""
import re
from typing import Any

# Hospitals name one test in several ways. One name, so its values form one line over the years.
SAME_TEST = [
    (r"glyc(?:osyl)?ated ha?emoglobin(?: \(hba1c\))?", "HbA1c"),
    (r"glucose,? \(?fasting\)?", "Fasting Glucose"),
    (r"serum creatinine", "Creatinine"),
]

# Lookup table for common OCR misreadings of medical units (e.g. '/' misread as 'i', 'l', '|', '1')
COMMON_UNIT_MAP: dict[str, str] = {
    # mg/dL
    "mgidl": "mg/dL",
    "mgldl": "mg/dL",
    "mg/dl": "mg/dL",
    "mg/dl.": "mg/dL",
    # g/dL
    "gidl": "g/dL",
    "gldl": "g/dL",
    "g/dl": "g/dL",
    "gm/dl": "g/dL",
    "percentage": "%",
    "g/dl.": "g/dL",
    # mcg/dL & ug/dL
    "mcgidl": "mcg/dL",
    "mcgldl": "mcg/dL",
    "mcg/dl": "mcg/dL",
    "ugidl": "mcg/dL",
    "ugldl": "mcg/dL",
    "ug/dl": "mcg/dL",
    # ng/mL & ng/dL
    "ngiml": "ng/mL",
    "ng/ml": "ng/mL",
    "ngidl": "ng/dL",
    "ng/dl": "ng/dL",
    # pg/mL
    "pgiml": "pg/mL",
    "pg/ml": "pg/mL",
    # mmol/L
    "mmoiil": "mmol/L",
    "mmolil": "mmol/L",
    "mmol/l": "mmol/L",
    "umol/l": "umol/L",
    "umolil": "umol/L",
    # mEq/L
    "meqil": "mEq/L",
    "meq/l": "mEq/L",
    # IU/L
    "iuil": "IU/L",
    "iu/l": "IU/L",
    # uIU/mL & mIU/mL
    "uiuiml": "uIU/mL",
    "uiu/ml": "uIU/mL",
    "miuiml": "mIU/mL",
    "miu/ml": "mIU/mL",
}


class PostProcessor:
    """Normalize and structure NER output into typed JSON."""

    @staticmethod
    def normalize_unit(unit: str | None) -> str:
        """
        Normalize common OCR misreadings of medical units.
        E.g. 'mgidL' -> 'mg/dL', 'gidL' -> 'g/dL'.
        """
        if not unit:
            return ""

        cleaned = unit.strip()
        key = cleaned.lower().replace("|", "i").replace("!", "i").replace("1", "l")

        if key in COMMON_UNIT_MAP:
            return COMMON_UNIT_MAP[key]

        # 10^3/uL is often read as 10*3/uL, 103/uL or 1043/uL
        power = re.fullmatch(r"10\S{0,2}?([36])/\s?[uµ]?L", cleaned)
        if power:
            return f"10^{power[1]}/uL"

        # Rule-based fallback for [prefix]idL or [prefix]ldL -> [prefix]/dL
        if re.search(r"^[a-zA-Z]+[il][dD][lL]\.?$", cleaned):
            fixed = re.sub(r"[il]([dD][lL])\.?$", r"/\1", cleaned)
            return fixed.replace("DL", "dL").replace("dl", "dL")

        # Rule-based fallback for [prefix]imL or [prefix]lmL -> [prefix]/mL
        if re.search(r"^[a-zA-Z]+[il][mM][lL]\.?$", cleaned):
            fixed = re.sub(r"[il]([mM][lL])\.?$", r"/\1", cleaned)
            return fixed.replace("ML", "mL").replace("ml", "mL")

        return cleaned

    def structure(self, entities: list[dict[str, Any]], document_type: str) -> dict:
        """
        Convert raw entities into structured document data.
        Both lists are always filled: people photograph a prescription and call it a report.
        """
        tests = [self.lab_result(e["metadata"]) for e in entities if e["label"] == "LAB_RESULT"]
        medications = [e["metadata"] for e in entities if e["label"] == "MEDICATION"]
        return {
            "tests": tests,
            "medications": medications,
            "metadata": {
                "count": len(tests) + len(medications),
                "detected_type": self.detect_type(tests, medications, document_type),
            },
        }

    @staticmethod
    def detect_type(tests: list, medications: list, document_type: str) -> str:
        """The upload type is a guess from the file name. Correct it when the content is clear."""
        if document_type not in ("other", "imaging"):
            return document_type
        if len(tests) >= 2 and len(tests) > len(medications):
            return "lab_report"
        if medications and len(medications) > len(tests):
            return "prescription"
        return document_type

    def lab_result(self, metadata: dict[str, Any]) -> dict[str, Any]:
        item = dict(metadata)
        if item.get("unit"):
            item["unit"] = self.normalize_unit(item["unit"])
        for pattern, name in SAME_TEST:
            if re.fullmatch(pattern, item.get("parameter", ""), re.I):
                item["parameter"] = name
        status = item.get("status") or self.status_of(str(item.get("value", "")), item.get("reference_range") or "")
        if status:
            item["status"] = status
        return item

    @staticmethod
    def status_of(value: str, reference_range: str) -> str:
        """Compare with the range printed on the paper. No range or no plain number: no verdict."""
        bounds = [float(n) for n in re.findall(r"\d+(?:\.\d+)?", reference_range)]
        if not re.fullmatch(r"\d+(?:\.\d+)?", value) or not bounds:
            return ""
        number = float(value)
        if len(bounds) == 2:
            low, high = bounds
        elif reference_range.lstrip().startswith(">"):
            low, high = bounds[0], float("inf")
        else:
            low, high = 0.0, bounds[0]
        if low > high:
            return ""
        # A lost decimal point (14.2 read as 142, 0.9 read as 09) looks like an emergency. Ask first.
        lost_point = re.fullmatch(r"0\d+", value) or (
            "." not in value and "." in reference_range and number > high * 4
        )
        if lost_point:
            return "NEEDS_VERIFICATION"
        return "LOW" if number < low else "HIGH" if number > high else "NORMAL"
