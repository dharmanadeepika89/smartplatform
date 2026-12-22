"""Opportunity Hub — Multilingual AI-Powered Flask REST API Server."""
import io
import os
import re
from datetime import date, datetime
from flask import Flask, g, jsonify, request, send_file

from auth_service import (
    create_token,
    get_optional_user,
    hash_password,
    require_admin,
    require_auth,
    verify_password,
)
from config import Config
from db_service import (
    VALID_APPLICATION_STATUSES,
    admin_update_user,
    archive_expired_opportunities,
    consume_email_verification_token,
    consume_password_reset_token,
    create_email_verification_token,
    create_opportunity,
    create_password_reset_token,
    create_report,
    create_user,
    delete_application,
    delete_opportunity,
    delete_resume_record,
    get_backend_mode,
    get_opportunity,
    get_profile_resume,
    get_resume_by_id,
    get_saved_records,
    get_user_by_email,
    init_db,
    insert_notifications,
    list_all_users,
    list_applications,
    list_languages,
    list_notifications,
    list_opportunities,
    list_reports,
    list_user_resumes,
    mark_all_notifications_read,
    mark_notification_read,
    save_opportunity,
    save_resume_record,
    toggle_language,
    unsave_opportunity,
    update_application_by_id,
    update_opportunity,
    update_report,
    update_user_password,
    update_user_profile,
    upsert_application,
    upsert_language,
)
from eligibility_service import check_eligibility
from ml_engine import SKLEARN_AVAILABLE, recommend_opportunities
from notification_service import (
    build_deadline_notifications,
    notification_channel_status,
    send_email_notification,
)
from resume_service import (
    MAX_RESUME_BYTES,
    delete_resume_blob,
    open_resume_bytes,
    save_resume_file,
    storage_backend_status,
    validate_resume_stream,
)
from skill_gap_service import analyze_skill_gaps
from translation_service import (
    translate_notification,
    translate_opportunity,
    translation_engine_status,
)
from verification_service import audit_opportunity, parse_date

app = Flask(__name__)
app.config["SECRET_KEY"] = Config.SECRET_KEY
app.config["MAX_CONTENT_LENGTH"] = Config.MAX_CONTENT_LENGTH  # 200 MB resume upload support

init_db()


@app.after_request
def add_cors_headers(response):
    origin = request.headers.get("Origin", "")
    if (
        origin in Config.CORS_ORIGINS
        or "*" in Config.CORS_ORIGINS
        or origin.startswith("http://localhost:")
        or origin.startswith("http://127.0.0.1:")
    ):
        response.headers["Access-Control-Allow-Origin"] = origin or "*"
    else:
        response.headers["Access-Control-Allow-Origin"] = Config.CORS_ORIGINS[0] if Config.CORS_ORIGINS else "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS"
    response.headers["Access-Control-Allow-Credentials"] = "true"
    return response


@app.before_request
def handle_preflight():
    if request.method == "OPTIONS":
        return jsonify({"ok": True}), 200


EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _lang_param(user: dict | None = None) -> str:
    q = (request.args.get("lang") or "").strip().lower()
    if q:
        return q
    if user and user.get("preferred_language"):
        return user["preferred_language"]
    return "en"


def _sync_deadline_notifications(user: dict):
    opps = list_opportunities(include_archived=False)
    saved_ids = {r["opportunity_id"] for r in get_saved_records(user["id"])}
    applied_ids = {a["opportunity_id"] for a in list_applications(user["id"])}
    existing = list_notifications(user["id"])
    existing_keys = {n["dedupe_key"] for n in existing if n.get("dedupe_key")}
    new_notifs = build_deadline_notifications(
        opps,
        saved_ids=saved_ids,
        applied_ids=applied_ids,
        existing_keys=existing_keys,
        reminder_days=int(user.get("reminder_days_before") or 7),
    )
    if new_notifs:
        insert_notifications(user["id"], new_notifs)


def _enrich_opportunities_for_user(
    opportunities: list[dict],
    user: dict | None,
    include_expired: bool = False,
    lang: str = "en",
):
    if user:
        rec_bundle = recommend_opportunities(user, opportunities, include_expired=include_expired)
        saved_map = {r["opportunity_id"]: r for r in get_saved_records(user["id"])}
        app_map = {a["opportunity_id"]: a for a in list_applications(user["id"])}
        items = []
        for item in rec_bundle["recommendations"]:
            oid = item["id"]
            enriched = {
                **item,
                "is_saved": oid in saved_map,
                "saved_note": saved_map[oid]["note"] if oid in saved_map else "",
                "application": app_map.get(oid),
            }
            items.append(translate_opportunity(enriched, lang))
        return items, rec_bundle

    items = []
    for opp in opportunities:
        if not include_expired and opp.get("is_expired"):
            continue
        enriched = {
            **opp,
            "match_percentage": None,
            "eligibility": None,
            "match_breakdown": None,
            "is_saved": False,
            "application": None,
        }
        items.append(translate_opportunity(enriched, lang))
    return items, None


# ---- Health, Overview & Languages ----
@app.get("/api/health")
def health():
    opps = list_opportunities(include_archived=False)
    all_opps = list_opportunities(include_archived=True)
    return jsonify({
        "status": "ok",
        "service": "PathFinder API (Multilingual)",
        "date": date.today().isoformat(),
        "ml_engine": "scikit-learn-tfidf" if SKLEARN_AVAILABLE else "pure-python-tfidf",
        "translation_engine": translation_engine_status(),
        "resume_storage": storage_backend_status(),
        "backend_mode": get_backend_mode(),
        "notification_channels": notification_channel_status(),
        "dataset": {
            "total_listings": len(all_opps),
            "active_listings": sum(1 for o in opps if not o.get("is_expired")),
            "ongoing_listings": sum(1 for o in opps if o.get("is_ongoing")),
            "flagged_listings": sum(1 for o in all_opps if o.get("verification", {}).get("is_flagged")),
            "contains_sample_data": any(o.get("is_sample") for o in all_opps),
        },
    })


