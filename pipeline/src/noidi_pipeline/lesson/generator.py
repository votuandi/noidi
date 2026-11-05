"""Adapter Claude, OpenAI và Gemini; không có lời gọi mạng khi import module."""

import json
import os
from dataclasses import dataclass
from typing import Callable, Protocol

import anthropic
import httpx
import openai
from google import genai
from google.genai import errors, types

from .brief import load_json_schema

LLM_KEYS = ("lines", "vocab", "keyPoints", "focus")
EFFORTS = {"low", "medium", "high", "xhigh", "max"}


class GenerationError(Exception):
    """Lỗi sinh nội dung an toàn để hiển thị cho người dùng."""


class ScriptGenerator(Protocol):
    model: str

    def complete(self, system: str, user: str) -> tuple[dict, dict]: ...


def llm_output_schema() -> dict:
    schema = load_json_schema("script.schema.json")
    return anthropic.transform_schema({
        "type": "object", "properties": {key: schema["properties"][key] for key in LLM_KEYS},
        "required": list(LLM_KEYS), "additionalProperties": False,
    })


def _parse_output(text: str) -> dict:
    try:
        data = json.loads(text)
    except (ValueError, TypeError):
        raise GenerationError("Model trả JSON không hợp lệ.") from None
    if not isinstance(data, dict) or set(data) != set(LLM_KEYS):
        raise GenerationError("Model phải trả đúng bốn trường lines, vocab, keyPoints, focus.")
    return data


class AnthropicScriptGenerator:
    def __init__(self, model: str, effort: str, client: anthropic.Anthropic | None = None):
        if effort not in EFFORTS:
            raise GenerationError("NOIDI_LLM_EFFORT phải là low, medium, high, xhigh hoặc max.")
        self.model = model
        self.effort = effort
        self.client = client if client is not None else anthropic.Anthropic()

    def complete(self, system: str, user: str) -> tuple[dict, dict]:
        try:
            result = self.client.beta.messages.create(
                model=self.model, max_tokens=16000,
                betas=["server-side-fallback-2026-07-01"], fallbacks="default",
                output_config={"effort": self.effort, "format": {"type": "json_schema", "schema": llm_output_schema()}},
                system=system, messages=[{"role": "user", "content": user}],
            )
        except anthropic.AuthenticationError:
            raise GenerationError("Khóa ANTHROPIC_API_KEY không hợp lệ hoặc không có quyền gọi model.") from None
        except anthropic.RateLimitError:
            raise GenerationError("Đã vượt giới hạn gọi Claude. Vui lòng thử lại sau.") from None
        except anthropic.APIStatusError as error:
            raise GenerationError(f"Dịch vụ Claude trả lỗi HTTP {error.status_code}. Vui lòng thử lại sau.") from None
        except anthropic.APIConnectionError:
            raise GenerationError("Không kết nối được Claude hoặc yêu cầu đã hết thời gian chờ.") from None
        except anthropic.APIError:
            raise GenerationError("Phản hồi của Claude không đúng định dạng SDK mong đợi. Vui lòng thử lại.") from None
        if result.stop_reason == "refusal":
            raise GenerationError("Model từ chối viết kịch bản này. Hãy điều chỉnh tình huống trong brief.")
        if result.stop_reason in ("max_tokens", "model_context_window_exceeded"):
            raise GenerationError("Kết quả bị cắt vì vượt giới hạn token hoặc ngữ cảnh.")
        if result.stop_reason != "end_turn":
            raise GenerationError("Model chưa hoàn tất kịch bản. Vui lòng thử lại.")
        block = next((b for b in result.content if b.type == "text"), None)
        if block is None:
            raise GenerationError("Model không trả nội dung văn bản JSON.")
        data = _parse_output(block.text)
        return data, {"input_tokens": result.usage.input_tokens, "output_tokens": result.usage.output_tokens}


