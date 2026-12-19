"""Local fake pipeline and CLI contract tests."""
import json
from copy import deepcopy
from datetime import datetime, timezone
from pathlib import Path

import pytest
import yaml
from typer.testing import CliRunner

from noidi_pipeline.lesson.annotations import transcript_hash
from noidi_pipeline.lesson.cli import app
from noidi_pipeline.lesson.generator import FakeLLMGenerator
from noidi_pipeline.lesson.phonetics import annotate_words
from noidi_pipeline.lesson.tests_rules import check_tests
from noidi_pipeline.lesson.tests_workflow import PARTS, apply_tests_edits, generate_tests, tests_state as state_of_tests
from lesson_fakes import FakeGenerator


@pytest.fixture
def context(tmp_path):
    script=json.loads((Path(__file__).parent/'fixtures/lesson/script-b1-tests.json').read_text())
    lines=[]
    for line in script['lines']:
        words=[dict(t=t,s=i*200,e=(i+1)*200) for i,t in enumerate(line['text'].split())]
        lines.append(dict(line,words=words,startMs=0,endMs=len(words)*200))
    transcript=dict(lines=lines,durationMs=30000,wpm=140)
    annotations=dict(segments=[dict(id=l['id'],vi='Bản dịch',words=annotate_words(l['text'],[w['t'] for w in l['words']])) for l in lines])
    folder=tmp_path/script['id'];folder.mkdir()
    return folder,script,transcript,annotations


def generate(context,previous=None,**kwargs):
    _,script,transcript,annotations=context
    return generate_tests(transcript,annotations,script,['final-s','linking-cv'],FakeLLMGenerator(),previous=previous,meta=dict(provider='fake',model='fake',effort='medium'),now=datetime.now(timezone.utc),**kwargs)[0]


def test_generate_and_merge(context):
    folder,script,transcript,annotations=context
    tests=generate(context)
    assert set(PARTS)<=set(tests)
    assert not [i for i in check_tests(tests,transcript,annotations,'B1',[]) if i['severity']=='error']
    assert tests['firstPass'] is True
    previous=deepcopy(tests);previous['mcq'][0]['question']='Manual';previous['manual']['mcq']=True
    assert generate(context,previous)['mcq']==previous['mcq']
    assert generate(context,previous,overwrite_manual=True)['mcq']!=previous['mcq']
    partial=generate(context,previous,part='gaps')
    assert all(partial[p]==previous[p] for p in PARTS if p!='gaps')
    edits={p:deepcopy(tests[p]) for p in PARTS};edits['gaps'][0]['answers'].append('alternative')
    updated=apply_tests_edits(tests,transcript,edits)
    assert updated['manual']['gaps'] and not updated['manual']['mcq']
    assert updated['firstPass']==tests['firstPass']
    (folder/'tests.json').write_text(json.dumps(updated))
    assert state_of_tests(folder,transcript)=='ok'
    changed=deepcopy(transcript);changed['lines'][0]['text']+=' changed'
    assert state_of_tests(folder,changed)=='stale'
    (folder/'tests.json').write_text('{')
    assert state_of_tests(folder,transcript)=='invalid'


def test_schema_failure(context):
    from noidi_pipeline.lesson.providers import GenerationError
    _,script,transcript,annotations=context
    with pytest.raises(GenerationError,match='schema'):
        generate_tests(transcript,annotations,script,[],FakeGenerator([{}]),meta={},now=datetime.now(timezone.utc))


def test_cli(context,monkeypatch):
    import noidi_pipeline.lesson.annotations as ann_module
    import noidi_pipeline.lesson.cli as cli
    folder,script,transcript,annotations=context
    (folder/'audio').mkdir();(folder/'audio/transcript.json').write_text(json.dumps(transcript))
    (folder/'script.json').write_text(json.dumps(script))
    (folder/'annotations.json').write_text(json.dumps(annotations))
    brief=dict(topic='work-plan',title='Work plan',situation='Discuss the plan',cefr='B1',speakers=script['speakers'],focus=['final-s','linking-cv'])
    (folder/'brief.yaml').write_text(yaml.safe_dump(brief))
    monkeypatch.setattr(ann_module,'annotate_gate_or_exit',lambda _:annotations)
    monkeypatch.setattr(cli,'make_generator',lambda *args:FakeLLMGenerator())
    monkeypatch.setattr(cli,'resolve_provider',lambda *args:('fake','fake','medium'))
    runner=CliRunner()
    args=[script['id'],'--root',str(folder.parent)]
    result=runner.invoke(app,['tests',*args,'--provider','fake'])
    assert result.exit_code==0,result.output
    runs=[json.loads(l) for l in (folder/'.pipeline/runs.jsonl').read_text().splitlines()]
    assert runs[0]['kind']=='tests' and runs[0]['firstPass'] is True
    check=runner.invoke(app,['tests-check',*args,'--json'])
    assert json.loads(check.output)['state']=='ok'
    tests=json.loads((folder/'tests.json').read_text());edits={p:tests[p] for p in PARTS}
    edits['gaps'][0]['answers'].append('another answer')
    saved=runner.invoke(app,['tests-save',*args,'--input','-','--json'],input=json.dumps(edits))
    assert saved.exit_code==0,saved.output
    assert json.loads((folder/'tests.json').read_text())['manual']['gaps']
    assert 'issues' in json.loads(saved.output)
    transcript['lines'][0]['text']+=' changed'
    (folder/'audio/transcript.json').write_text(json.dumps(transcript))
    assert json.loads(runner.invoke(app,['tests-check',*args,'--json']).output)['state']=='stale'
    other=folder.parent/'other' / '.pipeline';other.mkdir(parents=True)
    (other/'runs.jsonl').write_text(json.dumps(dict(kind='tests',firstPass=False))+'\n')
    report=runner.invoke(app,['tests-report','--root',str(folder.parent),'--json'])
    assert json.loads(report.output)==dict(ok=True,lessons=2,firstPass=1,rate=.5)
    assert runner.invoke(app,['tests','unknown','--root',str(folder.parent)]).exit_code==2


