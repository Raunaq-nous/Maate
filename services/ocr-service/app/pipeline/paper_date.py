"""Find the date printed on a paper, so ten old reports do not all look like today's."""
import re
from datetime import date

MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split()
MONTH = r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*"
DATE = (
    rf"(?:(?P<iso>\d{{4}}-\d{{1,2}}-\d{{1,2}})"
    rf"|(?P<d>\d{{1,2}})(?:st|nd|rd|th)?[\s./-]*(?P<mon>{MONTH})[\s.,/-]*(?P<y>\d{{4}}|\d{{2}})"
    rf"|(?P<mon2>{MONTH})\.?\s*(?P<d2>\d{{1,2}})(?:st|nd|rd|th)?,?\s*(?P<y2>\d{{4}})"
    rf"|(?P<a>\d{{1,2}})[./-](?P<b>\d{{1,2}})[./-](?P<y3>\d{{4}}|\d{{2}}))(?!\d)"
)
# The day the sample was taken says most about the values on the paper
LABELS = [
    r"\b(?:collected|collection|sample\s+(?:drawn|taken|date))",
    r"\b(?:reported|report(?:ed)?\s+(?:date|on)|received|registered|registration)",
    r"\b(?:date(?!\s*of\s*birth)|dated|dt)\b",
]
OTHER_DATE = re.compile(r"\b(?:birth|dob|next|follow|review|due|expir\w*|valid\w*|admi\w*)\b", re.I)
MIN_CONFIDENCE = 0.5


def _parse(m: re.Match) -> date | None:
    g = m.groupdict()
    try:
        if g["iso"]:
            return date(*map(int, g["iso"].split("-")))
        if g["mon"] or g["mon2"]:
            year, day = int(g["y"] or g["y2"]), int(g["d"] or g["d2"])
            month = MONTHS.index((g["mon"] or g["mon2"])[:3].lower()) + 1
        else:
            # India writes the day first. Turn it round only when it cannot be anything else.
            day, month, year = int(g["a"]), int(g["b"]), int(g["y3"])
            if month > 12 >= day:
                day, month = month, day
        return date(year + 2000 if year < 100 else year, month, day)
    except ValueError:
        return None


def paper_date(lines: list[tuple[str, float]], today: date | None = None) -> str | None:
    """Only a date with a label next to it counts. None when unsure."""
    today = today or date.today()
    for label in LABELS:
        for text, confidence in lines:
            if confidence < MIN_CONFIDENCE:
                continue
            for m in re.finditer(rf"{label}[^\d\n]{{0,25}}?{DATE}", text, re.I):
                if OTHER_DATE.search(text[max(0, m.start() - 12) : m.start("iso") if m["iso"] else m.end()]):
                    continue
                found = _parse(m)
                if found and date(1950, 1, 1) <= found <= today:
                    return found.isoformat()
    return None
