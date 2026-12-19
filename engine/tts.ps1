# Text to speech with the voices installed in Windows.
param([Parameter(Mandatory = $true)][string]$Jobs)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$j = Get-Content -Raw -Encoding UTF8 -LiteralPath $Jobs | ConvertFrom-Json
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$names = @($s.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object { $_.VoiceInfo.Name })
$pick = if ($names -contains $j.voice) { $j.voice } else { ($s.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like 'es*' } | Select-Object -First 1).VoiceInfo.Name }
if (-not $pick) { throw 'No hay voz en español instalada' }
$s.SelectVoice($pick); $s.Rate = [int]$j.rate
foreach ($it in $j.items) { $s.SetOutputToWaveFile($it.out); $s.Speak([string]$it.text) }
$s.Dispose()
@{ voice = $pick } | ConvertTo-Json -Compress
