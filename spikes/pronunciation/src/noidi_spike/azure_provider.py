import json
import os
import time
from pathlib import Path
from .align import align
from .models import AssessResult, WordResult, PhoneResult
from .text import tokenize


def parse_azure_json(j: dict, text: str, cfg: dict):
    best = j['NBest'][0]
    source = [w for w in best.get('Words', []) if w.get('PronunciationAssessment', {}).get('ErrorType') != 'Insertion']
    words = tokenize(text)
    pairs = ([( 'match', i, i) for i in range(len(words))] if len(source) == len(words)
             else align(words, [w['Word'].lower() for w in source], lambda a, b: a == b))
    results = [WordResult(i, word, error_type='omission', flagged=True) for i, word in enumerate(words)]
    for op, i, k in pairs:
        if op not in {'match', 'sub'}:
            continue
        item = source[k]
        pa = item.get('PronunciationAssessment', {})
        error = pa.get('ErrorType', 'None')
        score = pa.get('AccuracyScore')
        start = item.get('Offset')
        duration = item.get('Duration')
        results[i] = WordResult(
            i, words[i], score, error.lower() if error.lower() in {'mispronunciation', 'omission'} else 'none',
            error in cfg['flag_error_types'] or score is not None and score < cfg['word_score_threshold'],
            start // 10000 if start is not None else None,
            (start + duration) // 10000 if start is not None and duration is not None else None,
            [PhoneResult(p['Phoneme'], p.get('PronunciationAssessment', {}).get('AccuracyScore')) for p in item.get('Phonemes', [])],
            cfg['break_error_type'] in pa.get('Feedback', {}).get('Prosody', {}).get('Break', {}).get('ErrorTypes', []))
    return results, {key: float(value) for key, value in best.get('PronunciationAssessment', {}).items()
                     if key in {'AccuracyScore', 'FluencyScore', 'ProsodyScore', 'CompletenessScore', 'PronScore'}}


def assess_azure(wav: Path, text: str, cfg: dict, recording_id: str | None = None) -> AssessResult:
    result = AssessResult('azure', recording_id, text)
    key = os.environ.get('AZURE_SPEECH_KEY', '')
    region = os.environ.get('AZURE_SPEECH_REGION', '')
    if not key or not region:
        result.error = 'thiếu AZURE_SPEECH_KEY hoặc AZURE_SPEECH_REGION'
        return result
    try:
        import azure.cognitiveservices.speech as speech
        speech_config = speech.SpeechConfig(subscription=key, region=region)
        speech_config.speech_recognition_language = cfg['locale']
        speech_config.set_property(speech.PropertyId.Speech_SegmentationSilenceTimeoutMs, str(cfg['segmentation_silence_ms']))
        recognizer = speech.SpeechRecognizer(speech_config=speech_config, audio_config=speech.audio.AudioConfig(filename=str(wav)))
        assessment = speech.PronunciationAssessmentConfig(
            reference_text=text, grading_system=speech.PronunciationAssessmentGradingSystem.HundredMark,
            granularity=speech.PronunciationAssessmentGranularity.Phoneme, enable_miscue=True)
        assessment.phoneme_alphabet = 'IPA'
        assessment.enable_prosody_assessment()
        assessment.apply_to(recognizer)
        started = time.perf_counter()
        response = recognizer.recognize_once()
        elapsed = round((time.perf_counter() - started) * 1000)
        if response.reason != speech.ResultReason.RecognizedSpeech:
            details = getattr(getattr(response, 'cancellation_details', None), 'error_details', '')
            raise RuntimeError(f'{response.reason}: {details}')
        raw = json.loads(response.properties.get(speech.PropertyId.SpeechServiceResponse_JsonResult))
        result.words, result.overall = parse_azure_json(raw, text, cfg)
        result.raw = raw
        result.latency_ms = elapsed
    except Exception as exc:
        result.error = str(exc).replace(key, '[REDACTED]')[:200]
        result.words = []
        result.latency_ms = None
    return result
