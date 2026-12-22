"""Authentication service using Werkzeug password hashing and signed tokens."""
from functools import wraps
from flask import g, jsonify, request
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from werkzeug.security import check_password_hash, generate_password_hash
from config import Config
from db_service import get_user_by_id

_serializer = URLSafeTimedSerializer(Config.SECRET_KEY, salt="opportunity-hub-auth-v1")


def hash_password(password: str) -> str:
    return generate_password_hash(password, method="pbkdf2:sha256")


def verify_password(password: str, password_hash: str) -> bool:
    return check_password_hash(password_hash, password)


def create_token(user_id: str, email: str) -> str:
    return _serializer.dumps({"uid": user_id, "email": email})


def decode_token(token: str) -> dict | None:
    try:
        return _serializer.loads(token, max_age=Config.TOKEN_MAX_AGE_SECONDS)
    except (BadSignature, SignatureExpired):
        return None


def _extract_bearer_token() -> str | None:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:].strip()
    return None


def get_optional_user() -> dict | None:
    token = _extract_bearer_token()
    if not token:
        return None
    payload = decode_token(token)
    if not payload or "uid" not in payload:
        return None
    return get_user_by_id(payload["uid"])


def require_auth(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_optional_user()
        if not user:
            return jsonify({"error": "Authentication required. Please sign in to continue."}), 401
        if not user.get("is_active", True):
            return jsonify({"error": "Your account has been deactivated by an administrator."}), 403
        g.current_user = user
        return fn(*args, **kwargs)

    return wrapper


def require_admin(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_optional_user()
        if not user:
            return jsonify({"error": "Authentication required. Please sign in as an administrator."}), 401
        if user.get("role") != "admin":
            return jsonify({"error": "Administrator privileges required. Access denied."}), 403
        g.current_user = user
        return fn(*args, **kwargs)

    return wrapper
