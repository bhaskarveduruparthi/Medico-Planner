"""NEET PG 2027 Revision Planner – Flask API + static host for the Angular PWA.

Environment variables
  DATABASE_URL   SQLAlchemy URL. Default: sqlite:///<DATA_DIR>/planner.db
  DATA_DIR       Where the SQLite file lives (default: ./instance)
  APP_PASSCODE   Optional. When set, every /api call needs header X-Passcode with this value.
  STATIC_DIR     Built Angular app (default: ../dist/neetpg-planner/browser)
"""
import hmac
import io
import json
import os
import re
from datetime import date
from pathlib import Path

from flask import Flask, abort, jsonify, request, send_file, send_from_directory

from excel_export import build_workbook
from widget_summary import build_summary
from models import DEFAULT_SETTINGS, DayProgress, ErrorEntry, GtResult, Setting, SubjectStatus, UserDoc, db

BASE = Path(__file__).resolve().parent
def _read_data(name: str) -> bytes:
    """Read data/<name>, or join data/<name>.part* when the file was uploaded in pieces."""
    whole = BASE / "data" / name
    if whole.exists():
        return whole.read_bytes()
    parts = sorted((BASE / "data").glob(name + ".part*"))
    if not parts:
        raise FileNotFoundError(whole)
    return b"".join(p.read_bytes() for p in parts)


PLAN = json.loads(_read_data("plan.json").decode("utf-8"))
PLAN_DATES = {d["date"] for d in PLAN["days"]}
GT_NOS = {g["no"] for g in PLAN["gts"]}
SUBJECTS = [s["name"] for s in PLAN["subjects"]]

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
DAY_STATUS = {None, "Yes", "Partial", "No"}
SUBJECT_STATUS = {"Not Started", "In Progress", "Completed"}
ROUTINE_DAYS = ("study", "test", "buffer")
TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


def clean_routine(value):
    """Validate her routine: {study|test|buffer: [{id, start, end, label, activity, tag}]}. None resets it."""
    if value is None:
        return None
    if not isinstance(value, dict):
        abort(400, "routine must be an object")
    out = {}
    for day in ROUTINE_DAYS:
        slots = value.get(day)
        if slots is None:
            continue
        if not isinstance(slots, list) or len(slots) > 30:
            abort(400, f"{day}: up to 30 slots")
        clean = []
        for s in slots:
            if not isinstance(s, dict):
                abort(400, "slot must be an object")
            start, end = s.get("start") or None, s.get("end") or None
            for v in (start, end):
                if v is not None and (not isinstance(v, str) or not TIME_RE.match(v)):
                    abort(400, "times must be HH:MM")
            tag = s.get("tag") or None
            if tag not in (None, "s1", "s2"):
                abort(400, "bad tag")
            clean.append({
                "id": str(s.get("id") or "")[:40],
                "start": start,
                "end": end,
                "label": (str(s["label"])[:40] if s.get("label") else None),
                "activity": str(s.get("activity") or "")[:200],
                "tag": tag,
            })
        out[day] = clean
    return out


