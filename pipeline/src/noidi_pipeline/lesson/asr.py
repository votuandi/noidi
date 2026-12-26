"""Adapter ASR và căn thời gian từng từ (WhisperX + FakeAligner cho test/e2e)."""

from dataclasses import dataclass
import os
from pathlib import Path
from typing import Protocol

from .audio import AudioError
from .checks import WORD


@dataclass(frozen=True)
class AlignedWord:
    t: str
    s: int
    e: int
    c: float


@dataclass(frozen=True)
class AlignedSegment:
    id: str
    speaker: str
    text: str
    start_ms: int
    end_ms: int
    words: list[AlignedWord]


class AsrAligner(Protocol):
    def align(self, wav_path: Path, *, script: dict | None, duration_ms: int) -> list[AlignedSegment]: ...


def resolve_asr_provider(provider: str | None) -> str:
    """Chọn bộ căn thời gian; fail-closed với provider='fake' khi thiếu NOIDI_ASR_FAKE=1."""
    chosen = (provider or "whisperx").strip().lower()
    if chosen == "fake":
        if os.environ.get("NOIDI_ASR_FAKE") != "1":
            raise AudioError("Bộ căn thời gian giả (fake) chỉ chạy khi đặt NOIDI_ASR_FAKE=1.")
        return "fake"
    if chosen == "whisperx":
        return "whisperx"
    raise AudioError(f"Không hỗ trợ bộ căn thời gian '{chosen}' (chỉ hỗ trợ whisperx hoặc fake).")


def make_aligner(provider: str) -> AsrAligner:
    resolved = resolve_asr_provider(provider)
    if resolved == "fake":
        return FakeAligner()
    return WhisperXAligner()


def _distribute_words(tokens: list[str], start_ms: int, end_ms: int, confidences: list[float]) -> list[AlignedWord]:
    if not tokens:
        return []
    span = max(end_ms - start_ms, len(tokens) * 10)
    step = span / len(tokens)
    result: list[AlignedWord] = []
    prev_end = start_ms
    for i, token in enumerate(tokens):
        s = max(prev_end, round(start_ms + i * step))
        e = round(start_ms + (i + 1) * step) if i < len(tokens) - 1 else max(end_ms, s + 10)
        if e <= s:
            e = s + 10
        result.append(AlignedWord(t=token, s=s, e=e, c=round(confidences[i], 2)))
        prev_end = e
    return result


class FakeAligner:
    """Bộ căn thời gian giả, tất định cho test và e2e offline."""

    _FREE_LINES = [
        ("s1", "A", "Morning everyone, let us review the sprint timeline together."),
        ("s2", "A", "First, the mobile checkout fix is ready for staging today."),
        ("s3", "A", "Please share any blockers before we wrap up this standup."),
    ]

    def align(self, wav_path: Path, *, script: dict | None, duration_ms: int) -> list[AlignedSegment]:
        if duration_ms <= 0:
            raise AudioError("Audio không có thời lượng hợp lệ để căn thời gian.")
        if script is not None:
            raw_lines = [
                (str(line["id"]), str(line["speaker"]), str(line["text"]))
                for line in script.get("lines", [])
            ]
            if not raw_lines:
                raise AudioError("Kịch bản không có câu nào để căn thời gian.")
            low_score = 0.55
            high_score = 0.95
        else:
            raw_lines = list(self._FREE_LINES)
            low_score = 0.52
            high_score = 0.94

        # Đếm tổng số từ để gán cố định 2 từ độ tin cậy thấp phục vụ kiểm thử AC2
        tokenized = [WORD.findall(text) for _, _, text in raw_lines]
        total_words = sum(len(toks) for toks in tokenized)
        low_indices = {1, min(4, total_words - 1)} if total_words >= 2 else ({0} if total_words == 1 else set())

        count = len(raw_lines)
        seg_span = max(duration_ms / count, 200.0)
        segments: list[AlignedSegment] = []
        word_cursor = 0
        prev_seg_end = 0
        for idx, ((line_id, speaker, text), tokens) in enumerate(zip(raw_lines, tokenized)):
            if not tokens:
                raise AudioError(f"Câu {line_id} không có từ tiếng Anh nào.")
            s_ms = max(prev_seg_end, round(idx * seg_span))
            e_ms = round((idx + 1) * seg_span) if idx < count - 1 else max(duration_ms, s_ms + len(tokens) * 10)
            if e_ms <= s_ms:
                e_ms = s_ms + len(tokens) * 10
            confs = [
                low_score if (word_cursor + wi) in low_indices else high_score
                for wi in range(len(tokens))
            ]
            word_cursor += len(tokens)
            words = _distribute_words(tokens, s_ms, e_ms, confs)
            seg_end = max(e_ms, words[-1].e)
            segments.append(AlignedSegment(
                id=line_id,
                speaker=speaker,
                text=text,
                start_ms=words[0].s,
                end_ms=seg_end,
                words=words,
            ))
            prev_seg_end = seg_end
        return segments


