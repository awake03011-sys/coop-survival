"""Third candidates (C) for tracks 3, 4, 5 — new grooves, all original."""
import sys
import numpy as np
from synth import Track, parse, chord_notes, SR
from songs2 import bars, mel, tom, clap, crash, wind
from scipy.signal import butter, sosfilt

OUT = '/home/claude/bgm/out'


def woodblock(T, beat, gain=0.1, hi=True):
    n = int(0.06 * SR); t = np.arange(n) / SR
    f = 1400 if hi else 950
    T.put(np.sin(2 * np.pi * f * t) * np.exp(-t * 70), beat, 0.25 if hi else -0.25, gain)


# ---------------------------------------------------------------- 3C. night: "살금살금" tiptoe swing
def night_c():
    bpm, bpb = 108, 4
    sw = 2 / 3  # swing: offbeat eighth lands at 2/3 of the beat
    ch = ['Dm', 'Dm', 'Gm', 'A7', 'Dm', 'Bb', 'Gm A7', 'Dm',
          'Gm', 'Dm', 'Gm', 'A7', 'Bb', 'Gm', 'A7', 'Dm']
    # melody written in straight eighths; we swing the offbeats when playing
    m = ['D5:1 F5:.5 A5:.5 G#5:.5 A5:1.5', 'R:1 D6:.5 C6:.5 A5:2',
         'G5:1 Bb5:.5 D6:.5 C#6:.5 D6:1.5', 'C#6:1 E6:1 A5:2',
         'D5:1 F5:.5 A5:.5 G#5:.5 A5:1.5', 'Bb5:1 D6:.5 F6:.5 E6:2',
         'D6:.5 C6:.5 Bb5:.5 G5:.5 A5:.5 C#6:.5 E6:1', 'D6:3 R:1',
         'Bb5:.5 R:.5 Bb5:.5 R:.5 D6:1 G5:1', 'A5:.5 R:.5 A5:.5 R:.5 F5:2',
         'G5:.5 A5:.5 Bb5:.5 D6:.5 C6:.5 Bb5:.5 A5:1', 'E5:.5 G5:.5 C#6:.5 E6:.5 A6:2',
         'F6:1 D6:.5 Bb5:.5 F5:2', 'G5:.5 Bb5:.5 D6:.5 G6:.5 F6:1 D6:1',
         'E6:.5 C#6:.5 A5:.5 G5:.5 E5:.5 C#5:.5 A4:1', 'D5:2 R:2']
    nb = len(ch) * bpb
    T = Track(bpm, nb * 2)

    def swing(beat):
        fl = np.floor(beat)
        return fl + (sw if abs((beat - fl) - 0.5) < 1e-6 else beat - fl)

    M = mel(m)
    for rep in range(2):
        o = rep * nb
        for b, L, c in bars(ch, bpb):
            r, iv, bass = chord_notes(c, 2)
            walk = [0, iv[1], 7, iv[1] + 2 if iv[1] + 2 < 12 else 9]
            for k in range(int(L)):   # tiptoe walking bass (plucked triangle)
                T.note(bass + walk[k % 4] + 12, o + b + k, 1, kind='tri', gain=0.2, decay=0.22)
            for k in range(int(L)):   # brushy offbeat chord on the swung "and"
                for p in iv[:3]:
                    T.note(r + 24 + p, o + b + k + sw, 0.3, kind='pulse', duty=0.25, gain=0.014, decay=0.08, pan=0.3)
            for k in range(int(L)):
                woodblock(T, o + b + k + sw, 0.05, hi=k % 2 == 0)
            T.shaker(o + b + 1, 0.03); T.shaker(o + b + 3, 0.03)
        t = o
        for note, beats in M:   # swung, staccato "sneaky" lead on muted pulse + low sine double
            if note is not None:
                st = swing(t - o) + o
                T.note(note, st, min(beats, 0.45) if beats <= 0.5 else beats * 0.8, kind='pulse', duty=0.125,
                       gain=0.07, a=0.004, s=0.5, r=0.04, pan=-0.1)
                T.note(note - 12, st, min(beats, 0.45), kind='sine', gain=0.04, a=0.004, s=0.5, r=0.04)
            t += beats
        wind(T, nb * 2, 0.01)
    T.render(f'{OUT}/3c_night_tiptoe.wav', reverb=0.25, lowpass=9000)


