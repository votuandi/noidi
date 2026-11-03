"""Đọc và áp bản vá của bộ fixture dùng chung với TypeScript."""

import json
from copy import deepcopy
from pathlib import Path

import pytest

FIXTURES = Path(__file__).resolve().parents[2] / "packages" / "lesson-schema" / "fixtures"


def apply_patch(base, set_, remove):
    data = deepcopy(base)

    def locate(pointer):
        if not pointer.startswith("/") or "~" in pointer:
            raise ValueError(f"Con trỏ không được hỗ trợ: {pointer}")
        *keys, key = pointer[1:].split("/")
        parent = data
        for part in keys:
            parent = parent[int(part)] if isinstance(parent, list) else parent[part]
        if not isinstance(parent, (dict, list)):
            raise ValueError(f"Cha của con trỏ không tồn tại: {pointer}")
        return parent, int(key) if isinstance(parent, list) else key

    for pointer, value in set_.items():
        parent, key = locate(pointer)
        if isinstance(parent, list) and key == len(parent):
            parent.append(deepcopy(value))
        else:
            parent[key] = deepcopy(value)
    for pointer in remove:
        parent, key = locate(pointer)
        parent.pop(key)
    return data


@pytest.fixture
def valid_fixtures() -> list[tuple[str, dict]]:
    return [
        (path.name, json.loads(path.read_text(encoding="utf-8")))
        for path in sorted((FIXTURES / "valid").glob("*.json"))
    ]


@pytest.fixture
def invalid_fixtures() -> list[tuple[str, dict, str]]:
    fixtures = []
    for path in sorted((FIXTURES / "invalid").glob("*.json")):
        patch = json.loads(path.read_text(encoding="utf-8"))
        base = json.loads((FIXTURES / "valid" / patch["base"]).read_text(encoding="utf-8"))
        fixtures.append(
            (path.name, apply_patch(base, patch["set"], patch["remove"]), patch["expectedErrorPath"])
        )
    return fixtures
