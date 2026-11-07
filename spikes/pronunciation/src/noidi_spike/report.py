
def _ratio(count, total, rate):
    return f'{count}/{total} ({rate:.0%})'


def _seconds(value):
    return f'{value / 1000:.2f} s' if value is not None else '—'


def render_report(summaries: dict[str, dict], cfg: dict, generated_at: str) -> str:
    lines = ['# Báo cáo so sánh chấm phát âm', '', f'Thời điểm sinh: {generated_at}', '', '## Bảng so sánh', '',
             '| Nhà cung cấp | Phát hiện lỗi cố tình | Báo nhầm | p50 | p95 | Chi phí/người/tháng (5 phút/ngày) | (15 phút/ngày) | Hạn mức miễn phí | Đạt ngưỡng |',
             '| --- | --- | --- | --- | --- | --- | --- | --- | --- |']
    for provider, summary in summaries.items():
        fp, latency = summary['false_positive'], summary['latency']
        passed = summary['pass']
        lines.append(f"| {provider} | {_ratio(summary['detected'], summary['total'], summary['rate'])} | {_ratio(fp['count'], fp['total'], fp['rate'])} | {_seconds(latency['p50'])} | {_seconds(latency['p95'])} | ${summary['cost']['5']:.2f} | ${summary['cost']['15']:.2f} | {summary['free_tier']} | Phát hiện: {'đạt' if passed['detection'] else 'chưa đạt'}; độ trễ: {'đạt' if passed['latency'] else 'chưa đạt'} |")
    lines += ['', '## Theo loại lỗi', '', '| Nhà cung cấp | Âm cuối | Trọng âm | Đọc rời | Âm khác |', '| --- | --- | --- | --- | --- |']
    for provider, summary in summaries.items():
        cells = [provider]
        for kind in ('final_consonant', 'stress', 'choppy', 'other'):
            item = summary['by_type'][kind]
            cells.append(_ratio(item['detected'], item['total'], item['rate']))
        lines.append('| ' + ' | '.join(cells) + ' |')
    lines += ['', '## Quét ngưỡng (tham khảo)', '', '| Nhà cung cấp | Ngưỡng điểm | Phát hiện lỗi cố tình | Báo nhầm |', '| --- | --- | --- | --- |']
    for provider, summary in summaries.items():
        for threshold in cfg['sweep'][f'{provider}_word_score']:
            item = summary.get('sweep', {}).get(str(threshold))
            if item:
                fp = item['false_positive']
                lines.append(f"| {provider} | {threshold} | {_ratio(item['detected'], item['total'], item['rate'])} | {_ratio(fp['count'], fp['total'], fp['rate'])} |")
            else:
                lines.append(f'| {provider} | {threshold} | Chưa có dữ liệu | — |')
    lines += ['', '## Ghi chú', '']
    for provider, summary in summaries.items():
        unchecked = summary['recordings'] - summary['checked']
        lines += [f"- {provider}: {summary['recordings']} bản ghi; checked: true {summary['checked']}; checked: false {unchecked}.",
                  f"- Bản ghi lỗi ({provider}): {', '.join(summary['failed']) or 'không có'}.",
                  f"- Từ oov ({provider}): {summary['oov_words']}.",
                  f"- Token không ánh xạ ({provider}): {summary['unmapped_tokens']}.",
                  f"- Báo nhầm riêng bản correct ({provider}): {summary['false_positive']['correct_only_rate']:.0%}."]
        if unchecked:
            lines.append('- **Đáp án chưa được người kiểm xác nhận**.')
    return '\n'.join(lines) + '\n'
