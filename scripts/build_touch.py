"""改札機に IC カードを当てたときの「ピピッ」を、MIDI と MP3 にする。

使い方: uv run --no-project --with numpy python -I -X utf8 scripts/build_touch.py app/sounds

音の高さ・長さ・間は、Suica の改札を録った動画（https://www.youtube.com/watch?v=ertOg6qrtXg）の音を測った値。
録音そのものは使わず、測った値から MIDI を書き、その MIDI を読んで音を作る。ffmpeg が要る。
"""
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np

OUT = Path(sys.argv[1])
PITCH, BEEPS = 2974.0, [(0.0, 0.1), (0.12, 0.1)]  # 高さ (Hz) と、[始まり, 長さ] (秒)
OVERTONES = [1, 0.034, 0.085]  # 基音・2倍・3倍の強さの比
RATE, TICKS, TEMPO = 48000, 500, 500000  # 1拍 0.5 秒・500 目盛りなので、1目盛りが 1 ミリ秒
BEND = 2  # ピッチベンドの幅（半音）

def number(n):  # MIDI の可変長の数
    out = [n & 127]
    while n := n >> 7:
        out.insert(0, n & 127 | 128)
    return bytes(out)

def compose():
    exact = 69 + 12 * np.log2(PITCH / 440)
    note, bend = round(exact), round((exact - round(exact)) / BEND * 8192) + 8192
    events = [(0, bytes([0xFF, 0x51, 3]) + TEMPO.to_bytes(3, "big")), (0, bytes([0xC0, 80])), (0, bytes([0xE0, bend & 127, bend >> 7]))]
    for start, length in BEEPS:
        events += [(round(start * 1000), bytes([0x90, note, 110])), (round((start + length) * 1000), bytes([0x80, note, 0]))]
    track, now = b"", 0
    for at, data in events:
        track += number(at - now) + data
        now = at
    track += b"\0\xff\x2f\0"
    return b"MThd" + struct.pack(">IHHH", 6, 0, 1, TICKS) + b"MTrk" + struct.pack(">I", len(track)) + track

def perform(midi):
    data, i, now, bend, on, notes = midi[22:], 0, 0, 0.0, {}, []
    while i < len(data):
        wait = 0
        while True:
            wait = wait << 7 | data[i] & 127
            i += 1
            if data[i - 1] < 128:
                break
        now += wait
        kind = data[i]
        if kind == 0xFF:
            i += 3 + data[i + 2]
        elif kind == 0xC0:
            i += 2
        else:
            a, b = data[i + 1], data[i + 2]
            if kind == 0xE0:
                bend = ((b << 7 | a) - 8192) / 8192 * BEND
            elif kind == 0x90:
                on[a] = (now, b)
            else:
                start, loud = on.pop(a)
                notes.append((start / 1000, now / 1000, 440 * 2 ** ((a + bend - 69) / 12), loud / 127))
            i += 3
    sound = np.zeros(int((max(n[1] for n in notes) + 0.06) * RATE))
    for start, stop, pitch, loud in notes:
        t = np.arange(int((stop - start + 0.03) * RATE)) / RATE
        shape = np.minimum(1, t / 0.003) * np.where(t < stop - start, 1, np.exp(-(t - (stop - start)) / 0.004))  # 圧電ブザーの、すぐ立ち上がりすぐ消える形
        wave = sum(k * np.sin(2 * np.pi * pitch * (n + 1) * t) for n, k in enumerate(OVERTONES))
        first = int(start * RATE)
        sound[first:first + len(t)] += wave * shape * loud
    return sound / np.abs(sound).max() * 0.8

OUT.mkdir(exist_ok=True)
midi = compose()
(OUT / "ic-touch.mid").write_bytes(midi)
pcm = (perform(midi) * 32767).astype("<i2").tobytes()
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-b:a", "128k", str(OUT / "ic-touch.mp3")], input=pcm, check=True)
print("書き出しました", *(p.stat().st_size for p in sorted(OUT.glob("ic-touch.*"))))
