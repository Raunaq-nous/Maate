"""Find lab results and medicines in the lines of a document."""
import logging
import re
from typing import Any

logger = logging.getLogger(__name__)

NUM = r"\d+(?:\.\d+)?"
UNIT = (
    r"(?:%|10\S{0,3}/\s?[uµ]?L|(?:m|mc|µ|u|n|p|f)?(?:g|mol|Eq|IU|U|lU)[/il|](?:d|m|µ|u)?L"
    r"|(?:million|lakhs?|cells?|thou)?/?(?:cumm|cmm|[uµ]L|HPF)|mm/hr?|fL|pg|sec(?:onds)?|ratio)"
)
RANGE = rf"(?:{NUM}\s*(?:-|–|—|to)\s*{NUM}|[<>]=?\s*{NUM}|up\s?to\s*{NUM})"
LAB = re.compile(
    rf"^\W*(?P<name>(?:\d{{1,2}}[- ])?[A-Za-z][A-Za-z0-9 ()/.,+-]*?)[\s:=|]+(?:[HL]\s+)?"
    rf"(?P<value>[<>]?\s*{NUM})\s*(?:[HL*]\s+)?(?P<unit>{UNIT})?(?![\w/])"
    rf"[\s=|([:]*(?P<range>{RANGE})?",
    re.IGNORECASE,
)
NOT_A_TEST = re.compile(
    r"^(?:age|date|time|page|phone|mobile|tel|bill|ref|reg|uhid|pin|dr|sample|name|patient|"
    r"collected|reported|received|address|bp|pulse|weight|height|"
    # Lines that explain a result
    r"less than|more than|greater than|normal|borderline|desirable|optimal|very high|negative|absent|trace|collapsib\w*)\b",
    re.IGNORECASE,
)

FORM = r"(?:tab(?:let)?s?|cap(?:sule)?s?|syp|syrup|inj(?:ection)?|drops?|oint(?:ment)?|cream|susp)"
DOSE = r"\d+(?:\.\d+)?(?:\s*/\s*\d+(?:\.\d+)?)?\s*(?:mg|mcg|µg|gm?|ml|iu|units?)(?![\w/])"
FREQ = (
    r"(?:\d\s*-\s*\d\s*-\s*\d(?:\s*-\s*\d)?"
    r"|\bas\s*(?:&|and)?\s*(?:when\s+)?(?:required|needed)\b"
    r"|\b(?:od|bd|bid|tds|tid|qid|qds|hs|sos|prn|stat)\b"
    r"|\b(?:once|twice|thrice|(?:two|three|four) times)(?:\s+(?:a|in a))?\s*(?:daily|day|week|weekly)?\b)"
)
WHEN = (
    r"(?:(?:before|after|with)\s+(?:a\s+|the\s+)?(?:meals?|food|breakfast|lunch|dinner)"
    r"|empty stomach|(?:in the |at )?(?:morning|noon|evening|night|bed ?time))"
)
CLOCK = r"\b\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)\b"
LENGTH = r"(?:(?:x|for)\s*\d+\s*(?:days?|weeks?|months?))"
# "Discharge Medication : Tab. X 500mg twice daily"
MED_LABEL = re.compile(r"^\W*(?:[A-Za-z]+ ){0,2}(?:medications?|medicines?|treatment|rx)\s*:[\s:]*", re.I)
MED_START = re.compile(rf"^\W*(?:\d{{1,2}}[.)]\s*)?(?P<form>{FORM}\b\.?\s+)?(?P<rest>.+)$", re.I)


MIN_MEDICINE_CONFIDENCE = 0.5


class MedicalNERExtractor:
    """Rules only: a line that does not clearly fit is left out, never guessed."""

    def extract(self, lines: list[tuple[str, float]]) -> list[dict[str, Any]]:
        entities = []
        for text, confidence in lines:
            medicine = self._medicine(text)
            # A guessed medicine or dose is worse than an empty list the person fills in
            if medicine and confidence < MIN_MEDICINE_CONFIDENCE:
                continue
            found = medicine or self._lab(text)
            if found:
                label, metadata = found
                entities.append(
                    {
                        "label": label,
                        "text": text,
                        "metadata": {**metadata, "confidence": round(confidence, 2)},
                    }
                )
        logger.info(f"NER extraction: found {len(entities)} entities")
        return entities

    def _lab(self, text: str):
        m = LAB.match(text)
        # A number only counts as a result when a unit or a normal range stands beside it
        if not m or not (m["unit"] or m["range"]) or NOT_A_TEST.match(m["name"]):
            return None
        name = re.sub(r"^HbA1\w?c$", "HbA1c", m["name"].strip(" .,-:"), flags=re.IGNORECASE)
        return "LAB_RESULT", {
            "parameter": name,
            "value": m["value"].replace(" ", ""),
            "unit": m["unit"] or "",
            "reference_range": re.sub(r"\s*[-–—]\s*", " - ", m["range"] or ""),
        }

    def _medicine(self, text: str):
        label = MED_LABEL.match(text)
        if label:
            text = text[label.end() :]
        start = MED_START.match(text)
        if not start:
            return None
        rest = start["rest"]
        dose = re.search(DOSE, rest, re.I)
        freq = re.search(FREQ, rest, re.I)
        # "Tab. X" is a medicine; without the word, it needs both a dose and a frequency
        if not start["form"] and not (freq and (dose or label)):
            return None
        marks = [re.search(p, rest, re.I) for p in (DOSE, FREQ, WHEN, LENGTH, CLOCK)]
        end = min([m.start() for m in marks if m], default=len(rest))
        name = rest[:end].strip(" .,-:")
        if not re.search(r"[A-Za-z]{3}", name):
            return None
        return "MEDICATION", {
            "name": name,
            "originalName": text.strip(),
            "dosage": dose.group(0) if dose else "",
            "frequency": freq.group(0).strip() if freq else "",
            "instructions": ", ".join(
                [m.group(0) for m in (re.search(WHEN, rest, re.I), re.search(LENGTH, rest, re.I)) if m]
                + [m.group(0) for m in re.finditer(CLOCK, rest, re.I)]
            ),
        }
