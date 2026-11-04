# Tạo audio TTS cho một bài seed bằng giọng có sẵn của Windows (System.Speech).
# Chỉ chạy trên Windows; gọi qua `node supabase/seed/tts/build-audio.mjs <slug>`.
#
# Đọc segments (speaker, text) từ lesson.json, đọc từng câu bằng giọng theo speaker,
# ghép thành một WAV 16 kHz mono (cách nhau GapMs im lặng) và ghi thời điểm từng từ.
# Đầu ra: <OutDir>/speech.wav và <OutDir>/timings.json (mọi thời gian là số nguyên ms).
param(
  [Parameter(Mandatory = $true)][string]$Lesson,
  [Parameter(Mandatory = $true)][string]$OutDir,
  [string]$VoiceA = "Microsoft David Desktop",
  [string]$VoiceB = "Microsoft Zira Desktop",
  [int]$Rate = -1,
  [int]$GapMs = 450
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Speech

$sampleRate = 16000
$bytesPerMs = 32
$lessonJson = Get-Content -Raw -Encoding UTF8 $Lesson | ConvertFrom-Json
$voices = @{ "A" = $VoiceA; "B" = $VoiceB }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(
  $sampleRate, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)

$pcm = New-Object System.IO.MemoryStream
$cursorMs = 0
$segments = @()

foreach ($seg in $lessonJson.segments) {
  $voice = $voices[$seg.speaker]
  if (-not $voice) { throw "Không có giọng cho speaker '$($seg.speaker)' ở $($seg.id)" }

  $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $synth.SelectVoice($voice)
  $synth.Rate = $Rate
  $buffer = New-Object System.IO.MemoryStream
  $synth.SetOutputToAudioStream($buffer, $format)

  $script:words = New-Object System.Collections.ArrayList
  $synth.add_SpeakProgress({
      param($sender, $e)
      [void]$script:words.Add(@{ t = $e.Text; ms = [int][math]::Round($e.AudioPosition.TotalMilliseconds) })
    })
  $synth.Speak($seg.text)
  $synth.Dispose()

  # Đệm cho tròn ms để mọi thời điểm là số nguyên và mẫu 16 bit không bị lệch byte.
  $bytes = $buffer.ToArray()
  # Cắt im lặng cuối câu (SAPI thêm khoảng 1 giây), giữ lại 80 ms.
  $last = $bytes.Length - 2
  while ($last -gt 0 -and [math]::Abs([int][BitConverter]::ToInt16($bytes, $last)) -lt 300) { $last -= 2 }
  $keep = [math]::Min($bytes.Length, $last + 2 + 80 * $bytesPerMs)
  $trimmed = New-Object byte[] $keep
  [System.Array]::Copy($bytes, $trimmed, $keep)
  $bytes = $trimmed
  $durMs = [int][math]::Ceiling($bytes.Length / $bytesPerMs)
  $pcm.Write($bytes, 0, $bytes.Length)
  $pad = $durMs * $bytesPerMs - $bytes.Length
  if ($pad -gt 0) { $pcm.Write((New-Object byte[] $pad), 0, $pad) }

  $timed = @()
  for ($i = 0; $i -lt $script:words.Count; $i++) {
    $s = $cursorMs + $script:words[$i].ms
    if ($i + 1 -lt $script:words.Count) { $e = $cursorMs + $script:words[$i + 1].ms } else { $e = $cursorMs + $durMs }
    $timed += [ordered]@{ t = $script:words[$i].t; s = $s; e = $e }
  }
  $segments += [ordered]@{ id = $seg.id; startMs = $cursorMs; endMs = $cursorMs + $durMs; words = $timed }
  $cursorMs += $durMs

  $gapBytes = [int]($GapMs * $bytesPerMs)
  $pcm.Write((New-Object byte[] $gapBytes), 0, $gapBytes)
  $cursorMs += $GapMs
}

# Bỏ khoảng lặng sau câu cuối.
$totalMs = $cursorMs - $GapMs
$dataLength = [int]($totalMs * $bytesPerMs)
$data = New-Object byte[] $dataLength
[System.Array]::Copy($pcm.ToArray(), $data, $dataLength)

$wavPath = Join-Path $OutDir "speech.wav"
$fs = [System.IO.File]::Create($wavPath)
$w = New-Object System.IO.BinaryWriter($fs)
$w.Write([System.Text.Encoding]::ASCII.GetBytes("RIFF")); $w.Write([int](36 + $dataLength))
$w.Write([System.Text.Encoding]::ASCII.GetBytes("WAVEfmt ")); $w.Write([int]16); $w.Write([int16]1); $w.Write([int16]1)
$w.Write([int]$sampleRate); $w.Write([int]($sampleRate * 2)); $w.Write([int16]2); $w.Write([int16]16)
$w.Write([System.Text.Encoding]::ASCII.GetBytes("data")); $w.Write([int]$dataLength); $w.Write($data)
$w.Close()

$timings = [ordered]@{ durationMs = $totalMs; segments = $segments }
$json = $timings | ConvertTo-Json -Depth 6
[System.IO.File]::WriteAllText((Join-Path $OutDir "timings.json"), $json, (New-Object System.Text.UTF8Encoding($false)))
Write-Output "OK $totalMs ms, $($segments.Count) segments"
