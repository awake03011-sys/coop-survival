"""Second versions of tracks 3, 4, 5 — each with its own meter, instruments and groove (all original)."""
import sys
import numpy as np
from synth import Track, parse, chord_notes, midi, SR, osc, decay_env
from scipy.signal import butter, sosfilt

OUT = '/home/claude/bgm/out'


def bars(chords, bpb):
    ev = []
    for i, bar in enumerate(chords):
        parts = bar.split()
        each = bpb / len(parts)
        for j, c in enumerate(parts):
            ev.append((i * bpb + j * each, each, c))
    return ev


def mel(lst):
    return parse(' '.join(lst))


def tom(T, beat, gain=0.22, f0=140):
    n = int(0.25 * SR); t = np.arange(n) / SR
    f = f0 + 60 * np.exp(-t * 20)
    T.put(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 11), beat, -0.2, gain)


def clap(T, beat, gain=0.14):
    n = int(0.18 * SR); t = np.arange(n) / SR
    rng = np.random.default_rng(int(beat * 37) % 9999)
    nz = sosfilt(butter(2, [900, 3500], 'bp', fs=SR, output='sos'), rng.uniform(-1, 1, n))
    env = np.zeros(n)
    for k in (0, 0.011, 0.022):
        i = int(k * SR); env[i:] += np.exp(-(t[: n - i]) * 40)
    T.put(nz * env * 0.6, beat, 0.15, gain)


def crash(T, beat, gain=0.07):
    n = int(1.4 * SR); t = np.arange(n) / SR
    rng = np.random.default_rng(int(beat * 53) % 9999)
    nz = sosfilt(butter(2, 5000, 'hp', fs=SR, output='sos'), rng.uniform(-1, 1, n))
    T.put(nz * np.exp(-t * 2.6), beat, 0.3, gain)


def wind(T, beats, gain=0.025):
    n = int(beats * T.spb * SR); t = np.arange(n) / SR
    rng = np.random.default_rng(11)
    nz = sosfilt(butter(2, [300, 1200], 'bp', fs=SR, output='sos'), rng.normal(0, 1, n))
    lfo = 0.5 + 0.5 * np.sin(2 * np.pi * t / 7.0)
    T.put(nz * lfo / np.max(np.abs(nz)), 0, 0, gain)


