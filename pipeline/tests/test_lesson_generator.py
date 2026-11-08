import json
from types import SimpleNamespace

import anthropic
import httpx as gemini_httpx
import httpx2 as httpx
import openai
import pytest
from google import genai
from google.genai import errors, types

from noidi_pipeline.lesson.generator import (
    AnthropicScriptGenerator, GeminiScriptGenerator, GenerationError, OpenAIScriptGenerator,
    generator_from_env,
)


@pytest.fixture(autouse=True)
def isolate_llm_env(monkeypatch):
    for name in ("NOIDI_LLM_PROVIDER", "NOIDI_LLM_MODEL", "NOIDI_LLM_EFFORT",
                 "ANTHROPIC_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY"):
        monkeypatch.delenv(name, raising=False)


def assert_no_pattern_keyword(value):
    if isinstance(value, dict):
        assert "pattern" not in value
        for child in value.values():
            assert_no_pattern_keyword(child)
    elif isinstance(value, list):
        for child in value:
            assert_no_pattern_keyword(child)


class Client:
    def __init__(self, stop="end_turn", text=None, error=None):
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self.create))
        self.stop, self.text, self.error = stop, text, error
        self.kwargs = None

    def create(self, **kwargs):
        self.kwargs = kwargs
        if self.error:
            raise self.error
        return SimpleNamespace(stop_reason=self.stop,
                               content=[SimpleNamespace(type="text", text=self.text if self.text is not None else json.dumps({k: [] for k in ("lines", "vocab", "keyPoints", "focus")}))],
                               usage=SimpleNamespace(input_tokens=10, output_tokens=20))


def test_request():
    client = Client()
    data, usage = AnthropicScriptGenerator("model", "medium", client).complete("system", "user")
    assert set(data) == {"lines", "vocab", "keyPoints", "focus"}
    assert usage == {"input_tokens": 10, "output_tokens": 20}
    assert client.kwargs["fallbacks"] == "default"
    assert client.kwargs["betas"] == ["server-side-fallback-2026-07-01"]
    assert client.kwargs["max_tokens"] == 16000
    assert client.kwargs["output_config"]["effort"] == "medium"
    assert_no_pattern_keyword(client.kwargs["output_config"]["format"]["schema"])
    assert not {"temperature", "thinking", "top_p", "api_key"} & client.kwargs.keys()


@pytest.mark.parametrize("stop", ["refusal", "max_tokens", "model_context_window_exceeded", "pause_turn"])
def test_stop(stop):
    with pytest.raises(GenerationError):
        AnthropicScriptGenerator("model", "medium", Client(stop=stop)).complete("s", "u")


@pytest.mark.parametrize("text", ["{bad", "[]", "{}", '{"lines":[],"vocab":[],"focus":[],"keyPoints":[],"status":"approved"}'])
def test_invalid_output(text):
    with pytest.raises(GenerationError):
        AnthropicScriptGenerator("model", "medium", Client(text=text)).complete("s", "u")


@pytest.mark.parametrize("kind,phrase", [("auth", "không hợp lệ"), ("rate", "giới hạn"), ("status", "503"), ("connection", "kết nối")])
def test_sdk_errors(kind, phrase):
    request = httpx.Request("POST", "https://x")
    response = httpx.Response({"auth": 401, "rate": 429, "status": 503}.get(kind, 503), request=request)
    errors = {
        "auth": anthropic.AuthenticationError("SECRET", response=response, body=None),
        "rate": anthropic.RateLimitError("SECRET", response=response, body=None),
        "status": anthropic.APIStatusError("SECRET", response=response, body=None),
        "connection": anthropic.APIConnectionError(request=request),
    }
    with pytest.raises(GenerationError) as exc:
        AnthropicScriptGenerator("model", "medium", Client(error=errors[kind])).complete("s", "u")
    assert phrase in str(exc.value)
    assert "SECRET" not in str(exc.value)


