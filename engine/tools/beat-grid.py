# Beat detection with librosa; prints JSON.
import json
import sys

import librosa

y, sr = librosa.load(sys.argv[1], sr=22050, mono=True)
tempo, frames = librosa.beat.beat_track(y=y, sr=sr, units='frames')
beats = librosa.frames_to_time(frames, sr=sr)
tempo = float(tempo[0] if hasattr(tempo, '__len__') else tempo)
print(json.dumps({'tempo_bpm': round(tempo, 2), 'beats': [round(float(b), 3) for b in beats], 'duration': round(len(y) / sr, 3), 'sr': sr, 'tool': f'librosa {librosa.__version__}'}))
