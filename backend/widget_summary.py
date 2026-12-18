"""Compact summary for Home Screen widgets (Scriptable). One small JSON, computed on the server
so the widget script stays simple and the same numbers as the app come out."""
from datetime import date, datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30))

ABBR = {
    "Anatomy": "ANAT", "Physiology": "PHYS", "Biochemistry": "BIOC", "Pathology": "PATH",
    "Pharmacology": "PHAR", "Microbiology": "MICR", "Forensic Medicine (FMT)": "FMT",
    "Community Medicine (PSM)": "PSM", "General Medicine": "MED", "Dermatology": "DERM",
    "Psychiatry": "PSY", "General Surgery": "SURG", "Orthopaedics": "ORTH", "Anaesthesia": "ANES",
    "Radiology": "RADIO", "Obstetrics & Gynaecology (OBG)": "OBG", "Paediatrics": "PED",
    "ENT": "ENT", "Ophthalmology": "OPH",
}
REV_NAMES = {1: "R1 Comprehensive", 2: "R2 Consolidation", 3: "R3 Intensive", 4: "R4 Final"}


def _kind(day):
    if day["dayType"] == "Grand Test":
        return "gt"
    if day["dayType"].startswith("Buffer"):
        return "buffer"
    return f"r{day['rev']}"


def _label(day):
    if day.get("gt"):
        return day["gt"]
    if day["dayType"].startswith("Buffer"):
        return "Buffer"
    names = []
    for b in day["blocks"]:
        a = ABBR.get(b["subject"], b["subject"])
        if a not in names:
            names.append(a)
    return " ".join(names) or day["subjects"]


def _score(g, s):
    if not g or g.get("correct") is None:
        return None
    return g["correct"] * s["marksCorrect"] - (g.get("incorrect") or 0) * s["marksNegative"]


def build_summary(plan, data, today_iso=None):
    today = today_iso or datetime.now(IST).date().isoformat()
    days = plan["days"]
    by_date = {d["date"]: i for i, d in enumerate(days)}
    prog = data["progress"]
    settings = data["settings"]

    if today < plan["startDate"]:
        phase, idx = "before", 0
    elif today > plan["endDate"]:
        phase, idx = "after", len(days) - 1
    else:
        phase, idx = "during", by_date.get(today, 0)
    d = days[idx]
    p = prog.get(d["date"]) or {}

    def day_brief(day):
        st = (prog.get(day["date"]) or {}).get("status")
        missed = st != "Yes" and day["date"] < today
        return {
            "date": day["date"],
            "weekday": day["weekday"][:3],
            "dayNo": day["dayNo"],
            "kind": _kind(day),
            "label": _label(day),
            "status": st,
            "missed": missed,
        }

    lo = max(0, idx - 2)
    hi = min(len(days), lo + 7)
    lo = max(0, hi - 7)
    week = [day_brief(x) for x in days[lo:hi]]

    gts = []
    for g in plan["gts"]:
        r = data["gts"].get(g["no"])
        sc = _score(r, settings)
        if sc is not None:
            att = r["correct"] + (r.get("incorrect") or 0)
            gts.append({"no": g["no"], "score": sc, "accuracy": round(r["correct"] / att, 3) if att else None})
    nxt = next((g for g in plan["gts"] if g["date"] >= today and not (data["gts"].get(g["no"]) or {}).get("correct")), None)

    mcq_att = sum((x.get("mcqAttempted") or 0) for x in prog.values())
    mcq_cor = sum((x.get("mcqCorrect") or 0) for x in prog.values())
    subjects_done = sum(1 for s in data["subjects"] if s.get("status") == "Completed")
    open_errors = [e for e in data["errors"] if not e.get("resolved")]
    days_left = (date.fromisoformat(plan["examDate"]) - date.fromisoformat(today)).days

    return {
        "today": today,
        "phase": phase,
        "daysLeft": max(0, days_left),
        "daysToStart": max(0, (date.fromisoformat(plan["startDate"]) - date.fromisoformat(today)).days),
        "day": {
            "date": d["date"],
            "weekday": d["weekday"],
            "dayNo": d["dayNo"],
            "rev": d["rev"],
            "revName": REV_NAMES.get(d["rev"], ""),
            "kind": _kind(d),
            "dayType": d["dayType"],
            "subjects": d["subjects"],
            "label": _label(d),
            "gt": d.get("gt"),
            "blocks": [{"subject": ABBR.get(b["subject"], b["subject"]), "topics": b["topics"]} for b in d["blocks"]],
            "blocksDone": len(p.get("blocksDone") or []),
            "status": p.get("status"),
            "hours": p.get("hours"),
            "plannedHours": d["plannedHours"],
            "mcqTarget": d["mcqTarget"],
            "mcqAttempted": p.get("mcqAttempted"),
        },
        "week": week,
        "nextGt": {"no": nxt["no"], "date": nxt["date"], "weekday": nxt["weekday"][:3],
                   "inDays": (date.fromisoformat(nxt["date"]) - date.fromisoformat(today)).days} if nxt else None,
        "scores": gts[-8:],
        "maxScore": settings["questionsPerGt"] * settings["marksCorrect"],
        "daysDone": sum(1 for x in prog.values() if x.get("status") == "Yes"),
        "backlog": sum(1 for x in days if x["date"] < today and (prog.get(x["date"]) or {}).get("status") != "Yes"),
        "revisions": {"done": subjects_done, "total": 76},
        "mcqAccuracy": round(mcq_cor / mcq_att, 3) if mcq_att else None,
        "openErrors": len(open_errors),
        "highOpen": sum(1 for e in open_errors if e.get("priority") == "High"),
    }
