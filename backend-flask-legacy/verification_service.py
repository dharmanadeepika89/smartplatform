import hashlib
import re
from datetime import date, datetime
from urllib.parse import urlparse

SUSPICIOUS_TERMS = [
    "registration fee",
    "pay rs",
    "pay ₹",
    "guaranteed job",
    "guaranteed placement",
    "whatsapp only",
    "telegram only",
    "send money",
    "refundable deposit",
    "urgent wire",
    "100% placement fee",
    "no interview direct offer",
    "training fee mandatory",
]

SUSPICIOUS_HOSTS = [
    "bit.ly",
    "tinyurl.com",
    "t.me",
    "wa.me",
    "forms-pay",
    "freejob-guaranteed",
]

SHORTENER_HOSTS = {"bit.ly", "tinyurl.com", "goo.gl", "ow.ly", "rb.gy", "is.gd"}


def _normalize_text(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (value or "").lower()).strip()


def compute_duplicate_fingerprint(title: str, organization: str, deadline: str) -> str:
    raw = f"{_normalize_text(title)}|{_normalize_text(organization)}|{(deadline or '').strip()}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]


def parse_date(value: str):
    if not value:
        return None
    try:
        return datetime.strptime(value[:10], "%Y-%m-%d").date()
    except (ValueError, TypeError):
        return None


def audit_opportunity(opportunity: dict, existing_opportunities: list | None = None, today: date | None = None) -> dict:
    """Inspect a listing for URL validity, HTTPS, expiry, duplicates, and suspicious signals."""
    today = today or date.today()
    flags = []
    checks = []

    url = (opportunity.get("application_url") or opportunity.get("source_url") or "").strip()
    source_name = (opportunity.get("source_name") or "").strip()
    description = f"{opportunity.get('title', '')} {opportunity.get('description', '')} {opportunity.get('stipend_or_reward', '')}".lower()
    is_sample = bool(opportunity.get("is_sample", False))
    deadline_date = parse_date(opportunity.get("deadline", ""))

    # 1. URL format & HTTPS check
    parsed = urlparse(url) if url else None
    valid_url = bool(parsed and parsed.scheme in ("http", "https") and parsed.netloc and "." in parsed.netloc)
    is_https = bool(parsed and parsed.scheme == "https")
    host = (parsed.netloc.lower().replace("www.", "") if parsed and parsed.netloc else "")

    if not valid_url:
        flags.append("Invalid or missing application URL")
        checks.append({"check": "Application Link Format", "status": "fail", "detail": "No valid HTTP/HTTPS application URL provided."})
    elif not is_https:
        flags.append("Non-HTTPS insecure application link")
        checks.append({"check": "Application Link Security", "status": "warn", "detail": "Link uses HTTP instead of HTTPS."})
    else:
        checks.append({"check": "Application Link Format", "status": "pass", "detail": f"Valid HTTPS URL structure ({host}). Live reachability is not probed automatically."})

    # 2. Shortener / suspicious host check
    if host in SHORTENER_HOSTS or any(sh in host for sh in SUSPICIOUS_HOSTS):
        flags.append(f"Shortened or unverified redirect host: {host}")
        checks.append({"check": "Domain Trust Check", "status": "warn", "detail": f"Uses shortened or messaging domain ({host}); verify official organization URL before applying."})
    elif valid_url:
        checks.append({"check": "Domain Trust Check", "status": "pass", "detail": f"Direct domain ({host}) without URL shorteners."})

    # 3. Source attribution
    if not source_name:
        flags.append("Missing source attribution")
        checks.append({"check": "Source Attribution", "status": "warn", "detail": "Listing does not specify an issuing platform or source."})
    else:
        checks.append({"check": "Source Attribution", "status": "pass", "detail": f"Attributed to {source_name}."})

    # 4. Suspicious text signals
    matched_terms = [term for term in SUSPICIOUS_TERMS if term in description]
    if matched_terms:
        flags.append(f"Suspicious fee/guarantee wording detected: {', '.join(matched_terms[:3])}")
        checks.append({"check": "Scam & Fee Signal Scan", "status": "fail", "detail": f"Contains flagged terms: {', '.join(matched_terms)}. Never pay fees for student internships or jobs."})
    else:
        checks.append({"check": "Scam & Fee Signal Scan", "status": "pass", "detail": "No common fee-scam or guaranteed-job phrases detected."})

    # 5. Expiration check
    is_expired = False
    if deadline_date is None:
        flags.append("Missing or invalid deadline date")
        checks.append({"check": "Deadline Validity", "status": "warn", "detail": "Could not verify application deadline date."})
    elif deadline_date < today:
        is_expired = True
        days_ago = (today - deadline_date).days
        flags.append(f"Expired {days_ago} day(s) ago ({deadline_date.isoformat()})")
        checks.append({"check": "Deadline Validity", "status": "fail", "detail": f"Deadline passed on {deadline_date.isoformat()} ({days_ago} day(s) ago)."})
    else:
        days_left = (deadline_date - today).days
        checks.append({"check": "Deadline Validity", "status": "pass", "detail": f"Active deadline ({deadline_date.isoformat()}, {days_left} day(s) remaining)."})

    # 6. Duplicate detection
    fp = compute_duplicate_fingerprint(
        opportunity.get("title", ""),
        opportunity.get("organization", ""),
        opportunity.get("deadline", ""),
    )
    duplicate_of = None
    if existing_opportunities:
        current_id = opportunity.get("id")
        for other in existing_opportunities:
            if other.get("id") == current_id:
                continue
            other_fp = other.get("fingerprint") or compute_duplicate_fingerprint(
                other.get("title", ""),
                other.get("organization", ""),
                other.get("deadline", ""),
            )
            if other_fp == fp:
                duplicate_of = {"id": other.get("id"), "title": other.get("title"), "organization": other.get("organization")}
                break

    if duplicate_of:
        flags.append(f"Potential duplicate of '{duplicate_of['title']}' ({duplicate_of['id']})")
        checks.append({"check": "Duplicate Detection", "status": "warn", "detail": f"Matches title, organization, and deadline of existing listing #{duplicate_of['id']}."})
    else:
        checks.append({"check": "Duplicate Detection", "status": "pass", "detail": "No duplicate listing found by title, organization, and deadline fingerprint."})

    # Determine overall status — never claim sample listings are externally verified
    if matched_terms or (not valid_url and not is_sample):
        status = "flagged_suspicious"
        label = "Flagged — Suspicious"
    elif is_expired:
        status = "expired"
        label = "Expired"
    elif duplicate_of:
        status = "duplicate_detected"
        label = "Duplicate Detected"
    elif not is_https or host in SHORTENER_HOSTS or not source_name:
        status = "needs_review"
        label = "Needs Review"
    elif is_sample:
        status = "sample_listing"
        label = "Sample Listing (Not Externally Verified)"
    else:
        status = "checks_passed"
        label = "Automated Checks Passed (Pending External Verification)"

    return {
        "verification_status": status,
        "verification_label": label,
        "is_sample": is_sample,
        "is_expired": is_expired,
        "is_flagged": status in ("flagged_suspicious", "expired", "duplicate_detected", "needs_review"),
        "duplicate_of": duplicate_of,
        "fingerprint": fp,
        "flags": flags,
        "checks": checks,
        "last_checked_at": datetime.utcnow().isoformat() + "Z",
    }