@app.get("/api/languages")
def get_languages():
    return jsonify({
        "languages": list_languages(enabled_only=True),
        "translation_engine": translation_engine_status(),
    })


@app.get("/api/public/overview")
def public_overview():
    opps = list_opportunities(include_archived=False)
    all_opps = list_opportunities(include_archived=True)
    by_category = {}
    for o in opps:
        cat = o["category"]
        by_category[cat] = by_category.get(cat, 0) + 1
    platforms = sorted({o.get("source_platform", "Other") for o in opps if o.get("source_platform") and o.get("source_platform") != "Unverified"})
    return jsonify({
        "total_opportunities": len(all_opps),
        "active_opportunities": sum(1 for o in opps if not o.get("is_expired")),
        "ongoing_opportunities": sum(1 for o in opps if o.get("is_ongoing")),
        "upcoming_opportunities": sum(1 for o in opps if o.get("is_upcoming")),
        "closing_soon_opportunities": sum(1 for o in opps if o.get("is_closing_soon")),
        "categories": by_category,
        "source_platforms": platforms,
        "languages_count": len(list_languages(enabled_only=True)),
        "flagged_for_safety": sum(1 for o in all_opps if o.get("verification", {}).get("is_flagged")),
        "sample_notice": "Seeded listings in demo mode are clearly labeled as sample data (not externally verified).",
        "ml_engine": "scikit-learn-tfidf" if SKLEARN_AVAILABLE else "pure-python-tfidf",
        "translation_engine": translation_engine_status(),
        "resume_storage": storage_backend_status(),
        "backend_mode": get_backend_mode(),
    })


