import json
from pathlib import Path


def init_labels(sentences, path: Path, force=False):
    if path.exists() and not force:
        raise FileExistsError(f'Đáp án đã có: {path}; dùng --force để ghi đè')
    recordings = {}
    for sid, sentence in sentences.items():
        for kind in ('correct', 'error'):
            recordings[f'{sid}-{kind}'] = {
                'errors': [{key: value for key, value in error.items() if key != 'note'} for error in sentence.planned_errors] if kind == 'error' else [],
                'checked': False, 'notes': ''}
    data = {'version': 1, 'recordings': recordings}
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return data


def load_labels(path: Path) -> dict:
    return json.loads(path.read_text(encoding='utf-8'))
