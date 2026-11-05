"""Đường dẫn dùng chung cho pipeline chạy local."""

import os
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]


def resolve_content_root(cli_root: Path | None = None) -> Path:
    root = cli_root if cli_root is not None else Path(os.environ.get("NOIDI_CONTENT_DIR") or "content/lessons")
    return root if root.is_absolute() else REPO_ROOT / root
