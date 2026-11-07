import json
from pathlib import Path
import yaml
from .models import Sentence

SPIKE_DIR = Path(__file__).resolve().parents[2]
REPO_ROOT = SPIKE_DIR.parents[1]
DATA_DIR = SPIKE_DIR / 'data'
RESULTS_DIR = SPIKE_DIR / 'results'
RECORDINGS_RAW = SPIKE_DIR / 'recordings/raw'
RECORDINGS_WAV = SPIKE_DIR / 'recordings/wav'


def load_config() -> dict:
    return yaml.safe_load((SPIKE_DIR / 'config.yaml').read_text(encoding='utf-8'))


def load_sentences() -> dict[str, Sentence]:
    data = json.loads((DATA_DIR / 'sentences.json').read_text(encoding='utf-8'))
    return {item['id']: Sentence(**item) for item in data['sentences']}
