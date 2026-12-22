"""
Secure Resume Storage & Magic-Byte Validation Service for Opportunity Hub.

Supports:
- Formats: PDF (.pdf), DOC (.doc), DOCX (.docx)
- Max file size: 200 MB per file (209,715,200 bytes)
- Real content inspection (magic bytes + ZIP structure for DOCX) so spoofed
  extensions are rejected on the server.
- Cloud Storage: Firebase Cloud Storage when configured via FIREBASE_STORAGE_BUCKET
  and Admin credentials; otherwise persistent private local disk storage under
  `backend/data/resumes/` (never exposed as public static files — served strictly
  through authenticated Flask endpoints with ownership/admin checks).
"""
import io
import os
import re
import uuid
import zipfile
from datetime import datetime
from pathlib import Path
from werkzeug.utils import secure_filename

from config import BASE_DIR, Config

MAX_RESUME_BYTES = 200 * 1024 * 1024  # 200 MB
LOCAL_RESUME_DIR = Path(os.environ.get("RESUME_STORAGE_DIR", str(BASE_DIR / "data" / "resumes")))
LOCAL_RESUME_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_EXTENSIONS = {".pdf", ".doc", ".docx"}
MIME_MAP = {
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}

# Magic byte signatures
PDF_MAGIC = b"%PDF-"
OLE_MAGIC = b"\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1"  # Legacy .doc (CFBF/OLE2)
ZIP_MAGICS = (b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08")

# Optional Firebase Cloud Storage bucket
_storage_bucket = None
_storage_init_error = None


def _init_firebase_bucket():
    global _storage_bucket, _storage_init_error
    if _storage_bucket is not None:
        return _storage_bucket
    bucket_name = os.environ.get("FIREBASE_STORAGE_BUCKET", "").strip()
    if not (bucket_name and Config.firebase_configured()):
        return None
    try:
        from firebase_admin import storage
        _storage_bucket = storage.bucket(bucket_name)
        return _storage_bucket
    except Exception as exc:
        _storage_init_error = str(exc)
        return None


def storage_backend_status() -> dict:
    bucket_name = os.environ.get("FIREBASE_STORAGE_BUCKET", "").strip()
    bucket = _init_firebase_bucket()
    return {
        "backend": "firebase_cloud_storage" if bucket else "private_local_disk",
        "firebase_storage_configured": bool(bucket_name and Config.firebase_configured()),
        "firebase_storage_connected": bucket is not None,
        "firebase_storage_error": _storage_init_error,
        "max_size_mb": 200,
        "allowed_formats": ["PDF", "DOC", "DOCX"],
        "label": (
            f"Firebase Cloud Storage ({bucket_name})"
            if bucket
            else "Private Local Storage (Authenticated API Only)"
        ),
    }


def _clean_original_filename(raw_name: str) -> str:
    safe = secure_filename(raw_name or "resume.pdf")
    if not safe:
        safe = "resume.pdf"
    return safe[:160]


def validate_resume_stream(filename: str, stream) -> tuple[bool, str, dict]:
    """
    Validate extension, real magic-byte file signature, and size (<= 200 MB)
    without buffering the entire 200 MB file unnecessarily into RAM when possible.
    Returns (ok, error_message, metadata).
    """
    raw_name = (filename or "").strip()
    if not raw_name:
        return False, "No file selected. Please choose a PDF, DOC, or DOCX resume.", {}

    ext = Path(raw_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        return (
            False,
            f"Unsupported file format '{ext or 'unknown'}'. Only PDF, DOC, and DOCX files are allowed.",
            {},
        )

    # Read header bytes safely
    stream.seek(0)
    header = stream.read(16)
    if not header:
        return False, "The uploaded file is empty. Please select a valid resume.", {}

    # Compute exact size via seek
    stream.seek(0, os.SEEK_END)
    size_bytes = stream.tell()
    stream.seek(0)

    if size_bytes <= 0:
        return False, "The uploaded file is empty.", {}
    if size_bytes > MAX_RESUME_BYTES:
        mb = size_bytes / (1024 * 1024)
        return (
            False,
            f"File is too large ({mb:.1f} MB). Maximum allowed resume size is 200 MB.",
            {},
        )

    # Real magic-byte verification (never trust extension alone)
    if ext == ".pdf":
        # Some valid PDFs have up to 1024 bytes of leading whitespace before %PDF-
        lead = stream.read(1024)
        stream.seek(0)
        if PDF_MAGIC not in lead:
            return (
                False,
                "Invalid PDF content. The file extension is .pdf, but the actual file signature does not match a valid PDF document.",
                {},
            )
    elif ext == ".doc":
        if not header.startswith(OLE_MAGIC):
            return (
                False,
                "Invalid DOC content. The file extension is .doc, but its binary signature does not match a Microsoft Word document.",
                {},
            )
    elif ext == ".docx":
        if not any(header.startswith(sig) for sig in ZIP_MAGICS):
            return (
                False,
                "Invalid DOCX content. The file extension is .docx, but the file is not a valid OpenXML Word archive.",
                {},
            )
        # For reasonable sizes (<= 50 MB), verify inner OOXML structure without loading huge archives
        if size_bytes <= 50 * 1024 * 1024:
            try:
                pos = stream.tell()
                with zipfile.ZipFile(stream, "r") as zf:
                    names = set(zf.namelist())
                    if "[Content_Types].xml" not in names or not any(n.startswith("word/") for n in names):
                        stream.seek(pos)
                        return (
                            False,
                            "Invalid DOCX document. Archive is missing required Word XML structure.",
                            {},
                        )
                stream.seek(pos)
            except zipfile.BadZipFile:
                stream.seek(0)
                return False, "Corrupted DOCX file. Please re-export and upload again.", {}

    clean_name = _clean_original_filename(raw_name)
    # Preserve extension if secure_filename stripped characters
    if Path(clean_name).suffix.lower() != ext:
        clean_name = f"resume{ext}"

    return True, "", {
        "file_name": clean_name,
        "original_name": raw_name[:180],
        "extension": ext,
        "mime_type": MIME_MAP[ext],
        "file_size": size_bytes,
    }


def save_resume_file(user_id: str, stream, meta: dict, scope: str = "profile") -> dict:
    """Persist validated resume bytes to Firebase Cloud Storage or private local disk."""
    safe_user = re.sub(r"[^a-zA-Z0-9_-]", "", user_id)[:48] or "student"
    safe_scope = re.sub(r"[^a-zA-Z0-9_-]", "", scope)[:32] or "profile"
    resume_id = f"res-{uuid.uuid4().hex[:12]}"
    ext = meta["extension"]
    object_name = f"resumes/{safe_user}/{safe_scope}/{resume_id}{ext}"

    bucket = _init_firebase_bucket()
    stream.seek(0)
    if bucket is not None:
        blob = bucket.blob(object_name)
        blob.upload_from_file(stream, content_type=meta["mime_type"], rewind=True)
        # Never make public — access strictly via authenticated Flask download endpoint
        storage_provider = "firebase_cloud_storage"
        storage_ref = f"gs://{bucket.name}/{object_name}"
    else:
        target_path = (LOCAL_RESUME_DIR / safe_user / safe_scope / f"{resume_id}{ext}").resolve()
        # Prevent path traversal
        if not str(target_path).startswith(str(LOCAL_RESUME_DIR.resolve())):
            raise ValueError("Invalid storage path.")
        target_path.parent.mkdir(parents=True, exist_ok=True)
        with open(target_path, "wb") as fh:
            while True:
                chunk = stream.read(1024 * 1024)  # 1 MB streaming chunks for 200 MB files
                if not chunk:
                    break
                fh.write(chunk)
        storage_provider = "private_local_disk"
        storage_ref = object_name

    return {
        "id": resume_id,
        "user_id": user_id,
        "scope": safe_scope,
        "file_name": meta["file_name"],
        "file_type": meta["mime_type"],
        "extension": ext,
        "file_size": meta["file_size"],
        "storage_provider": storage_provider,
        "storage_ref": storage_ref,
        "object_name": object_name,
        "uploaded_at": datetime.utcnow().isoformat() + "Z",
    }


def open_resume_bytes(record: dict) -> tuple[bytes | None, str | None, str | None]:
    """Return (bytes_or_none, local_path_or_none, error_or_none)."""
    provider = record.get("storage_provider", "private_local_disk")
    object_name = record.get("object_name") or record.get("storage_ref", "")

    if provider == "firebase_cloud_storage":
        bucket = _init_firebase_bucket()
        if bucket is None:
            return None, None, "Firebase Cloud Storage is currently disconnected."
        blob = bucket.blob(object_name)
        if not blob.exists():
            return None, None, "Resume file not found in cloud storage."
        return blob.download_as_bytes(), None, None

    # Private local disk path (strictly contained in LOCAL_RESUME_DIR)
    rel = object_name.replace("\\", "/").lstrip("/")
    if rel.startswith("resumes/"):
        rel = rel[len("resumes/"):]
    candidate = (LOCAL_RESUME_DIR / rel).resolve()
    if not str(candidate).startswith(str(LOCAL_RESUME_DIR.resolve())) or not candidate.is_file():
        return None, None, "Resume file not found on server storage."
    return None, str(candidate), None


def delete_resume_blob(record: dict):
    if not record:
        return
    provider = record.get("storage_provider", "private_local_disk")
    object_name = record.get("object_name") or record.get("storage_ref", "")

    if provider == "firebase_cloud_storage":
        bucket = _init_firebase_bucket()
        if bucket is not None:
            try:
                bucket.blob(object_name).delete()
            except Exception:
                pass
        return

    rel = object_name.replace("\\", "/").lstrip("/")
    if rel.startswith("resumes/"):
        rel = rel[len("resumes/"):]
    candidate = (LOCAL_RESUME_DIR / rel).resolve()
    if str(candidate).startswith(str(LOCAL_RESUME_DIR.resolve())) and candidate.is_file():
        try:
            candidate.unlink()
        except OSError:
            pass
