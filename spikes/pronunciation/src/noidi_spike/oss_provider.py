import json
import time
import wave
from pathlib import Path
import numpy as np
from .align import align
from .models import AssessResult, WordResult, PhoneResult
from .phones import pronunciation_variants, reference_phones, phone_equal, MODEL_TO_ARPA, VOWELS, display_phone
from .text import tokenize


def _distance(refs, hyp) -> int:
    flat = [p for group in refs if group for p in group]
    return sum(op != 'match' for op, _, _ in align(flat, hyp, phone_equal))


def _best_reference(words: list[str], hyp: list[str]):
    """Chọn cách đọc CMUdict khớp nhất cho từng từ (một lượt tham lam, trái sang phải).

    Tránh báo nhầm ở dạng đọc nhẹ hợp lệ (to → T AH0). Đã kiểm: không biến thể nào của
    các từ có lỗi dự định trùng với lỗi đó (data/sentences.json).
    """
    choice = [0] * len(words)
    best = _distance(reference_phones(words, choice), hyp)
    for index, word in enumerate(words):
        variants = pronunciation_variants(word, index) or []
        for pick in range(1, len(variants)):
            trial = choice[:index] + [pick] + choice[index + 1:]
            distance = _distance(reference_phones(words, trial), hyp)
            if distance < best:
                best, choice = distance, trial
    return reference_phones(words, choice)


def score_from_tokens(text: str, tokens: list[tuple[str, int]], cfg: dict):
    words = tokenize(text)
    hyp, frames = [], []
    unmapped = 0
    for token, frame in tokens:
        phones = MODEL_TO_ARPA.get(token, ('?',))
        unmapped += phones == ('?',)
        hyp.extend(phones)
        frames.extend([frame] * len(phones))
    refs = _best_reference(words, hyp)
    flat = [p for group in refs if group for p in group]
    operations = [[] for _ in words]
    previous = 0
    for op, i, j in align(flat, hyp, phone_equal):
        if i is not None:
            previous = flat[i].word_index
        if words:
            operations[previous].append((op, i, j))
    results = []
    previous_end = None
    for index, (word, ref, ops) in enumerate(zip(words, refs, operations)):
        if ref is None:
            results.append(WordResult(index, word, error_type='oov'))
            continue
        if index + 1 < len(words) and refs[index + 1] is None:
            # Âm chèn sau âm chuẩn cuối của từ này thuộc về từ oov kế tiếp, không phạt từ này.
            last_ref = max((k for k, (op, i, _) in enumerate(ops) if i is not None), default=-1)
            ops = ops[:last_ref + 1]
        matches = sum(op == 'match' for op, _, _ in ops)
        inserts = sum(op == 'ins' for op, _, _ in ops)
        score = 100 * matches / (len(ref) + inserts)
        reference_ops = [(op, i, j) for op, i, j in ops if i is not None]
        last_op = reference_ops[-1][0]
        final_error = ref[-1].arpa not in VOWELS and last_op in {'sub', 'del'}
        timed = [frames[j] for op, _, j in ops if op in {'match', 'sub'}]
        start = round(min(timed) * cfg['frame_sec'] * 1000) if timed else None
        end = round((max(timed) + 1) * cfg['frame_sec'] * 1000) if timed else None
        error = 'omission' if all(op == 'del' for op, _, _ in reference_ops) else 'mispronunciation' if any(op != 'match' for op, _, _ in ops) else 'none'
        result = WordResult(index, word, score, error,
                            score < cfg['word_score_threshold'] or cfg['flag_final_consonant'] and final_error,
                            start, end,
                            [PhoneResult(display_phone(flat[i]), 100 if op == 'match' else 0) for op, i, _ in reference_ops],
                            start is not None and previous_end is not None and start - previous_end >= cfg['pause_ms'])
        results.append(result)
        if end is not None:
            previous_end = end
    scores = [w.score for w in results if w.score is not None]
    return results, {'AccuracyScore': sum(scores) / len(scores) if scores else 0, 'unmapped': unmapped}


class OssScorer:
    def __init__(self, cfg):
        import torch
        from transformers import Wav2Vec2FeatureExtractor, Wav2Vec2ForCTC
        from huggingface_hub import hf_hub_download
        self.cfg = cfg
        self.torch = torch
        self.extractor = Wav2Vec2FeatureExtractor.from_pretrained(cfg['model_id'], local_files_only=True)
        self.model = Wav2Vec2ForCTC.from_pretrained(cfg['model_id'], local_files_only=True).eval()
        with open(hf_hub_download(cfg['model_id'], 'vocab.json', local_files_only=True), encoding='utf-8') as stream:
            self.vocab = {value: key for key, value in json.load(stream).items()}

    def assess(self, wav: Path, text: str, recording_id=None) -> AssessResult:
        result = AssessResult('oss', recording_id, text)
        started = time.perf_counter()
        try:
            with wave.open(str(wav), 'rb') as stream:
                if (stream.getframerate(), stream.getnchannels(), stream.getsampwidth(), stream.getcomptype()) != (16000, 1, 2, 'NONE'):
                    raise ValueError('WAV phải là PCM 16-bit, 16 kHz mono')
                samples = np.frombuffer(stream.readframes(stream.getnframes()), dtype='<i2').astype(np.float32) / 32768
            inputs = self.extractor(samples, sampling_rate=16000, return_tensors='pt')
            with self.torch.inference_mode():
                ids = self.model(**inputs).logits.argmax(dim=-1)[0].tolist()
            tokens = []
            previous = None
            for frame, token_id in enumerate(ids):
                token = self.vocab[token_id]
                if token_id != previous and token_id != self.model.config.pad_token_id and token not in {'<s>', '</s>', '<unk>'}:
                    tokens.append((token, frame))
                previous = token_id
            result.words, result.overall = score_from_tokens(text, tokens, self.cfg)
            result.raw = {'tokens': tokens}
            result.latency_ms = round((time.perf_counter() - started) * 1000)
        except Exception as exc:
            result.error = str(exc)[:200]
        return result
