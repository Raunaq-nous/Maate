"""Made-up papers in the layout of hospitals that print earlier results beside the new one."""
from datetime import date

import pytest

from app.main import SECRET
from app.pipeline.ner_extractor import MedicalNERExtractor
from app.pipeline.postprocessor import PostProcessor
from app.pipeline.result_table import newest_first, read_results


def words(*lines):
    """Each line is a list of (x, text). Every letter is 5 wide."""
    out = []
    for n, line in enumerate(lines):
        for x, text in line:
            for part in text.split():
                out.append({"text": part, "x0": x, "x1": x + 5 * len(part), "top": 100 + n * 15})
                x += 5 * len(part) + 3
    return out


HEAD = [(60, "Test name"), (150, "3 May 2020"), (230, "14 Jun 2022"), (330, "Unit"), (390, "Your Value")]


def row(name, old, new, unit, verdict, normal):
    cells = [(30, name), (165, old), (245, new), (330, unit), (400, verdict), (480, normal)]
    return [(x, t) for x, t in cells if t]


def test_every_value_stands_under_its_own_day():
    r = read_results(words(HEAD, row("Example Test", "11", "12", "mg/dl", "Normal", "10-20")))
    assert [(x["parameter"], x["value"], x["date"]) for x in r] == [
        ("Example Test", "11", "2020-05-03"),
        ("Example Test", "12", "2022-06-14"),
    ]
    assert r[1]["status"] == "NORMAL" and "status" not in r[0]
    assert r[1]["reference_range"] == "10 - 20"


def test_an_empty_place_does_not_move_the_old_value_to_the_new_day():
    r = read_results(words(HEAD, row("Other Test", "31", "-", "mg/dl", "Normal", "10-50")))
    assert [(x["value"], x["date"]) for x in r] == [("31", "2020-05-03")]
    # The verdict is about the newest column, and that one is empty
    assert "status" not in r[0]


@pytest.mark.parametrize(
    "goal,reference",
    [
        ("<5.7 Normal", "< 5.7"),
        ("Optimal <100", "< 100"),
        ("<100 mg/dl Normal", "< 100"),
        ("30-100ng/ml, Optimal level", "30 - 100"),
        ("5.7-6.4 PREDIABETES", ""),
    ],
)
def test_the_goal_under_the_row(goal, reference):
    r = read_results(words(HEAD, row("Some Test", "6", "7", "%", "-", "-"), [(30, goal)]))
    assert [x["reference_range"] for x in r] == [reference] * 2


def test_the_footer_is_not_a_result():
    footer = [(30, "Tel: 000"), (165, "11"), (245, "31"), (330, "Emergency: 1")]
    assert read_results(words(HEAD, [(30, "This is a computer generated report")], footer)) == []
    assert read_results(words([(30, "X-RAY CHEST")])) is None


def test_newest_value_first_and_nothing_twice():
    one = read_results(words(HEAD, row("Glycosylated Hemoglobin", "6.1", "7", "%", "-", "-")))
    newest, earlier = newest_first(one + one)
    assert [x["date"] for x in newest] == ["2022-06-14"] and len(earlier) == 1
    assert PostProcessor().lab_result(newest[0])["parameter"] == "HbA1c"


def test_days_are_real_days():
    assert date.fromisoformat(read_results(words(HEAD, row("X y", "1", "2", "%", "", "1-3")))[0]["date"])


def medicine(line):
    return [e["metadata"] for e in MedicalNERExtractor().extract([(line, 1.0)]) if e["label"] == "MEDICATION"]


def test_medicines_after_a_label():
    m = medicine("Discharge Medication : Tab. Examplin 500mg twice daily x 5 days")[0]
    assert (m["name"], m["dosage"], m["frequency"]) == ("Examplin", "500mg", "twice daily")
    assert medicine("Medications : Samplol ear drops tds for 2 weeks")[0]["frequency"] == "tds"
    assert medicine("Significant Medication Given : Antibiotics") == []


def test_the_hours_on_the_paper_are_kept():
    assert medicine("Tab. Examplin 2.5mg twice daily -10am-10pm")[0]["instructions"] == "10am, 10pm"
    m = medicine("Tab. Painex as & when required for pain")[0]
    assert m["name"] == "Painex" and "required" in m["frequency"]


def test_the_password_of_the_online_copy_is_left_out():
    assert "12345678" not in SECRET.sub("", "New Delhi. Password to access via QR code: 12345678")