# ---------------------------------------------------------------- 3. night (6/8, mysterious music box + heartbeat)
def night():
    bpm, bpb = 204, 6          # beat = eighth note, 6/8 at ~68 dotted-quarter
    ch = ['Am', 'Am', 'F', 'G', 'Am', 'Am', 'Dm', 'E', 'F', 'G', 'Am', 'Em', 'F', 'G', 'Esus4', 'E']
    m = ['E5:3 A5:2 B5:1', 'C6:4 B5:1 A5:1', 'A5:3 G5:2 F5:1', 'G5:6',
         'E5:2 A5:1 B5:2 C6:1', 'D6:3 C6:2 B5:1', 'A5:2 F5:2 D5:2', 'G#5:6',
         'C6:3 A5:2 C6:1', 'D6:3 B5:2 D6:1', 'E6:4 D6:1 C6:1', 'B5:6',
         'A5:2 C6:2 F6:2', 'E6:2 D6:2 B5:2', 'A5:4 B5:2', 'G#5:6']
    nb = len(ch) * bpb
    T = Track(bpm, nb * 2)
    M = mel(m)
    wind(T, nb * 2)
    for rep in range(2):
        o = rep * nb
        for b, L, c in bars(ch, bpb):
            r, iv, bass = chord_notes(c, 3)
            # plucked bass on the two dotted-quarter pulses
            for k in (0, 3):
                T.note(bass - 12 + (0 if k == 0 else 7), o + b + k, 2.5, kind='tri', gain=0.2, decay=0.5)
            # soft pad
            for p in iv:
                T.note(r + 12 + p, o + b, 6, kind='sine', gain=0.025, a=0.4, s=0.8, r=0.5, legato=1.0)
            # music-box arpeggio (bell), with an echo
            pat = [0, 7, 12, iv[1] + 12, 12, 7]
            for k, p in enumerate(pat):
                T.note(r + 24 + p, o + b + k, 1, kind='bell', gain=0.05, decay=0.45, pan=0.4)
                T.note(r + 24 + p, o + b + k + 1.5, 1, kind='bell', gain=0.018, decay=0.4, pan=-0.4)
            # heartbeat (lub-dub) + soft tom every other bar
            T.kick(o + b, 0.32); T.kick(o + b + 0.75, 0.2)
            T.shaker(o + b + 3, 0.03); T.shaker(o + b + 5, 0.02)
            if int(b // bpb) % 2 == 1:
                tom(T, o + b + 4.5, 0.12, 110)
        lead_gain = 0.10 if rep == 0 else 0.08
        T.line(M, o, kind='sine', gain=lead_gain, vib=0.008, a=0.03, s=0.8, r=0.25, pan=-0.1)
        T.line(M, o + 1.5, kind='sine', gain=0.03, a=0.03, s=0.8, r=0.25, pan=0.45)   # echo
        if rep == 1:
            T.line(M, o, -12, kind='tri', gain=0.05, a=0.02, s=0.7)
    T.render(f'{OUT}/3_night_wave.wav', reverb=0.38, lowpass=7500)


# ---------------------------------------------------------------- 4. boss (172 bpm, harmonic minor, driving 16ths)
def boss():
    bpm, bpb = 172, 4
    ch = ['Em', 'C', 'D', 'B', 'Em', 'C', 'Am', 'B7',
          'Em', 'C', 'D', 'B', 'Em', 'C', 'Am', 'B']
    m = ['E5:.5 F#5:.5 G5:.5 B5:.5 E6:1 D#6:.5 E6:.5', 'G5:1 E5:.5 G5:.5 C6:1.5 B5:.5',
         'A5:.5 F#5:.5 D5:.5 F#5:.5 A5:1 D6:1', 'D#6:2 B5:1 F#5:1',
         'E6:.5 D#6:.5 E6:.5 B5:.5 G5:.5 B5:.5 E5:1', 'E5:.5 G5:.5 C6:.5 E6:.5 D6:.5 C6:.5 B5:1',
         'A5:.5 C6:.5 E6:.5 A6:.5 G6:.5 E6:.5 C6:1', 'D#6:1 F#6:1 A6:1 B6:1',
         'B5:1.5 B5:.5 R:.5 E6:1.5', 'C6:1.5 C6:.5 R:.5 G6:1.5',
         'A6:1 F#6:1 D6:1 A5:1', 'B5:.5 C6:.5 D#6:.5 F#6:.5 B6:2',
         'G6:1 F#6:.5 E6:.5 D#6:1 E6:1', 'E6:1 D6:.5 C6:.5 B5:1 C6:1',
         'A5:.5 B5:.5 C6:.5 E6:.5 A6:1 G6:1', 'F#6:2 D#6:2']
    nb = len(ch) * bpb
    T = Track(bpm, nb * 2)
    M = mel(m)
    for rep in range(2):
        o = rep * nb
        for i, (b, L, c) in enumerate(bars(ch, bpb)):
            r, iv, bass = chord_notes(c, 2)
            for k in range(int(L / 0.25)):   # pulse bass in driving 16ths, root/octave
                T.note(bass + (12 if k % 2 else 0), o + b + k * 0.25, 0.25, kind='pulse', duty=0.125,
                       gain=0.07, legato=0.55)
            for k in range(0, int(L / 0.5)):  # offbeat chord stabs
                if k % 2 == 1:
                    for p in iv:
                        T.note(r + 24 + p, o + b + k * 0.5, 0.25, kind='pulse', duty=0.5, gain=0.018,
                               legato=0.4, pan=0.35)
            if i % 4 == 0:
                crash(T, o + b, 0.06)
        for beat in range(nb):
            T.kick(o + beat, 0.42)
            T.kick(o + beat + 0.5, 0.18)
            if beat % 2 == 1:
                T.snare(o + beat, 0.2)
            for s in (0.25, 0.5, 0.75):
                T.hat(o + beat + s, 0.03 if s != 0.5 else 0.045)
            if beat % 16 == 15:   # snare fill at the end of every 4 bars
                for s in (0.25, 0.5, 0.75):
                    T.snare(o + beat + s, 0.12)
        T.line(M, o, kind='pulse', duty=0.5, gain=0.085, vib=0.004, s=0.6, pan=-0.05)
        T.line(M, o, kind='pulse', duty=0.25, gain=0.035, detune=14, pan=0.4)
        if rep == 1:
            T.line(M, o, -5, kind='pulse', duty=0.125, gain=0.03, pan=-0.4)   # a fourth below for bite
    T.render(f'{OUT}/4_boss_moon.wav', reverb=0.1, lowpass=13000)


# ---------------------------------------------------------------- 5. adventure (6/8 jig, flute + pizzicato + tambourine)
def adventure():
    bpm, bpb = 300, 6           # beat = eighth note
    ch = ['D', 'C', 'D', 'A', 'D', 'C', 'G', 'A',
          'G', 'D', 'G', 'A', 'G', 'D', 'Em A', 'D']
    m = ['F#5:1 A5:1 D6:1 A5:1 F#5:1 A5:1', 'G5:1 E5:1 C5:1 E5:1 G5:1 C6:1',
         'A5:2 F#5:1 D5:2 F#5:1', 'E5:1 F#5:1 G5:1 A5:3',
         'D6:1 C6:1 A5:1 F#5:1 A5:1 D6:1', 'E6:1 C6:1 G5:1 E5:1 G5:1 C6:1',
         'B5:2 G5:1 D6:2 B5:1', 'A5:6',
         'G5:1 B5:1 D6:1 G6:2 F#6:1', 'F#6:1 E6:1 D6:1 A5:3',
         'B5:1 D6:1 G6:1 B6:2 A6:1', 'G6:1 F#6:1 E6:1 C#6:3',
         'D6:2 B5:1 G5:2 B5:1', 'A5:2 F#5:1 D5:2 F#5:1',
         'E5:1 G5:1 B5:1 C#6:1 E6:1 G6:1', 'F#6:3 D6:3']
    nb = len(ch) * bpb
    T = Track(bpm, nb * 2)
    M = mel(m)
    for rep in range(2):
        o = rep * nb
        for b, L, c in bars(ch, bpb):
            r, iv, bass = chord_notes(c, 3)
            steps = int(L)
            for k in range(steps):
                pos = o + b + k
                if k % 3 == 0:   # pizzicato bass on the two pulses
                    T.note(bass - 12 + (7 if k == 3 else 0), pos, 1, kind='tri', gain=0.2, decay=0.18)
                else:            # pizzicato chord tones on the off-eighths
                    T.note(r + 12 + iv[1 + (k % 2)], pos, 1, kind='pulse', duty=0.25, gain=0.035,
                           decay=0.09, pan=0.35 if k % 2 else -0.35)
                T.shaker(pos, 0.05 if k % 3 == 0 else 0.025)
            T.kick(o + b, 0.22)
            clap(T, o + b + 3, 0.1)
        # flute lead: sine with vibrato + soft octave; second time a pizz counter-line
        T.line(M, o, kind='sine', gain=0.11, vib=0.012, a=0.025, s=0.85, r=0.08, pan=-0.1)
        T.line(M, o, 12, kind='sine', gain=0.02, a=0.03, s=0.6)
        if rep == 1:
            T.line(M, o, -12, kind='pulse', duty=0.25, gain=0.04, decay=0.15, pan=0.45)
    T.render(f'{OUT}/5_adventure_field.wav', reverb=0.22, lowpass=10000)


if __name__ == '__main__':
    for w in (sys.argv[1:] or ['night', 'boss', 'adventure']):
        globals()[w](); print('done', w)