def test_gate(context):
    folder,*_=context
    result=CliRunner().invoke(app,['tests',folder.name,'--root',str(folder.parent)])
    assert result.exit_code==3


@pytest.mark.parametrize('bad',[{'mcq':None}, {'shadow':['s99']}])
def test_invalid_edits(context,bad):
    tests=generate(context);edits={p:deepcopy(tests[p]) for p in PARTS};edits.update(bad)
    with pytest.raises(ValueError,match='không hợp lệ'):
        apply_tests_edits(tests,context[2],edits)


def test_full_fake_pipeline(context,monkeypatch):
    folder,script,_,_=context
    monkeypatch.setenv('NOIDI_TTS_FAKE','1');monkeypatch.setenv('NOIDI_LLM_FAKE','1')
    (folder/'script.json').write_text(json.dumps(script))
    brief=dict(topic='work-plan',title='Kế hoạch công việc',situation='Discuss the plan',cefr='B1',speakers=script['speakers'],focus=['final-s','linking-cv'])
    (folder/'brief.yaml').write_text(yaml.safe_dump(brief))
    runner=CliRunner();args=[folder.name,'--root',str(folder.parent)]
    for command,extra in [('approve',['--by','test','--accept-warnings','fixture ngắn']),('audio',['--provider','fake']),('audio-approve',['--by','test','--accept-warnings','fake']),('annotate',['--provider','fake']),('annotate-approve',['--by','test']),('tests',['--provider','fake'])]:
        result=runner.invoke(app,[command,*args,*extra])
        assert result.exit_code==0,(command,result.output,result.exception)
        if command=='annotate':
            annotations=json.loads((folder/'annotations.json').read_text())
            edits=dict(segments=[dict(id=s['id'],vi=s['vi'],words=[dict(ipa=w['ipa'],weak=w['weak'],linkNext=w['linkNext'],confirmed=w['ipaSource']=='llm') for w in s['words']]) for s in annotations['segments']],vocab=[{k:v[k] for k in ('term','ipa','vi','segmentId')} for v in annotations['vocab']])
            saved=runner.invoke(app,['annotate-save',*args,'--input','-','--json'],input=json.dumps(edits))
            assert saved.exit_code==0,saved.output
    checked=json.loads(runner.invoke(app,['tests-check',*args,'--json']).output)
    assert checked['state']=='ok'
    assert not [i for i in checked['issues'] if i['severity']=='error']


def test_mcq_explanation_save_and_package(context,monkeypatch):
    from noidi_pipeline.schema import validate_lesson

    test_full_fake_pipeline(context,monkeypatch)
    folder,_,transcript,_=context
    runner=CliRunner()
    args=[folder.name,'--root',str(folder.parent)]
    tests=json.loads((folder/'tests.json').read_text())

    # Lưu explanation hợp lệ và bỏ qua khi rỗng
    edits={p:deepcopy(tests[p]) for p in PARTS}
    edits['mcq'][0]['explanation']='  Câu mở đầu nêu rõ kế hoạch công việc.  '
    edits['mcq'][1]['explanation']='   '
    saved=runner.invoke(app,['tests-save',*args,'--input','-','--json'],input=json.dumps(edits))
    assert saved.exit_code==0,saved.output
    persisted=json.loads((folder/'tests.json').read_text())
    assert persisted['mcq'][0]['explanation']=='Câu mở đầu nêu rõ kế hoạch công việc.'
    assert 'explanation' not in persisted['mcq'][1]

    # Từ chối khi explanation > 400 ký tự
    bad_edits={p:deepcopy(persisted[p]) for p in PARTS}
    bad_edits['mcq'][0]['explanation']='a'*401
    with pytest.raises(ValueError,match='không hợp lệ'):
        apply_tests_edits(persisted,transcript,bad_edits)

    # Package giữ explanation hợp lệ và đạt JSON Schema
    packed=runner.invoke(app,['package',*args,'--json','--no-write'])
    assert packed.exit_code==0,packed.output
    lesson=json.loads(packed.output)['lesson']
    assert validate_lesson(lesson)==[]
    assert lesson['tests']['mcq'][0]['explanation']=='Câu mở đầu nêu rõ kế hoạch công việc.'
    assert 'explanation' not in lesson['tests']['mcq'][1]


def test_shadow_order_preserved(context):
    _, _, transcript, _ = context
    tests = generate(context)
    custom_order = ['s3', 's1', 's5', 's2', 's4']
    edits = {p: deepcopy(tests[p]) for p in PARTS}
    edits['shadow'] = list(custom_order)
    updated = apply_tests_edits(tests, transcript, edits)
    assert updated['shadow'] == custom_order
    assert updated['manual']['shadow'] is True