def create_app():
    app = Flask(__name__, static_folder=None)
    db_url = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL")
    if not db_url:
        # Marketplace connections can add a prefix (e.g. STORAGE_DATABASE_URL).
        for key in sorted(os.environ):
            if key.endswith(("_DATABASE_URL", "_POSTGRES_URL")) and os.environ[key].startswith(("postgres://", "postgresql://")):
                db_url = os.environ[key]
                break
    # On Vercel the filesystem is temporary: without a real database her entries would vanish,
    # so the API refuses to save anything until a Postgres database is connected.
    db_missing = bool(os.environ.get("VERCEL")) and not db_url
    if not db_url:
        data_dir = Path(os.environ.get("DATA_DIR", "/tmp" if db_missing else BASE / "instance"))
        data_dir.mkdir(parents=True, exist_ok=True)
        db_url = f"sqlite:///{data_dir / 'planner.db'}"
    # Use the psycopg 3 driver explicitly (postgres:// and postgresql:// both come from providers).
    for prefix in ("postgres://", "postgresql://"):
        if db_url.startswith(prefix):
            db_url = "postgresql+psycopg://" + db_url[len(prefix):]
    app.config["SQLALCHEMY_DATABASE_URI"] = db_url
    engine_opts = {"pool_pre_ping": True}
    if db_url.startswith("postgresql"):
        engine_opts.update(pool_size=2, max_overflow=3, pool_recycle=280)
    app.config["SQLALCHEMY_ENGINE_OPTIONS"] = engine_opts
    app.config["JSON_SORT_KEYS"] = False
    db.init_app(app)
    with app.app_context():
        db.create_all()

    static_dir = Path(os.environ.get("STATIC_DIR", BASE.parent / "dist" / "neetpg-planner" / "browser"))
    passcode = os.environ.get("APP_PASSCODE", "")

    # ---------- helpers ----------
    def body():
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            abort(400, "JSON object expected")
        return data

    def opt_int(v, lo=0, hi=100000):
        if v in (None, ""):
            return None
        try:
            v = int(v)
        except (TypeError, ValueError):
            abort(400, "number expected")
        if v < lo or v > hi:
            abort(400, "number out of range")
        return v

    def opt_float(v, lo=0, hi=24):
        if v in (None, ""):
            return None
        try:
            v = float(v)
        except (TypeError, ValueError):
            abort(400, "number expected")
        if v < lo or v > hi:
            abort(400, "number out of range")
        return round(v, 2)

    def opt_date(v):
        if v in (None, ""):
            return None
        if not isinstance(v, str) or not DATE_RE.match(v):
            abort(400, "date must be YYYY-MM-DD")
        try:
            date.fromisoformat(v)
        except ValueError:
            abort(400, "invalid date")
        return v

    def opt_text(v, n=4000):
        if v in (None, ""):
            return None
        return str(v)[:n]

    def settings_dict():
        out = dict(DEFAULT_SETTINGS)
        for s in Setting.query.all():
            out[s.key] = s.value
        return {k: float(v) if "." in str(v) else int(v) for k, v in out.items()}

    def user_data():
        return {
            "progress": {p.date: p.to_dict() for p in DayProgress.query.all()},
            "gts": {g.no: g.to_dict() for g in GtResult.query.all()},
            "subjects": [s.to_dict() for s in SubjectStatus.query.all()],
            "errors": [e.to_dict() for e in ErrorEntry.query.order_by(ErrorEntry.created_at.desc()).all()],
            "settings": settings_dict(),
            "routine": (db.session.get(UserDoc, "routine").value if db.session.get(UserDoc, "routine") else None),
        }

    # ---------- auth ----------
    @app.before_request
    def check_passcode():
        if not request.path.startswith("/api/") or request.path in ("/api/health", "/api/auth"):
            return None
        if db_missing and request.path != "/api/plan":
            return jsonify(error="The planner database isn’t connected yet. Connect a Postgres database to the Vercel project and redeploy."), 503
        if passcode and not hmac.compare_digest(request.headers.get("X-Passcode", ""), passcode):
            return jsonify(error="passcode required"), 401
        return None

    @app.errorhandler(400)
    def bad_request(e):
        return jsonify(error=getattr(e, "description", "bad request")), 400

    @app.errorhandler(404)
    def not_found(e):
        if request.path.startswith("/api/"):
            return jsonify(error="not found"), 404
        return spa_index()

    @app.get("/api/health")
    def health():
        return jsonify(ok=True, passcodeRequired=bool(passcode), database=not db_missing)

    @app.post("/api/auth")
    def auth():
        given = str(body().get("passcode", ""))
        ok = (not passcode) or hmac.compare_digest(given, passcode)
        return (jsonify(ok=True), 200) if ok else (jsonify(ok=False, error="wrong passcode"), 401)

    # ---------- read ----------
    @app.get("/api/plan")
    def plan():
        resp = jsonify(PLAN)
        resp.headers["Cache-Control"] = "public, max-age=3600"
        return resp

    @app.get("/api/data")
    def data():
        return jsonify(user_data())

    @app.get("/api/widget")
    def widget():
        """Small summary for Home Screen widgets. ?date=YYYY-MM-DD is the device's local date."""
        day = request.args.get("date")
        day = opt_date(day) if day else None
        resp = jsonify(build_summary(PLAN, user_data(), day))
        resp.headers["Cache-Control"] = "no-store"
        return resp

    # ---------- write (all idempotent PUT/DELETE so the offline queue can replay safely) ----------
    @app.put("/api/progress/<day>")
    def put_progress(day):
        if day not in PLAN_DATES:
            abort(404)
        b = body()
        p = db.session.get(DayProgress, day) or DayProgress(date=day)
        if "topicsCompleted" in b: p.topics_completed = opt_text(b["topicsCompleted"])
        if "mcqAttempted" in b: p.mcq_attempted = opt_int(b["mcqAttempted"])
        if "mcqCorrect" in b: p.mcq_correct = opt_int(b["mcqCorrect"])
        if "pyqDone" in b: p.pyq_done = opt_int(b["pyqDone"])
        if "imageDone" in b: p.image_done = opt_int(b["imageDone"])
        if "hours" in b: p.hours = opt_float(b["hours"])
        if "remarks" in b: p.remarks = opt_text(b["remarks"])
        if "status" in b:
            st = b["status"] or None
            if st not in DAY_STATUS:
                abort(400, "status must be Yes, Partial or No")
            p.status = st
        if "blocksDone" in b:
            bd = b["blocksDone"] or []
            if not isinstance(bd, list) or not all(isinstance(i, int) and 0 <= i < 20 for i in bd):
                abort(400, "blocksDone must be a list of block indexes")
            p.blocks_done = sorted(set(bd))
        if p.mcq_correct is not None and p.mcq_attempted is not None and p.mcq_correct > p.mcq_attempted:
            abort(400, "correct MCQs cannot exceed attempted")
        db.session.add(p)
        db.session.commit()
        return jsonify(p.to_dict())

    @app.put("/api/gts/<no>")
    def put_gt(no):
        if no not in GT_NOS:
            abort(404)
        b = body()
        g = db.session.get(GtResult, no) or GtResult(no=no)
        for key, col in GtResult.FIELDS.items():
            if key not in b:
                continue
            v = b[key]
            if key == "analysisDone":
                setattr(g, col, bool(v))
            elif key in ("rank", "weakSubjects", "actionPoints"):
                setattr(g, col, opt_text(v, 2000))
            else:
                setattr(g, col, opt_int(v, 0, 1000))
        q = settings_dict()["questionsPerGt"]
        if (g.correct or 0) + (g.incorrect or 0) > q:
            abort(400, f"correct + incorrect cannot exceed {q}")
        db.session.add(g)
        db.session.commit()
        return jsonify(g.to_dict())

    @app.put("/api/subject-status")
    def put_subject_status():
        b = body()
        subject, rev = b.get("subject"), b.get("rev")
        if subject not in SUBJECTS or rev not in (1, 2, 3, 4):
            abort(400, "unknown subject or revision")
        status = b.get("status") or "Not Started"
        if status not in SUBJECT_STATUS:
            abort(400, "bad status")
        s = db.session.get(SubjectStatus, (subject, rev)) or SubjectStatus(subject=subject, rev=rev)
        s.status = status
        s.completed_on = opt_date(b.get("completedOn")) if status == "Completed" else None
        db.session.add(s)
        db.session.commit()
        return jsonify(s.to_dict())

    @app.put("/api/errors/<eid>")
    def put_error(eid):
        if not re.match(r"^[A-Za-z0-9-]{8,40}$", eid):
            abort(400, "bad id")
        b = body()
        e = db.session.get(ErrorEntry, eid) or ErrorEntry(id=eid)
        for key, col in ErrorEntry.FIELDS.items():
            if key not in b:
                continue
            v = b[key]
            if key == "resolved":
                setattr(e, col, bool(v))
            elif key in ("dateIdentified", "revisitedOn"):
                setattr(e, col, opt_date(v))
            else:
                setattr(e, col, opt_text(v))
        db.session.add(e)
        db.session.commit()
        return jsonify(e.to_dict())

    @app.delete("/api/errors/<eid>")
    def delete_error(eid):
        e = db.session.get(ErrorEntry, eid)
        if e:
            db.session.delete(e)
            db.session.commit()
        return jsonify(ok=True)

    @app.put("/api/routine")
    def put_routine():
        b = body()
        routine = clean_routine(b.get("routine"))
        doc = db.session.get(UserDoc, "routine")
        if routine is None:
            if doc:
                db.session.delete(doc)
        else:
            doc = doc or UserDoc(key="routine")
            doc.value = routine
            db.session.add(doc)
        db.session.commit()
        return jsonify(routine=routine)

    @app.put("/api/settings")
    def put_settings():
        b = body()
        limits = {"marksCorrect": (0, 10), "marksNegative": (0, 10), "questionsPerGt": (1, 1000)}
        for k, (lo, hi) in limits.items():
            if k in b:
                try:
                    v = float(b[k])
                except (TypeError, ValueError):
                    abort(400, f"{k} must be a number")
                if not lo <= v <= hi:
                    abort(400, f"{k} out of range")
                s = db.session.get(Setting, k) or Setting(key=k)
                s.value = str(int(v)) if v == int(v) else str(v)
                db.session.add(s)
        db.session.commit()
        return jsonify(settings_dict())

    # ---------- backup / export ----------
    @app.get("/api/backup")
    def backup():
        resp = jsonify({"version": 1, **user_data()})
        resp.headers["Content-Disposition"] = f"attachment; filename=neetpg-backup-{date.today().isoformat()}.json"
        return resp

    @app.post("/api/restore")
    def restore():
        b = body()
        if b.get("version") != 1:
            abort(400, "not a planner backup")
        DayProgress.query.delete()
        GtResult.query.delete()
        SubjectStatus.query.delete()
        ErrorEntry.query.delete()
        for d, p in (b.get("progress") or {}).items():
            if d in PLAN_DATES:
                db.session.add(DayProgress(date=d, **{c: p.get(k) for k, c in DayProgress.FIELDS.items()}))
        for no, g in (b.get("gts") or {}).items():
            if no in GT_NOS:
                db.session.add(GtResult(no=no, **{c: g.get(k) for k, c in GtResult.FIELDS.items()}))
        for s in b.get("subjects") or []:
            if s.get("subject") in SUBJECTS and s.get("rev") in (1, 2, 3, 4):
                db.session.add(SubjectStatus(subject=s["subject"], rev=s["rev"], status=s.get("status"), completed_on=s.get("completedOn")))
        if "routine" in b:
            doc = db.session.get(UserDoc, "routine")
            if doc:
                db.session.delete(doc)
            routine = clean_routine(b.get("routine"))
            if routine is not None:
                db.session.add(UserDoc(key="routine", value=routine))
        for e in b.get("errors") or []:
            if e.get("id"):
                db.session.add(ErrorEntry(id=str(e["id"])[:40], **{c: e.get(k) for k, c in ErrorEntry.FIELDS.items()}))
        db.session.commit()
        return jsonify(user_data())

    @app.get("/api/export.xlsx")
    def export_xlsx():
        buf = build_workbook(io.BytesIO(_read_data("planner_template.xlsx")), PLAN, user_data())
        return send_file(
            buf,
            mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            as_attachment=True,
            download_name=f"NEET_PG_2027_Planner_{date.today().isoformat()}.xlsx",
        )

    # ---------- Angular PWA ----------
    def spa_index():
        index = static_dir / "index.html"
        if not index.exists():
            return "Frontend not built yet. Run `npm run build` first.", 503
        resp = send_from_directory(static_dir, "index.html")
        resp.headers["Cache-Control"] = "no-cache"
        return resp

    @app.get("/")
    @app.get("/<path:path>")
    def static_files(path=""):
        if path.startswith("api/"):
            abort(404)
        target = (static_dir / path).resolve()
        if path and target.is_file() and static_dir.resolve() in target.parents:
            resp = send_from_directory(static_dir, path)
            if path in ("ngsw.json", "ngsw-worker.js", "manifest.webmanifest", "index.html"):
                resp.headers["Cache-Control"] = "no-cache"
            elif re.search(r"-[A-Z0-9]{8}\.(js|css)$", path):
                resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
            return resp
        return spa_index()

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=bool(os.environ.get("FLASK_DEBUG")))