def test_env(monkeypatch):
    def forbidden():
        pytest.fail("Không được tạo client khi thiếu khóa hoặc effort sai")
    monkeypatch.setattr(anthropic, "Anthropic", forbidden)
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    with pytest.raises(GenerationError, match="Thiếu ANTHROPIC_API_KEY"):
        generator_from_env()
    monkeypatch.setenv("ANTHROPIC_API_KEY", "fake")
    monkeypatch.setenv("NOIDI_LLM_EFFORT", "invalid")
    with pytest.raises(GenerationError, match="NOIDI_LLM_EFFORT"):
        generator_from_env()
    monkeypatch.setattr(anthropic, "Anthropic", lambda: Client())
    monkeypatch.setenv("NOIDI_LLM_EFFORT", "")
    monkeypatch.setenv("NOIDI_LLM_MODEL", "")
    generator = generator_from_env()
    assert generator.model == "claude-opus-5-5"
    assert generator.effort == "medium"


class OpenAIClient:
    def __init__(self, status="completed", reason=None, text=None, refusal=False,
                 error=None, with_usage=True):
        self.responses = SimpleNamespace(create=self.create)
        self.kwargs = None
        self.error = error
        text = text if text is not None else json.dumps({k: [] for k in ("lines", "vocab", "keyPoints", "focus")})
        content = (SimpleNamespace(type="refusal", refusal="SECRET") if refusal
                   else SimpleNamespace(type="output_text", text=text))
        self.result = SimpleNamespace(
            status=status,
            incomplete_details=SimpleNamespace(reason=reason) if reason is not None else None,
            output=[SimpleNamespace(type="reasoning"), SimpleNamespace(type="message", content=[content])],
            output_text=text,
            usage=SimpleNamespace(input_tokens=12, output_tokens=34) if with_usage else None,
        )

    def create(self, **kwargs):
        self.kwargs = kwargs
        if self.error:
            raise self.error
        return self.result


def test_openai_request():
    client = OpenAIClient()
    data, usage = OpenAIScriptGenerator("model", "high", client).complete("system", "user")
    assert set(data) == {"lines", "vocab", "keyPoints", "focus"}
    assert usage == {"input_tokens": 12, "output_tokens": 34}
    assert set(client.kwargs) == {
        "model", "instructions", "input", "max_output_tokens", "reasoning", "store", "text",
    }
    assert client.kwargs["model"] == "model"
    assert client.kwargs["instructions"] == "system"
    assert client.kwargs["input"] == "user"
    assert client.kwargs["max_output_tokens"] == 16000
    assert client.kwargs["reasoning"] == {"effort": "high"}
    assert client.kwargs["store"] is False
    output_format = client.kwargs["text"]["format"]
    assert output_format["strict"] is True
    assert output_format["name"] == "lesson_script"
    assert output_format["type"] == "json_schema"
    assert set(output_format["schema"]["properties"]) == set(data)
    assert_no_pattern_keyword(output_format["schema"])


@pytest.mark.parametrize("with_usage", [True, False])
def test_openai_usage(with_usage):
    _, usage = OpenAIScriptGenerator("model", "medium", OpenAIClient(with_usage=with_usage)).complete("s", "u")
    assert usage == ({"input_tokens": 12, "output_tokens": 34} if with_usage
                     else {"input_tokens": 0, "output_tokens": 0})


@pytest.mark.parametrize("options,phrase", [
    ({"refusal": True, "text": ""}, "từ chối"),
    ({"status": "incomplete", "reason": "content_filter"}, "từ chối"),
    ({"status": "incomplete", "reason": "max_output_tokens"}, "bị cắt"),
    ({"status": "incomplete", "reason": "max_messages"}, "bị cắt"),
    ({"status": "incomplete", "reason": "steered"}, "bị cắt"),
    ({"status": "incomplete"}, "bị cắt"),
    ({"status": "failed"}, "chưa hoàn tất"),
    ({"status": "in_progress"}, "chưa hoàn tất"),
    ({"status": "cancelled"}, "chưa hoàn tất"),
    ({"status": "queued"}, "chưa hoàn tất"),
    ({"text": ""}, "không trả nội dung"),
    ({"text": " \n "}, "không trả nội dung"),
    ({"text": "{bad"}, "JSON không hợp lệ"),
    ({"text": "[]"}, "đúng bốn trường"),
    ({"text": "{}"}, "đúng bốn trường"),
    ({"text": '{"lines":[],"vocab":[],"focus":[],"keyPoints":[],"status":"approved"}'}, "đúng bốn trường"),
])
def test_openai_invalid_output(options, phrase):
    with pytest.raises(GenerationError, match=phrase) as exc:
        OpenAIScriptGenerator("model", "medium", OpenAIClient(**options)).complete("s", "u")
    assert "SECRET" not in str(exc.value)


