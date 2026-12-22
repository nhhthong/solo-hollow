"""Boss music: wrap a seamless loop so it stays seamless as MP3, whose encoder pads both ends.

python3 tools/music.py "Juhani Junkala - Epic Boss Battle [Seamlessly Looping].wav" assets/music/boss.mp3   (needs ffmpeg)
Source: https://opengameart.org/content/boss-battle-music (CC0). Half a second of the end goes in front and half a
second of the start goes behind; the game loops any stretch as long as the piece (SONG in src/sound.js).
"""
import subprocess
import sys

import numpy as np

RATE, WRAP = 32000, 16000
src, out = sys.argv[1:3]
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-ac', '1', '-ar', str(RATE), '-af', 'volume=-6dB', '-f', 'f32le', '-'],
                     capture_output=True, check=True).stdout
song = np.frombuffer(raw, np.float32)
print('loop length, seconds:', len(song) / RATE)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-b:a', '48k', out],
               input=np.concatenate([song[-WRAP:], song, song[:WRAP]]).tobytes(), check=True)