class OpenAIScriptGenerator:
    def __init__(self, model: str, effort: str, client: openai.OpenAI | None = None):
        if effort not in EFFORTS:
            raise GenerationError("NOIDI_LLM_EFFORT phải là low, medium, high, xhigh hoặc max.")
        self.model = model
        self.effort = effort
        self.client = client if client is not None else openai.OpenAI()

    def complete(self, system: str, user: str) -> tuple[dict, dict]:
        try:
            result = self.client.responses.create(
                model=self.model, instructions=system, input=user, max_output_tokens=16000,
                reasoning={"effort": self.effort}, store=False,
                text={"format": {"type": "json_schema", "name": "lesson_script",
                                 "schema": llm_output_schema(), "strict": True}},
            )
        except openai.AuthenticationError:
            raise GenerationError("Khóa OPENAI_API_KEY không hợp lệ hoặc không có quyền gọi model.") from None
        except openai.RateLimitError as error:
            if getattr(error, "type", None) == "insufficient_quota":
                raise GenerationError("Tài khoản OpenAI hết credit (insufficient_quota). Nạp credit tại platform.openai.com → Settings → Billing.") from None
            raise GenerationError("Đã vượt giới hạn gọi OpenAI. Vui lòng thử lại sau.") from None
        except openai.APIStatusError as error:
            raise GenerationError(f"Dịch vụ OpenAI trả lỗi HTTP {error.status_code}. Vui lòng thử lại sau.") from None
        except openai.APIConnectionError:
            raise GenerationError("Không kết nối được OpenAI hoặc yêu cầu đã hết thời gian chờ.") from None
        except openai.APIError:
            raise GenerationError("Phản hồi của OpenAI không đúng định dạng SDK mong đợi. Vui lòng thử lại.") from None
        refused = any(
            content.type == "refusal"
            for item in result.output if item.type == "message"
            for content in item.content
        )
        if refused or (result.status == "incomplete" and result.incomplete_details is not None
                       and result.incomplete_details.reason == "content_filter"):
            raise GenerationError("OpenAI từ chối viết kịch bản này. Hãy điều chỉnh tình huống trong brief.")
        if result.status == "incomplete":
            raise GenerationError("Kết quả OpenAI bị cắt vì vượt giới hạn token hoặc ngữ cảnh.")
        if result.status != "completed":
            raise GenerationError("OpenAI chưa hoàn tất kịch bản. Vui lòng thử lại.")
        if not result.output_text.strip():
            raise GenerationError("OpenAI không trả nội dung văn bản JSON.")
        data = _parse_output(result.output_text)
        usage = result.usage
        return data, {"input_tokens": usage.input_tokens if usage is not None else 0,
                      "output_tokens": usage.output_tokens if usage is not None else 0}


