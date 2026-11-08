"""Thông tin nhà cung cấp; không nạp SDK khi đọc cấu hình."""

import os
from dataclasses import dataclass
from typing import Protocol

LLM_KEYS = ("lines", "vocab", "keyPoints", "focus")
EFFORTS = {"low", "medium", "high", "xhigh", "max"}
DEFAULT_PROVIDER = "anthropic"


class GenerationError(Exception):
    """Lỗi an toàn để hiển thị cho người dùng."""


class ScriptGenerator(Protocol):
    model: str

    def complete(self, system: str, user: str, schema: dict | None = None) -> tuple[dict, dict]: ...


@dataclass(frozen=True)
class ProviderInfo:
    label: str
    key_env: str
    default_model: str


PROVIDER_INFO = {
    "anthropic": ProviderInfo("Claude (Anthropic)", "ANTHROPIC_API_KEY", "claude-opus-5-5"),
    "openai": ProviderInfo("OpenAI", "OPENAI_API_KEY", "gpt-6.1-sol"),
    "gemini": ProviderInfo("Gemini", "GEMINI_API_KEY", "gemini-3.5-flash"),
    "fake": ProviderInfo("Giả lập (test)", "", "fake"),
}


def fake_enabled() -> bool:
    return os.environ.get("NOIDI_LLM_FAKE") == "1"


def default_effort() -> str:
    return os.environ.get("NOIDI_LLM_EFFORT") or "medium"


def resolve_provider(provider=None, model=None, effort=None) -> tuple[str, str, str]:
    env_name = (os.environ.get("NOIDI_LLM_PROVIDER") or DEFAULT_PROVIDER).strip().lower()
    name = (provider or env_name).strip().lower()
    if name not in PROVIDER_INFO:
        raise GenerationError(f"NOIDI_LLM_PROVIDER phải là một trong: {', '.join(sorted(k for k in PROVIDER_INFO if k != 'fake' or fake_enabled()))}.")
    info = PROVIDER_INFO[name]
    if name == "fake" and not fake_enabled():
        raise GenerationError("Nhà cung cấp giả chỉ bật khi NOIDI_LLM_FAKE=1.")
    if name != "fake" and not os.environ.get(info.key_env, "").strip():
        raise GenerationError(f"Thiếu {info.key_env}. Thêm vào .env.local ở gốc repo.")
    selected_effort = effort or default_effort()
    if selected_effort not in EFFORTS:
        raise GenerationError("NOIDI_LLM_EFFORT phải là low, medium, high, xhigh hoặc max.")
    env_model = os.environ.get("NOIDI_LLM_MODEL") if name == env_name else None
    return name, (model or env_model or info.default_model).strip(), selected_effort


def options_payload(catalog: dict) -> dict:
    name = (os.environ.get("NOIDI_LLM_PROVIDER") or DEFAULT_PROVIDER).strip().lower()
    return {
        "ok": True, "defaultProvider": name, "defaultEffort": default_effort(),
        "efforts": ["low", "medium", "high", "xhigh", "max"],
        "providers": [{"name": key, "label": info.label, "defaultModel": (
            (os.environ.get("NOIDI_LLM_MODEL") or info.default_model).strip() if key == name else info.default_model
        ), "hasKey": key == "fake" or bool(os.environ.get(info.key_env, "").strip())} for key, info in PROVIDER_INFO.items()
            if key != "fake" or fake_enabled()],
        "focus": [{"id": key, "description": value} for key, value in catalog.items()],
    }
