"""Build the shared lesson format from approved local artifacts."""
from copy import deepcopy
import json

from ..schema import validate_lesson
from .audio import is_recorded
from .consent import check_consent
from .tests_workflow import tests_state


class PackageError(Exception):
    def __init__(self, message, issues=None):
        super().__init__(message)
        self.issues = issues or [message]


def _load_shadow_passages(folder, expected_ids):
    path = folder / 'shadow-passages.json'
    if not path.exists():
        return None
    try:
        raw = json.loads(path.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return None
    data = raw.get('passages') if isinstance(raw, dict) else raw
    if not isinstance(data, list) or not data:
        return None
    passages = []
    flat = []
    for group in data:
        if not isinstance(group, list) or not group:
            return None
        if not all(isinstance(item, str) for item in group):
            return None
        passages.append(list(group))
        flat.extend(group)
    if flat != expected_ids:
        return None
    return passages


def build_lesson(folder, brief, script, transcript, annotations, tests, issues):
    if tests_state(folder,transcript)!='ok':
        raise PackageError('Chưa có bài test hợp lệ cho audio hiện tại.')
    errors=[i for i in issues if i['severity']=='error']
    if errors:
        raise PackageError(f'Bài test còn {len(errors)} lỗi; sửa trước khi đóng gói.',[i['message'] for i in errors])
    recorded = is_recorded(transcript)
    if recorded:
        consent_ok, _consent_record, consent_error = check_consent(folder)
        if not consent_ok:
            raise PackageError(consent_error or 'Thiếu file đồng ý của người nói — bắt buộc trước khi đóng gói.')
    if isinstance(script, dict) and isinstance(script.get('speakers'), list) and script['speakers']:
        speakers_meta = list(script['speakers'])
    else:
        speakers_meta = [dict(id=s.id, name=s.name, accent=s.accent) for s in brief.speakers]
    known_ids = {s['id'] for s in speakers_meta}
    default_accent = speakers_meta[0]['accent'] if speakers_meta else 'en-US'
    for line in transcript['lines']:
        if line['speaker'] not in known_ids:
            speakers_meta.append(dict(id=line['speaker'], name=f"Người nói {line['speaker']}", accent=default_accent))
            known_ids.add(line['speaker'])
    counts={s['id']:0 for s in speakers_meta}
    first=[]
    for line in transcript['lines']:
        if line['speaker'] not in first:first.append(line['speaker'])
        counts[line['speaker']]+=len(line['words'])
    primary=max(first,key=lambda sid:counts[sid])
    accent=next(s['accent'] for s in speakers_meta if s['id']==primary)
    cefr=script['cefr'] if isinstance(script, dict) and 'cefr' in script else transcript.get('cefr', brief.cefr)
    segments=[]
    ann={s['id']:s for s in annotations['segments']}
    for line in transcript['lines']:
        a=ann[line['id']]
        words=[]
        for word,mark in zip(line['words'],a['words']):
            value={k:word[k] for k in ('t','s','e')};value['ipa']=mark['ipa']
            for k in ('weak','linkNext'):
                if mark.get(k):value[k]=True
            words.append(value)
        segments.append(dict({k:line[k] for k in ('id','speaker','startMs','endMs','text')},vi=a['vi'],words=words,shadow=line['id'] in tests['shadow']))
    by_id={s['id']:s for s in segments}
    packed_tests={p:deepcopy(tests[p]) for p in ('mcq','gaps','dictation','summary')}
    packed_tests['shadow']=list(tests['shadow'])
    for q in packed_tests['mcq']:
        q.pop('evidence',None);q.update(startMs=by_id[q['segmentId']]['startMs'],endMs=by_id[q['segmentId']]['endMs'])
        exp=q.get('explanation')
        if isinstance(exp,str) and exp.strip():
            q['explanation']=exp.strip()
        else:
            q.pop('explanation',None)
    for p in packed_tests['summary']['keyPoints']:p.pop('segmentIds',None)
    source = 'original-recorded' if recorded else 'original-tts'
    license_val = 'consent' if recorded else 'owned'
    if isinstance(transcript.get('video'), dict):
        if not (folder / 'audio' / 'video.mp4').is_file():
            raise PackageError('Thiếu file video audio/video.mp4.')
        video_file = 'video.mp4'
    else:
        video_file = None
    lesson=dict(id=folder.name,title=brief.title,topic=brief.topic,focus=list(brief.focus),cefr=cefr,accent=accent,durationMs=transcript['durationMs'],wpm=transcript['wpm'],source=source,license=license_val,media=dict(audio='audio.m4a',video=video_file),speakers=[{k:s[k] for k in ('id','name')} for s in speakers_meta],segments=segments,vocab=[{k:v[k] for k in ('term','ipa','vi','segmentId','startMs','endMs')} for v in annotations['vocab']],tests=packed_tests)
    shadow_passages=_load_shadow_passages(folder,[s['id'] for s in segments])
    if shadow_passages is not None:
        lesson['shadowPassages']=shadow_passages
    schema_errors=validate_lesson(lesson)
    if schema_errors:
        raise PackageError('Gói bài không đạt JSON Schema.',[f'{e.path}: {e.message}' for e in schema_errors])
    return lesson