class WhisperXAligner:
    """Adapter WhisperX (import lười để CI không phải cài PyTorch/WhisperX)."""

    def __init__(self, model_name: str | None = None, device: str | None = None) -> None:
        self.model_name = (model_name or os.environ.get("NOIDI_WHISPERX_MODEL") or "small.en").strip()
        self.device = (device or os.environ.get("NOIDI_WHISPERX_DEVICE") or "auto").strip().lower()

    def _resolve_device(self) -> str:
        if self.device in ("cuda", "cpu"):
            return self.device
        try:
            import torch
            return "cuda" if torch.cuda.is_available() else "cpu"
        except ImportError:
            return "cpu"

    def align(self, wav_path: Path, *, script: dict | None, duration_ms: int) -> list[AlignedSegment]:
        try:
            import whisperx
        except ImportError:
            raise AudioError(
                "Chưa cài WhisperX. Chạy: uv --directory pipeline sync --extra whisperx"
            ) from None

        device = self._resolve_device()
        compute_type = "float16" if device == "cuda" else "int8"
        audio = whisperx.load_audio(str(wav_path))

        if script is not None:
            lines = script.get("lines", [])
            if not lines:
                raise AudioError("Kịch bản không có câu nào để căn thời gian.")
            total_s = max(duration_ms / 1000.0, 0.5)
            step = total_s / len(lines)
            raw_segments = [
                {"text": str(line["text"]), "start": i * step, "end": (i + 1) * step}
                for i, line in enumerate(lines)
            ]
            meta_lines = [(str(line["id"]), str(line["speaker"]), str(line["text"])) for line in lines]
        else:
            model = whisperx.load_model(self.model_name, device, compute_type=compute_type, language="en")
            result = model.transcribe(audio, batch_size=8)
            raw_segments = result.get("segments") or []
            if not raw_segments:
                raise AudioError("WhisperX không nhận diện được lời nói nào trong file audio.")
            meta_lines = [
                (f"s{i + 1}", "A", str(seg.get("text", "")).strip())
                for i, seg in enumerate(raw_segments)
                if str(seg.get("text", "")).strip()
            ]
            raw_segments = [seg for seg in raw_segments if str(seg.get("text", "")).strip()]

        align_model, align_meta = whisperx.load_align_model(language_code="en", device=device)
        aligned = whisperx.align(raw_segments, align_model, align_meta, audio, device, return_char_alignments=False)
        aligned_segments = aligned.get("segments") or []

        output: list[AlignedSegment] = []
        prev_end = 0
        for idx, seg in enumerate(aligned_segments):
            line_id, speaker, fallback_text = (
                meta_lines[idx] if idx < len(meta_lines) else (f"s{idx + 1}", "A", str(seg.get("text", "")).strip())
            )
            text = fallback_text or str(seg.get("text", "")).strip()
            raw_words = seg.get("words") or []
            seg_start = max(prev_end, round(float(seg.get("start", prev_end / 1000.0)) * 1000))
            seg_end = max(seg_start + 10, round(float(seg.get("end", (seg_start + 500) / 1000.0)) * 1000))
            words: list[AlignedWord] = []
            w_prev = seg_start
            for rw in raw_words:
                tok = str(rw.get("word", "")).strip()
                if not WORD.search(tok):
                    continue
                raw_s = rw.get("start")
                ws = round(float(raw_s) * 1000) if raw_s is not None else w_prev
                raw_e = rw.get("end")
                we = round(float(raw_e) * 1000) if raw_e is not None else ws + 50
                ws = max(w_prev, ws)
                we = max(ws + 10, we)
                raw_score = rw.get("score")
                score = float(raw_score) if raw_score is not None else 0.5
                words.append(AlignedWord(t=tok, s=ws, e=we, c=round(max(0.0, min(1.0, score)), 2)))
                w_prev = we
            if not words:
                tokens = WORD.findall(text)
                if not tokens:
                    continue
                words = _distribute_words(tokens, seg_start, seg_end, [0.5] * len(tokens))
            final_start = words[0].s
            final_end = max(seg_end, words[-1].e)
            output.append(AlignedSegment(
                id=line_id,
                speaker=speaker,
                text=text,
                start_ms=final_start,
                end_ms=final_end,
                words=words,
            ))
            prev_end = final_end

        if not output:
            raise AudioError("WhisperX không trả về câu nào hợp lệ.")
        return output