class GeminiScriptGenerator:
    def __init__(self, model: str, effort: str, client: genai.Client | None = None):
        if effort not in EFFORTS:
            raise GenerationError("NOIDI_LLM_EFFORT phải là low, medium, high, xhigh hoặc max.")
        self.model = model
        self.effort = effort
        self.client = client if client is not None else genai.Client(
            api_key=os.environ["GEMINI_API_KEY"],
            # SDK Gemini không tự thử lại khi không đặt retry_options; gói free hay trả 503 khi quá tải.
            http_options=types.HttpOptions(timeout=600_000, retry_options=types.HttpRetryOptions(attempts=4, initial_delay=2.0, max_delay=30.0)),
        )

    def complete(self, system: str, user: str) -> tuple[dict, dict]:
        level = {"low": "LOW", "medium": "MEDIUM"}.get(self.effort, "HIGH")
        try:
            result = self.client.models.generate_content(
                model=self.model, contents=user,
                config=types.GenerateContentConfig(
                    system_instruction=system, response_mime_type="application/json",
                    response_json_schema=llm_output_schema(), max_output_tokens=16000,
                    thinking_config=types.ThinkingConfig(thinking_level=level),
                ),
            )
        except errors.APIError as error:
            if error.code in (401, 403) or (
                error.code == 400 and error.status == "INVALID_ARGUMENT" and "API_KEY" in str(error)
            ):
                raise GenerationError("Khóa GEMINI_API_KEY không hợp lệ hoặc không có quyền gọi model.") from None
            if error.code == 429:
                raise GenerationError("Hết hạn mức Gemini (gói free giới hạn lượt/phút và lượt/ngày). Chờ rồi chạy lại, xem hạn mức tại aistudio.google.com/rate-limit.") from None
            raise GenerationError(f"Dịch vụ Gemini trả lỗi HTTP {error.code}. Vui lòng thử lại sau.") from None
        except httpx.HTTPError:
            raise GenerationError("Không kết nối được Gemini hoặc yêu cầu đã hết thời gian chờ.") from None
        except errors.UnknownApiResponseError:
            raise GenerationError("Phản hồi của Gemini không đúng định dạng SDK mong đợi. Vui lòng thử lại.") from None
        refusal_message = "Gemini từ chối viết kịch bản này. Hãy điều chỉnh tình huống trong brief."
        if result.prompt_feedback is not None and result.prompt_feedback.block_reason:
            raise GenerationError(refusal_message)
        if not result.candidates:
            raise GenerationError("Gemini không trả ứng viên kịch bản. Vui lòng thử lại.")
        finish_reason = result.candidates[0].finish_reason
        if finish_reason == "MAX_TOKENS":
            raise GenerationError("Kết quả Gemini bị cắt vì vượt giới hạn token hoặc ngữ cảnh.")
        if finish_reason in {"SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII"}:
            raise GenerationError(refusal_message)
        if finish_reason != "STOP":
            raise GenerationError("Gemini chưa hoàn tất kịch bản. Vui lòng thử lại.")
        text = result.text
        if not text or not text.strip():
            raise GenerationError("Gemini không trả nội dung văn bản JSON.")
        data = _parse_output(text)
        usage = result.usage_metadata
        return data, {
            "input_tokens": (usage.prompt_token_count or 0) if usage is not None else 0,
            "output_tokens": ((usage.candidates_token_count or 0) + (usage.thoughts_token_count or 0))
            if usage is not None else 0,
        }


@dataclass(frozen=True)
class Provider:
    """Một nhà cung cấp LLM. Thêm SDK mới = viết adapter thỏa ScriptGenerator + thêm một mục vào PROVIDERS."""

    key_env: str
    default_model: str
    factory: Callable[[str, str], ScriptGenerator]


PROVIDERS: dict[str, Provider] = {
    "anthropic": Provider("ANTHROPIC_API_KEY", "claude-opus-5-5", AnthropicScriptGenerator),
    "openai": Provider("OPENAI_API_KEY", "gpt-6.1-sol", OpenAIScriptGenerator),
    "gemini": Provider("GEMINI_API_KEY", "gemini-3.5-flash", GeminiScriptGenerator),
}
DEFAULT_PROVIDER = "anthropic"


def generator_from_env(provider: str | None = None, model: str | None = None) -> ScriptGenerator:
    """Tham số (cờ CLI) thắng biến môi trường NOIDI_LLM_PROVIDER / NOIDI_LLM_MODEL.

    NOIDI_LLM_MODEL thuộc về nhà cung cấp trong NOIDI_LLM_PROVIDER: cờ --provider chọn nhà cung cấp khác
    mà không kèm --model thì dùng model mặc định của nhà cung cấp đó, không gửi tên model của bên kia.
    """
    env_name = (os.environ.get("NOIDI_LLM_PROVIDER") or DEFAULT_PROVIDER).strip().lower()
    name = (provider or env_name).strip().lower()
    if name not in PROVIDERS:
        raise GenerationError(f"NOIDI_LLM_PROVIDER phải là một trong: {', '.join(sorted(PROVIDERS))}.")
    spec = PROVIDERS[name]
    effort = os.environ.get("NOIDI_LLM_EFFORT") or "medium"
    if not os.environ.get(spec.key_env, "").strip():
        raise GenerationError(f"Thiếu {spec.key_env}. Thêm vào .env.local ở gốc repo.")
    env_model = os.environ.get("NOIDI_LLM_MODEL") if name == env_name else None
    return spec.factory((model or env_model or spec.default_model).strip(), effort)
