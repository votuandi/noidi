from noidi_spike.metrics import evaluate
from noidi_spike.report import render_report
from noidi_spike.paths import load_config
from test_metrics import data


def test_report():
    results, labels, sentences = data()
    cfg = load_config()
    summary = evaluate(results, labels, sentences, cfg, 'azure')
    report = render_report({'azure': summary}, cfg, 'today')
    for label in ['Nhà cung cấp', 'Phát hiện lỗi cố tình', 'Báo nhầm', 'p50', 'p95', 'Chi phí/người/tháng (5 phút/ngày)', '(15 phút/ngày)', 'Hạn mức miễn phí', 'Đạt ngưỡng', 'Âm cuối', 'Trọng âm', 'Đọc rời', 'Âm khác', 'Quét ngưỡng (tham khảo)', 'Đáp án chưa được người kiểm xác nhận', '$3.25']:
        assert label in report