@pytest.mark.parametrize("kind,phrase", [
    ("auth", "OPENAI_API_KEY"), ("rate", "OpenAI"), ("status", "503"), ("connection", "OpenAI"),
])
def test_openai_sdk_errors(kind, phrase):
    request = httpx.Request("POST", "https://x")
    response = httpx.Response({"auth": 401, "rate": 429, "status": 503}.get(kind, 503), request=request)
    errors = {
        "auth": openai.AuthenticationError("SECRET", response=response, body=None),
        "rate": openai.RateLimitError("SECRET", response=response, body=None),
        "status": openai.APIStatusError("SECRET", response=response, body=None),
        "connection": openai.APIConnectionError(request=request),
    }
    with pytest.raises(GenerationError, match=phrase) as exc:
        OpenAIScriptGenerator("model", "medium", OpenAIClient(error=errors[kind])).complete("s", "u")
    assert "SECRET" not in str(exc.value)


@pytest.mark.parametrize("provider,expected_class,model", [
    (None, AnthropicScriptGenerator, "claude-opus-5-5"),
    ("", AnthropicScriptGenerator, "claude-opus-5-5"),
    ("anthropic", AnthropicScriptGenerator, "claude-opus-5-5"),
    (" ANTHROPIC ", AnthropicScriptGenerator, "claude-opus-5-5"),
    ("openai", OpenAIScriptGenerator, "gpt-6.1-sol"),
    (" OpenAI ", OpenAIScriptGenerator, "gpt-6.1-sol"),
])
def test_env_provider(monkeypatch, provider, expected_class, model):
    client = OpenAIClient() if expected_class is OpenAIScriptGenerator else Client()

    def forbidden():
        pytest.fail("Không được tạo client của nhà cung cấp khác")

    monkeypatch.setattr(anthropic, "Anthropic", lambda: client if expected_class is AnthropicScriptGenerator else forbidden())
    monkeypatch.setattr(openai, "OpenAI", lambda: client if expected_class is OpenAIScriptGenerator else forbidden())
    if provider is not None:
        monkeypatch.setenv("NOIDI_LLM_PROVIDER", provider)
    monkeypatch.setenv("OPENAI_API_KEY" if expected_class is OpenAIScriptGenerator else "ANTHROPIC_API_KEY", "fake")
    monkeypatch.setenv("NOIDI_LLM_MODEL", "")
    monkeypatch.setenv("NOIDI_LLM_EFFORT", "")
    generator = generator_from_env()
    assert isinstance(generator, expected_class)
    assert generator.model == model
    assert generator.effort == "medium"
    assert generator.client is client
    monkeypatch.setenv("NOIDI_LLM_MODEL", "custom-model")
    monkeypatch.setenv("NOIDI_LLM_EFFORT", "max")
    generator = generator_from_env()
    assert generator.model == "custom-model"
    assert generator.effort == "max"


@pytest.mark.parametrize("provider", ["unknown", "   "])
def test_env_invalid_provider(monkeypatch, provider):
    def forbidden():
        pytest.fail("Không được tạo client khi provider sai")

    monkeypatch.setattr(anthropic, "Anthropic", forbidden)
    monkeypatch.setattr(openai, "OpenAI", forbidden)
    monkeypatch.setattr(genai, "Client", forbidden)
    monkeypatch.setenv("NOIDI_LLM_PROVIDER", provider)
    with pytest.raises(GenerationError, match="NOIDI_LLM_PROVIDER phải là một trong: anthropic, gemini, openai"):
        generator_from_env()


@pytest.mark.parametrize("key", [None, "", "   "])
def test_openai_missing_key(monkeypatch, key):
    def forbidden():
        pytest.fail("Không được tạo client khi thiếu OPENAI_API_KEY")

    monkeypatch.setattr(openai, "OpenAI", forbidden)
    monkeypatch.setenv("NOIDI_LLM_PROVIDER", "openai")
    if key is not None:
        monkeypatch.setenv("OPENAI_API_KEY", key)
    with pytest.raises(GenerationError, match="Thiếu OPENAI_API_KEY"):
        generator_from_env()


