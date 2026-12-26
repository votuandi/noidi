"""Quản lý file đồng ý của người nói trong thư mục consent/ (không commit lên git)."""

from datetime import datetime, timezone
import hashlib
import json
import re
import shutil
from pathlib import Path

from .workflow import write_json_atomic

ALLOWED_CONSENT_EXTS = {".pdf", ".png", ".jpg", ".jpeg", ".webp"}
MAX_CONSENT_BYTES = 10 * 1024 * 1024

_MIME_BY_EXT = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
}

_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
_CONSENT_NAME_RE = re.compile(r"^consent\.(pdf|png|jpg|jpeg|webp)$")


class ConsentError(Exception):
    pass


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _format_utc(now: datetime | None) -> str:
    dt = now if now is not None else datetime.now(timezone.utc)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def save_consent(folder: Path, src: Path, speaker_name: str, now: datetime | None = None) -> dict:
    """Lưu file đồng ý vào folder/consent/consent.<ext> cùng metadata consent.json."""
    name = speaker_name.strip()
    if not name or len(name) > 80:
        raise ConsentError("Tên người nói phải dài 1–80 ký tự.")
    if not src.is_file():
        raise ConsentError(f"Không tìm thấy file đồng ý: {src}")
    ext = src.suffix.lower()
    if ext not in ALLOWED_CONSENT_EXTS:
        raise ConsentError("File đồng ý chỉ nhận định dạng PDF, PNG, JPG, JPEG hoặc WEBP.")
    size = src.stat().st_size
    if size <= 0:
        raise ConsentError("File đồng ý bị rỗng.")
    if size > MAX_CONSENT_BYTES:
        raise ConsentError("File đồng ý vượt quá giới hạn 10 MB.")

    consent_dir = folder / "consent"
    consent_dir.mkdir(parents=True, exist_ok=True)
    file_name = f"consent{ext}"
    dst = consent_dir / file_name

    # Xóa file consent cũ nếu khác phần mở rộng để không dư file mồ côi
    for old_ext in ALLOWED_CONSENT_EXTS:
        if old_ext != ext:
            old_path = consent_dir / f"consent{old_ext}"
            if old_path.is_file():
                old_path.unlink()

    if src.resolve() != dst.resolve():
        shutil.copy2(src, dst)

    record = {
        "fileName": file_name,
        "mimeType": _MIME_BY_EXT[ext],
        "sizeBytes": dst.stat().st_size,
        "sha256": _sha256_file(dst),
        "speakerName": name,
        "uploadedAt": _format_utc(now),
    }
    write_json_atomic(consent_dir / "consent.json", record)
    return record


def check_consent(folder: Path) -> tuple[bool, dict | None, str | None]:
    """Kiểm tra consent/consent.json tồn tại, hợp lệ và khớp sha256 với file thực tế."""
    meta_path = folder / "consent" / "consent.json"
    if not meta_path.is_file():
        return False, None, "Thiếu file đồng ý của người nói — cần tải lên trước khi đóng gói."
    try:
        record = json.loads(meta_path.read_text(encoding="utf-8"))
    except (OSError, UnicodeError, ValueError):
        return False, None, "Không đọc được consent/consent.json."
    if not isinstance(record, dict):
        return False, None, "Nội dung consent/consent.json không hợp lệ."

    file_name = record.get("fileName")
    sha256 = record.get("sha256")
    speaker_name = record.get("speakerName")
    if not isinstance(file_name, str) or not _CONSENT_NAME_RE.match(file_name):
        return False, record, "Tên file đồng ý trong consent.json không hợp lệ."
    if not isinstance(sha256, str) or not _SHA256_RE.match(sha256):
        return False, record, "Mã kiểm tra sha256 trong consent.json không hợp lệ."
    if not isinstance(speaker_name, str) or not speaker_name.strip():
        return False, record, "Thiếu tên người nói trong consent.json."

    file_path = folder / "consent" / file_name
    if not file_path.is_file():
        return False, record, f"Không tìm thấy file đồng ý consent/{file_name}."

    actual_sha = _sha256_file(file_path)
    if actual_sha != sha256:
        return False, record, "File đồng ý không khớp sha256 — cần tải lại file đồng ý."
    return True, record, None
