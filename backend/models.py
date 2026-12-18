from datetime import datetime, timezone

from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


def now():
    return datetime.now(timezone.utc)


class DayProgress(db.Model):
    """What she actually did on one plan day (Daily Progress Tracker row)."""

    __tablename__ = "day_progress"
    date = db.Column(db.String(10), primary_key=True)  # YYYY-MM-DD
    topics_completed = db.Column(db.Text)
    mcq_attempted = db.Column(db.Integer)
    mcq_correct = db.Column(db.Integer)
    pyq_done = db.Column(db.Integer)
    image_done = db.Column(db.Integer)
    hours = db.Column(db.Float)
    status = db.Column(db.String(10))  # Yes / Partial / No
    remarks = db.Column(db.Text)
    blocks_done = db.Column(db.JSON, default=list)
    updated_at = db.Column(db.DateTime(timezone=True), default=now, onupdate=now)

    FIELDS = {
        "topicsCompleted": "topics_completed",
        "mcqAttempted": "mcq_attempted",
        "mcqCorrect": "mcq_correct",
        "pyqDone": "pyq_done",
        "imageDone": "image_done",
        "hours": "hours",
        "status": "status",
        "remarks": "remarks",
        "blocksDone": "blocks_done",
    }

    def to_dict(self):
        out = {k: getattr(self, v) for k, v in self.FIELDS.items()}
        out["date"] = self.date
        out["blocksDone"] = self.blocks_done or []
        out["updatedAt"] = self.updated_at.isoformat() if self.updated_at else None
        return out


class GtResult(db.Model):
    """One Grand Test result (Grand Test Tracker row)."""

    __tablename__ = "gt_result"
    no = db.Column(db.String(10), primary_key=True)  # GT-01
    correct = db.Column(db.Integer)
    incorrect = db.Column(db.Integer)
    rank = db.Column(db.String(60))
    conceptual = db.Column(db.Integer)
    knowledge_gap = db.Column(db.Integer)
    silly = db.Column(db.Integer)
    incorrect_guess = db.Column(db.Integer)
    misinterpretation = db.Column(db.Integer)
    time_mgmt = db.Column(db.Integer)
    weak_subjects = db.Column(db.Text)
    analysis_done = db.Column(db.Boolean, default=False)
    action_points = db.Column(db.Text)
    updated_at = db.Column(db.DateTime(timezone=True), default=now, onupdate=now)

    FIELDS = {
        "correct": "correct",
        "incorrect": "incorrect",
        "rank": "rank",
        "conceptual": "conceptual",
        "knowledgeGap": "knowledge_gap",
        "silly": "silly",
        "incorrectGuess": "incorrect_guess",
        "misinterpretation": "misinterpretation",
        "timeMgmt": "time_mgmt",
        "weakSubjects": "weak_subjects",
        "analysisDone": "analysis_done",
        "actionPoints": "action_points",
    }

    def to_dict(self):
        out = {k: getattr(self, v) for k, v in self.FIELDS.items()}
        out["no"] = self.no
        out["analysisDone"] = bool(self.analysis_done)
        out["updatedAt"] = self.updated_at.isoformat() if self.updated_at else None
        return out


class SubjectStatus(db.Model):
    """Status of one subject in one revision (Subject Revision Tracker cell pair)."""

    __tablename__ = "subject_status"
    subject = db.Column(db.String(80), primary_key=True)
    rev = db.Column(db.Integer, primary_key=True)  # 1..4
    status = db.Column(db.String(20), default="Not Started")
    completed_on = db.Column(db.String(10))
    updated_at = db.Column(db.DateTime(timezone=True), default=now, onupdate=now)

    def to_dict(self):
        return {
            "subject": self.subject,
            "rev": self.rev,
            "status": self.status or "Not Started",
            "completedOn": self.completed_on,
        }


class ErrorEntry(db.Model):
    """One line of the Error Notebook. The id is a client-made UUID so offline adds stay idempotent."""

    __tablename__ = "error_entry"
    id = db.Column(db.String(40), primary_key=True)
    date_identified = db.Column(db.String(10))
    source = db.Column(db.String(40))
    subject = db.Column(db.String(80))
    topic = db.Column(db.String(200))
    category = db.Column(db.String(60))
    question_ref = db.Column(db.String(120))
    correct_concept = db.Column(db.Text)
    reason = db.Column(db.Text)
    priority = db.Column(db.String(10))
    revisited_on = db.Column(db.String(10))
    resolved = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime(timezone=True), default=now)
    updated_at = db.Column(db.DateTime(timezone=True), default=now, onupdate=now)

    FIELDS = {
        "dateIdentified": "date_identified",
        "source": "source",
        "subject": "subject",
        "topic": "topic",
        "category": "category",
        "questionRef": "question_ref",
        "correctConcept": "correct_concept",
        "reason": "reason",
        "priority": "priority",
        "revisitedOn": "revisited_on",
        "resolved": "resolved",
    }

    def to_dict(self):
        out = {k: getattr(self, v) for k, v in self.FIELDS.items()}
        out["id"] = self.id
        out["resolved"] = bool(self.resolved)
        out["createdAt"] = self.created_at.isoformat() if self.created_at else None
        return out


class UserDoc(db.Model):
    """Small JSON documents keyed by name (her edited routine)."""

    __tablename__ = "user_doc"
    key = db.Column(db.String(40), primary_key=True)
    value = db.Column(db.JSON)
    updated_at = db.Column(db.DateTime(timezone=True), default=now, onupdate=now)


class Setting(db.Model):
    __tablename__ = "setting"
    key = db.Column(db.String(40), primary_key=True)
    value = db.Column(db.String(200))


DEFAULT_SETTINGS = {"marksCorrect": "4", "marksNegative": "1", "questionsPerGt": "200"}
