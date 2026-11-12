"""Exercise each independent rule with a controlled violation."""
import json
from pathlib import Path

import pytest

from noidi_pipeline.lesson.tests_rules import check_tests


@pytest.fixture
def data():
    script = json.loads((Path(__file__).parent / 'fixtures/lesson/script-b1-tests.json').read_text())
    lines = [dict(l, words=[{'t': t} for t in l['text'].split()]) for l in script['lines']]
    transcript = {'lines': lines, 'speakers': script['speakers']}
    annotations = {'segments': [dict(id=l['id'], words=[dict(weak=True, linkNext=True) for w in l['words']]) for l in lines]}
    mcq = [dict(id=f'q{i+1}', kind=k, question='What happened?', options=['The plan changed', 'A customer called', 'Lunch was cancelled', 'Nothing happened'], answer=0, segmentId='s1', evidence="ready to share") for i,k in enumerate(['main-idea','detail','detail','inference'])]
    gaps = []
    for i,(sid,start,kind) in enumerate([('s1',5,'number'),('s2',8,'final-s'),('s3',5,'final-ed'),('s4',4,'weak-form'),('s5',3,'final-s'),('s6',2,'final-s')]):
        gaps.append(dict(id=f'g{i+1}',segmentId=sid,wordStart=start,wordCount=1,answers=[lines[int(sid[1:])-1]['words'][start]['t']],kind=kind))
    tests = dict(mcq=mcq,gaps=gaps,dictation=[dict(id=f'd{i}',segmentId=f's{i}') for i in range(1,4)], summary=dict(prompt='Tóm tắt bài.',lang='en',keyPoints=[dict(text='A point',weight=1,segmentIds=[s]) for s in ['s1','s4','s8']],sample=' '.join(['word']*45)),shadow=[f's{i}' for i in range(1,7)])
    return tests,transcript,annotations


def run(data,cefr='B1',focus=None):
    return check_tests(*data,cefr,focus or [])


def test_valid(data):
    assert run(data) == []


@pytest.mark.parametrize('code,change', [
 ('mcq-count',lambda t: t.update(mcq=[])),
 ('mcq-kinds',lambda t: t['mcq'][3].update(kind='detail')),
 ('mcq-segment',lambda t: t['mcq'][0].update(segmentId='s99')),
 ('mcq-evidence',lambda t: t['mcq'][0].update(evidence='not in transcript')),
 ('mcq-options',lambda t: t['mcq'][0].update(options=['the new page','the new pages','other','wrong'])),
 ('mcq-empty',lambda t: t['mcq'][0].update(question=' ')),
 ('gap-count',lambda t: t.update(gaps=[])),
 ('gap-segment',lambda t: t['gaps'][0].update(segmentId='s99')),
 ('gap-range',lambda t: t['gaps'][0].update(wordStart=100)),
 ('gap-answer',lambda t: t['gaps'][0].update(answers=['wrong'])),
 ('gap-overlap',lambda t: t['gaps'].append(dict(t['gaps'][0],id='g7'))),
 ('gap-kind',lambda t: t['gaps'][0].update(kind='final-ed')),
 ('dictation-count',lambda t: t.update(dictation=[])),
 ('dictation-segment',lambda t: t['dictation'][0].update(segmentId='s99')),
 ('dictation-duplicate',lambda t: t['dictation'][1].update(segmentId='s1')),
 ('summary-keypoints',lambda t: t['summary'].update(keyPoints=[])),
 ('summary-weight',lambda t: t['summary']['keyPoints'][0].update(weight=4)),
 ('summary-segments',lambda t: t['summary']['keyPoints'][0].update(segmentIds=['s99'])),
 ('summary-coverage',lambda t: t['summary']['keyPoints'][2].update(segmentIds=['s1'])),
 ('summary-sample',lambda t: t['summary'].update(sample='short')),
 ('summary-lang',lambda t: t['summary'].update(lang='vi')),
 ('summary-empty',lambda t: t['summary'].update(prompt='')),
 ('shadow-count',lambda t: t.update(shadow=[])),
 ('shadow-segment',lambda t: t['shadow'].append('s1')),
])
def test_errors(data,code,change):
    change(data[0])
    assert any(i['code']==code and i['severity']=='error' for i in run(data))


