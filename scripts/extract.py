"""Extract the static plan from the NEET PG revision planner workbook into seed JSON.

Usage: python3 -I extract.py <planner.xlsx> <out.json>
"""
import json
import sys
from datetime import datetime

import openpyxl


def d(v):
    if isinstance(v, datetime):
        return v.date().isoformat()
    return v


def s(v):
    if v is None:
        return None
    v = str(v).strip()
    return v or None


def main(src, out):
    wb = openpyxl.load_workbook(src)

    mc = wb["Master Calendar"]
    dpt = wb["Daily Progress Tracker"]
    days = []
    for r in range(4, mc.max_row + 1):
        date = mc.cell(r, 1).value
        if not isinstance(date, datetime):
            continue
        days.append(
            {
                "row": r,
                "date": d(date),
                "weekday": s(mc.cell(r, 2).value),
                "dayNo": mc.cell(r, 3).value,
                "rev": mc.cell(r, 4).value,
                "cycle": s(mc.cell(r, 5).value),
                "dayType": s(mc.cell(r, 6).value),
                "subjects": s(mc.cell(r, 7).value),
                "topics": s(mc.cell(r, 8).value),
                "sessionPlan": s(mc.cell(r, 9).value),
                "mcqTarget": mc.cell(r, 10).value or 0,
                "pyqTarget": mc.cell(r, 11).value or 0,
                "imageTarget": mc.cell(r, 12).value or 0,
                "gt": s(mc.cell(r, 13).value),
                "gtAnalysis": s(mc.cell(r, 14).value),
                "buffer": s(mc.cell(r, 15).value) == "Yes",
                "plannedHours": mc.cell(r, 16).value or 0,
                "remarks": s(mc.cell(r, 18).value),
                "topicsShort": s(dpt.cell(r, 6).value),
            }
        )

    calc = wb["Calc"]
    blocks = []
    for r in range(2, calc.max_row + 1):
        date = calc.cell(r, 1).value
        if not isinstance(date, datetime):
            continue
        blocks.append(
            {
                "date": d(date),
                "rev": calc.cell(r, 2).value,
                "subject": s(calc.cell(r, 3).value),
                "topics": s(calc.cell(r, 4).value),
                "hours": calc.cell(r, 5).value or 0,
            }
        )
    by_date = {}
    for b in blocks:
        by_date.setdefault(b["date"], []).append(b)
    for day in days:
        day["blocks"] = [
            {"i": i, "subject": b["subject"], "topics": b["topics"], "hours": b["hours"]}
            for i, b in enumerate(by_date.get(day["date"], []))
        ]

    gtt = wb["Grand Test Tracker"]
    gts = []
    for r in range(10, 36):
        no = s(gtt.cell(r, 1).value)
        if not no:
            continue
        gts.append(
            {
                "row": r,
                "no": no,
                "date": d(gtt.cell(r, 2).value),
                "weekday": s(gtt.cell(r, 3).value),
                "cycle": s(gtt.cell(r, 4).value),
            }
        )

    srt = wb["Subject Revision Tracker"]
    subjects = []
    for r in range(5, 24):
        subjects.append(
            {
                "row": r,
                "no": srt.cell(r, 1).value,
                "name": s(srt.cell(r, 2).value),
                "group": s(srt.cell(r, 3).value),
                "windows": [s(srt.cell(r, c).value) for c in (4, 7, 10, 13)],
            }
        )

    ps = wb["Plan and Schedule"]
    rows = [[c for c in row] for row in ps.iter_rows(values_only=True)]
    assumptions, cycles, schedule = [], [], {}
    section = None
    cur = None
    for row in rows:
        a = s(row[0]) if row else None
        if a is None:
            continue
        if a.startswith("Assumptions"):
            section = "assumptions"; continue
        if a == "Revision cycles":
            section = "cycles"; continue
        if a.startswith("Subject allocation"):
            section = None; continue
        if a.startswith("Suggested daily time-slots"):
            section = "schedule"; continue
        if a.startswith("Validation checks") or a.startswith("How to use"):
            section = "howto" if a.startswith("How to use") else None
            continue
        if section == "assumptions":
            assumptions.append(a)
        elif section == "cycles" and a.startswith("R") and "–" in a:
            cycles.append({"name": a, "dates": s(row[1]), "gts": s(row[6]), "focus": s(row[7])})
        elif section == "schedule":
            if " DAY" in a and a.split(" DAY")[0].isupper():
                cur = a
                schedule[cur] = []
            elif cur:
                schedule[cur].append({"time": a, "activity": s(row[1]), "duration": s(row[2])})
        elif section == "howto":
            schedule.setdefault("_howto", []).append(a)

    howto = schedule.pop("_howto", [])

    abbr_line = s(wb["Monthly Calendar"]["A3"].value) or ""

    lists = wb["Lists"]
    def col(c):
        out = []
        for r in range(2, lists.max_row + 1):
            v = s(lists.cell(r, c).value)
            if v:
                out.append(v)
        return out

    data = {
        "title": s(mc["A1"].value),
        "examDate": "2027-05-20",
        "startDate": days[0]["date"],
        "endDate": days[-1]["date"],
        "days": days,
        "gts": gts,
        "subjects": subjects,
        "cycles": cycles,
        "assumptions": assumptions,
        "schedule": [{"name": k, "slots": v} for k, v in schedule.items()],
        "howto": howto,
        "abbreviations": abbr_line,
        "lists": {
            "subjects": col(1),
            "mistakeCategories": col(2),
            "priority": col(3),
            "status": col(6),
            "source": col(7),
        },
    }
    with open(out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print(len(days), "days", len(blocks), "blocks", len(gts), "gts", len(subjects), "subjects",
          len(cycles), "cycles", [ (x["name"], len(x["slots"])) for x in data["schedule"]], len(howto), "howto")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
