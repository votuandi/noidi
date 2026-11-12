"""Deterministic listening-test checks; no model calls."""
from itertools import combinations

from .brief import load_yaml_data
from .phonetics import normalize

_NUMBERS = set(('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand first second third fourth fifth sixth seventh eighth ninth tenth').split())


def normalized(text):
    return ' '.join(filter(None, (normalize(t) for t in text.split())))


def check_tests(tests: dict, transcript: dict, annotations: dict, cefr: str, focus: list[str], *,
                speakers: list[str] | None = None) -> list[dict]:
    issues = []
    lines = {l['id']: l for l in transcript['lines']}
    ann = {s['id']: s['words'] for s in annotations['segments']}
    weak = load_yaml_data('weak_forms.yaml')
    # Tên người nói (script.json); transcript chỉ có id A/B nên không dùng làm tên riêng.
    names = {normalize(n) for n in speakers or []} - {''}

    def add(code, part, message, item=None, severity='error'):
        issues.append(dict(code=code, severity=severity, part=part, itemId=item, message=message))

    def focused(line):
        words = [normalize(w['t']) for w in line['words']]
        annotations_words = ann.get(line['id'], [])
        checks = {'final-s': any(w.endswith('s') for w in words),
                  'final-ed': any(w.endswith('ed') for w in words),
                  'linking-cv': any(w.get('linkNext') for w in annotations_words),
                  'weak-forms': any(w.get('weak') for w in annotations_words)}
        checkable = [f for f in focus if f in checks]
        return not checkable or any(checks[f] for f in checkable)

    mcq = tests['mcq']
    if not 3 <= len(mcq) <= 5:
        add('mcq-count', 'mcq', 'Cần 3–5 câu trắc nghiệm.')
    kinds = [q['kind'] for q in mcq]
    if kinds.count('main-idea') != 1 or not 2 <= kinds.count('detail') <= 3 or kinds.count('inference') != (0 if cefr == 'A2' else 1):
        add('mcq-kinds', 'mcq', 'Cần một câu ý chính, 2–3 câu chi tiết và một câu suy luận (A2 không có suy luận).')
    for q in mcq:
        ident = q['id']
        line = lines.get(q['segmentId'])
        if line is None:
            add('mcq-segment', 'mcq', 'Câu bằng chứng không tồn tại.', ident)
        evidence = normalized(q['evidence'])
        if len(evidence.split()) < 3 or line is None or f' {evidence} ' not in f" {normalized(line['text'])} ":
            add('mcq-evidence', 'mcq', 'Trích nguyên văn ít nhất ba từ trong câu bằng chứng.', ident)
        if not q['question'].strip() or any(not o.strip() for o in q['options']):
            add('mcq-empty', 'mcq', 'Câu hỏi và phương án không được trống.', ident)
        def tokens(option):
            return {t[:-1] if len(t) > 3 and t.endswith('s') else t for t in normalized(option).split()}
        if any(normalized(a) == normalized(b) or (bool(tokens(a) | tokens(b)) and len(tokens(a) & tokens(b)) / len(tokens(a) | tokens(b)) >= .8) for a, b in combinations(q['options'], 2)):
            add('mcq-options', 'mcq', 'Các phương án trùng hoặc quá giống nhau.', ident)

    gaps = tests['gaps']
    if not 6 <= len(gaps) <= 10:
        add('gap-count', 'gaps', 'Cần 6–10 chỗ trống.')
    ranges = {}
    for g in gaps:
        ident, sid = g['id'], g['segmentId']
        line = lines.get(sid)
        if line is None:
            add('gap-segment', 'gaps', 'Câu chứa chỗ trống không tồn tại.', ident)
            continue
        start, count = g['wordStart'], g['wordCount']
        end = start + count
        if start < 0 or count < 1 or end > len(line['words']):
            add('gap-range', 'gaps', 'Khoảng chỗ trống nằm ngoài câu.', ident)
            continue
        raw = [w['t'] for w in line['words'][start:end]]
        words = [normalize(w) for w in raw]
        marks = ann.get(sid, [])[start:end]
        answers = g['answers']
        if not answers or any(not a.strip() for a in answers) or normalized(answers[0]) != normalized(' '.join(raw)):
            add('gap-answer', 'gaps', 'Đáp án đầu phải khớp nguyên văn khoảng chỗ trống.', ident)
        if any(start < b and a < end for a, b in ranges.get(sid, [])):
            add('gap-overlap', 'gaps', 'Chỗ trống chồng lên chỗ trống khác.', ident)
        ranges.setdefault(sid, []).append((start, end))
        valid = {'final-s': len(words[-1]) > 2 and words[-1].endswith('s'),
                 'final-ed': words[-1].endswith(('ed', 'd')),
                 'weak-form': any(w in weak for w in words) or any(w.get('weak') for w in marks),
                 'linking': any(w.get('linkNext') for w in marks[:-1]),
                 'number': any(w.isdigit() or w in _NUMBERS for w in words),
                 'proper-noun': any((w[:1].isupper() and start + i > 0) or normalize(w) in names for i, w in enumerate(raw))}
        if not valid.get(g['kind'], False):
            add('gap-kind', 'gaps', 'Loại chỗ trống không khớp từ đã chọn.', ident)
    if len({g['kind'] for g in gaps}) < 3:
        add('gap-kind-mix', 'gaps', 'Nên chọn ít nhất ba loại chỗ trống.', severity='warning')

    dictation = tests['dictation']
    if not 3 <= len(dictation) <= 5:
        add('dictation-count', 'dictation', 'Cần 3–5 câu chép chính tả.')
    seen = set()
    for d in dictation:
        ident, sid = d['id'], d['segmentId']
        if sid in seen:
            add('dictation-duplicate', 'dictation', 'Câu chép chính tả bị trùng.', ident)
        seen.add(sid)
        line = lines.get(sid)
        if line is None:
            add('dictation-segment', 'dictation', 'Câu chép chính tả không tồn tại.', ident)
            continue
        n = len(line['words'])
        if not 8 <= n <= 20:
            add('dictation-length', 'dictation', 'Câu chép chính tả cần 8–20 từ.', ident)
        elif n >= 16:
            add('dictation-length-long', 'dictation', 'Câu dài, nên chọn câu ngắn hơn.', ident, 'warning')
        if not focused(line):
            add('dictation-focus', 'dictation', 'Câu chưa chứa đủ trọng tâm nghe kiểm được.', ident, 'warning')

    summary = tests['summary']
    points = summary['keyPoints']
    if not 3 <= len(points) <= 5:
        add('summary-keypoints', 'summary', 'Cần 3–5 ý chính.')
    touched = set()
    positions = {sid: i * 3 // len(lines) for i, sid in enumerate(lines)}
    for p in points:
        if p['weight'] not in (1, 2, 3):
            add('summary-weight', 'summary', 'Trọng số phải từ 1 đến 3.')
        if not p['segmentIds'] or any(s not in lines for s in p['segmentIds']):
            add('summary-segments', 'summary', 'Mỗi ý chính phải chỉ đến câu hợp lệ.')
        touched.update(positions[s] for s in p['segmentIds'] if s in positions)
    if touched != {0, 1, 2}:
        add('summary-coverage', 'summary', 'Ý chính phải bao quát đầu, giữa và cuối bài.')
    if not 40 <= len(summary['sample'].split()) <= 60:
        add('summary-sample', 'summary', 'Bài mẫu cần 40–60 từ.')
    if summary['lang'] != ('vi' if cefr == 'A2' else 'en'):
        add('summary-lang', 'summary', 'Ngôn ngữ bài mẫu không khớp trình độ.')
    if not summary['prompt'].strip() or any(not p['text'].strip() for p in points):
        add('summary-empty', 'summary', 'Đề bài và ý chính không được trống.')
    shadow = tests['shadow']
    if not 5 <= len(shadow) <= 8:
        add('shadow-count', 'shadow', 'Cần chọn 5–8 câu shadowing.')
    seen = set()
    for sid in shadow:
        if sid not in lines or sid in seen:
            add('shadow-segment', 'shadow', 'Câu shadowing không tồn tại hoặc bị trùng.', sid)
        elif not focused(lines[sid]):
            add('shadow-focus', 'shadow', 'Câu chưa chứa đủ trọng tâm nghe kiểm được.', sid, 'warning')
        seen.add(sid)
    return issues
