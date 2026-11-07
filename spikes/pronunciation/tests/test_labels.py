import pytest
from noidi_spike.labels import init_labels, load_labels
from noidi_spike.paths import load_sentences


def test_labels(tmp_path):
    path = tmp_path / 'labels.json'
    labels = init_labels(load_sentences(), path)
    assert len(labels['recordings']) == 40
    assert labels['recordings']['s04-error']['errors'][0]['index'] is None
    assert labels['recordings']['s04-error']['errors'][0]['type'] == 'choppy'
    with pytest.raises(FileExistsError):
        init_labels(load_sentences(), path)
    assert load_labels(path) == labels
