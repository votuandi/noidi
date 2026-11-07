"""Azure Speech, PCM thô và sự kiện word boundary."""

import html
import time
from xml.sax.saxutils import escape

from .tts import Boundary, Clip, TtsError


class AzureTts:
    name = "azure"
    sample_rate = 24000

    def __init__(self, key: str, region: str, sdk=None, sleep=time.sleep):
        if sdk is None:
            import azure.cognitiveservices.speech as sdk
        self.sdk = sdk
        self.sleep = sleep
        self.key = key
        self.words: list[Boundary] = []
        config = sdk.SpeechConfig(subscription=key, region=region)
        config.set_speech_synthesis_output_format(sdk.SpeechSynthesisOutputFormat.Raw24Khz16BitMonoPcm)
        self.synthesizer = sdk.SpeechSynthesizer(speech_config=config, audio_config=None)
        self.synthesizer.synthesis_word_boundary.connect(self._boundary)

    def _boundary(self, event):
        if event.boundary_type == self.sdk.SpeechSynthesisBoundaryType.Word:
            start = round(event.audio_offset * self.sample_rate / 10_000_000)
            self.words.append(Boundary(html.unescape(event.text), start,
                                       start + round(event.duration.total_seconds() * self.sample_rate)))

    def synthesize(self, text: str, voice: str, rate_pct: int) -> Clip:
        body = escape(text)
        if rate_pct:
            body = f'<prosody rate="{rate_pct:+d}%">{body}</prosody>'
        ssml = (f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" '
                f'xml:lang="{voice[:5]}"><voice name="{escape(voice)}">{body}</voice></speak>')
        codes = self.sdk.CancellationErrorCode
        transient = (codes.TooManyRequests, codes.ServiceUnavailable, codes.ServiceTimeout, codes.ConnectionFailure)
        for attempt in range(3):
            self.words.clear()
            result = self.synthesizer.speak_ssml_async(ssml).get()
            if result.reason == self.sdk.ResultReason.SynthesizingAudioCompleted:
                return Clip(bytes(result.audio_data), self.sample_rate, list(self.words))
            details = result.cancellation_details
            code = details.error_code
            if code in transient and attempt < 2:
                self.sleep((2, 5)[attempt])
                continue
            # Azure có thể chèn thông tin cấu hình trong error_details.
            detail = str(details.error_details).replace(self.key, "[ẩn]")[:200] if self.key else str(details.error_details)[:200]
            if code in (codes.AuthenticationFailure, codes.Forbidden):
                raise TtsError("Khóa Azure không hợp lệ hoặc sai vùng (AZURE_SPEECH_REGION).", False)
            if code == codes.BadRequest:
                raise TtsError(f"Azure từ chối câu: {detail}", False)
            if code == codes.TooManyRequests:
                raise TtsError("Azure đang giới hạn lượt gọi (gói miễn phí); thử lại sau ít phút.", True)
            if code in transient:
                raise TtsError("Không kết nối được Azure Speech; kiểm tra mạng rồi thử lại.", True)
            raise TtsError(f"Azure Speech báo lỗi: {detail}", True)
