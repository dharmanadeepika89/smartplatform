"""
Database persistence layer for Opportunity Hub — Multilingual AI-Powered Edition.

Uses SQLite (`backend/data/opportunity_hub.db`) out of the box with safe schema
migrations so existing local databases upgrade automatically. Supports Firebase
Firestore via environment variables when configured.
"""
import json
import secrets
import sqlite3
import uuid
from datetime import datetime, timedelta
from config import Config
from seed_data import DEMO_ADMIN_PROFILE, DEMO_STUDENT_PROFILE, get_seed_opportunities
from translation_service import DEFAULT_LANGUAGES, compute_timeline_status
from verification_service import audit_opportunity
from werkzeug.security import generate_password_hash

_firestore_db = None
_firebase_init_error = None

if Config.firebase_configured():
    try:
        import firebase_admin
        from firebase_admin import credentials, firestore

        if not firebase_admin._apps:
            if Config.FIREBASE_CREDENTIALS_JSON:
                cred = credentials.Certificate(json.loads(Config.FIREBASE_CREDENTIALS_JSON))
            else:
                cred = credentials.Certificate(Config.FIREBASE_CREDENTIALS_PATH)
            firebase_admin.initialize_app(cred)
        _firestore_db = firestore.client()
    except Exception as exc:
        _firebase_init_error = str(exc)


def get_backend_mode() -> dict:
    return {
        "database": "firebase_firestore" if _firestore_db else "local_sqlite",
        "firebase_configured": Config.firebase_configured(),
        "firebase_connected": _firestore_db is not None,
        "firebase_error": _firebase_init_error,
        "auth_mode": "firebase_or_local_jwt" if _firestore_db else "local_signed_token",
    }


def _conn():
    conn = sqlite3.connect(Config.SQLITE_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def _ensure_column(conn: sqlite3.Connection, table: str, column: str, ddl: str):
    existing = {row[1] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}
    if column not in existing:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}")


