import json
import tempfile
import wave
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated
import typer
from . import paths
from .audio import prepare as prepare_audio, normalize_audio, parse_recording_name
from .azure_provider import assess_azure
from .env import load_env
from .labels import init_labels, load_labels
from .metrics import evaluate
from .models import AssessResult
from .oss_provider import OssScorer
from .report import render_report

app = typer.Typer()


@app.callback()
def main():
    load_env(paths.REPO_ROOT)


def format_word_table(result: AssessResult) -> str:
    if result.error:
        return f'Lỗi: {result.error}'
    lines = ['# | Từ | Điểm | Lỗi | Ngắt trước | Âm vị (IPA:điểm)']
    for word in result.words:
        score = f'{word.score:.1f}' if word.score is not None else '—'
        phones = ' '.join(f'{p.phone}:{p.score:g}' if p.score is not None else f'{p.phone}:—' for p in word.phones)
        lines.append(f"{word.index} | {word.word} | {score} | {word.error_type} | {'có' if word.break_before else 'không'} | {phones}")
    lines.append('Điểm tổng: ' + ', '.join(f'{key}={value:g}' for key, value in result.overall.items()) + f'; Độ trễ: {result.latency_ms} ms')
    return '\n'.join(lines)


@app.command('labels-init')
def labels_init(force: bool = False):
    try:
        init_labels(paths.load_sentences(), paths.DATA_DIR / 'labels.json', force)
    except FileExistsError as exc:
        typer.echo(str(exc))
        raise typer.Exit(1) from exc
    typer.echo(str(paths.DATA_DIR / 'labels.json'))


@app.command()
def prepare():
    try:
        result = prepare_audio(paths.RECORDINGS_RAW, paths.RECORDINGS_WAV)
    except RuntimeError as exc:
        typer.echo(str(exc))
        raise typer.Exit(1) from exc
    typer.echo(f'Đã đổi: {len(result.converted)}')
    typer.echo(f'Tên sai: {", ".join(result.invalid_names) or "không có"}')
    typer.echo(f'Câu lạ: {", ".join(result.unknown_sentences) or "không có"}')
    typer.echo(f'Thiếu: {", ".join(result.missing) or "không có"}')
    if result.invalid_names or result.unknown_sentences:
        raise typer.Exit(1)


def _is_ready_wav(path):
    try:
        with wave.open(str(path), 'rb') as stream:
            return (stream.getframerate(), stream.getnchannels(), stream.getsampwidth(), stream.getcomptype()) == (16000, 1, 2, 'NONE')
    except (OSError, EOFError, wave.Error):
        return False


@app.command()
def run(
    provider: Annotated[str, typer.Option()] = 'azure',
    only: Annotated[list[str] | None, typer.Option()] = None,
    force: bool = False,
    file: Annotated[Path | None, typer.Option()] = None,
    text: Annotated[str | None, typer.Option()] = None,
    sentence: Annotated[str | None, typer.Option()] = None,
):
    if provider not in {'azure', 'oss'}:
        raise typer.BadParameter('provider phải là azure hoặc oss')
    if file is not None and (text is None) == (sentence is None):
        raise typer.BadParameter('Cần đúng một trong --text hoặc --sentence')
    sentences = paths.load_sentences()
    if sentence is not None:
        if sentence not in sentences:
            raise typer.BadParameter('Không có câu ' + sentence)
        text = sentences[sentence].text
    cfg = paths.load_config()
    scorer = None

    def assess(wav, reference, recording_id=None):
        nonlocal scorer
        if provider == 'azure':
            return assess_azure(wav, reference, cfg['azure'], recording_id)
        if scorer is None:
            try:
                scorer = OssScorer(cfg['oss'])
                warmup = scorer.assess(wav, reference)
                if warmup.error:
                    return AssessResult('oss', recording_id, reference, error=warmup.error)
            except Exception as exc:
                return AssessResult('oss', recording_id, reference, error=str(exc)[:200])
        return scorer.assess(wav, reference, recording_id)

    if file is not None:
        if not file.is_file():
            raise typer.BadParameter('Không tìm thấy file ' + str(file))
        try:
            with tempfile.TemporaryDirectory(prefix='noidi-spike-') as tmp:
                wav = file
                if not _is_ready_wav(file):
                    wav = Path(tmp) / 'normalized.wav'
                    normalize_audio(file, wav)
                result = assess(wav, text)
        except RuntimeError as exc:
            typer.echo(str(exc))
            raise typer.Exit(1) from exc
        typer.echo(format_word_table(result))
        if result.error:
            raise typer.Exit(1)
        return
    files = []
    if only:
        for rid in only:
            parsed = parse_recording_name(rid + '.wav')
            if parsed is None or parsed[0] not in sentences:
                raise typer.BadParameter('ID bản ghi không hợp lệ: ' + rid)
            wav = paths.RECORDINGS_WAV / f'{rid}.wav'
            if not wav.is_file():
                raise typer.BadParameter('Không tìm thấy bản ghi: ' + rid)
            files.append(wav)
    else:
        files = sorted(paths.RECORDINGS_WAV.glob('*.wav'))
    failures = 0
    for wav in files:
        parsed = parse_recording_name(wav.name)
        if parsed is None or parsed[0] not in sentences:
            typer.echo(f'{wav.name}: tên bản ghi không hợp lệ')
            failures += 1
            continue
        output = paths.RESULTS_DIR / provider / f'{wav.stem}.json'
        if output.exists() and not force:
            typer.echo(f'{wav.stem}: bỏ qua (đã có)')
            continue
        result = assess(wav, sentences[parsed[0]].text, wav.stem)
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(json.dumps(result.to_dict(), ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        typer.echo(f'{wav.stem}: {result.error or str(result.latency_ms) + " ms"}')
        failures += bool(result.error)
    if failures:
        raise typer.Exit(1)


@app.command()
def report():
    cfg = paths.load_config()
    sentences = paths.load_sentences()
    try:
        labels = load_labels(paths.DATA_DIR / 'labels.json')
    except FileNotFoundError as exc:
        typer.echo('Chưa có đáp án; chạy labels-init trước')
        raise typer.Exit(1) from exc
    summaries = {}
    for provider in ('azure', 'oss'):
        results = {}
        for file in sorted((paths.RESULTS_DIR / provider).glob('*.json')):
            try:
                results[file.stem] = AssessResult.from_dict(json.loads(file.read_text(encoding='utf-8')))
            except (ValueError, TypeError, KeyError) as exc:
                results[file.stem] = AssessResult(provider, file.stem, '', error=f'Kết quả không hợp lệ: {exc}')
        summaries[provider] = evaluate(results, labels, sentences, cfg, provider)
        summaries[provider]['sweep'] = {str(threshold): evaluate(results, labels, sentences, cfg, provider, threshold)
                                       for threshold in cfg['sweep'][f'{provider}_word_score']}
    paths.RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    summary_path = paths.RESULTS_DIR / 'summary.json'
    report_path = paths.RESULTS_DIR / 'report.md'
    summary_path.write_text(json.dumps(summaries, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    report_path.write_text(render_report(summaries, cfg, datetime.now(timezone.utc).isoformat()), encoding='utf-8')
    typer.echo(str(summary_path))
    typer.echo(str(report_path))