# ---- Authentication ----
@app.post("/api/auth/register")
def register():
    body = request.get_json(silent=True) or {}
    name = (body.get("name") or "").strip()
    email = (body.get("email") or "").strip().lower()
    password = body.get("password") or ""

    if len(name) < 2:
        return jsonify({"error": "Please enter your full name (at least 2 characters)."}), 400
    if not EMAIL_RE.match(email):
        return jsonify({"error": "Please enter a valid email address."}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters long."}), 400
    if get_user_by_email(email):
        return jsonify({"error": "An account with this email already exists. Please sign in instead."}), 409

    # Role is strictly forced to 'student' in db_service.create_user regardless of client payload
    user = create_user({
        "name": name,
        "email": email,
        "password_hash": hash_password(password),
        "preferred_language": body.get("preferred_language", "en"),
        "college": body.get("college", ""),
        "degree": body.get("degree", ""),
        "branch": body.get("branch", ""),
        "academic_year": body.get("academic_year", 1),
        "graduation_year": body.get("graduation_year", 2027),
        "cgpa": body.get("cgpa"),
        "location": body.get("location", ""),
        "skills": body.get("skills") or [],
        "interests": body.get("interests") or [],
        "preferred_categories": body.get("preferred_categories") or ["Internship", "Hackathon", "Scholarship"],
        "career_goal": body.get("career_goal", ""),
    })

    v_token = create_email_verification_token(user["id"])
    email_res = send_email_notification(
        user["email"],
        "Verify your PathFinder email",
        f"Welcome {user['name']}! Your verification token is: {v_token}",
    )

    _sync_deadline_notifications(user)
    token = create_token(user["id"], user["email"])
    return jsonify({
        "token": token,
        "user": user,
        "email_verification": {
            "sent": email_res["sent"],
            "status": email_res["status"],
            "detail": email_res["detail"],
            "demo_token": None if email_res["sent"] else v_token,
        },
    }), 201


@app.post("/api/auth/login")
def login():
    body = request.get_json(silent=True) or {}
    email = (body.get("email") or "").strip().lower()
    password = body.get("password") or ""

    user = get_user_by_email(email, include_hash=True)
    if not user or not verify_password(password, user["password_hash"]):
        return jsonify({"error": "Invalid email or password."}), 401
    if not user.get("is_active", True):
        return jsonify({"error": "Your account has been deactivated by an administrator."}), 403

    user.pop("password_hash", None)
    _sync_deadline_notifications(user)
    token = create_token(user["id"], user["email"])
    return jsonify({"token": token, "user": user})


@app.post("/api/auth/google")
def google_signin():
    """Honest Google Sign-In handler — never fakes OAuth when Firebase client config is missing."""
    return jsonify({
        "configured": Config.firebase_configured(),
        "error": (
            "Google Sign-In requires Firebase Authentication client keys (VITE_FIREBASE_*) and Firebase Admin credentials. "
            "Use Email/Password registration or Demo Login while running in local SQLite mode."
        ),
    }), 501


@app.post("/api/auth/verify-email")
def verify_email():
    body = request.get_json(silent=True) or {}
    token = (body.get("token") or "").strip()
    if not token:
        return jsonify({"error": "Verification token is required."}), 400
    user = consume_email_verification_token(token)
    if not user:
        return jsonify({"error": "Invalid or expired verification token."}), 400
    return jsonify({"user": user, "message": "Email verified successfully!"})


@app.post("/api/auth/send-verification")
@require_auth
def send_verification():
    user = g.current_user
    if user.get("email_verified"):
        return jsonify({"message": "Your email is already verified.", "already_verified": True})
    v_token = create_email_verification_token(user["id"])
    res = send_email_notification(
        user["email"],
        "Verify your PathFinder email",
        f"Hi {user['name']}, enter this verification token inside PathFinder: {v_token}",
    )
    return jsonify({
        **res,
        "demo_token": None if res["sent"] else v_token,
    })


@app.post("/api/auth/forgot-password")
def forgot_password():
    body = request.get_json(silent=True) or {}
    email = (body.get("email") or "").strip().lower()
    if not EMAIL_RE.match(email):
        return jsonify({"error": "Please enter a valid email address."}), 400

    user = get_user_by_email(email)
    if not user:
        return jsonify({"error": "No account found with that email address."}), 404

    reset_token = create_password_reset_token(user["id"])
    email_res = send_email_notification(
        user["email"],
        "PathFinder — Password Reset",
        f"Hi {user['name']}, use this token within 1 hour to reset your password: {reset_token}",
    )
    return jsonify({
        "message": (
            "Password reset email sent! Check your inbox."
            if email_res["sent"]
            else "SMTP email is not configured in local demo mode. Use the generated reset token below to complete your reset."
        ),
        "email_sent": email_res["sent"],
        "demo_reset_token": None if email_res["sent"] else reset_token,
    })


@app.post("/api/auth/reset-password")
def reset_password():
    body = request.get_json(silent=True) or {}
    token = (body.get("token") or "").strip()
    new_password = body.get("new_password") or ""
    if not token:
        return jsonify({"error": "Reset token is required."}), 400
    if len(new_password) < 6:
        return jsonify({"error": "New password must be at least 6 characters."}), 400
    user_id = consume_password_reset_token(token)
    if not user_id:
        return jsonify({"error": "Invalid or expired reset token."}), 400
    update_user_password(user_id, hash_password(new_password))
    return jsonify({"message": "Password updated successfully. You can now sign in with your new password."})


@app.get("/api/auth/me")
@require_auth
def get_me():
    return jsonify({"user": g.current_user, "backend_mode": get_backend_mode()})


# ---- Profile ----
@app.get("/api/profile")
@require_auth
def get_profile():
    return jsonify({"profile": g.current_user})


@app.put("/api/profile")
@require_auth
def update_profile():
    body = request.get_json(silent=True) or {}
    if "name" in body and len(str(body["name"]).strip()) < 2:
        return jsonify({"error": "Name must be at least 2 characters."}), 400
    # Prevent role/verified self-escalation
    for forbidden in ("role", "email_verified", "is_active"):
        body.pop(forbidden, None)
    updated = update_user_profile(g.current_user["id"], body)
    _sync_deadline_notifications(updated)
    return jsonify({"profile": updated, "message": "Profile saved. Recommendations and eligibility updated."})


# ---- Student Dashboard ----
@app.get("/api/dashboard")
@require_auth
def dashboard():
    user = g.current_user
    lang = _lang_param(user)
    _sync_deadline_notifications(user)

    opps = list_opportunities(include_archived=False)
    enriched, rec_bundle = _enrich_opportunities_for_user(opps, user, include_expired=False, lang=lang)
    saved = get_saved_records(user["id"])
    saved_ids = {r["opportunity_id"] for r in saved}
    apps = list_applications(user["id"])
    notifs = [translate_notification(n, lang) for n in list_notifications(user["id"])]
    skill_gap = analyze_skill_gaps(user, opps)

    safe_opps = [o for o in enriched if o.get("verification_status") != "flagged_suspicious"]
    status_counts = {s: 0 for s in VALID_APPLICATION_STATUSES}
    status_counts["Saved"] = len(saved)
    for a in apps:
        if a["status"] in status_counts and a["status"] != "Saved":
            status_counts[a["status"]] += 1

    checks = [
        bool(user.get("name")), bool(user.get("college")), bool(user.get("degree")),
        bool(user.get("branch")), bool(user.get("academic_year")), user.get("cgpa") is not None,
        bool(user.get("location")), len(user.get("skills") or []) >= 2, len(user.get("interests") or []) >= 1,
    ]
    completeness = round((sum(1 for c in checks if c) / len(checks)) * 100)

    return jsonify({
        "user": user,
        "lang": lang,
        "profile_completeness": completeness,
        "kpis": {
            "total_matching_opportunities": sum(1 for o in safe_opps if (o.get("match_percentage") or 0) >= 50),
            "total_active_opportunities": len(enriched),
            "closing_soon_count": sum(1 for o in safe_opps if o.get("is_closing_soon")),
            "ongoing_count": sum(1 for o in safe_opps if o.get("is_ongoing")),
            "saved_count": len(saved),
            "applications_count": len(apps),
            "skill_progress_percent": skill_gap["progress_percent"],
            "unread_notifications": sum(1 for n in notifs if not n["is_read"]),
        },
        "recommended_opportunities": safe_opps[:4],
        "hackathons": [o for o in safe_opps if o["category"] == "Hackathon"][:4],
        "workshops": [o for o in safe_opps if o["category"] == "Workshop"][:4],
        "internships": [o for o in safe_opps if o["category"] == "Internship"][:4],
        "scholarships": [o for o in safe_opps if o["category"] == "Scholarship"][:4],
        "jobs": [o for o in safe_opps if o["category"] == "Job"][:4],
        "closing_soon": sorted(
            [o for o in safe_opps if o.get("days_left") is not None and 0 <= o["days_left"] <= 7],
            key=lambda x: x["days_left"],
        )[:6],
        "saved_preview": [o for o in enriched if o["id"] in saved_ids][:4],
        "application_status_counts": status_counts,
        "skill_summary": {
            "progress_percent": skill_gap["progress_percent"],
            "matched_count": skill_gap["matched_count"],
            "missing_count": skill_gap["missing_count"],
            "top_missing": skill_gap["missing_skills"][:4],
        },
        "recent_notifications": notifs[:5],
        "ml_engine": rec_bundle["engine"] if rec_bundle else "pure-python-tfidf",
        "translation_engine": translation_engine_status(),
        "backend_mode": get_backend_mode(),
    })


# ---- Opportunities Discovery & Details (9 Filters + Multilingual) ----
@app.get("/api/opportunities")
def get_opportunities():
    user = get_optional_user()
    lang = _lang_param(user)

    q = (request.args.get("q") or "").strip().lower()
    category = (request.args.get("category") or "All").strip()
    location = (request.args.get("location") or "").strip().lower()
    mode_filter = (request.args.get("mode") or "all").strip().lower()
    paid_filter = (request.args.get("paid") or "all").strip().lower()
    timeline_filter = (request.args.get("timeline") or "active").strip().lower()
    deadline_filter = (request.args.get("deadline") or "all").strip().lower()
    skill_filter = (request.args.get("skill") or "").strip().lower()
    lang_filter = (request.args.get("opp_language") or "all").strip().lower()
    verification_filter = (request.args.get("verification") or "all").strip().lower()
    eligible_only = request.args.get("eligible_only", "").lower() in ("1", "true", "yes")
    sort_by = (request.args.get("sort") or ("match" if user else "deadline")).strip().lower()

    include_archived = timeline_filter in ("all_incl_expired", "expired") or deadline_filter == "expired"
    opps = list_opportunities(include_archived=include_archived)
    include_expired = include_archived
    items, rec_bundle = _enrich_opportunities_for_user(opps, user, include_expired=include_expired, lang=lang)

    filtered = []
    for o in items:
        if category and category.lower() != "all" and o["category"].lower() != category.lower():
            continue
        if q:
            hay = " ".join([
                o["title"], o.get("original_title", ""), o["organization"], o["category"],
                o["location"], o["description"], o.get("original_description", ""),
                o.get("source_platform", ""), " ".join(o.get("required_skills") or []),
                " ".join(o.get("tags") or []),
            ]).lower()
            if q not in hay:
                continue
        if location and location != "all":
            if location not in o["location"].lower() and location not in o["mode"].lower():
                continue
        if mode_filter and mode_filter != "all":
            if mode_filter not in o["mode"].lower():
                continue
        if paid_filter == "paid" and not o.get("paid"):
            continue
        if paid_filter == "unpaid" and o.get("paid"):
            continue
        if skill_filter and skill_filter != "all":
            all_sk = " ".join((o.get("required_skills") or []) + (o.get("preferred_skills") or [])).lower()
            if skill_filter not in all_sk:
                continue
        if lang_filter and lang_filter != "all" and o.get("language", "en").lower() != lang_filter:
            continue

        # Timeline filter: ongoing | upcoming | closing_soon | expired | active | all_incl_expired
        if timeline_filter == "ongoing" and not o.get("is_ongoing"):
            continue
        elif timeline_filter == "upcoming" and not o.get("is_upcoming"):
            continue
        elif timeline_filter == "closing_soon" and not o.get("is_closing_soon"):
            continue
        elif timeline_filter == "expired" and not o.get("is_expired"):
            continue
        elif timeline_filter == "active" and o.get("is_expired"):
            continue

        dl = o.get("days_left")
        if deadline_filter == "urgent" and (dl is None or dl < 0 or dl > 7):
            continue
        elif deadline_filter == "month" and (dl is None or dl < 0 or dl > 30):
            continue
        elif deadline_filter == "expired" and not o.get("is_expired"):
            continue

        if verification_filter == "hide_flagged" and o.get("verification", {}).get("is_flagged"):
            continue
        elif verification_filter == "verified_only" and not o.get("is_verified_source"):
            continue
        elif verification_filter == "flagged_only" and not o.get("verification", {}).get("is_flagged"):
            continue

        if eligible_only and user and not (o.get("eligibility") or {}).get("eligible"):
            continue

        filtered.append(o)

    if sort_by == "match" and user:
        filtered.sort(key=lambda x: (x.get("match_percentage") or 0), reverse=True)
    elif sort_by == "deadline":
        filtered.sort(key=lambda x: (x["days_left"] if x["days_left"] is not None and x["days_left"] >= 0 else 9999))
    elif sort_by == "recent":
        filtered.sort(key=lambda x: x.get("last_updated") or "", reverse=True)

    all_active = list_opportunities(include_archived=False)
    locations = sorted({o["location"] for o in all_active if o.get("location")})
    skills = sorted({sk for o in all_active for sk in (o.get("required_skills") or [])})
    return jsonify({
        "opportunities": filtered,
        "total": len(filtered),
        "available_locations": locations,
        "available_skills": skills,
        "lang": lang,
        "translation_engine": translation_engine_status(),
        "ml_engine": rec_bundle["engine"] if rec_bundle else None,
        "contains_sample_data": any(o.get("is_sample") for o in filtered),
    })


@app.get("/api/opportunities/<opp_id>")
def get_opportunity_detail(opp_id: str):
    opp = get_opportunity(opp_id)
    if not opp:
        return jsonify({"error": "Opportunity not found."}), 404

    user = get_optional_user()
    lang = _lang_param(user)
    if user:
        all_opps = list_opportunities(include_archived=True)
        rec_bundle = recommend_opportunities(user, all_opps, include_expired=True)
        matched_entry = next((r for r in rec_bundle["recommendations"] if r["id"] == opp_id), opp)
        saved_map = {r["opportunity_id"]: r for r in get_saved_records(user["id"])}
        app_map = {a["opportunity_id"]: a for a in list_applications(user["id"])}
        detail = translate_opportunity({
            **matched_entry,
            "is_saved": opp_id in saved_map,
            "saved_note": saved_map[opp_id]["note"] if opp_id in saved_map else "",
            "application": app_map.get(opp_id),
        }, lang)
        alternatives = [
            translate_opportunity(r, lang)
            for r in rec_bundle["recommendations"]
            if r["id"] != opp_id
            and not r.get("is_expired")
            and r["eligibility"]["eligible"]
            and r.get("verification_status") != "flagged_suspicious"
        ][:4]
        return jsonify({
            "opportunity": detail,
            "alternatives": alternatives,
            "ml_engine": rec_bundle["engine"],
            "translation_engine": translation_engine_status(),
        })

    return jsonify({
        "opportunity": translate_opportunity(opp, lang),
        "alternatives": [],
        "ml_engine": None,
        "translation_engine": translation_engine_status(),
    })


@app.post("/api/opportunities/<opp_id>/report")
@require_auth
def report_opportunity(opp_id: str):
    if not get_opportunity(opp_id):
        return jsonify({"error": "Opportunity not found."}), 404
    body = request.get_json(silent=True) or {}
    reason = (body.get("reason") or "").strip()
    if not reason:
        return jsonify({"error": "Please choose a reason for reporting this listing."}), 400
    rep = create_report(g.current_user["id"], opp_id, reason, body.get("details", ""))
    return jsonify({"report": rep, "message": "Thank you! This listing has been sent to administrators for review."}), 201


@app.post("/api/opportunities/verify-preview")
def verify_preview():
    body = request.get_json(silent=True) or {}
    existing = list_opportunities(include_archived=True)
    result = audit_opportunity({**body, "is_sample": False}, existing_opportunities=existing)
    return jsonify({"verification": result})


# ---- AI Recommendations ----
@app.get("/api/recommendations")
@require_auth
def recommendations():
    user = g.current_user
    lang = _lang_param(user)
    category = (request.args.get("category") or "All").strip()
    opps = list_opportunities(include_archived=False)
    rec_bundle = recommend_opportunities(user, opps, include_expired=False)
    saved_ids = {r["opportunity_id"] for r in get_saved_records(user["id"])}
    app_map = {a["opportunity_id"]: a for a in list_applications(user["id"])}

    items = []
    for r in rec_bundle["recommendations"]:
        if category.lower() != "all" and r["category"].lower() != category.lower():
            continue
        items.append(translate_opportunity({**r, "is_saved": r["id"] in saved_ids, "application": app_map.get(r["id"])}, lang))

    return jsonify({
        "engine": rec_bundle["engine"],
        "weights": rec_bundle["weights"],
        "profile_signals_used": rec_bundle["profile_signals_used"],
        "recommendations": items,
        "total": len(items),
    })


# ---- Eligibility Checker ----
@app.get("/api/eligibility")
@require_auth
def eligibility_all():
    user = g.current_user
    lang = _lang_param(user)
    opps = list_opportunities(include_archived=False)
    rec_bundle = recommend_opportunities(user, opps, include_expired=True)
    results = []
    for item in rec_bundle["recommendations"]:
        t = translate_opportunity(item, lang)
        results.append({
            "opportunity_id": t["id"],
            "title": t["title"],
            "organization": t["organization"],
            "category": t["category"],
            "deadline": t["deadline"],
            "days_left": t["days_left"],
            "timeline_status": t["timeline_status"],
            "match_percentage": t["match_percentage"],
            "verification_status": t["verification_status"],
            "verification_label": t["verification_label"],
            "eligibility": t["eligibility"],
        })
    return jsonify({
        "results": results,
        "summary": {
            "eligible": sum(1 for r in results if r["eligibility"]["status"] == "Eligible"),
            "missing_info": sum(1 for r in results if r["eligibility"]["status"] == "Profile Information Missing"),
            "not_eligible": sum(1 for r in results if r["eligibility"]["status"] == "Not Eligible"),
        },
    })


@app.post("/api/eligibility/check")
@require_auth
def eligibility_single():
    body = request.get_json(silent=True) or {}
    opp_id = body.get("opportunity_id")
    opp = get_opportunity(opp_id) if opp_id else None
    if not opp:
        return jsonify({"error": "Opportunity not found."}), 404

    user = g.current_user
    lang = _lang_param(user)
    result = check_eligibility(user, opp)
    all_opps = list_opportunities(include_archived=False)
    rec_bundle = recommend_opportunities(user, all_opps, include_expired=False)
    alternatives = [
        translate_opportunity({
            "id": r["id"], "title": r["title"], "organization": r["organization"],
            "category": r["category"], "location": r["location"], "deadline": r["deadline"],
            "days_left": r["days_left"], "match_percentage": r["match_percentage"],
            "timeline_status": r["timeline_status"],
            "verification_label": r["verification_label"],
            "eligibility_status": r["eligibility"]["status"],
        }, lang)
        for r in rec_bundle["recommendations"]
        if r["id"] != opp_id
        and r["eligibility"]["eligible"]
        and r.get("verification_status") != "flagged_suspicious"
    ][:4]

    return jsonify({
        "opportunity": translate_opportunity(opp, lang),
        "eligibility": result,
        "alternatives": alternatives,
    })


# ---- Skill Gap Analysis ----
@app.get("/api/skill-gap")
@require_auth
def skill_gap():
    user = g.current_user
    opp_id = request.args.get("opportunity_id") or ""
    category = request.args.get("category") or ""
    opps = list_opportunities(include_archived=False)
    target = get_opportunity(opp_id) if opp_id else None
    analysis = analyze_skill_gaps(user, opps, target_opportunity=target, category=category)
    return jsonify({
        **analysis,
        "available_opportunities": [
            {"id": o["id"], "title": o["title"], "organization": o["organization"], "category": o["category"]}
            for o in opps if not o.get("is_expired")
        ],
    })


@app.post("/api/skill-gap/mark-learned")
@require_auth
def mark_skill_learned():
    body = request.get_json(silent=True) or {}
    skill = (body.get("skill") or "").strip()
    if not skill:
        return jsonify({"error": "Skill name is required."}), 400
    user = g.current_user
    current_skills = list(user.get("skills") or [])
    completed = list(user.get("completed_learning_skills") or [])
    if all(s.lower() != skill.lower() for s in current_skills):
        current_skills.append(skill)
    if all(s.lower() != skill.lower() for s in completed):
        completed.append(skill)
    updated = update_user_profile(user["id"], {"skills": current_skills, "completed_learning_skills": completed})
    return jsonify({"profile": updated, "message": f"Added '{skill}' to your profile skills. Matches updated!"})


# ---- Saved Opportunities ----
@app.get("/api/saved")
@require_auth
def get_saved():
    user = g.current_user
    lang = _lang_param(user)
    saved_records = get_saved_records(user["id"])
    opps = list_opportunities(include_archived=True)
    rec_bundle = recommend_opportunities(user, opps, include_expired=True)
    rec_map = {r["id"]: r for r in rec_bundle["recommendations"]}
    app_map = {a["opportunity_id"]: a for a in list_applications(user["id"])}
    items = []
    for rec in saved_records:
        detail = rec_map.get(rec["opportunity_id"])
        if detail:
            items.append(translate_opportunity({
                **detail, "saved_note": rec["note"], "saved_at": rec["saved_at"],
                "application": app_map.get(rec["opportunity_id"]),
            }, lang))
    return jsonify({"saved": items, "total": len(items)})


@app.post("/api/saved")
@require_auth
def add_saved():
    body = request.get_json(silent=True) or {}
    opp_id = body.get("opportunity_id")
    if not opp_id or not get_opportunity(opp_id):
        return jsonify({"error": "Valid opportunity_id is required."}), 404
    rec = save_opportunity(g.current_user["id"], opp_id, body.get("note", ""))
    _sync_deadline_notifications(g.current_user)
    return jsonify({"saved": rec, "message": "Opportunity bookmarked."}), 201


@app.delete("/api/saved/<opp_id>")
@require_auth
def remove_saved(opp_id: str):
    unsave_opportunity(g.current_user["id"], opp_id)
    return jsonify({"message": "Removed from saved opportunities."})


# ---- Application Tracker (with Mandatory Resume on Internship & Job) ----
def _attach_resume_meta(app_record: dict) -> dict:
    rid = app_record.get("resume_id")
    if not rid:
        return {**app_record, "resume": None}
    rec = get_resume_by_id(rid)
    if not rec:
        return {**app_record, "resume": None}
    return {
        **app_record,
        "resume": {
            "id": rec["id"],
            "file_name": rec["file_name"],
            "file_type": rec["file_type"],
            "extension": rec["extension"],
            "file_size": rec["file_size"],
            "storage_provider": rec["storage_provider"],
            "uploaded_at": rec["uploaded_at"],
        },
    }


@app.get("/api/applications")
@require_auth
def get_applications():
    user = g.current_user
    lang = _lang_param(user)
    apps = list_applications(user["id"])
    opp_map = {o["id"]: o for o in list_opportunities(include_archived=True)}
    enriched = []
    for a in apps:
        opp = opp_map.get(a["opportunity_id"])
        enriched.append(_attach_resume_meta({
            **a,
            "opportunity": translate_opportunity(opp, lang) if opp else None,
            "days_left": opp["days_left"] if opp else None,
        }))
    return jsonify({"applications": enriched, "statuses": VALID_APPLICATION_STATUSES, "total": len(enriched)})


@app.post("/api/applications")
@require_auth
def create_application():
    body = request.get_json(silent=True) or {}
    opp_id = body.get("opportunity_id")
    opp = get_opportunity(opp_id) if opp_id else None
    if not opp:
        return jsonify({"error": "Valid opportunity_id is required."}), 404
    status = body.get("status") or "Applied"
    if status not in VALID_APPLICATION_STATUSES:
        return jsonify({"error": f"Invalid status. Choose from: {', '.join(VALID_APPLICATION_STATUSES)}."}), 400
    notes = (body.get("notes") or "").strip()
    resume_id = (body.get("resume_id") or "").strip() or None

    # Validate resume ownership if provided
    if resume_id:
        res_rec = get_resume_by_id(resume_id)
        if not res_rec or res_rec["user_id"] != g.current_user["id"]:
            return jsonify({"error": "Selected resume was not found or does not belong to your account."}), 403

    # Enforce mandatory resume for Internship & Job applications
    requires_resume = opp["category"].lower() in ("internship", "job") and status != "Saved"
    if requires_resume and not resume_id:
        return jsonify({
            "error": f"A valid resume (PDF, DOC, or DOCX, max 200 MB) is mandatory to apply for this {opp['category']}.",
            "resume_required": True,
        }), 400

    app_record = upsert_application(
        g.current_user["id"],
        opp_id,
        status=status,
        notes=notes,
        resume_id=resume_id,
    )
    _sync_deadline_notifications(g.current_user)
    insert_notifications(g.current_user["id"], [{
        "dedupe_key": f"applied:{opp_id}:{datetime.utcnow().strftime('%Y%m%d%H%M')}",
        "type": "application",
        "priority": "low",
        "title": f"Application Logged: {opp['title']}",
        "message": f"Tracked under '{status}' for {opp['organization']}. Remember to complete submission before {opp['deadline']}.",
        "opportunity_id": opp_id,
        "due_date": opp["deadline"],
        "is_read": False,
    }])
    return jsonify({
        "application": _attach_resume_meta({**app_record, "opportunity": opp}),
        "message": f"Application submitted and tracked as '{status}'!",
    }), 201


# ==========================================================================
# Resume Upload, Preview, Download & Management (Max 200 MB, Auth-Protected)
# ==========================================================================
@app.get("/api/resumes/storage-status")
def resume_storage_status():
    return jsonify(storage_backend_status())


@app.get("/api/resumes/me")
@require_auth
def get_my_resumes():
    user = g.current_user
    profile_resume = get_profile_resume(user["id"])
    all_resumes = list_user_resumes(user["id"])
    return jsonify({
        "profile_resume": profile_resume,
        "resumes": all_resumes,
        "storage": storage_backend_status(),
    })


@app.post("/api/resumes/upload")
@require_auth
def upload_resume():
    if "file" not in request.files:
        return jsonify({"error": "No file part received. Please choose a PDF, DOC, or DOCX file."}), 400
    uploaded = request.files["file"]
    if not uploaded or not uploaded.filename:
        return jsonify({"error": "No file selected. Please choose a PDF, DOC, or DOCX file."}), 400

    scope = (request.form.get("scope") or "profile").strip().lower()
    if scope not in ("profile", "application"):
        scope = "profile"
    opportunity_id = (request.form.get("opportunity_id") or "").strip() or None
    if scope == "application" and opportunity_id and not get_opportunity(opportunity_id):
        return jsonify({"error": "Referenced opportunity not found."}), 404

    ok, err_msg, meta = validate_resume_stream(uploaded.filename, uploaded.stream)
    if not ok:
        return jsonify({"error": err_msg}), 400

    # Replace previous profile resume blob when uploading a new profile resume
    old_profile = get_profile_resume(g.current_user["id"]) if scope == "profile" else None

    try:
        stored = save_resume_file(g.current_user["id"], uploaded.stream, meta, scope=scope)
        record = save_resume_record(
            stored,
            opportunity_id=opportunity_id,
            is_current_profile=(scope == "profile"),
        )
    except Exception as exc:
        return jsonify({"error": f"Failed to store resume securely: {exc}"}), 500

    if old_profile:
        delete_resume_blob(old_profile)
        delete_resume_record(old_profile["id"])

    return jsonify({
        "resume": {
            "id": record["id"],
            "file_name": record["file_name"],
            "file_type": record["file_type"],
            "extension": record["extension"],
            "file_size": record["file_size"],
            "scope": record["scope"],
            "opportunity_id": record["opportunity_id"],
            "storage_provider": record["storage_provider"],
            "uploaded_at": record["uploaded_at"],
        },
        "storage": storage_backend_status(),
        "message": f"Resume '{record['file_name']}' uploaded securely.",
    }), 201


@app.get("/api/resumes/<resume_id>/download")
@require_auth
def download_resume(resume_id: str):
    rec = get_resume_by_id(resume_id)
    if not rec:
        return jsonify({"error": "Resume not found."}), 404
    # Strict access control: only owning student or admin
    if rec["user_id"] != g.current_user["id"] and g.current_user.get("role") != "admin":
        return jsonify({"error": "You do not have permission to access this resume."}), 403

    inline = request.args.get("inline", "").lower() in ("1", "true", "yes")
    raw_bytes, local_path, err = open_resume_bytes(rec)
    if err:
        return jsonify({"error": err}), 404

    if raw_bytes is not None:
        return send_file(
            io.BytesIO(raw_bytes),
            mimetype=rec["file_type"],
            as_attachment=not inline,
            download_name=rec["file_name"],
        )
    return send_file(
        local_path,
        mimetype=rec["file_type"],
        as_attachment=not inline,
        download_name=rec["file_name"],
    )


@app.delete("/api/resumes/<resume_id>")
@require_auth
def delete_resume(resume_id: str):
    rec = get_resume_by_id(resume_id)
    if not rec:
        return jsonify({"error": "Resume not found."}), 404
    if rec["user_id"] != g.current_user["id"] and g.current_user.get("role") != "admin":
        return jsonify({"error": "You do not have permission to delete this resume."}), 403

    delete_resume_blob(rec)
    delete_resume_record(resume_id)
    return jsonify({"message": f"Resume '{rec['file_name']}' deleted securely."})


@app.patch("/api/applications/<app_id>")
@require_auth
def update_application(app_id: str):
    body = request.get_json(silent=True) or {}
    status = body.get("status")
    if status and status not in VALID_APPLICATION_STATUSES:
        return jsonify({"error": f"Status must be one of: {', '.join(VALID_APPLICATION_STATUSES)}."}), 400
    updated = update_application_by_id(g.current_user["id"], app_id, status=status, notes=body.get("notes"))
    if not updated:
        return jsonify({"error": "Application record not found."}), 404
    opp = get_opportunity(updated["opportunity_id"])
    return jsonify({"application": {**updated, "opportunity": opp}, "message": f"Application updated to '{updated['status']}'."})


@app.delete("/api/applications/<app_id>")
@require_auth
def remove_application(app_id: str):
    if not delete_application(g.current_user["id"], app_id):
        return jsonify({"error": "Application not found."}), 404
    return jsonify({"message": "Application removed from tracker."})


# ---- Notifications & Calendar ----
@app.get("/api/notifications")
@require_auth
def get_notifications():
    user = g.current_user
    lang = _lang_param(user)
    _sync_deadline_notifications(user)
    notifs = [translate_notification(n, lang) for n in list_notifications(user["id"])]

    opps = list_opportunities(include_archived=False)
    saved_ids = {r["opportunity_id"] for r in get_saved_records(user["id"])}
    applied_map = {a["opportunity_id"]: a["status"] for a in list_applications(user["id"])}
    calendar_events = []
    for o in opps:
        if o["days_left"] is not None and o["days_left"] < -7:
            continue
        t = translate_opportunity(o, lang)
        relation = "applied" if o["id"] in applied_map else ("saved" if o["id"] in saved_ids else "open")
        urgency = "expired" if o["is_expired"] else ("urgent" if (o["days_left"] is not None and o["days_left"] <= 3) else ("soon" if (o["days_left"] is not None and o["days_left"] <= 7) else "upcoming"))
        calendar_events.append({
            "opportunity_id": t["id"],
            "title": t["title"],
            "organization": t["organization"],
            "category": t["category"],
            "deadline": t["deadline"],
            "days_left": t["days_left"],
            "relation": relation,
            "application_status": applied_map.get(o["id"]),
            "urgency": urgency,
            "timeline_status": t["timeline_status"],
            "verification_status": t["verification_status"],
        })

    return jsonify({
        "notifications": notifs,
        "unread_count": sum(1 for n in notifs if not n["is_read"]),
        "calendar_events": sorted(calendar_events, key=lambda x: x["deadline"]),
        "channels": notification_channel_status(),
        "lang": lang,
    })


@app.post("/api/notifications/<notif_id>/read")
@require_auth
def mark_read(notif_id: str):
    body = request.get_json(silent=True) or {}
    mark_notification_read(g.current_user["id"], notif_id, bool(body.get("is_read", True)))
    return jsonify({"ok": True})


@app.post("/api/notifications/mark-all-read")
@require_auth
def mark_all_read():
    mark_all_notifications_read(g.current_user["id"])
    return jsonify({"ok": True, "message": "All notifications marked as read."})


@app.post("/api/notifications/send-email-digest")
@require_auth
def send_email_digest():
    user = g.current_user
    opps = list_opportunities(include_archived=False)
    today = date.today()
    urgent = [
        o for o in opps
        if parse_date(o["deadline"]) and 0 <= (parse_date(o["deadline"]) - today).days <= int(user.get("reminder_days_before") or 7)
        and o.get("verification_status") != "flagged_suspicious"
    ]
    lines = [f"Hi {user['name']},", "", "Upcoming PathFinder deadlines:", ""]
    for o in urgent[:8]:
        lines.append(f"- {o['title']} ({o['organization']}) — Due {o['deadline']} [{o['category']}]")
    result = send_email_notification(user["email"], "PathFinder: Upcoming Deadlines", "\n".join(lines))
    return jsonify(result), (200 if result["sent"] or result["status"] == "not_configured" else 502)


# ==========================================================================
# Admin Dashboard APIs (Strictly guarded by server-side @require_admin)
# ==========================================================================
@app.get("/api/admin/overview")
@require_admin
def admin_overview():
    all_opps = list_opportunities(include_archived=True)
    users = list_all_users()
    reports = list_reports()
    langs = list_languages(enabled_only=False)
    return jsonify({
        "kpis": {
            "total_opportunities": len(all_opps),
            "active_opportunities": sum(1 for o in all_opps if not o.get("is_expired") and not o.get("is_archived")),
            "verified_sources": sum(1 for o in all_opps if o.get("is_verified_source")),
            "expired_unarchived": sum(1 for o in all_opps if o.get("is_expired") and not o.get("is_archived")),
            "archived_opportunities": sum(1 for o in all_opps if o.get("is_archived")),
            "flagged_opportunities": sum(1 for o in all_opps if o.get("verification", {}).get("is_flagged")),
            "total_users": len(users),
            "student_users": sum(1 for u in users if u.get("role") == "student"),
            "pending_reports": sum(1 for r in reports if r.get("status") == "pending"),
            "enabled_languages": sum(1 for l in langs if l.get("enabled")),
        },
        "translation_engine": translation_engine_status(),
        "backend_mode": get_backend_mode(),
    })


@app.get("/api/admin/opportunities")
@require_admin
def admin_list_opportunities():
    return jsonify({"opportunities": list_opportunities(include_archived=True)})


@app.post("/api/admin/opportunities")
@require_admin
def admin_create_opportunity():
    body = request.get_json(silent=True) or {}
    for req in ("title", "organization", "category", "deadline"):
        if not str(body.get(req) or "").strip():
            return jsonify({"error": f"Field '{req}' is required."}), 400
    if not parse_date(body["deadline"]):
        return jsonify({"error": "Deadline must be YYYY-MM-DD."}), 400
    opp = create_opportunity(body, is_admin_verified=bool(body.get("is_verified_source", False)))
    return jsonify({"opportunity": opp, "message": "Opportunity added."}), 201


@app.put("/api/admin/opportunities/<opp_id>")
@require_admin
def admin_edit_opportunity(opp_id: str):
    body = request.get_json(silent=True) or {}
    updated = update_opportunity(opp_id, body)
    if not updated:
        return jsonify({"error": "Opportunity not found."}), 404
    return jsonify({"opportunity": updated, "message": "Opportunity updated."})


@app.post("/api/admin/opportunities/<opp_id>/verify")
@require_admin
def admin_verify_opportunity(opp_id: str):
    body = request.get_json(silent=True) or {}
    verified = bool(body.get("is_verified_source", True))
    updated = update_opportunity(opp_id, {"is_verified_source": verified, "is_sample": False if verified else get_opportunity(opp_id)["is_sample"]})
    if not updated:
        return jsonify({"error": "Opportunity not found."}), 404
    return jsonify({"opportunity": updated, "message": "Source marked as verified." if verified else "Verification mark removed."})


@app.delete("/api/admin/opportunities/<opp_id>")
@require_admin
def admin_delete_opportunity(opp_id: str):
    if not delete_opportunity(opp_id):
        return jsonify({"error": "Opportunity not found."}), 404
    return jsonify({"message": "Opportunity permanently removed."})


@app.post("/api/admin/opportunities/archive-expired")
@require_admin
def admin_archive_expired():
    count = archive_expired_opportunities()
    return jsonify({"archived_count": count, "message": f"Archived {count} expired listing(s)."})


@app.get("/api/admin/users")
@require_admin
def admin_get_users():
    return jsonify({"users": list_all_users()})


@app.patch("/api/admin/users/<user_id>")
@require_admin
def admin_patch_user(user_id: str):
    body = request.get_json(silent=True) or {}
    # Prevent admin locking themselves out
    if user_id == g.current_user["id"] and body.get("is_active") is False:
        return jsonify({"error": "You cannot deactivate your own admin account."}), 400
    updated = admin_update_user(user_id, body)
    if not updated:
        return jsonify({"error": "User not found."}), 404
    return jsonify({"user": updated, "message": "Account updated."})


@app.get("/api/admin/reports")
@require_admin
def admin_get_reports():
    return jsonify({"reports": list_reports()})


@app.patch("/api/admin/reports/<report_id>")
@require_admin
def admin_patch_report(report_id: str):
    body = request.get_json(silent=True) or {}
    status = body.get("status", "reviewed")
    updated = update_report(report_id, status, body.get("admin_note", ""))
    if not updated:
        return jsonify({"error": "Report not found or invalid status."}), 400
    return jsonify({"report": updated, "message": f"Report marked as '{status}'."})


@app.get("/api/admin/languages")
@require_admin
def admin_get_languages():
    return jsonify({"languages": list_languages(enabled_only=False)})


@app.post("/api/admin/languages")
@require_admin
def admin_add_language():
    body = request.get_json(silent=True) or {}
    if not (body.get("code") and body.get("name") and body.get("native_name")):
        return jsonify({"error": "code, name, and native_name are required."}), 400
    lang = upsert_language(body["code"], body["name"], body["native_name"], bool(body.get("enabled", True)))
    return jsonify({"language": lang, "message": f"Language '{lang['name']}' saved."}), 201


@app.patch("/api/admin/languages/<code>")
@require_admin
def admin_toggle_language(code: str):
    body = request.get_json(silent=True) or {}
    lang = toggle_language(code, bool(body.get("enabled", True)))
    if not lang:
        return jsonify({"error": "Language not found."}), 404
    return jsonify({"language": lang, "message": f"{lang['name']} {'enabled' if lang['enabled'] else 'disabled'}."})


@app.errorhandler(413)
def payload_too_large(_err):
    return jsonify({
        "error": f"File exceeds the maximum allowed upload size of {MAX_RESUME_BYTES // (1024 * 1024)} MB."
    }), 413


@app.errorhandler(404)
def not_found(_err):
    return jsonify({"error": "API endpoint not found."}), 404


@app.errorhandler(500)
def server_error(err):
    return jsonify({"error": f"Internal server error: {err}"}), 500


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    debug = os.environ.get("FLASK_DEBUG", "false").lower() == "true"
    app.run(host="0.0.0.0", port=port, debug=debug)