def test_openai_invalid_effort(monkeypatch):
    def forbidden():
        pytest.fail("Không được tạo client khi effort sai")

    monkeypatch.setattr(openai, "OpenAI", forbidden)
    monkeypatch.setenv("NOIDI_LLM_PROVIDER", "openai")
    monkeypatch.setenv("OPENAI_API_KEY", "fake")
    monkeypatch.setenv("NOIDI_LLM_EFFORT", "invalid")
    with pytest.raises(GenerationError, match="NOIDI_LLM_EFFORT"):
        generator_from_env()


@pytest.mark.parametrize("effort", ["low", "medium", "high", "xhigh", "max"])
def test_openai_efforts(effort):
    client = OpenAIClient()
    OpenAIScriptGenerator("model", effort, client).complete("s", "u")
    assert client.kwargs["reasoning"] == {"effort": effort}


def test_flags_override_env(monkeypatch):
    monkeypatch.setenv("NOIDI_LLM_PROVIDER", "anthropic")
    monkeypatch.setenv("NOIDI_LLM_MODEL", "claude-opus-5-5")
    monkeypatch.setenv("OPENAI_API_KEY", "sk-proj-test")
    generator = generator_from_env("openai", "gpt-5.5")
    assert isinstance(generator, OpenAIScriptGenerator)
    assert generator.model == "gpt-5.5"


def test_every_provider_has_key_env_and_default_model():
    from noidi_pipeline.lesson.generator import PROVIDERS

    assert set(PROVIDERS) >= {"anthropic", "openai", "gemini"}
    for name, spec in PROVIDERS.items():
        if name == "fake":
            assert spec.key_env == "" and spec.default_model
            continue
        assert spec.key_env.endswith("_API_KEY") and spec.default_model


def test_openai_insufficient_quota_is_reported_as_missing_credit():
    request = httpx.Request("POST", "https://x")
    body = {"message": "SECRET", "type": "insufficient_quota", "code": "credit_balance_exhausted"}
    error = openai.RateLimitError("SECRET", response=httpx.Response(429, request=request), body=body)
    with pytest.raises(GenerationError, match="hết credit") as exc:
        OpenAIScriptGenerator("model", "medium", OpenAIClient(error=error)).complete("s", "u")
    assert "SECRET" not in str(exc.value)


class GeminiClient:
    def __init__(self, error=None):
        self.models = SimpleNamespace(generate_content=self.generate_content)
        self.kwargs = None
        self.error = error
        self.result = SimpleNamespace(
            text=json.dumps({k: [] for k in ("lines", "vocab", "keyPoints", "focus")}),
            prompt_feedback=None,
            candidates=[SimpleNamespace(finish_reason=types.FinishReason.STOP)],
            usage_metadata=SimpleNamespace(
                prompt_token_count=12, candidates_token_count=34, thoughts_token_count=5,
            ),
        )

    def generate_content(self, **kwargs):
        self.kwargs = kwargs
        if self.error is not None:
            raise self.error
        return self.result


@pytest.mark.parametrize("effort,level", [
    ("low", "LOW"), ("medium", "MEDIUM"), ("high", "HIGH"),
    ("xhigh", "HIGH"), ("max", "HIGH"),
])
def test_gemini_request(effort, level):
    client = GeminiClient()
    data, usage = GeminiScriptGenerator("model", effort, client).complete("system", "user")
    assert set(data) == {"lines", "vocab", "keyPoints", "focus"}
    assert usage == {"input_tokens": 12, "output_tokens": 39}
    assert set(client.kwargs) == {"model", "contents", "config"}
    assert client.kwargs["model"] == "model"
    assert client.kwargs["contents"] == "user"
    config = client.kwargs["config"]
    assert isinstance(config, types.GenerateContentConfig)
    assert config.system_instruction == "system"
    assert config.response_mime_type == "application/json"
    assert config.max_output_tokens == 16000
    assert config.thinking_config.thinking_level == level
    assert set(config.response_json_schema["properties"]) == set(data)
    assert_no_pattern_keyword(config.response_json_schema)
    assert config.temperature is None and config.top_p is None