def test_a2(data):
    data[0]['mcq'].pop()
    data[0]['summary']['lang']='vi'
    assert run(data,'A2') == []
    assert any(i['code']=='mcq-kinds' for i in run(data))


@pytest.mark.parametrize('length,code,severity',[(7,'dictation-length','error'),(21,'dictation-length','error'),(16,'dictation-length-long','warning')])
def test_lengths(data,length,code,severity):
    data[1]['lines'][0]['words']=[{'t':'word'}]*length
    assert any(i['code']==code and i['severity']==severity for i in run(data))


def test_warnings(data):
    for g in data[0]['gaps']:g['kind']='final-s'
    data[1]['lines'][0]['words']=[{'t':'word'}]*10
    result=run(data,focus=['final-s'])
    for code in ['gap-kind-mix','dictation-focus','shadow-focus']:
        assert any(i['code']==code and i['severity']=='warning' for i in result)


@pytest.mark.parametrize('kind,start,count',[('final-s',8,1),('final-ed',5,1),('weak-form',3,1),('linking',3,2),('proper-noun',4,1)])
def test_gap_kinds(data,kind,start,count):
    g=data[0]['gaps'][0]
    line=data[1]['lines'][2]
    g.update(segmentId='s3',wordStart=start,wordCount=count,kind=kind,answers=[' '.join(w['t'] for w in line['words'][start:start+count])])
    assert not any(i['code']=='gap-kind' and i['itemId']=='g1' for i in run(data))


def test_fixture_script_check(tmp_path):
    import yaml
    from typer.testing import CliRunner
    from noidi_pipeline.lesson.cli import app
    script = json.loads((Path(__file__).parent / 'fixtures/lesson/script-b1-tests.json').read_text())
    folder = tmp_path / script['id']
    folder.mkdir()
    (folder / 'script.json').write_text(json.dumps(script))
    brief = dict(topic='work-plan', title='Work plan', situation='Discuss the plan', cefr='B1', speakers=script['speakers'], focus=[f['point'] for f in script['focus']])
    (folder / 'brief.yaml').write_text(yaml.safe_dump(brief))
    result = CliRunner().invoke(app,['check',script['id'],'--root',str(tmp_path),'--json','--no-write'])
    assert result.exit_code == 0, result.output
    assert json.loads(result.output)['report']['errors'] == 0


@pytest.mark.parametrize('kind',[ 'final-s','final-ed','weak-form','linking','number','proper-noun'])
def test_bad_gap_kind(data,kind):
    g=data[0]['gaps'][0]
    data[1]['lines'][0]['words'][5]={'t':'xyz'}
    data[2]['segments'][0]['words'][5]={'weak':False,'linkNext':False}
    g.update(kind=kind,answers=['xyz'])
    assert any(i['code']=='gap-kind' and i['itemId']=='g1' and i['severity']=='error' for i in run(data))


@pytest.mark.parametrize('answers',[[],[''],['three','']])
def test_bad_answers(data,answers):
    data[0]['gaps'][0]['answers']=answers
    assert any(i['code']=='gap-answer' and i['itemId']=='g1' for i in run(data))


def test_proper_noun_ignores_speaker_ids(data):
    # Transcript thật chỉ có id người nói (A, B): mạo từ "a" không được tính là tên riêng.
    g = data[0]['gaps'][0]
    data[1]['lines'][0]['words'][5] = {'t': 'a'}
    data[1].pop('speakers', None)
    g.update(kind='proper-noun', answers=['a'])
    issues = check_tests(*data, 'B1', [], speakers=['Priya', 'Minh'])
    assert any(i['code'] == 'gap-kind' and i['itemId'] == 'g1' for i in issues)


def test_proper_noun_accepts_speaker_name_at_sentence_start(data):
    g = data[0]['gaps'][0]
    data[1]['lines'][0]['words'][0] = {'t': 'Priya,'}
    g.update(wordStart=0, kind='proper-noun', answers=['Priya,'])
    issues = check_tests(*data, 'B1', [], speakers=['Priya'])
    assert not any(i['code'] == 'gap-kind' and i['itemId'] == 'g1' for i in issues)
    assert any(i['code'] == 'gap-kind' and i['itemId'] == 'g1' for i in check_tests(*data, 'B1', []))
