from math import ceil
from .azure_provider import parse_azure_json
from .oss_provider import score_from_tokens
from .text import tokenize


def _rate(count, total):
    return count / total if total else 0


def nearest_rank(values, p):
    return sorted(values)[ceil(p * len(values)) - 1] if values else None


def evaluate(results, labels, sentences, cfg, provider: str, word_threshold: float | None = None) -> dict:
    by_type = {kind: {'detected': 0, 'total': 0, 'rate': 0} for kind in ('final_consonant', 'stress', 'choppy', 'other')}
    failed, latencies, oov = [], [], []
    false_count = false_total = correct_count = correct_total = unmapped = 0
    recordings = labels['recordings']
    for rid, label in recordings.items():
        result = results.get(rid)
        if result is None or result.error:
            failed.append(rid)
            continue
        words = result.words
        if word_threshold is not None:
            provider_cfg = {**cfg[provider], 'word_score_threshold': word_threshold}
            if result.raw is not None:
                if provider == 'azure':
                    words, _ = parse_azure_json(result.raw, result.text, provider_cfg)
                else:
                    words, _ = score_from_tokens(result.text, result.raw['tokens'], provider_cfg)
            else:
                raise ValueError(f'{rid}: thiếu raw để tính lại ngưỡng')
        errors = label['errors']
        error_indices = {error['index'] for error in errors if error['index'] is not None}
        word_map = {word.index: word for word in words}
        n_words = len(tokenize(sentences[rid.rsplit('-', 1)[0]].text))
        for error in errors:
            counter = by_type[error['type']]
            counter['total'] += 1
            if error['type'] == 'choppy':
                detected = n_words > 1 and sum(w.break_before for w in words if w.index != 0) / (n_words - 1) >= cfg['choppy']['min_break_fraction']
            else:
                word = word_map.get(error['index'])
                detected = word is not None and word.flagged
            counter['detected'] += int(detected)
        for word in words:
            if word.error_type == 'oov':
                oov.append({'recording_id': rid, 'index': word.index, 'word': word.word})
                continue
            if word.index not in error_indices:
                false_total += 1
                false_count += int(word.flagged)
                if rid.endswith('-correct'):
                    correct_total += 1
                    correct_count += int(word.flagged)
        if result.latency_ms is not None:
            latencies.append(result.latency_ms)
        unmapped += int(result.overall.get('unmapped', 0))
    for counter in by_type.values():
        counter['rate'] = _rate(counter['detected'], counter['total'])
    detected = sum(c['detected'] for c in by_type.values())
    total = sum(c['total'] for c in by_type.values())
    p95 = nearest_rank(latencies, .95)
    costs = cfg['cost']
    cost = {str(minutes): (minutes * costs['days_per_month'] / 60 * costs['azure']['usd_per_audio_hour'] if provider == 'azure'
                          else costs['oss']['server_usd_month'] / costs['oss']['learners_per_server']) for minutes in costs['minutes_per_day']}
    return {'detected': detected, 'total': total, 'rate': _rate(detected, total), 'by_type': by_type,
            'false_positive': {'count': false_count, 'total': false_total, 'rate': _rate(false_count, false_total), 'correct_only_rate': _rate(correct_count, correct_total)},
            'latency': {'p50': nearest_rank(latencies, .5), 'p95': p95, 'n': len(latencies)},
            'cost': cost, 'free_tier': costs[provider]['free_tier'], 'failed': failed,
            'oov_words': oov, 'unmapped_tokens': unmapped,
            'pass': {'detection': total > 0 and _rate(detected, total) >= cfg['acceptance']['min_detection_rate'],
                     'latency': p95 is not None and p95 <= cfg['acceptance']['max_p95_latency_ms']},
            'recordings': len(recordings), 'checked': sum(bool(label.get('checked')) for label in recordings.values())}