@pytest.mark.parametrize("usage,expected", [
    (None, {"input_tokens": 0, "output_tokens": 0}),
    (SimpleNamespace(prompt_token_count=None, candidates_token_count=None, thoughts_token_count=None),
     {"input_tokens": 0, "output_tokens": 0}),
    (SimpleNamespace(prompt_token_count=12, candidates_token_count=None, thoughts_token_count=5),
     {"input_tokens": 12, "output_tokens": 5}),
    (SimpleNamespace(prompt_token_count=12, candidates_token_count=34, thoughts_token_count=None),
     {"input_tokens": 12, "output_tokens": 34}),
])
def test_gemini_usage(usage, expected):
    client = GeminiClient()
    client.result.usage_metadata = usage
    assert GeminiScriptGenerator("model", "medium", client).complete("s", "u")[1] == expected


def test_gemini_blocked_prompt():
    client = GeminiClient()
    client.result.prompt_feedback = SimpleNamespace(block_reason="SAFETY")
    client.result.candidates = []
    client.result.text = None
    with pytest.raises(GenerationError, match="Gemini từ chối"):
        GeminiScriptGenerator("model", "medium", client).complete("s", "u")


@pytest.mark.parametrize("candidates", [None, []])
def test_gemini_no_candidate(candidates):
    client = GeminiClient()
    client.result.candidates = candidates
    with pytest.raises(GenerationError, match="không trả ứng viên"):
        GeminiScriptGenerator("model", "medium", client).complete("s", "u")


@pytest.mark.parametrize("reason,phrase", [
    ("MAX_TOKENS", "bị cắt"), ("SAFETY", "từ chối"), ("RECITATION", "từ chối"),
    ("BLOCKLIST", "từ chối"), ("PROHIBITED_CONTENT", "từ chối"), ("SPII", "từ chối"),
    ("OTHER", "chưa hoàn tất"), (None, "chưa hoàn tất"),
])
def test_gemini_finish_reason(reason, phrase):
    client = GeminiClient()
    client.result.candidates[0].finish_reason = types.FinishReason(reason) if reason else None
    client.result.text = None
    with pytest.raises(GenerationError, match=phrase):
        GeminiScriptGenerator("model", "medium", client).complete("s", "u")


@pytest.mark.parametrize("text,phrase", [
    (None, "không trả nội dung"), ("", "không trả nội dung"), (" \n ", "không trả nội dung"),
    ("{bad", "JSON không hợp lệ"), ("[]", "đúng bốn trường"), ("{}", "đúng bốn trường"),
    ('{"lines":[],"vocab":[],"focus":[],"keyPoints":[],"status":"approved"}', "đúng bốn trường"),
])
def test_gemini_invalid_output(text, phrase):
    client = GeminiClient()
    client.result.text = text
    client.result.prompt_feedback = SimpleNamespace(block_reason=None)
    with pytest.raises(GenerationError, match=phrase):
        GeminiScriptGenerator("model", "medium", client).complete("s", "u")


@pytest.mark.parametrize("code,status,message,phrase", [
    (401, "UNAUTHENTICATED", "SECRET", "GEMINI_API_KEY"),
    (403, "PERMISSION_DENIED", "SECRET", "GEMINI_API_KEY"),
    (400, "INVALID_ARGUMENT", "API_KEY SECRET", "GEMINI_API_KEY"),
    (400, "INVALID_ARGUMENT", "SECRET", "HTTP 400"),
    (400, "OTHER", "API_KEY SECRET", "HTTP 400"),
    (429, "RESOURCE_EXHAUSTED", "SECRET", "Hết hạn mức Gemini"),
    (500, "INTERNAL", "SECRET", "HTTP 500"),
])
def test_gemini_sdk_errors(code, status, message, phrase):
    error = errors.ClientError(code, {"error": {"code": code, "status": status, "message": message}})
    with pytest.raises(GenerationError, match=phrase) as exc:
        GeminiScriptGenerator("model", "medium", GeminiClient(error)).complete("s", "u")
    assert "SECRET" not in str(exc.value)
    assert exc.value.__suppress_context__
    if code == 429:
        assert str(exc.value) == (
            "Hết hạn mức Gemini (gói free giới hạn lượt/phút và lượt/ngày). Chờ rồi chạy lại, "
            "xem hạn mức tại aistudio.google.com/rate-limit."
        )


def test_gemini_connection_error():
    error = gemini_httpx.ConnectError("SECRET")
    with pytest.raises(GenerationError, match="Không kết nối được Gemini") as exc:
        GeminiScriptGenerator("model", "medium", GeminiClient(error)).complete("s", "u")
    assert "SECRET" not in str(exc.value)