def init_db():
    conn = _conn()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                name TEXT NOT NULL,
                role TEXT DEFAULT 'student',
                email_verified INTEGER DEFAULT 0,
                is_active INTEGER DEFAULT 1,
                preferred_language TEXT DEFAULT 'en',
                college TEXT DEFAULT '',
                degree TEXT DEFAULT '',
                branch TEXT DEFAULT '',
                academic_year INTEGER DEFAULT 1,
                graduation_year INTEGER DEFAULT 2027,
                cgpa REAL,
                location TEXT DEFAULT '',
                skills_json TEXT DEFAULT '[]',
                interests_json TEXT DEFAULT '[]',
                preferred_categories_json TEXT DEFAULT '["Internship","Hackathon"]',
                career_goal TEXT DEFAULT '',
                bio TEXT DEFAULT '',
                reminder_days_before INTEGER DEFAULT 7,
                email_reminders_enabled INTEGER DEFAULT 1,
                completed_learning_skills_json TEXT DEFAULT '[]',
                is_demo INTEGER DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS opportunities (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                organization TEXT NOT NULL,
                category TEXT NOT NULL,
                mode TEXT DEFAULT 'Online',
                location TEXT DEFAULT '',
                stipend_or_reward TEXT DEFAULT '',
                paid INTEGER DEFAULT 1,
                duration TEXT DEFAULT '',
                start_date TEXT DEFAULT '',
                end_date TEXT DEFAULT '',
                deadline TEXT NOT NULL,
                source_platform TEXT DEFAULT 'Other Trusted Platform',
                source_name TEXT DEFAULT '',
                source_url TEXT DEFAULT '',
                application_url TEXT DEFAULT '',
                last_updated TEXT DEFAULT '',
                is_sample INTEGER DEFAULT 0,
                is_verified_source INTEGER DEFAULT 0,
                is_archived INTEGER DEFAULT 0,
                language TEXT DEFAULT 'en',
                description TEXT DEFAULT '',
                responsibilities_json TEXT DEFAULT '[]',
                required_skills_json TEXT DEFAULT '[]',
                preferred_skills_json TEXT DEFAULT '[]',
                tags_json TEXT DEFAULT '[]',
                eligibility_criteria_json TEXT DEFAULT '{}',
                verification_json TEXT DEFAULT '{}',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS saved_opportunities (
                user_id TEXT NOT NULL,
                opportunity_id TEXT NOT NULL,
                note TEXT DEFAULT '',
                saved_at TEXT NOT NULL,
                PRIMARY KEY (user_id, opportunity_id),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS applications (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                opportunity_id TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'Applied',
                notes TEXT DEFAULT '',
                timeline_json TEXT DEFAULT '[]',
                applied_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                UNIQUE (user_id, opportunity_id),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS notifications (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                dedupe_key TEXT,
                type TEXT NOT NULL DEFAULT 'deadline',
                priority TEXT NOT NULL DEFAULT 'medium',
                title TEXT NOT NULL,
                message TEXT NOT NULL,
                opportunity_id TEXT,
                due_date TEXT,
                is_read INTEGER DEFAULT 0,
                created_at TEXT NOT NULL,
                UNIQUE (user_id, dedupe_key),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS reports (
                id TEXT PRIMARY KEY,
                opportunity_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                reason TEXT NOT NULL,
                details TEXT DEFAULT '',
                status TEXT DEFAULT 'pending',
                admin_note TEXT DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS languages (
                code TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                native_name TEXT NOT NULL,
                enabled INTEGER DEFAULT 1,
                is_default INTEGER DEFAULT 0,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS password_resets (
                token TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                used INTEGER DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS email_verifications (
                token TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                used INTEGER DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS resumes (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                scope TEXT NOT NULL DEFAULT 'profile',
                opportunity_id TEXT,
                file_name TEXT NOT NULL,
                file_type TEXT NOT NULL,
                extension TEXT NOT NULL,
                file_size INTEGER NOT NULL,
                storage_provider TEXT NOT NULL DEFAULT 'private_local_disk',
                storage_ref TEXT NOT NULL,
                object_name TEXT NOT NULL,
                is_current_profile INTEGER DEFAULT 0,
                uploaded_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );
            """
        )

        # Safe column migrations for pre-existing local SQLite databases
        _ensure_column(conn, "users", "role", "TEXT DEFAULT 'student'")
        _ensure_column(conn, "users", "email_verified", "INTEGER DEFAULT 0")
        _ensure_column(conn, "users", "is_active", "INTEGER DEFAULT 1")
        _ensure_column(conn, "users", "preferred_language", "TEXT DEFAULT 'en'")

        _ensure_column(conn, "opportunities", "paid", "INTEGER DEFAULT 1")
        _ensure_column(conn, "opportunities", "start_date", "TEXT DEFAULT ''")
        _ensure_column(conn, "opportunities", "end_date", "TEXT DEFAULT ''")
        _ensure_column(conn, "opportunities", "source_platform", "TEXT DEFAULT 'Other Trusted Platform'")
        _ensure_column(conn, "opportunities", "is_verified_source", "INTEGER DEFAULT 0")
        _ensure_column(conn, "opportunities", "is_archived", "INTEGER DEFAULT 0")
        _ensure_column(conn, "opportunities", "language", "TEXT DEFAULT 'en'")

        _ensure_column(conn, "applications", "resume_id", "TEXT")

        conn.commit()
    finally:
        conn.close()

    _seed_initial_data()


def _serialize_user(row: sqlite3.Row) -> dict:
    keys = row.keys()
    return {
        "id": row["id"],
        "email": row["email"],
        "name": row["name"],
        "role": row["role"] if "role" in keys and row["role"] else "student",
        "email_verified": bool(row["email_verified"]) if "email_verified" in keys else False,
        "is_active": bool(row["is_active"]) if "is_active" in keys and row["is_active"] is not None else True,
        "preferred_language": (row["preferred_language"] if "preferred_language" in keys and row["preferred_language"] else "en"),
        "college": row["college"] or "",
        "degree": row["degree"] or "",
        "branch": row["branch"] or "",
        "academic_year": row["academic_year"],
        "graduation_year": row["graduation_year"],
        "cgpa": row["cgpa"],
        "location": row["location"] or "",
        "skills": json.loads(row["skills_json"] or "[]"),
        "interests": json.loads(row["interests_json"] or "[]"),
        "preferred_categories": json.loads(row["preferred_categories_json"] or "[]"),
        "career_goal": row["career_goal"] or "",
        "bio": row["bio"] or "",
        "reminder_days_before": row["reminder_days_before"] if row["reminder_days_before"] is not None else 7,
        "email_reminders_enabled": bool(row["email_reminders_enabled"]),
        "completed_learning_skills": json.loads(row["completed_learning_skills_json"] or "[]"),
        "is_demo": bool(row["is_demo"]),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def _serialize_opportunity(row: sqlite3.Row) -> dict:
    keys = row.keys()
    verification = json.loads(row["verification_json"] or "{}")
    start_date = row["start_date"] if "start_date" in keys and row["start_date"] else ""
    end_date = row["end_date"] if "end_date" in keys and row["end_date"] else ""
    deadline = row["deadline"]
    timeline = compute_timeline_status(start_date, end_date, deadline)
    is_verified_source = bool(row["is_verified_source"]) if "is_verified_source" in keys else False
    v_status = verification.get("verification_status", "sample_listing")
    v_label = verification.get("verification_label", "Sample Listing (Not Externally Verified)")
    if is_verified_source:
        v_status = "verified_source"
        v_label = "Verified by Admin"
    elif timeline["is_expired"]:
        v_status = "expired"
        v_label = "Expired"

    return {
        "id": row["id"],
        "title": row["title"],
        "organization": row["organization"],
        "category": row["category"],
        "mode": row["mode"] or "Online",
        "location": row["location"] or "",
        "stipend_or_reward": row["stipend_or_reward"] or "",
        "paid": bool(row["paid"]) if "paid" in keys and row["paid"] is not None else True,
        "duration": row["duration"] or "",
        "start_date": start_date,
        "end_date": end_date,
        "deadline": deadline,
        "source_platform": row["source_platform"] if "source_platform" in keys and row["source_platform"] else "Other Trusted Platform",
        "source_name": row["source_name"] or "",
        "source_url": row["source_url"] or "",
        "application_url": row["application_url"] or "",
        "last_updated": row["last_updated"] or "",
        "is_sample": bool(row["is_sample"]),
        "is_verified_source": is_verified_source,
        "is_archived": bool(row["is_archived"]) if "is_archived" in keys else False,
        "language": row["language"] if "language" in keys and row["language"] else "en",
        "description": row["description"] or "",
        "responsibilities": json.loads(row["responsibilities_json"] or "[]"),
        "required_skills": json.loads(row["required_skills_json"] or "[]"),
        "preferred_skills": json.loads(row["preferred_skills_json"] or "[]"),
        "tags": json.loads(row["tags_json"] or "[]"),
        "eligibility_criteria": json.loads(row["eligibility_criteria_json"] or "{}"),
        "verification": verification,
        "verification_status": v_status,
        "verification_label": v_label,
        "fingerprint": verification.get("fingerprint", ""),
        "timeline_status": timeline["timeline_status"],
        "is_ongoing": timeline["is_ongoing"],
        "is_upcoming": timeline["is_upcoming"],
        "is_closing_soon": timeline["is_closing_soon"],
        "is_expired": timeline["is_expired"],
        "days_left": timeline["days_left"],
        "created_at": row["created_at"],
    }


def _seed_initial_data():
    now_iso = datetime.utcnow().isoformat() + "Z"
    conn = _conn()
    try:
        # 1. Seed supported languages
        for lang in DEFAULT_LANGUAGES:
            conn.execute(
                """
                INSERT OR IGNORE INTO languages (code, name, native_name, enabled, is_default, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (lang["code"], lang["name"], lang["native_name"], 1 if lang["enabled"] else 0, 1 if lang["is_default"] else 0, now_iso),
            )

        # 2. Seed / sync opportunities metadata (preserve user-added rows, enrich old seeded rows with dates & platforms)
        raw_opps = get_seed_opportunities()
        existing_count = conn.execute("SELECT COUNT(*) FROM opportunities").fetchone()[0]
        if existing_count == 0:
            audited_so_far = []
            for opp in raw_opps:
                audit = audit_opportunity(opp, existing_opportunities=audited_so_far)
                audited_so_far.append({**opp, "fingerprint": audit["fingerprint"]})
                conn.execute(
                    """
                    INSERT INTO opportunities (
                        id, title, organization, category, mode, location, stipend_or_reward, paid,
                        duration, start_date, end_date, deadline, source_platform, source_name,
                        source_url, application_url, last_updated, is_sample, is_verified_source,
                        is_archived, language, description, responsibilities_json, required_skills_json,
                        preferred_skills_json, tags_json, eligibility_criteria_json,
                        verification_json, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        opp["id"], opp["title"], opp["organization"], opp["category"], opp["mode"],
                        opp["location"], opp["stipend_or_reward"], 1 if opp.get("paid", True) else 0,
                        opp["duration"], opp.get("start_date", ""), opp.get("end_date", ""), opp["deadline"],
                        opp.get("source_platform", "Other Trusted Platform"), opp["source_name"],
                        opp["source_url"], opp["application_url"], opp["last_updated"],
                        1 if opp.get("is_sample") else 0, 0,
                        1 if opp["id"] == "opp-117" else 0,
                        opp.get("language", "en"), opp["description"],
                        json.dumps(opp.get("responsibilities") or []),
                        json.dumps(opp.get("required_skills") or []),
                        json.dumps(opp.get("preferred_skills") or []),
                        json.dumps(opp.get("tags") or []),
                        json.dumps(opp.get("eligibility_criteria") or {}),
                        json.dumps(audit), now_iso,
                    ),
                )
        else:
            # Backfill new date/source/paid columns for existing seeded rows
            for opp in raw_opps:
                row = conn.execute("SELECT start_date, source_platform FROM opportunities WHERE id = ?", (opp["id"],)).fetchone()
                if row and not row["start_date"]:
                    conn.execute(
                        """
                        UPDATE opportunities
                        SET start_date = ?, end_date = ?, deadline = ?, paid = ?, mode = ?,
                            source_platform = ?, source_name = ?, source_url = ?, application_url = ?,
                            last_updated = ?
                        WHERE id = ?
                        """,
                        (
                            opp.get("start_date", ""), opp.get("end_date", ""), opp["deadline"],
                            1 if opp.get("paid", True) else 0, opp["mode"],
                            opp.get("source_platform", "Other Trusted Platform"), opp["source_name"],
                            opp["source_url"], opp["application_url"], opp["last_updated"], opp["id"],
                        ),
                    )

        # 3. Seed demo student account
        demo_exists = conn.execute(
            "SELECT id FROM users WHERE email = ?", (DEMO_STUDENT_PROFILE["email"],)
        ).fetchone()
        if not demo_exists:
            demo_id = "user-demo-student"
            conn.execute(
                """
                INSERT INTO users (
                    id, email, password_hash, name, role, email_verified, is_active, preferred_language,
                    college, degree, branch, academic_year, graduation_year, cgpa, location,
                    skills_json, interests_json, preferred_categories_json, career_goal, bio,
                    reminder_days_before, email_reminders_enabled, completed_learning_skills_json,
                    is_demo, created_at, updated_at
                ) VALUES (?, ?, ?, ?, 'student', 1, 1, 'en', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, '[]', 1, ?, ?)
                """,
                (
                    demo_id, DEMO_STUDENT_PROFILE["email"],
                    generate_password_hash("Demo@1234", method="pbkdf2:sha256"),
                    DEMO_STUDENT_PROFILE["name"], DEMO_STUDENT_PROFILE["college"],
                    DEMO_STUDENT_PROFILE["degree"], DEMO_STUDENT_PROFILE["branch"],
                    DEMO_STUDENT_PROFILE["academic_year"], DEMO_STUDENT_PROFILE["graduation_year"],
                    DEMO_STUDENT_PROFILE["cgpa"], DEMO_STUDENT_PROFILE["location"],
                    json.dumps(DEMO_STUDENT_PROFILE["skills"]), json.dumps(DEMO_STUDENT_PROFILE["interests"]),
                    json.dumps(DEMO_STUDENT_PROFILE["preferred_categories"]),
                    DEMO_STUDENT_PROFILE["career_goal"], DEMO_STUDENT_PROFILE["bio"],
                    DEMO_STUDENT_PROFILE["reminder_days_before"], now_iso, now_iso,
                ),
            )
            conn.execute("INSERT OR IGNORE INTO saved_opportunities (user_id, opportunity_id, note, saved_at) VALUES (?, ?, ?, ?)", (demo_id, "opp-101", "Strong full-stack fit — prepare GitHub links.", now_iso))
            conn.execute("INSERT OR IGNORE INTO saved_opportunities (user_id, opportunity_id, note, saved_at) VALUES (?, ?, ?, ?)", (demo_id, "opp-104", "Draft scholarship SOP early.", now_iso))
            conn.execute(
                "INSERT OR IGNORE INTO applications (id, user_id, opportunity_id, status, notes, timeline_json, applied_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                ("app-demo-1", demo_id, "opp-103", "Under Review", "Demo hackathon abstract submitted.", json.dumps([{"status": "Applied", "timestamp": now_iso, "note": "Registered team."}, {"status": "Under Review", "timestamp": now_iso, "note": "Abstract under review."}]), now_iso, now_iso),
            )
            conn.execute(
                "INSERT OR IGNORE INTO applications (id, user_id, opportunity_id, status, notes, timeline_json, applied_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                ("app-demo-2", demo_id, "opp-107", "Shortlisted", "Cloud & Firebase workshop seat shortlisted.", json.dumps([{"status": "Applied", "timestamp": now_iso, "note": "Submitted registration."}, {"status": "Shortlisted", "timestamp": now_iso, "note": "Seat confirmed (demo)."}]), now_iso, now_iso),
            )
        else:
            conn.execute("UPDATE users SET email_verified = 1 WHERE email = ?", (DEMO_STUDENT_PROFILE["email"],))

        # 4. Seed backend-assigned Admin account (NEVER assignable during self-registration)
        admin_exists = conn.execute(
            "SELECT id FROM users WHERE email = ?", (DEMO_ADMIN_PROFILE["email"],)
        ).fetchone()
        if not admin_exists:
            conn.execute(
                """
                INSERT INTO users (
                    id, email, password_hash, name, role, email_verified, is_active, preferred_language,
                    college, degree, branch, academic_year, graduation_year, cgpa, location,
                    skills_json, interests_json, preferred_categories_json, career_goal, bio,
                    reminder_days_before, email_reminders_enabled, completed_learning_skills_json,
                    is_demo, created_at, updated_at
                ) VALUES (?, ?, ?, ?, 'admin', 1, 1, 'en', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 7, 1, '[]', 1, ?, ?)
                """,
                (
                    "user-admin-demo", DEMO_ADMIN_PROFILE["email"],
                    generate_password_hash("Admin@1234", method="pbkdf2:sha256"),
                    DEMO_ADMIN_PROFILE["name"], DEMO_ADMIN_PROFILE["college"],
                    DEMO_ADMIN_PROFILE["degree"], DEMO_ADMIN_PROFILE["branch"],
                    DEMO_ADMIN_PROFILE["academic_year"], DEMO_ADMIN_PROFILE["graduation_year"],
                    DEMO_ADMIN_PROFILE["cgpa"], DEMO_ADMIN_PROFILE["location"],
                    json.dumps(DEMO_ADMIN_PROFILE["skills"]), json.dumps(DEMO_ADMIN_PROFILE["interests"]),
                    json.dumps(DEMO_ADMIN_PROFILE["preferred_categories"]),
                    DEMO_ADMIN_PROFILE["career_goal"], DEMO_ADMIN_PROFILE["bio"], now_iso, now_iso,
                ),
            )

        # 5. Seed 1 demo report on the suspicious listing so Admin Dashboard has actionable data
        rep_count = conn.execute("SELECT COUNT(*) FROM reports").fetchone()[0]
        if rep_count == 0:
            demo_user = conn.execute("SELECT id FROM users WHERE email = ?", (DEMO_STUDENT_PROFILE["email"],)).fetchone()
            sus_opp = conn.execute("SELECT id FROM opportunities WHERE id = 'opp-118'").fetchone()
            if demo_user and sus_opp:
                conn.execute(
                    """
                    INSERT INTO reports (id, opportunity_id, user_id, reason, details, status, admin_note, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, 'pending', '', ?, ?)
                    """,
                    (
                        "rep-demo-1", "opp-118", demo_user["id"],
                        "Suspicious fee / scam wording",
                        "Demo report: asks students to pay Rs 2500 refundable deposit via WhatsApp link.",
                        now_iso, now_iso,
                    ),
                )

        conn.commit()
    finally:
        conn.close()


# ---- User CRUD ----
def create_user(data: dict) -> dict:
    """Self-registration ALWAYS assigns role='student'. Admin privileges can only be assigned server-side."""
    user_id = f"user-{uuid.uuid4().hex[:12]}"
    now_iso = datetime.utcnow().isoformat() + "Z"
    conn = _conn()
    try:
        conn.execute(
            """
            INSERT INTO users (
                id, email, password_hash, name, role, email_verified, is_active, preferred_language,
                college, degree, branch, academic_year, graduation_year, cgpa, location,
                skills_json, interests_json, preferred_categories_json, career_goal, bio,
                reminder_days_before, email_reminders_enabled, completed_learning_skills_json,
                is_demo, created_at, updated_at
            ) VALUES (?, ?, ?, ?, 'student', 0, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 0, ?, ?)
            """,
            (
                user_id, data["email"].strip().lower(), data["password_hash"], data["name"].strip(),
                data.get("preferred_language") or "en",
                data.get("college", "").strip(), data.get("degree", "").strip(), data.get("branch", "").strip(),
                int(data.get("academic_year") or 1), int(data.get("graduation_year") or 2027),
                float(data["cgpa"]) if data.get("cgpa") not in (None, "") else None,
                data.get("location", "").strip(),
                json.dumps(data.get("skills") or []), json.dumps(data.get("interests") or []),
                json.dumps(data.get("preferred_categories") or ["Internship", "Hackathon", "Scholarship"]),
                data.get("career_goal", "").strip(), data.get("bio", "").strip(),
                int(data.get("reminder_days_before") or 7),
                1 if data.get("email_reminders_enabled", True) else 0, now_iso, now_iso,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return _serialize_user(row)
    finally:
        conn.close()


def get_user_by_email(email: str, include_hash: bool = False):
    conn = _conn()
    try:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email.strip().lower(),)).fetchone()
        if not row:
            return None
        user = _serialize_user(row)
        if include_hash:
            user["password_hash"] = row["password_hash"]
        return user
    finally:
        conn.close()


def get_user_by_id(user_id: str):
    conn = _conn()
    try:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return _serialize_user(row) if row else None
    finally:
        conn.close()


def list_all_users() -> list[dict]:
    conn = _conn()
    try:
        rows = conn.execute("SELECT * FROM users ORDER BY created_at DESC").fetchall()
        return [_serialize_user(r) for r in rows]
    finally:
        conn.close()


def admin_update_user(user_id: str, updates: dict) -> dict | None:
    now_iso = datetime.utcnow().isoformat() + "Z"
    sets = ["updated_at = ?"]
    params = [now_iso]
    if "is_active" in updates:
        sets.append("is_active = ?")
        params.append(1 if updates["is_active"] else 0)
    if "role" in updates and updates["role"] in ("student", "admin"):
        sets.append("role = ?")
        params.append(updates["role"])
    if "email_verified" in updates:
        sets.append("email_verified = ?")
        params.append(1 if updates["email_verified"] else 0)
    params.append(user_id)
    conn = _conn()
    try:
        conn.execute(f"UPDATE users SET {', '.join(sets)} WHERE id = ?", params)
        conn.commit()
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return _serialize_user(row) if row else None
    finally:
        conn.close()


def update_user_profile(user_id: str, updates: dict) -> dict | None:
    now_iso = datetime.utcnow().isoformat() + "Z"
    allowed_scalar = {
        "name": str, "college": str, "degree": str, "branch": str,
        "academic_year": int, "graduation_year": int, "location": str,
        "career_goal": str, "bio": str, "reminder_days_before": int,
        "preferred_language": str,
    }
    sets = ["updated_at = ?"]
    params = [now_iso]
    for field, cast in allowed_scalar.items():
        if field in updates:
            val = updates[field]
            if cast is int:
                try:
                    val = int(val)
                except (ValueError, TypeError):
                    continue
            else:
                val = str(val or "").strip()
            sets.append(f"{field} = ?")
            params.append(val)

    if "cgpa" in updates:
        raw_cgpa = updates["cgpa"]
        if raw_cgpa in (None, ""):
            sets.append("cgpa = ?")
            params.append(None)
        else:
            try:
                sets.append("cgpa = ?")
                params.append(round(max(0.0, min(10.0, float(raw_cgpa))), 2))
            except (ValueError, TypeError):
                pass

    if "email_reminders_enabled" in updates:
        sets.append("email_reminders_enabled = ?")
        params.append(1 if updates["email_reminders_enabled"] else 0)

    json_fields = {
        "skills": "skills_json",
        "interests": "interests_json",
        "preferred_categories": "preferred_categories_json",
        "completed_learning_skills": "completed_learning_skills_json",
    }
    for key, col in json_fields.items():
        if key in updates and isinstance(updates[key], list):
            cleaned, seen = [], set()
            for item in updates[key]:
                s = str(item).strip()
                if s and s.lower() not in seen:
                    cleaned.append(s)
                    seen.add(s.lower())
            sets.append(f"{col} = ?")
            params.append(json.dumps(cleaned))

    params.append(user_id)
    conn = _conn()
    try:
        conn.execute(f"UPDATE users SET {', '.join(sets)} WHERE id = ?", params)
        conn.commit()
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return _serialize_user(row) if row else None
    finally:
        conn.close()


def update_user_password(user_id: str, password_hash: str):
    now_iso = datetime.utcnow().isoformat() + "Z"
    conn = _conn()
    try:
        conn.execute("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?", (password_hash, now_iso, user_id))
        conn.commit()
    finally:
        conn.close()


# ---- Password Reset & Email Verification Tokens ----
def create_password_reset_token(user_id: str) -> str:
    token = secrets.token_urlsafe(24)
    now = datetime.utcnow()
    expires = (now + timedelta(hours=1)).isoformat() + "Z"
    conn = _conn()
    try:
        conn.execute(
            "INSERT INTO password_resets (token, user_id, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)",
            (token, user_id, expires, now.isoformat() + "Z"),
        )
        conn.commit()
        return token
    finally:
        conn.close()


def consume_password_reset_token(token: str) -> str | None:
    conn = _conn()
    try:
        row = conn.execute("SELECT * FROM password_resets WHERE token = ? AND used = 0", (token.strip(),)).fetchone()
        if not row:
            return None
        if row["expires_at"] < (datetime.utcnow().isoformat() + "Z"):
            return None
        conn.execute("UPDATE password_resets SET used = 1 WHERE token = ?", (token.strip(),))
        conn.commit()
        return row["user_id"]
    finally:
        conn.close()


def create_email_verification_token(user_id: str) -> str:
    token = secrets.token_urlsafe(20)
    now = datetime.utcnow()
    expires = (now + timedelta(days=2)).isoformat() + "Z"
    conn = _conn()
    try:
        conn.execute(
            "INSERT INTO email_verifications (token, user_id, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)",
            (token, user_id, expires, now.isoformat() + "Z"),
        )
        conn.commit()
        return token
    finally:
        conn.close()


def consume_email_verification_token(token: str) -> dict | None:
    conn = _conn()
    try:
        row = conn.execute("SELECT * FROM email_verifications WHERE token = ? AND used = 0", (token.strip(),)).fetchone()
        if not row or row["expires_at"] < (datetime.utcnow().isoformat() + "Z"):
            return None
        conn.execute("UPDATE email_verifications SET used = 1 WHERE token = ?", (token.strip(),))
        conn.execute("UPDATE users SET email_verified = 1 WHERE id = ?", (row["user_id"],))
        conn.commit()
        u_row = conn.execute("SELECT * FROM users WHERE id = ?", (row["user_id"],)).fetchone()
        return _serialize_user(u_row) if u_row else None
    finally:
        conn.close()


# ---- Opportunities CRUD ----
def list_opportunities(include_archived: bool = False) -> list[dict]:
    conn = _conn()
    try:
        if include_archived:
            rows = conn.execute("SELECT * FROM opportunities ORDER BY deadline ASC").fetchall()
        else:
            rows = conn.execute("SELECT * FROM opportunities WHERE COALESCE(is_archived, 0) = 0 ORDER BY deadline ASC").fetchall()
        return [_serialize_opportunity(r) for r in rows]
    finally:
        conn.close()


def get_opportunity(opp_id: str) -> dict | None:
    conn = _conn()
    try:
        row = conn.execute("SELECT * FROM opportunities WHERE id = ?", (opp_id,)).fetchone()
        return _serialize_opportunity(row) if row else None
    finally:
        conn.close()


def create_opportunity(data: dict, is_admin_verified: bool = False) -> dict:
    existing = list_opportunities(include_archived=True)
    opp_id = f"opp-{uuid.uuid4().hex[:8]}"
    now_iso = datetime.utcnow().isoformat() + "Z"
    today_iso = now_iso[:10]

    new_opp = {
        "id": opp_id,
        "title": data["title"].strip(),
        "organization": data["organization"].strip(),
        "category": data["category"].strip(),
        "mode": (data.get("mode") or "Online").strip(),
        "location": (data.get("location") or "Remote").strip(),
        "stipend_or_reward": (data.get("stipend_or_reward") or "Not specified").strip(),
        "paid": bool(data.get("paid", True)),
        "duration": (data.get("duration") or "Flexible").strip(),
        "start_date": (data.get("start_date") or today_iso)[:10],
        "end_date": (data.get("end_date") or data["deadline"])[:10],
        "deadline": data["deadline"].strip()[:10],
        "source_platform": (data.get("source_platform") or "Other Trusted Platform").strip(),
        "source_name": (data.get("source_name") or "").strip(),
        "source_url": (data.get("source_url") or data.get("application_url") or "").strip(),
        "application_url": (data.get("application_url") or data.get("source_url") or "").strip(),
        "last_updated": today_iso,
        "is_sample": bool(data.get("is_sample", False)),
        "is_verified_source": is_admin_verified,
        "language": (data.get("language") or "en").strip(),
        "description": (data.get("description") or "").strip(),
        "responsibilities": data.get("responsibilities") or [],
        "required_skills": data.get("required_skills") or [],
        "preferred_skills": data.get("preferred_skills") or [],
        "tags": data.get("tags") or [data["category"]],
        "eligibility_criteria": data.get("eligibility_criteria") or {
            "degrees": ["Any"], "branches": ["Any"], "min_year": 1, "max_year": 5, "min_cgpa": 0,
        },
    }
    audit = audit_opportunity(new_opp, existing_opportunities=existing)

    conn = _conn()
    try:
        conn.execute(
            """
            INSERT INTO opportunities (
                id, title, organization, category, mode, location, stipend_or_reward, paid,
                duration, start_date, end_date, deadline, source_platform, source_name,
                source_url, application_url, last_updated, is_sample, is_verified_source,
                is_archived, language, description, responsibilities_json, required_skills_json,
                preferred_skills_json, tags_json, eligibility_criteria_json,
                verification_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                new_opp["id"], new_opp["title"], new_opp["organization"], new_opp["category"],
                new_opp["mode"], new_opp["location"], new_opp["stipend_or_reward"],
                1 if new_opp["paid"] else 0, new_opp["duration"], new_opp["start_date"],
                new_opp["end_date"], new_opp["deadline"], new_opp["source_platform"],
                new_opp["source_name"], new_opp["source_url"], new_opp["application_url"],
                new_opp["last_updated"], 1 if new_opp["is_sample"] else 0,
                1 if is_admin_verified else 0, new_opp["language"], new_opp["description"],
                json.dumps(new_opp["responsibilities"]), json.dumps(new_opp["required_skills"]),
                json.dumps(new_opp["preferred_skills"]), json.dumps(new_opp["tags"]),
                json.dumps(new_opp["eligibility_criteria"]), json.dumps(audit), now_iso,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM opportunities WHERE id = ?", (opp_id,)).fetchone()
        return _serialize_opportunity(row)
    finally:
        conn.close()


def update_opportunity(opp_id: str, updates: dict) -> dict | None:
    existing = get_opportunity(opp_id)
    if not existing:
        return None
    today_iso = datetime.utcnow().isoformat()[:10]
    sets = ["last_updated = ?"]
    params = [today_iso]
    scalar = ["title", "organization", "category", "mode", "location", "stipend_or_reward", "duration", "start_date", "end_date", "deadline", "source_platform", "source_name", "source_url", "application_url", "language", "description"]
    for f in scalar:
        if f in updates:
            sets.append(f"{f} = ?")
            params.append(str(updates[f] or "").strip())
    for b in ["paid", "is_verified_source", "is_archived", "is_sample"]:
        if b in updates:
            sets.append(f"{b} = ?")
            params.append(1 if updates[b] else 0)
    for j in ["required_skills", "preferred_skills", "responsibilities", "tags"]:
        if j in updates and isinstance(updates[j], list):
            sets.append(f"{j}_json = ?")
            params.append(json.dumps(updates[j]))
    if "eligibility_criteria" in updates and isinstance(updates["eligibility_criteria"], dict):
        sets.append("eligibility_criteria_json = ?")
        params.append(json.dumps(updates["eligibility_criteria"]))

    params.append(opp_id)
    conn = _conn()
    try:
        conn.execute(f"UPDATE opportunities SET {', '.join(sets)} WHERE id = ?", params)
        conn.commit()
        row = conn.execute("SELECT * FROM opportunities WHERE id = ?", (opp_id,)).fetchone()
        return _serialize_opportunity(row) if row else None
    finally:
        conn.close()


def delete_opportunity(opp_id: str) -> bool:
    conn = _conn()
    try:
        cur = conn.execute("DELETE FROM opportunities WHERE id = ?", (opp_id,))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def archive_expired_opportunities() -> int:
    opps = list_opportunities(include_archived=False)
    expired_ids = [o["id"] for o in opps if o["is_expired"]]
    if not expired_ids:
        return 0
    conn = _conn()
    try:
        conn.executemany("UPDATE opportunities SET is_archived = 1 WHERE id = ?", [(oid,) for oid in expired_ids])
        conn.commit()
        return len(expired_ids)
    finally:
        conn.close()


# ---- Reports (Admin Review) ----
def create_report(user_id: str, opp_id: str, reason: str, details: str = "") -> dict:
    rid = f"rep-{uuid.uuid4().hex[:10]}"
    now_iso = datetime.utcnow().isoformat() + "Z"
    conn = _conn()
    try:
        conn.execute(
            "INSERT INTO reports (id, opportunity_id, user_id, reason, details, status, admin_note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'pending', '', ?, ?)",
            (rid, opp_id, user_id, reason.strip(), details.strip(), now_iso, now_iso),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM reports WHERE id = ?", (rid,)).fetchone()
        return dict(row)
    finally:
        conn.close()


def list_reports() -> list[dict]:
    conn = _conn()
    try:
        rows = conn.execute(
            """
            SELECT r.*, o.title AS opp_title, o.organization AS opp_org, o.verification_json,
                   u.name AS reporter_name, u.email AS reporter_email
            FROM reports r
            LEFT JOIN opportunities o ON o.id = r.opportunity_id
            LEFT JOIN users u ON u.id = r.user_id
            ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END, r.created_at DESC
            """
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def update_report(report_id: str, status: str, admin_note: str = "") -> dict | None:
    if status not in ("pending", "reviewed", "resolved", "dismissed"):
        return None
    now_iso = datetime.utcnow().isoformat() + "Z"
    conn = _conn()
    try:
        conn.execute(
            "UPDATE reports SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?",
            (status, admin_note.strip(), now_iso, report_id),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


# ---- Supported Languages (Admin Managed) ----
def list_languages(enabled_only: bool = False) -> list[dict]:
    conn = _conn()
    try:
        sql = "SELECT * FROM languages WHERE enabled = 1 ORDER BY is_default DESC, name ASC" if enabled_only else "SELECT * FROM languages ORDER BY is_default DESC, name ASC"
        rows = conn.execute(sql).fetchall()
        return [
            {"code": r["code"], "name": r["name"], "native_name": r["native_name"], "enabled": bool(r["enabled"]), "is_default": bool(r["is_default"]), "updated_at": r["updated_at"]}
            for r in rows
        ]
    finally:
        conn.close()


def upsert_language(code: str, name: str, native_name: str, enabled: bool = True) -> dict:
    c = code.strip().lower()[:8]
    now_iso = datetime.utcnow().isoformat() + "Z"
    conn = _conn()
    try:
        conn.execute(
            """
            INSERT INTO languages (code, name, native_name, enabled, is_default, updated_at)
            VALUES (?, ?, ?, ?, 0, ?)
            ON CONFLICT(code) DO UPDATE SET name = excluded.name, native_name = excluded.native_name,
            enabled = excluded.enabled, updated_at = excluded.updated_at
            """,
            (c, name.strip(), native_name.strip(), 1 if enabled else 0, now_iso),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM languages WHERE code = ?", (c,)).fetchone()
        return {"code": row["code"], "name": row["name"], "native_name": row["native_name"], "enabled": bool(row["enabled"]), "is_default": bool(row["is_default"])}
    finally:
        conn.close()


def toggle_language(code: str, enabled: bool) -> dict | None:
    now_iso = datetime.utcnow().isoformat() + "Z"
    conn = _conn()
    try:
        row = conn.execute("SELECT * FROM languages WHERE code = ?", (code.strip().lower(),)).fetchone()
        if not row:
            return None
        # Never allow disabling default English
        if row["is_default"] and not enabled:
            enabled = True
        conn.execute("UPDATE languages SET enabled = ?, updated_at = ? WHERE code = ?", (1 if enabled else 0, now_iso, row["code"]))
        conn.commit()
        r2 = conn.execute("SELECT * FROM languages WHERE code = ?", (row["code"],)).fetchone()
        return {"code": r2["code"], "name": r2["name"], "native_name": r2["native_name"], "enabled": bool(r2["enabled"]), "is_default": bool(r2["is_default"])}
    finally:
        conn.close()


# ---- Saved Opportunities ----
def get_saved_records(user_id: str) -> list[dict]:
    conn = _conn()
    try:
        rows = conn.execute("SELECT opportunity_id, note, saved_at FROM saved_opportunities WHERE user_id = ? ORDER BY saved_at DESC", (user_id,)).fetchall()
        return [{"opportunity_id": r["opportunity_id"], "note": r["note"] or "", "saved_at": r["saved_at"]} for r in rows]
    finally:
        conn.close()


def save_opportunity(user_id: str, opp_id: str, note: str = "") -> dict:
    now_iso = datetime.utcnow().isoformat() + "Z"
    conn = _conn()
    try:
        conn.execute(
            """
            INSERT INTO saved_opportunities (user_id, opportunity_id, note, saved_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(user_id, opportunity_id) DO UPDATE SET note = excluded.note
            """,
            (user_id, opp_id, note or "", now_iso),
        )
        conn.commit()
        return {"opportunity_id": opp_id, "note": note or "", "saved_at": now_iso}
    finally:
        conn.close()


def unsave_opportunity(user_id: str, opp_id: str):
    conn = _conn()
    try:
        conn.execute("DELETE FROM saved_opportunities WHERE user_id = ? AND opportunity_id = ?", (user_id, opp_id))
        conn.commit()
    finally:
        conn.close()


# ---- Applications ----
VALID_APPLICATION_STATUSES = [
    "Saved",
    "Applied",
    "Under Review",
    "Shortlisted",
    "Selected",
    "Rejected",
]


def _serialize_app(row: sqlite3.Row) -> dict:
    keys = row.keys()
    return {
        "id": row["id"],
        "user_id": row["user_id"],
        "opportunity_id": row["opportunity_id"],
        "status": row["status"],
        "notes": row["notes"] or "",
        "resume_id": row["resume_id"] if "resume_id" in keys else None,
        "timeline": json.loads(row["timeline_json"] or "[]"),
        "applied_at": row["applied_at"],
        "updated_at": row["updated_at"],
    }


def list_applications(user_id: str) -> list[dict]:
    conn = _conn()
    try:
        rows = conn.execute("SELECT * FROM applications WHERE user_id = ? ORDER BY updated_at DESC", (user_id,)).fetchall()
        return [_serialize_app(r) for r in rows]
    finally:
        conn.close()


def upsert_application(
    user_id: str,
    opp_id: str,
    status: str = "Applied",
    notes: str = "",
    resume_id: str | None = None,
) -> dict:
    if status not in VALID_APPLICATION_STATUSES:
        status = "Applied"
    now_iso = datetime.utcnow().isoformat() + "Z"
    conn = _conn()
    try:
        existing = conn.execute("SELECT * FROM applications WHERE user_id = ? AND opportunity_id = ?", (user_id, opp_id)).fetchone()
        if existing:
            timeline = json.loads(existing["timeline_json"] or "[]")
            if existing["status"] != status or notes or resume_id:
                timeline.append({"status": status, "timestamp": now_iso, "note": notes or f"Status moved to {status}."})
            next_resume_id = resume_id if resume_id else (existing["resume_id"] if "resume_id" in existing.keys() else None)
            conn.execute(
                "UPDATE applications SET status = ?, notes = ?, resume_id = ?, timeline_json = ?, updated_at = ? WHERE id = ?",
                (status, notes if notes != "" else existing["notes"], next_resume_id, json.dumps(timeline), now_iso, existing["id"]),
            )
            app_id = existing["id"]
        else:
            app_id = f"app-{uuid.uuid4().hex[:10]}"
            timeline = [{"status": status, "timestamp": now_iso, "note": notes or "Application recorded in PathFinder."}]
            conn.execute(
                "INSERT INTO applications (id, user_id, opportunity_id, status, notes, resume_id, timeline_json, applied_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (app_id, user_id, opp_id, status, notes or "", resume_id, json.dumps(timeline), now_iso, now_iso),
            )
        conn.commit()
        row = conn.execute("SELECT * FROM applications WHERE id = ?", (app_id,)).fetchone()
        return _serialize_app(row)
    finally:
        conn.close()


# ---- Resumes Metadata CRUD ----
def _serialize_resume(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "user_id": row["user_id"],
        "scope": row["scope"],
        "opportunity_id": row["opportunity_id"],
        "file_name": row["file_name"],
        "file_type": row["file_type"],
        "extension": row["extension"],
        "file_size": row["file_size"],
        "storage_provider": row["storage_provider"],
        "storage_ref": row["storage_ref"],
        "object_name": row["object_name"],
        "is_current_profile": bool(row["is_current_profile"]),
        "uploaded_at": row["uploaded_at"],
    }


def save_resume_record(record: dict, opportunity_id: str | None = None, is_current_profile: bool = False) -> dict:
    conn = _conn()
    try:
        if is_current_profile:
            conn.execute("UPDATE resumes SET is_current_profile = 0 WHERE user_id = ? AND scope = 'profile'", (record["user_id"],))
        conn.execute(
            """
            INSERT INTO resumes (
                id, user_id, scope, opportunity_id, file_name, file_type, extension,
                file_size, storage_provider, storage_ref, object_name, is_current_profile, uploaded_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record["id"], record["user_id"], record.get("scope", "profile"), opportunity_id,
                record["file_name"], record["file_type"], record["extension"], int(record["file_size"]),
                record["storage_provider"], record["storage_ref"], record["object_name"],
                1 if is_current_profile else 0, record["uploaded_at"],
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM resumes WHERE id = ?", (record["id"],)).fetchone()
        return _serialize_resume(row)
    finally:
        conn.close()


def get_profile_resume(user_id: str) -> dict | None:
    conn = _conn()
    try:
        row = conn.execute(
            "SELECT * FROM resumes WHERE user_id = ? AND scope = 'profile' AND is_current_profile = 1 ORDER BY uploaded_at DESC LIMIT 1",
            (user_id,),
        ).fetchone()
        return _serialize_resume(row) if row else None
    finally:
        conn.close()


def get_resume_by_id(resume_id: str) -> dict | None:
    conn = _conn()
    try:
        row = conn.execute("SELECT * FROM resumes WHERE id = ?", (resume_id,)).fetchone()
        return _serialize_resume(row) if row else None
    finally:
        conn.close()


def list_user_resumes(user_id: str) -> list[dict]:
    conn = _conn()
    try:
        rows = conn.execute("SELECT * FROM resumes WHERE user_id = ? ORDER BY uploaded_at DESC", (user_id,)).fetchall()
        return [_serialize_resume(r) for r in rows]
    finally:
        conn.close()


def delete_resume_record(resume_id: str) -> dict | None:
    conn = _conn()
    try:
        row = conn.execute("SELECT * FROM resumes WHERE id = ?", (resume_id,)).fetchone()
        if not row:
            return None
        record = _serialize_resume(row)
        conn.execute("UPDATE applications SET resume_id = NULL WHERE resume_id = ?", (resume_id,))
        conn.execute("DELETE FROM resumes WHERE id = ?", (resume_id,))
        conn.commit()
        return record
    finally:
        conn.close()


def update_application_by_id(user_id: str, app_id: str, status: str | None = None, notes: str | None = None) -> dict | None:
    now_iso = datetime.utcnow().isoformat() + "Z"
    conn = _conn()
    try:
        existing = conn.execute("SELECT * FROM applications WHERE id = ? AND user_id = ?", (app_id, user_id)).fetchone()
        if not existing:
            return None
        new_status = status if (status and status in VALID_APPLICATION_STATUSES) else existing["status"]
        new_notes = notes if notes is not None else existing["notes"]
        timeline = json.loads(existing["timeline_json"] or "[]")
        if new_status != existing["status"]:
            timeline.append({"status": new_status, "timestamp": now_iso, "note": notes or f"Updated status to {new_status}."})
        conn.execute("UPDATE applications SET status = ?, notes = ?, timeline_json = ?, updated_at = ? WHERE id = ?", (new_status, new_notes, json.dumps(timeline), now_iso, app_id))
        conn.commit()
        row = conn.execute("SELECT * FROM applications WHERE id = ?", (app_id,)).fetchone()
        return _serialize_app(row)
    finally:
        conn.close()


def delete_application(user_id: str, app_id: str) -> bool:
    conn = _conn()
    try:
        cur = conn.execute("DELETE FROM applications WHERE id = ? AND user_id = ?", (app_id, user_id))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


# ---- Notifications ----
def list_notifications(user_id: str) -> list[dict]:
    conn = _conn()
    try:
        rows = conn.execute("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC", (user_id,)).fetchall()
        return [
            {
                "id": r["id"], "dedupe_key": r["dedupe_key"], "type": r["type"], "priority": r["priority"],
                "title": r["title"], "message": r["message"], "opportunity_id": r["opportunity_id"],
                "due_date": r["due_date"], "is_read": bool(r["is_read"]), "created_at": r["created_at"],
            }
            for r in rows
        ]
    finally:
        conn.close()


def insert_notifications(user_id: str, items: list[dict]):
    if not items:
        return
    conn = _conn()
    try:
        for item in items:
            conn.execute(
                """
                INSERT OR IGNORE INTO notifications (
                    id, user_id, dedupe_key, type, priority, title, message,
                    opportunity_id, due_date, is_read, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    f"notif-{uuid.uuid4().hex[:10]}", user_id, item.get("dedupe_key"),
                    item.get("type", "deadline"), item.get("priority", "medium"), item["title"],
                    item["message"], item.get("opportunity_id"), item.get("due_date"),
                    1 if item.get("is_read") else 0, item.get("created_at") or (datetime.utcnow().isoformat() + "Z"),
                ),
            )
        conn.commit()
    finally:
        conn.close()


def mark_notification_read(user_id: str, notif_id: str, is_read: bool = True):
    conn = _conn()
    try:
        conn.execute("UPDATE notifications SET is_read = ? WHERE id = ? AND user_id = ?", (1 if is_read else 0, notif_id, user_id))
        conn.commit()
    finally:
        conn.close()


def mark_all_notifications_read(user_id: str):
    conn = _conn()
    try:
        conn.execute("UPDATE notifications SET is_read = 1 WHERE user_id = ?", (user_id,))
        conn.commit()
    finally:
        conn.close()
