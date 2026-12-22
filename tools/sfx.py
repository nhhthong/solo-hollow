"""Cut the sound effects of assets/sfx from the earshot sounds (MIT, see assets/AUDIO-LICENSES.md).

npm pack @storytype/sounds-earshot@1.6.0 && tar xf storytype-sounds-earshot-1.6.0.tgz
python3 tools/sfx.py package/files assets/sfx        (needs ffmpeg)
"""
import subprocess
import sys

# out: (source, ms cut from the front so the loud part lands with the picture, length in ms)
CUTS = {
    'swing1': ('swing-blade', 30, 220), 'swing2': ('sword-swing', 0, 240), 'swing3': ('whoosh-blade', 0, 220),
    'hit1': ('knife-chop', 20, 340), 'hit2': ('sword-cut', 60, 400),
    'riposte1': ('hit-crit', 20, 560), 'block1': ('hit-wood', 0, 200), 'perfect1': ('clash-sword', 30, 500),
    'hurt1': ('hurt-thud', 0, 280), 'guardBreak1': ('break-crate', 0, 480),
    'jump1': ('jump-soft', 0, 300), 'land1': ('land-soft', 0, 200), 'break1': ('egg-crack', 80, 600),
    'slam1': ('impact-slam', 220, 330), 'roar1': ('lion-roar', 70, 1700), 'lamp1': ('heal-glow', 30, 1300),
    'win1': ('sting-soft', 0, 2200), 'lose1': ('lose-descend', 0, 3000),
}

src, out = sys.argv[1:3]
for name, (file, start, ms) in CUTS.items():
    fade = min(120, ms // 3)
    chain = (f'atrim={start / 1000}:{(start + ms) / 1000},asetpts=PTS-STARTPTS,'
             f'afade=t=in:d=0.004,afade=t=out:st={(ms - fade) / 1000}:d={fade / 1000}')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{src}/{file}.mp3', '-af', chain, '-ac', '1', '-ar', '44100',
                    '-c:a', 'libmp3lame', '-b:a', '64k', '-map_metadata', '-1', f'{out}/{name}.mp3'], check=True)