@pytest.mark.parametrize("key", [None, "", "   "])
def test_gemini_missing_key(monkeypatch, key):
    def forbidden(**kwargs):
        pytest.fail("Không được tạo client khi thiếu GEMINI_API_KEY")

    monkeypatch.setattr(genai, "Client", forbidden)
    monkeypatch.setenv("GOOGLE_API_KEY", "other-key")
    if key is not None:
        monkeypatch.setenv("GEMINI_API_KEY", key)
    with pytest.raises(GenerationError, match="Thiếu GEMINI_API_KEY"):
        generator_from_env("gemini")


@pytest.mark.parametrize("provider", [None, " GeMiNi "])
def test_gemini_env_provider(monkeypatch, provider):
    client = GeminiClient()
    received = []

    def create_client(**kwargs):
        received.append(kwargs)
        return client

    monkeypatch.setattr(genai, "Client", create_client)
    monkeypatch.setenv("NOIDI_LLM_PROVIDER", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "gemini-test-key")
    monkeypatch.setenv("GOOGLE_API_KEY", "other-key")
    generator = generator_from_env(provider)
    assert isinstance(generator, GeminiScriptGenerator)
    assert generator.model == "gemini-3.5-flash"
    assert generator.effort == "medium"
    assert generator.client is client
    assert [kwargs["api_key"] for kwargs in received] == ["gemini-test-key"]
    monkeypatch.setenv("NOIDI_LLM_MODEL", "env-model")
    monkeypatch.setenv("NOIDI_LLM_EFFORT", "max")
    assert generator_from_env("gemini").model == "env-model"
    generator = generator_from_env("gemini", "flag-model")
    assert generator.model == "flag-model"
    assert generator.effort == "max"


def test_gemini_invalid_effort(monkeypatch):
    def forbidden(**kwargs):
        pytest.fail("Không được tạo client khi effort sai")

    monkeypatch.setattr(genai, "Client", forbidden)
    monkeypatch.setenv("GEMINI_API_KEY", "fake")
    monkeypatch.setenv("NOIDI_LLM_EFFORT", "invalid")
    with pytest.raises(GenerationError, match="NOIDI_LLM_EFFORT"):
        generator_from_env("gemini")


def test_gemini_client_retries_transient_errors(monkeypatch):
    from google import genai

    captured = {}
    monkeypatch.setenv("GEMINI_API_KEY", "AIza-test")
    monkeypatch.setattr(genai, "Client", lambda **kwargs: captured.update(kwargs) or object())
    from noidi_pipeline.lesson.generator import GeminiScriptGenerator

    GeminiScriptGenerator("gemini-3.5-flash", "medium")
    assert captured["api_key"] == "AIza-test"
    assert captured["http_options"].retry_options.attempts == 4
    assert captured["http_options"].timeout == 600_000


def test_env_model_belongs_to_env_provider(monkeypatch):
    """--provider khác NOIDI_LLM_PROVIDER mà không có --model: không mượn model của nhà cung cấp kia."""
    monkeypatch.setenv("NOIDI_LLM_PROVIDER", "anthropic")
    monkeypatch.setenv("NOIDI_LLM_MODEL", "claude-opus-5-5")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-ant-test")
    monkeypatch.setenv("OPENAI_API_KEY", "sk-proj-test")
    assert generator_from_env("openai", None).model == "gpt-6.1-sol"
    assert generator_from_env("anthropic", None).model == "claude-opus-5-5"
    assert generator_from_env(None, None).model == "claude-opus-5-5"


@pytest.mark.parametrize("kind", ["anthropic", "openai"])
def test_generic_sdk_error_becomes_generation_error(kind):
    request = httpx.Request("POST", "https://x")
    if kind == "anthropic":
        error = anthropic.APIResponseValidationError(response=httpx.Response(200, request=request), body="SECRET")
        generator = AnthropicScriptGenerator("model", "medium", Client(error=error))
    else:
        error = openai.APIResponseValidationError(response=httpx.Response(200, request=request), body="SECRET")
        generator = OpenAIScriptGenerator("model", "medium", OpenAIClient(error=error))
    with pytest.raises(GenerationError, match="không đúng định dạng") as exc:
        generator.complete("s", "u")
    assert "SECRET" not in str(exc.value)
