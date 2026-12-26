"""Generate, validate and edit local tests without losing manual sections."""
import json
import re
from copy import deepcopy
from pathlib import Path

from jsonschema import Draft7Validator

from .annotations import transcript_hash
from .brief import load_json_schema
from .phonetics import normalize
from .providers import GenerationError
from .runs import iso
from .tests_rules import check_tests, normalized

PARTS = ('mcq', 'gaps', 'dictation', 'summary', 'shadow')
KINDS = ('final-s', 'final-ed', 'weak-form', 'linking', 'number', 'proper-noun')


def generate_tests(transcript, annotations, script, focus, generator, *, part=None, previous=None, overwrite_manual=False, meta, now):
    parts = [part] if part else [p for p in PARTS if overwrite_manual or not previous or not previous['manual'][p]]
    result = deepcopy(previous) if previous else {'manual': dict.fromkeys(PARTS, False), 'firstPass': None}
    usage = dict(input_tokens=0, output_tokens=0)
    if parts:
        schema = load_json_schema('tests.schema.json')
        schema = dict(type='object', required=parts, properties={p: schema['properties'][p] for p in parts}, additionalProperties=False)
        ann = {s['id']: s for s in annotations['segments']}
        cefr = script['cefr'] if isinstance(script, dict) and 'cefr' in script else transcript.get('cefr', 'B1')
        key_points = script.get('keyPoints', []) if isinstance(script, dict) else []
        speakers = [s['name'] for s in script.get('speakers', [])] if isinstance(script, dict) else []
        payload = dict(task='tests', cefr=cefr, focus=focus, parts=parts, keyPoints=key_points, speakers=speakers, segments=[dict(id=l['id'],speaker=l['speaker'],text=l['text'],words=[dict(t=w['t'],weak=a.get('weak',False),linkNext=a.get('linkNext',False)) for w,a in zip(l['words'],ann[l['id']]['words'])]) for l in transcript['lines']])
        output, usage = generator.complete((Path(__file__).parent / 'prompts/tests.md').read_text(encoding='utf-8'), json.dumps(payload,ensure_ascii=False),schema)
        if not Draft7Validator(schema).is_valid(output):
            raise GenerationError('LLM trả bài test không đúng schema.')
        lines = {l['id']: l for l in transcript['lines']}
        for p in parts:
            value = deepcopy(output[p])
            if p == 'gaps':
                converted = []
                for g in value:
                    line = lines.get(g['segmentId'])
                    if not line:
                        continue
                    needles = normalized(g.pop('phrase')).split()
                    tokens = [normalize(w['t']) for w in line['words']]
                    start = next((i for i in range(len(tokens)-len(needles)+1) if needles and tokens[i:i+len(needles)] == needles),None)
                    if start is None:
                        continue
                    phrase = ' '.join(w['t'] for w in line['words'][start:start+len(needles)])
                    answers = [phrase]
                    for answer in g['answers']:
                        if normalized(answer) not in {normalized(a) for a in answers}:
                            answers.append(answer)
                    converted.append(dict(g,wordStart=start,wordCount=len(needles),answers=answers[:10]))
                value = converted
            if p in ('mcq','gaps','dictation'):
                for i,item in enumerate(value):item['id']=f"{dict(mcq='q',gaps='g',dictation='d')[p]}{i+1}"
            elif p == 'summary':
                value['lang'] = 'vi' if cefr=='A2' else 'en'
            elif p == 'shadow':
                # Preserve invalid references for rule reporting; order valid IDs by transcript.
                value = sorted(value,key=lambda sid: list(lines).index(sid) if sid in lines else len(lines))
            result[p] = value
            result['manual'][p] = False
    result['transcriptSha256'] = transcript_hash(transcript)
    stamp = now() if callable(now) else now
    result['generator'] = dict(meta,createdAt=iso(stamp),inputTokens=usage['input_tokens'],outputTokens=usage['output_tokens'])
    if previous is None and part is None:
        cefr_val = script['cefr'] if isinstance(script, dict) and 'cefr' in script else transcript.get('cefr', 'B1')
        speaker_names = [s['name'] for s in script.get('speakers', [])] if isinstance(script, dict) else []
        result['firstPass'] = not any(i['severity']=='error' for i in check_tests(result,transcript,annotations,cefr_val,focus,speakers=speaker_names))
    return result,usage


