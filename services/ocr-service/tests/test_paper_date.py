from datetime import date

import pytest

from app.pipeline.paper_date import paper_date

TODAY = date(2026, 12, 25)


def read(*lines):
    return paper_date([(text, 0.9) for text in lines], TODAY)


@pytest.mark.parametrize(
    "line,expected",
    [
        ("Date: 03/04/2024", "2024-04-03"),
        ("Report Date : 12-Dec-2023", "2023-12-12"),
        ("Reported on 5 March 2022 10:30 AM", "2022-03-05"),
        ("Collected: 2021-07-09 08:15", "2021-07-09"),
        ("Dated 1st Aug, 2025", "2025-08-01"),
        ("Dt. 7.6.23", "2023-06-07"),
        ("Date: March 5, 2022", "2022-03-05"),
        ("Date 04/25/2024", "2024-04-25"),
        ("DOB: 01/02/1960  Collected: 09/10/2024", "2024-10-09"),
    ],
)
def test_reads_the_date(line, expected):
    assert read(line) == expected


@pytest.mark.parametrize(
    "line",
    [
        "Date of Birth: 01/02/1960",
        "DOB 01/02/1960",
        "Next visit date: 01/02/2025",
        "Date: 31/02/2024",
        "Date: 01/01/2027",
        "HbA1c 7.8 4.0 - 5.6",
        "12/12/2024",
    ],
)
def test_leaves_other_dates_alone(line):
    assert read(line) is None


def test_the_sample_day_wins():
    assert read("Report Date: 12/05/2024", "Collected: 10/05/2024") == "2024-05-10"


def test_unclear_text_is_not_a_date():
    assert paper_date([("Date: 03/04/2024", 0.3)], TODAY) is None
