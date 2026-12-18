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

    analytics = _analytics(plan, data, today, d)

    return {
        **analytics,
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


def _analytics(plan, data, today, focus):
    """Series for the analytics widgets: scores, revisions, MCQs, hours and consistency."""
    days = plan["days"]
    prog = data["progress"]
    settings = data["settings"]
    start = date.fromisoformat(plan["startDate"])
    end = date.fromisoformat(plan["endDate"])
    t = date.fromisoformat(today)

    # Weeks run Saturday to Friday from the plan's first day, as in the workbook.
    weeks = []
    ws = start
    while ws <= end:
        we = ws + timedelta(days=6)
        span = [x for x in days if ws.isoformat() <= x["date"] <= we.isoformat()]
        att = sum((prog.get(x["date"]) or {}).get("mcqAttempted") or 0 for x in span)
        cor = sum((prog.get(x["date"]) or {}).get("mcqCorrect") or 0 for x in span)
        weeks.append({
            "label": f"{ws.day} {ws.strftime('%b')}",
            "planned": round(sum(x["plannedHours"] for x in span), 1),
            "hours": round(sum((prog.get(x["date"]) or {}).get("hours") or 0 for x in span), 1),
            "mcqs": att,
            "accuracy": round(cor / att, 3) if att else None,
            "past": ws <= t,
        })
        ws += timedelta(days=7)
    current_week = max(0, min(len(weeks) - 1, (t - start).days // 7)) if t >= start else -1
    shown = weeks[: current_week + 1][-8:] if current_week >= 0 else []

    # Consistency: one character per plan day.
    code = []
    for x in days:
        st = (prog.get(x["date"]) or {}).get("status")
        if st == "Yes":
            code.append("y")
        elif st == "Partial":
            code.append("p")
        elif st == "No":
            code.append("n")
        elif x["date"] < today:
            code.append("m")
        else:
            code.append("f")
    statuses = "".join(code)
    best = run = 0
    for c in code[: max(0, min(len(days), (t - start).days + 1))]:
        run = run + 1 if c == "y" else 0
        best = max(best, run)
    current = 0
    idx_today = (t - start).days
    i = min(idx_today, len(days) - 1)
    if 0 <= i < len(days) and code[i] != "y":
        i -= 1  # today not done yet: count the streak up to yesterday
    while i >= 0 and code[i] == "y":
        current += 1
        i -= 1

    # Revisions: counts per cycle and each subject's status in the current one.
    rev_now = focus["rev"] if t >= start else 1
    status_of = {(s["subject"], s["rev"]): s.get("status") or "Not Started" for s in data["subjects"]}
    revs = []
    for r in (1, 2, 3, 4):
        st = [status_of.get((s["name"], r), "Not Started") for s in plan["subjects"]]
        revs.append({"rev": r, "done": st.count("Completed"), "doing": st.count("In Progress")})
    subjects = [
        {"abbr": ABBR.get(s["name"], s["name"]), "status": status_of.get((s["name"], rev_now), "Not Started")}
        for s in plan["subjects"]
    ]

    # Grand tests: every entered score, plus summary numbers.
    scored = []
    for g in plan["gts"]:
        sc = _score(data["gts"].get(g["no"]), settings)
        if sc is not None:
            r = data["gts"][g["no"]]
            att = r["correct"] + (r.get("incorrect") or 0)
            scored.append({"no": g["no"], "score": sc, "accuracy": round(r["correct"] / att, 3) if att else None})
    vals = [s["score"] for s in scored]
    accs = [s["accuracy"] for s in scored if s["accuracy"] is not None]

    tot_att = sum((x.get("mcqAttempted") or 0) for x in prog.values())
    last7 = [x for x in days if (t - timedelta(days=6)).isoformat() <= x["date"] <= today]
    hours7 = sum((prog.get(x["date"]) or {}).get("hours") or 0 for x in last7)

    return {
        "weeks": shown,
        "weekIndex": current_week,
        "statuses": statuses,
        "streak": {"current": current, "best": best},
        "revisionNow": rev_now,
        "revisionsByCycle": revs,
        "subjectsNow": subjects,
        "allScores": scored,
        "scoreStats": {
            "count": len(scored),
            "average": round(sum(vals) / len(vals), 1) if vals else None,
            "best": max(vals) if vals else None,
            "latest": vals[-1] if vals else None,
            "delta": vals[-1] - vals[-2] if len(vals) > 1 else None,
            "avgAccuracy": round(sum(accs) / len(accs), 3) if accs else None,
        },
        "mcqTotal": tot_att,
        "hoursTotal": round(sum((x.get("hours") or 0) for x in prog.values()), 1),
        "hoursPlanned": round(sum(x["plannedHours"] for x in days), 1),
        "hoursLast7": round(hours7, 1),
        "plannedLast7": round(sum(x["plannedHours"] for x in last7), 1),
    }