def _validate_edits(edits, transcript, *, check_segments=True):
    def text(v,limit):
        if not isinstance(v,str) or len(v)>limit or re.search(r'[\x00-\x08\x0b-\x1f\x7f]',v):raise ValueError()
    def integer(v,lo,hi):
        if type(v) is not int or not lo<=v<=hi:raise ValueError()
    lines = {l['id'] for l in transcript['lines']}
    def segment(s):
        text(s,80)
        if check_segments and s not in lines:raise ValueError()
    if not isinstance(edits,dict) or set(edits)!=set(PARTS):raise ValueError()
    for p,prefix in [('mcq','q'),('gaps','g'),('dictation','d')]:
        if not isinstance(edits[p],list) or len(edits[p])>100:raise ValueError()
        ids=set()
        for item in edits[p]:
            if not isinstance(item,dict) or not re.fullmatch(prefix+r'[1-9][0-9]*',item['id']) or item['id'] in ids:raise ValueError()
            ids.add(item['id']);segment(item['segmentId'])
            if p=='mcq':
                if item['kind'] not in ('main-idea','detail','inference') or not isinstance(item['options'],list) or len(item['options'])!=4:raise ValueError()
                text(item['question'],300);text(item['evidence'],300)
                for option in item['options']:text(option,200)
                integer(item['answer'],0,3)
                if 'explanation' in item and item['explanation'] is not None:
                    if not isinstance(item['explanation'],str) or re.search(r'[\x00-\x08\x0b-\x1f\x7f]',item['explanation']) or len(item['explanation'].strip())>400:raise ValueError()
            elif p=='gaps':
                integer(item['wordStart'],0,10000);integer(item['wordCount'],1,4)
                if item['kind'] not in KINDS or not isinstance(item['answers'],list) or len(item['answers'])>10:raise ValueError()
                for a in item['answers']:text(a,60)
    summary=edits['summary']
    text(summary['prompt'],500);text(summary['sample'],10000)
    if summary['lang'] not in ('vi','en') or not isinstance(summary['keyPoints'],list) or len(summary['keyPoints'])>5:raise ValueError()
    for point in summary['keyPoints']:
        text(point['text'],200);integer(point['weight'],1,3)
        if not isinstance(point['segmentIds'],list) or len(point['segmentIds'])>100:raise ValueError()
        for s in point['segmentIds']:segment(s)
    if not isinstance(edits['shadow'],list) or len(edits['shadow'])>100:raise ValueError()
    for s in edits['shadow']:segment(s)


def tests_state(folder, transcript):
    path=folder/'tests.json'
    if not path.exists():return 'missing'
    try:
        tests=json.loads(path.read_text(encoding='utf-8'))
        _validate_edits({p:tests[p] for p in PARTS},transcript,check_segments=False)
        if not isinstance(tests['transcriptSha256'],str) or not isinstance(tests['manual'],dict) or set(tests['manual'])!=set(PARTS) or any(type(tests['manual'][p]) is not bool for p in PARTS):return 'invalid'
        if tests['firstPass'] is not None and type(tests['firstPass']) is not bool:return 'invalid'
        g=tests['generator']
        if any(not isinstance(g[k],str) for k in ('provider','model','effort','createdAt')) or any(type(g[k]) is not int or g[k]<0 for k in ('inputTokens','outputTokens')):return 'invalid'
        return 'ok' if tests['transcriptSha256']==transcript_hash(transcript) else 'stale'
    except (OSError,ValueError,TypeError,KeyError,AttributeError):return 'invalid'


def apply_tests_edits(tests,transcript,edits):
    try:
        edits=deepcopy(edits)
        edits['summary']['lang']=tests['summary']['lang']
        _validate_edits(edits,transcript)
        for item in edits['mcq']:
            exp=item.get('explanation')
            if isinstance(exp,str) and exp.strip():
                item['explanation']=exp.strip()
            else:
                item.pop('explanation',None)
    except (ValueError,TypeError,KeyError,AttributeError):
        raise ValueError('Dữ liệu bài test không hợp lệ.') from None
    result=deepcopy(tests)
    for p in PARTS:
        if edits[p]!=tests[p]:result['manual'][p]=True
        result[p]=edits[p]
    return result


def fake_tests_output(payload):
    segments=payload['segments']
    output={}
    kinds=['main-idea','detail','detail']+([] if payload['cefr']=='A2' else ['inference'])
    output['mcq']=[dict(kind=k,question=f'What is discussed in question {i+1}?',options=['A plan for the work','A trip to the coast','A restaurant booking','A broken coffee machine'],answer=0,segmentId=segments[i]['id'],evidence=' '.join(w['t'] for w in segments[i]['words'][:4])) for i,k in enumerate(kinds)]
    gaps=[]
    used=set()
    for kind in ('number','final-ed','proper-noun','final-s','weak-form','linking'):
        for s in segments:
            for i,w in enumerate(s['words']):
                token=normalize(w['t'])
                valid={'number':token=='three' or token.isdigit(),'final-ed':token.endswith('ed'),'proper-noun':i>0 and w['t'][:1].isupper() and token!='i','final-s':len(token)>2 and token.endswith('s'),'weak-form':w.get('weak',False),'linking':w.get('linkNext',False) and i+1<len(s['words'])}
                count=2 if kind=='linking' else 1
                if valid[kind] and all((s['id'],j) not in used for j in range(i,i+count)):
                    phrase=' '.join(x['t'] for x in s['words'][i:i+count])
                    gaps.append(dict(segmentId=s['id'],phrase=phrase,answers=[phrase],kind=kind))
                    used.update((s['id'],j) for j in range(i,i+count));break
            else:continue
            break
    output['gaps']=gaps
    output['dictation']=[dict(segmentId=s['id']) for s in segments if 8<=len(s['words'])<=15][:3]
    raw_points = payload['keyPoints'][:3] if payload.get('keyPoints') else [f'Key point {i + 1} from the talk' for i in range(min(3, len(segments)))]
    output['summary']=dict(prompt='Tóm tắt kế hoạch và các bước tiếp theo.',keyPoints=[dict(text=p,weight=1,segmentIds=[segments[i*(len(segments)-1)//max(1, len(raw_points)-1)]['id'] if len(segments) > 1 else segments[0]['id']]) for i,p in enumerate(raw_points)],sample='The team discusses a clear plan for the work ahead. They agree to check the first page and share notes after lunch. Everyone has enough time to finish the tasks. They will meet again tomorrow, review their progress and ask questions before taking the next steps.')
    output['shadow']=[s['id'] for s in segments[:6]]
    return {p:output[p] for p in payload['parts']}
