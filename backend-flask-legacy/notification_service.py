"""Deadline reminder generation & optional real SMTP email dispatch."""
import smtplib
from datetime import date, datetime
from email.message import EmailMessage
from config import Config
from verification_service import parse_date


def build_deadline_notifications(
    opportunities: list[dict],
    saved_ids: set[str],
    applied_ids: set[str],
    existing_keys: set[str],
    reminder_days: int = 7,
    today: date | None = None,
) -> list[dict]:
    """Generate real deadline reminder notifications for saved, applied, and urgent opportunities."""
    today = today or date.today()
    new_notifications = []

    for opp in opportunities:
        if opp.get("verification_status") == "expired":
            continue
        d = parse_date(opp.get("deadline", ""))
        if not d:
            continue
        days_left = (d - today).days
        if days_left < 0 or days_left > max(reminder_days, 14):
            continue

        oid = opp.get("id")
        is_saved = oid in saved_ids
        is_applied = oid in applied_ids

        # Only generate notifications for saved/applied opportunities or very urgent (<= 3 days) active ones
        if not (is_saved or is_applied or days_left <= 3):
            continue

        urgency = "urgent" if days_left <= 3 else ("soon" if days_left <= 7 else "upcoming")
        dedupe_key = f"deadline:{oid}:{urgency}"
        if dedupe_key in existing_keys:
            continue

        context_tag = "Applied" if is_applied else ("Saved" if is_saved else "Urgent")
        when_text = "today" if days_left == 0 else (f"in {days_left} day" if days_left == 1 else f"in {days_left} days")
        title = f"{context_tag} Deadline {when_text.capitalize()}: {opp.get('title')}"
        message = (
            f"{opp.get('organization')} ({opp.get('category')}) closes on {opp.get('deadline')} "
            f"({when_text}). Review requirements and submit before the cutoff."
        )

        new_notifications.append({
            "dedupe_key": dedupe_key,
            "type": "deadline",
            "priority": "high" if urgency == "urgent" else ("medium" if urgency == "soon" else "low"),
            "title": title,
            "message": message,
            "opportunity_id": oid,
            "due_date": opp.get("deadline"),
            "days_left": days_left,
            "is_read": False,
            "created_at": datetime.utcnow().isoformat() + "Z",
        })

    return new_notifications


def send_email_notification(to_email: str, subject: str, body: str) -> dict:
    """Attempt real SMTP delivery if configured; honestly report not_configured otherwise."""
    if not Config.smtp_configured():
        return {
            "sent": False,
            "status": "not_configured",
            "detail": "SMTP email credentials are not configured in backend environment variables.",
        }
    if not to_email:
        return {"sent": False, "status": "error", "detail": "Recipient email address is empty."}

    try:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = Config.SMTP_FROM or Config.SMTP_USER
        msg["To"] = to_email
        msg.set_content(body)

        with smtplib.SMTP(Config.SMTP_HOST, Config.SMTP_PORT, timeout=10) as server:
            server.starttls()
            server.login(Config.SMTP_USER, Config.SMTP_PASSWORD)
            server.send_message(msg)
        return {"sent": True, "status": "sent", "detail": f"Email sent to {to_email}."}
    except Exception as exc:
        return {"sent": False, "status": "error", "detail": f"SMTP error: {exc}"}


def notification_channel_status() -> dict:
    return {
        "in_app": {"configured": True, "label": "Active (SQLite/Firestore)"},
        "email_smtp": {
            "configured": Config.smtp_configured(),
            "label": "Configured" if Config.smtp_configured() else "Not configured (set SMTP_* env vars)",
        },
        "fcm_push": {
            "configured": bool(Config.firebase_configured() and Config.FCM_ENABLED),
            "label": (
                "Configured"
                if (Config.firebase_configured() and Config.FCM_ENABLED)
                else "Not configured (set Firebase Admin credentials & FCM_ENABLED=true)"
            ),
        },
    }
