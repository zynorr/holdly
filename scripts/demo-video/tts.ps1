param(
  [string]$Json = 'demo/narration.json',
  [string]$OutDir = 'demo/audio',
  [int]$Rate = 0
)

Add-Type -AssemblyName System.Speech
$items = Get-Content $Json -Raw | ConvertFrom-Json
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

foreach ($item in $items) {
  $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $synth.SelectVoice('Microsoft David Desktop')
  $synth.Rate = $Rate
  $synth.Volume = 100
  $path = Join-Path $OutDir ($item.id + '.wav')
  $synth.SetOutputToWaveFile($path)
  $synth.Speak($item.text)
  $synth.Dispose()
  Write-Output "tts $($item.id)"
}
