import json
from types import SimpleNamespace

import pytest
from typer.testing import CliRunner

from noidi_pipeline.lesson.cli import app
from noidi_pipeline.schema import validate_lesson
from test_lesson_tests_workflow import context, test_full_fake_pipeline as prepare_pipeline


@pytest.fixture
def packaged(context,monkeypatch):
    prepare_pipeline(context,monkeypatch)
    return context[0]


def test_package(packaged):
    args=[packaged.name,'--root',str(packaged.parent),'--json','--no-write']
    result=CliRunner().invoke(app,['package',*args])
    assert result.exit_code==0,result.output
    lesson=json.loads(result.output)['lesson']
    assert validate_lesson(lesson)==[]
    tests_orig=json.loads((packaged/'tests.json').read_text())
    assert lesson['tests']['shadow']==tests_orig['shadow']
    assert sum(s['shadow'] for s in lesson['segments'])==6
    assert all('startMs' in q and 'evidence' not in q for q in lesson['tests']['mcq'])
    assert 'situation' not in lesson
    assert not (packaged/'.pipeline/package/lesson.json').exists()
    tests=json.loads((packaged/'tests.json').read_text());tests['shadow']=[]
    (packaged/'tests.json').write_text(json.dumps(tests))
    result=CliRunner().invoke(app,['package',*args])
    assert result.exit_code==1
    assert json.loads(result.output)['issues']


def test_publish(packaged,monkeypatch):
    import shutil
    import subprocess
    import noidi_pipeline.lesson.cli as cli
    runner=CliRunner();args=[packaged.name,'--root',str(packaged.parent)]
    assert runner.invoke(app,['publish',*args]).exit_code==2
    calls=[]
    monkeypatch.setattr(shutil,'which',lambda name:'/bin/node')
    monkeypatch.setattr(subprocess,'run',lambda args,**kw:calls.append((args,kw)) or SimpleNamespace(returncode=0))
    result=runner.invoke(app,['publish',*args,'--draft'])
    assert result.exit_code==0,result.output
    argv,kw=calls[0]
    assert argv==['/bin/node','--env-file-if-exists=.env.local','db/scripts/lesson-publish.mjs',str(packaged/'.pipeline/package/lesson.json'),str(packaged/'audio/audio.m4a')]
    assert kw['cwd']==cli.REPO_ROOT
    monkeypatch.setattr(shutil,'which',lambda name:None)
    result=runner.invoke(app,['publish',*args,'--draft'])
    assert result.exit_code==2 and 'Không chạy được node' in result.output


def test_package_with_shadow_passages(packaged):
    args=[packaged.name,'--root',str(packaged.parent),'--json','--no-write']
    transcript=json.loads((packaged/'audio'/'transcript.json').read_text())
    ids=[line['id'] for line in transcript['lines']]
    mid=max(1,len(ids)//2)
    expected=[ids[:mid],ids[mid:]]

    # Object form {"version": 1, "passages": [[...]]}
    (packaged/'shadow-passages.json').write_text(json.dumps({'version':1,'passages':expected}))
    result=CliRunner().invoke(app,['package',*args])
    assert result.exit_code==0,result.output
    lesson=json.loads(result.output)['lesson']
    assert lesson['shadowPassages']==expected
    assert validate_lesson(lesson)==[]

    # Direct array form [[...]]
    (packaged/'shadow-passages.json').write_text(json.dumps([ids]))
    result=CliRunner().invoke(app,['package',*args])
    assert result.exit_code==0,result.output
    lesson=json.loads(result.output)['lesson']
    assert lesson['shadowPassages']==[ids]
    assert validate_lesson(lesson)==[]

    # Invalid / mismatched segment IDs -> ignored cleanly
    (packaged/'shadow-passages.json').write_text(json.dumps({'passages':[['s1','s999']]}))
    result=CliRunner().invoke(app,['package',*args])
    assert result.exit_code==0,result.output
    lesson=json.loads(result.output)['lesson']
    assert 'shadowPassages' not in lesson
    assert validate_lesson(lesson)==[]