# ---------------------------------------------------------------- 4C. boss: "거대한 행진" epic half-time march
def boss_c():
    bpm, bpb = 120, 4
    ch = ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'Dm', 'Gm', 'A',
          'Bb', 'F', 'Gm', 'Dm', 'Bb', 'C', 'A', 'A']
    m = ['D5:2 A5:2', 'F5:1 E5:.5 D5:.5 A5:2', 'Bb5:2 A5:1 G5:1', 'E5:3 C5:1',
         'D5:2 A5:2', 'D6:1 C6:.5 Bb5:.5 A5:2', 'G5:1 Bb5:1 D6:1 G6:1', 'E6:3 C#6:1',
         'D6:1.5 F6:.5 Bb5:2', 'A5:1.5 C6:.5 F6:2', 'G6:1 F6:.5 E6:.5 D6:1 Bb5:1', 'A5:3 F5:1',
         'Bb5:1.5 D6:.5 F6:2', 'G6:1.5 E6:.5 C6:2', 'C#6:1 E6:1 G6:1 A6:1', 'A6:4']
    nb = len(ch) * bpb
    T = Track(bpm, nb * 2)
    M = mel(m)
    for rep in range(2):
        o = rep * nb
        for i, (b, L, c) in enumerate(bars(ch, bpb)):
            r, iv, bass = chord_notes(c, 2)
            # "choir" pad: detuned sines, slow swell
            for p in iv:
                for dt in (-6, 6):
                    T.note(r + 12 + p, o + b, L, kind='sine', gain=0.03, a=0.5, s=0.9, r=0.4, legato=1.0, detune=dt)
            # marching bass: dotted rhythm root-fifth
            for off, dur, p in ((0, 0.75, 0), (0.75, 0.25, 0), (1, 1, 7), (2, 0.75, 0), (2.75, 0.25, 0), (3, 1, 12)):
                T.note(bass + p, o + b + off, dur, kind='tri', gain=0.22, legato=0.8)
            # big taiko toms on 1 and 3, roll at the end of each 4 bars
            tom(T, o + b, 0.3, 85); tom(T, o + b + 2, 0.22, 95)
            if i % 4 == 3:
                for s in (2.5, 2.75, 3, 3.25, 3.5, 3.75):
                    tom(T, o + b + s, 0.16, 120 + s * 10)
            if i % 4 == 0:
                crash(T, o + b, 0.07)
            T.snare(o + b + 1, 0.12); T.snare(o + b + 3, 0.14)
            for s in (0.5, 1.5, 2.5, 3.5):
                T.hat(o + b + s, 0.03)
        # "brass" lead: pulse with slow-ish attack + octave below
        T.line(M, o, kind='pulse', duty=0.25, gain=0.08, a=0.04, s=0.75, r=0.12, vib=0.005, pan=-0.05)
        T.line(M, o, -12, kind='pulse', duty=0.5, gain=0.04, a=0.05, s=0.7, r=0.12, pan=0.3)
        if rep == 1:
            T.line(M, o, 7, kind='sine', gain=0.025, a=0.05, s=0.7)   # fifth above shimmer
    T.render(f'{OUT}/4c_boss_march.wav', reverb=0.3, lowpass=10000)


# ---------------------------------------------------------------- 5C. adventure: bright syncopated pop overworld
def adventure_c():
    bpm, bpb = 132, 4
    ch = ['C', 'G/B', 'Am', 'F', 'C', 'G', 'F', 'G',
          'F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'C']
    m = ['E5:.75 G5:.75 C6:.5 B5:1 G5:1', 'D5:.75 G5:.75 B5:.5 A5:1 G5:1',
         'C5:.75 E5:.75 A5:.5 G5:1 E5:1', 'F5:.75 A5:.75 C6:.5 A5:2',
         'E5:.75 G5:.75 C6:.5 E6:1 D6:1', 'D6:.75 B5:.75 G5:.5 B5:1 D6:1',
         'C6:.75 A5:.75 F5:.5 A5:1 C6:1', 'B5:.5 C6:.5 D6:1 G6:2',
         'A6:.75 G6:.75 F6:.5 C6:2', 'B5:.75 C6:.75 D6:.5 G5:2',
         'G6:.75 E6:.75 B5:.5 E6:1 G6:1', 'A6:.75 E6:.75 C6:.5 A5:2',
         'F6:.75 E6:.75 C6:.5 A5:1 C6:1', 'D6:.75 C6:.75 B5:.5 G5:1 B5:1',
         'C6:.5 E6:.5 G6:.5 C7:.5 B6:1 G6:1', 'C7:3 R:1']
    nb = len(ch) * bpb
    T = Track(bpm, nb * 2)
    M = mel(m)
    for rep in range(2):
        o = rep * nb
        for b, L, c in bars(ch, bpb):
            r, iv, bass = chord_notes(c, 2)
            for off, p in ((0, 0), (0.75, 12), (1.5, 0), (2, 7), (2.75, 12), (3.5, 7)):   # syncopated bass
                T.note(bass + p + 12, o + b + off, 0.5, kind='tri', gain=0.2, legato=0.7)
            for k in range(int(L / 0.25)):   # sparkling 16th arpeggio on a thin pulse
                p = [0, iv[1], iv[2], 12, iv[2] + 12, 12, iv[2], iv[1]][k % 8]
                T.note(r + 24 + p, o + b + k * 0.25, 0.25, kind='pulse', duty=0.125, gain=0.022,
                       legato=0.4, pan=0.4 if k % 2 else -0.4)
            T.kick(o + b, 0.38); T.kick(o + b + 1.5, 0.25); T.kick(o + b + 2.75, 0.2)
            clap(T, o + b + 1, 0.11); clap(T, o + b + 3, 0.11)
            for s in (0.5, 1.5, 2.5, 3.5):
                T.hat(o + b + s, 0.05, open_=(s == 3.5))
        T.line(M, o, kind='bell', gain=0.13, decay=0.5, pan=-0.05)
        T.line(M, o, kind='pulse', duty=0.5, gain=0.045, s=0.6, vib=0.004)
        if rep == 1:
            T.line(M, o + 0.25, -12, kind='pulse', duty=0.25, gain=0.025, pan=0.45)
    T.render(f'{OUT}/5c_adventure_pop.wav', reverb=0.18, lowpass=12000)


if __name__ == '__main__':
    for w in (sys.argv[1:] or ['night_c', 'boss_c', 'adventure_c']):
        globals()[w](); print('done', w)
