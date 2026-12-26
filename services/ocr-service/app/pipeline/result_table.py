"""
Read lab tables that print earlier results beside the new one:

    Test name        3 May 2020   14 Jun 2022   Unit    Your Value   Biological Ref. Interval
    Example test         11            12       mg/dl     Normal            10-20

As plain text the two values look alike. Only their place under a date tells which is the new one.
"""
import re
from collections import defaultdict
from typing import Any

from app.pipeline.paper_date import DATE, _parse

NUMBER = re.compile(r"([<>]?\s*\d+(?:\.\d+)?)\s*([a-zA-Z%/µ]*)")
# Printed under the row when the range column is empty: "<5.7 Normal", "Optimal <100", "30-100ng/ml, Optimal"
_N = r"(\d+(?:\.\d+)?)"
_UNIT = r"\s*(?:[a-z%]+(?:/[a-z]+)?)?\s*,?\s*"
BELOW = re.compile(
    rf"^(?:(?:normal|desirable|optimal)\s*:?\s*<\s*{_N}|(?:<|less than)\s*{_N}{_UNIT}normal\b)", re.I
)
BETWEEN = re.compile(rf"^{_N}\s*-\s*{_N}{_UNIT}(?:normal|optimal)\b", re.I)


def _goal(text: str) -> str:
    if m := BELOW.match(text):
        return f"< {m[1] or m[2]}"
    if m := BETWEEN.match(text):
        return f"{m[1]} - {m[2]}"
    return ""


# Below these the table is over. A footer has numbers too.
END = re.compile(r"^(?:please note|authori[sz]ed|this is a computer|facility|regd|tel\b|e?mail|page \d|printed)", re.I)


def _lines(words: list[dict]) -> list[list[dict]]:
    lines: list[list[dict]] = []
    for w in sorted(words, key=lambda w: (w["top"], w["x0"])):
        if lines and w["top"] - lines[-1][0]["top"] <= 3:
            lines[-1].append(w)
        else:
            lines.append([w])
    return [sorted(line, key=lambda w: w["x0"]) for line in lines]


def _text(words: list[dict]) -> str:
    return " ".join(w["text"] for w in words)


def _middle(w: dict) -> float:
    return (w["x0"] + w["x1"]) / 2


class _Columns:
    """Where the columns stand, taken from the line with the dates."""

    def __init__(self, line: list[dict], dates: list[tuple[str, float, float]], unit: dict, verdict: list[dict]):
        self.days = [day for day, _, _ in dates]
        # Halfway between two dates one column ends and the next begins
        edges = [(a[2] + b[1]) / 2 for a, b in zip(dates, dates[1:])]
        self.edges = [dates[0][1] - 4, *edges, (dates[-1][2] + unit["x0"]) / 2]
        self.verdict = (verdict[0]["x0"] - 12, verdict[-1]["x1"] + 12)

    @classmethod
    def find(cls, line: list[dict]) -> "_Columns | None":
        texts = [w["text"].lower() for w in line]
        if texts[:2] != ["test", "name"] or "unit" not in texts:
            return None
        at = texts.index("unit")
        dates = []
        i = 2
        while i + 2 < at + 1:
            m = re.fullmatch(DATE, _text(line[i : i + 3]), re.I)
            day = _parse(m) if m else None
            if day:
                dates.append((day.isoformat(), line[i]["x0"], line[i + 2]["x1"]))
                i += 3
            else:
                i += 1
        verdict = line[at + 1 :]
        return cls(line, dates, line[at], verdict) if dates and verdict else None

    def cells(self, line: list[dict]) -> tuple[str, list[str], str, str, str]:
        name, unit, verdict, normal = [], [], [], []
        values: list[list[dict]] = [[] for _ in self.days]
        for w in line:
            x = _middle(w)
            if x < self.edges[0]:
                name.append(w)
            elif x < self.edges[-1]:
                values[sum(x >= e for e in self.edges[1:-1])].append(w)
            elif x < self.verdict[0]:
                unit.append(w)
            elif x <= self.verdict[1]:
                verdict.append(w)
            else:
                normal.append(w)
        return _text(name), [_text(v) for v in values], _text(unit), _text(verdict), _text(normal)


def read_results(words: list[dict]) -> list[dict[str, Any]] | None:
    """Every value with the day it belongs to. None when the page has no such table."""
    columns = None
    found_table = False
    readings: list[dict[str, Any]] = []
    row: list[dict[str, Any]] = []
    for line in _lines(words):
        found = _Columns.find(line)
        if found:
            columns, row, found_table = found, [], True
            continue
        if END.match(_text(line)):
            columns = None
        if not columns:
            continue
        name, values, unit, verdict, normal = columns.cells(line)
        numbers = [(day, NUMBER.fullmatch(v)) for day, v in zip(columns.days, values)]
        numbers = [(day, m) for day, m in numbers if m]
        # Without a unit, a verdict or a dash beside it, the line is not a result
        if not numbers or not re.match(r"[A-Za-z0-9]", name) or not (unit or verdict or normal):
            goal = _goal(_text(line))
            for r in row:
                r["reference_range"] = r["reference_range"] or goal
            continue
        reference = "" if normal.strip(" -") == "" else re.sub(r"(?<!\d)\.(?=\d)", "0.", re.sub(r"\s*-\s*", " - ", normal))
        row = [
            {
                "parameter": name.strip(" .,-:"),
                "value": m[1].replace(" ", ""),
                "unit": unit.strip(" -") or m[2],
                "reference_range": reference,
                "date": day,
                "confidence": 1.0,
            }
            for day, m in numbers
        ]
        # The laboratory's own word counts for the newest column only
        if verdict.lower() in ("normal", "low", "high") and numbers[-1][0] == columns.days[-1]:
            row[-1]["status"] = verdict.upper()
        readings += row
    return readings if found_table else None


def newest_first(readings: list[dict[str, Any]]) -> tuple[list[dict], list[dict]]:
    """The newest value of each test, and the earlier ones. The same value printed twice counts once."""
    by_name: dict[str, dict[str, dict]] = defaultdict(dict)
    for r in readings:
        days = by_name[r["parameter"].lower()]
        # The page of the day itself knows most: it carries the laboratory's verdict.
        # With two samples on one day, the later page wins.
        if r["date"] not in days or "status" in r or "status" not in days[r["date"]]:
            days[r["date"]] = r
    newest, earlier = [], []
    for days in by_name.values():
        *old, last = (days[d] for d in sorted(days))
        newest.append(last)
        earlier += old
    return newest, earlier
