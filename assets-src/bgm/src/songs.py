"""Five original BGM candidates for Goodnight Critters."""
import sys
from synth import Track, parse, chord_notes, midi

OUT = '/home/claude/bgm/out'


def bars_to_beats(chords, bpb):
    """chords: list of bar strings, a bar may hold 'Am D' (split evenly)."""
    ev = []
    for i, bar in enumerate(chords):
        parts = bar.split()
        each = bpb / len(parts)
        for j, c in enumerate(parts):
            ev.append((i * bpb + j * each, each, c))
    return ev


def melody_beats(mel_bars):
    return parse(' '.join(mel_bars))


# ---------------------------------------------------------------- 1. lullaby
def lullaby():
    bpm, bpb = 84, 3
    ch = ['F', 'C/E', 'Dm', 'Bb', 'F', 'C', 'Bb', 'C',
          'Dm', 'Am', 'Bb', 'F', 'Gm', 'C', 'F', 'F']
    mel = ['A4:1 C5:1 F5:1', 'E5:2 D5:1', 'C5:1 D5:1 F5:1', 'D5:3',
           'C5:1 A4:1 C5:1', 'G4:2 E4:1', 'F4:1 G4:1 A4:1', 'G4:3',
           'A4:1 C5:1 F5:1', 'E5:2 C5:1', 'D5:1 F5:1 D5:1', 'C5:3',
           'Bb4:1 A4:1 G4:1', 'C5:1 Bb4:1 G4:1', 'A4:1 C5:1 A4:1', 'F4:3']
    nb = len(ch) * bpb
    T = Track(bpm, nb * 2)
    M = melody_beats(mel)
    for rep in range(2):
        o = rep * nb
        for b, L, c in bars_to_beats(ch, bpb):
            r, iv, bass = chord_notes(c, 4)
            pat = [0, 7, 12 + iv[1], 12 + 7, 12 + iv[1], 7]  # music-box arp
            for k, p in enumerate(pat):
                T.note(r + p - (12 if k in (0,) else 0) + 0, o + b + k * 0.5, 0.5, kind='bell',
                       gain=0.10, decay=0.5, pan=0.25 * (1 if k % 2 else -1))
            T.note(bass - 12, o + b, 3, kind='tri', gain=0.16, a=0.03, s=0.7, r=0.2, legato=0.95)
            if rep == 1:
                T.shaker(o + b + 1, 0.03)
                T.shaker(o + b + 2, 0.03)
        # lead: soft pulse; second time an octave up on bell
        if rep == 0:
            T.line(M, o, kind='pulse', duty=0.25, gain=0.085, vib=0.006, a=0.02, s=0.7, r=0.15, pan=-0.05)
            T.line(M, o, 12, kind='sine', gain=0.04, a=0.02, s=0.6, r=0.2)
        else:
            T.line(M, o, 12, kind='bell', gain=0.15, decay=0.7, pan=0.05)
            T.line(M, o, kind='pulse', duty=0.125, gain=0.05, vib=0.006, a=0.03, s=0.7, r=0.15)
    T.render(f'{OUT}/1_lullaby.wav', reverb=0.32, lowpass=7000)


# ---------------------------------------------------------------- 2. day
def day():
    bpm, bpb = 118, 4
    ch = ['G', 'D', 'Em', 'C', 'G', 'D', 'C', 'D',
          'C', 'G', 'Am', 'D', 'C', 'G/B', 'Am D', 'G']
    mel = ['D5:.5 B4:.5 D5:.5 G5:.5 F#5:.5 G5:.5 A5:1', 'F#5:1.5 E5:.5 D5:1 A4:1',
           'B4:.5 E5:.5 G5:.5 B5:.5 A5:1 G5:1', 'E5:2 R:1 G5:.5 E5:.5',
           'D5:.5 B4:.5 D5:.5 G5:.5 F#5:.5 G5:.5 B5:1', 'A5:1.5 F#5:.5 D5:1 E5:.5 F#5:.5',
           'G5:1 E5:1 C5:1 E5:1', 'D5:3 R:1',
           'E5:1 G5:1 C6:1.5 B5:.5', 'B5:1 G5:1 D5:2',
           'C5:.5 D5:.5 E5:.5 G5:.5 A5:1 G5:1', 'F#5:2 A5:1 F#5:1',
           'E5:1 G5:1 C6:1 E6:1', 'D6:2 B5:1 G5:1',
           'A5:1 C6:1 B5:1 A5:1', 'G5:3 R:1']
    nb = len(ch) * bpb
    T = Track(bpm, nb * 2)
    M = melody_beats(mel)
    for rep in range(2):
        o = rep * nb
        for b, L, c in bars_to_beats(ch, bpb):
            r, iv, bass = chord_notes(c, 3)
            steps = int(L / 0.5)
            for k in range(steps):  # bouncy octave bass
                T.note(bass + (12 if k % 2 else 0), o + b + k * 0.5, 0.5, kind='tri', gain=0.14, legato=0.6)
            arp = [0, iv[1], iv[2], 12, iv[2], iv[1]]
            for k in range(int(L / 0.25)):
                T.note(r + 12 + arp[k % len(arp)], o + b + k * 0.25, 0.25, kind='pulse', duty=0.125,
                       gain=0.035, legato=0.5, pan=0.35)
        for beat in range(nb):
            if beat % 2 == 0:
                T.kick(o + beat, 0.42)
            else:
                T.snare(o + beat, 0.16)
            T.hat(o + beat + 0.5, 0.05)
            T.hat(o + beat, 0.03)
        T.line(M, o, kind='pulse', duty=0.5 if rep == 0 else 0.25, gain=0.09, vib=0.004, a=0.005, s=0.55, pan=-0.1)
        if rep == 1:  # harmony a third below-ish: echo line
            T.line(M, o + 0.75, kind='pulse', duty=0.125, gain=0.03, pan=0.5)
    T.render(f'{OUT}/2_day_village.wav', reverb=0.16)


# ---------------------------------------------------------------- 3. night
def night():
    bpm, bpb = 132, 4
    ch = ['Am', 'F', 'G', 'Em', 'Am', 'F', 'Dm', 'E',
          'F', 'G', 'Em', 'Am', 'F', 'G', 'E', 'E']
    mel = ['A4:1 C5:1 E5:1.5 D5:.5', 'C5:1 A4:1 F4:2',
           'G4:.5 B4:.5 D5:1 G5:1 F5:.5 D5:.5', 'E5:3 R:1',
           'A5:1 G5:.5 E5:.5 C5:1 E5:1', 'F5:1.5 E5:.5 C5:1 A4:1',
           'D5:1 F5:1 A5:1 F5:1', 'G#5:2 E5:1 B4:1',
           'C6:1 A5:1 F5:1 A5:1', 'B5:1 G5:1 D5:1 B4:1',
           'E5:.5 G5:.5 B5:.5 E6:.5 D6:1 B5:1', 'C6:2 A5:2',
           'A5:.5 C6:.5 A5:.5 F5:.5 C5:1 F5:1', 'G5:.5 B5:.5 G5:.5 D5:.5 B4:1 D5:1',
           'E5:1 G#5:1 B5:1 D6:1', 'E6:2 R:2']
    nb = len(ch) * bpb
    T = Track(bpm, nb * 2)
    M = melody_beats(mel)
    for rep in range(2):
        o = rep * nb
        for b, L, c in bars_to_beats(ch, bpb):
            r, iv, bass = chord_notes(c, 3)
            pat = [0, 0, 12, 0, 0, 12, 7, 12]
            for k in range(int(L / 0.5)):
                T.note(bass + pat[k % 8], o + b + k * 0.5, 0.5, kind='tri', gain=0.14, legato=0.7)
            arp = [0, iv[1], iv[2], 12]
            for k in range(int(L / 0.25)):
                T.note(r + 12 + arp[k % 4], o + b + k * 0.25, 0.25, kind='pulse', duty=0.25,
                       gain=0.03, legato=0.45, pan=-0.35 if k % 2 else 0.35)
        for beat in range(nb):
            T.kick(o + beat, 0.4)
            if beat % 2 == 1:
                T.snare(o + beat, 0.17)
            for s in (0.25, 0.5, 0.75):
                T.hat(o + beat + s, 0.035 if s != 0.5 else 0.05)
        T.line(M, o, kind='pulse', duty=0.25 if rep == 0 else 0.5, gain=0.09, vib=0.005, s=0.6, pan=0.05)
        if rep == 1:
            T.line(M, o, -12, kind='pulse', duty=0.125, gain=0.035, pan=-0.3)
    T.render(f'{OUT}/3_night_wave.wav', reverb=0.14)


# ---------------------------------------------------------------- 4. boss
def boss():
    bpm, bpb = 156, 4
    ch = ['Dm', 'Bb', 'C', 'A', 'Dm', 'Bb', 'C', 'A',
          'Gm', 'Dm', 'Bb', 'A', 'Gm', 'C', 'F', 'A']
    mel = ['D5:.5 F5:.5 A5:.5 D6:.5 C6:.5 A5:.5 F5:.5 A5:.5', 'Bb5:1.5 A5:.5 F5:1 D5:1',
           'E5:.5 G5:.5 C6:.5 E6:.5 D6:1 C6:1', 'C#6:2 A5:1 E5:1',
           'D5:.5 F5:.5 A5:.5 D6:.5 E6:.5 F6:.5 E6:.5 D6:.5', 'D6:1 Bb5:1 F5:1 Bb5:1',
           'C6:1 E6:1 G6:1 E6:1', 'A5:2 C#6:1 E6:1',
           'G5:1 Bb5:1 D6:1.5 C6:.5', 'A5:2 F5:1 D5:1',
           'F5:.5 Bb5:.5 D6:.5 F6:.5 E6:1 D6:1', 'C#6:2 E6:2',
           'D6:1 Bb5:1 G5:1 Bb5:1', 'C6:1 G5:1 E5:1 G5:1',
           'F5:.5 A5:.5 C6:.5 F6:.5 E6:.5 C6:.5 A5:.5 C6:.5', 'A5:1 C#6:1 E6:1 A6:1']
    nb = len(ch) * bpb
    T = Track(bpm, nb * 2)
    M = melody_beats(mel)
    for rep in range(2):
        o = rep * nb
        for b, L, c in bars_to_beats(ch, bpb):
            r, iv, bass = chord_notes(c, 3)
            # gallop bass: 8th + two 16ths
            k = 0.0
            while k < L - 1e-6:
                for off, dur in ((0, 0.5), (0.5, 0.25), (0.75, 0.25)):
                    T.note(bass, o + b + k + off, dur, kind='tri', gain=0.12, legato=0.7)
                k += 1
            for j in range(int(L / 0.25)):  # power-ish stabs
                if j % 4 in (0, 3):
                    for p in (0, 7, 12):
                        T.note(r + p, o + b + j * 0.25, 0.25, kind='pulse', duty=0.125, gain=0.025,
                               legato=0.5, pan=0.3)
        for beat in range(nb):
            T.kick(o + beat, 0.45)
            T.kick(o + beat + 0.5, 0.2) if beat % 4 == 3 else None
            if beat % 2 == 1:
                T.snare(o + beat, 0.2)
            T.hat(o + beat + 0.5, 0.05, open_=(beat % 4 == 3))
            T.hat(o + beat + 0.25, 0.025)
            T.hat(o + beat + 0.75, 0.025)
        T.line(M, o, kind='pulse', duty=0.25, gain=0.11, vib=0.005, s=0.6)
        T.line(M, o, kind='pulse', duty=0.5, gain=0.03, detune=9, pan=0.4)
        if rep == 1:
            T.line(M, o, -12, kind='pulse', duty=0.125, gain=0.04, pan=-0.4)
    T.render(f'{OUT}/4_boss_moon.wav', reverb=0.12)


# ---------------------------------------------------------------- 5. adventure
def adventure():
    bpm, bpb = 112, 4
    ch = ['D', 'A', 'Bm', 'G', 'D', 'A', 'G', 'A',
          'G', 'A', 'F#m', 'Bm', 'G', 'A', 'D', 'D']
    mel = ['F#5:1 A5:1 D6:1 A5:1', 'C#6:1.5 B5:.5 A5:2',
           'B5:1 F#5:1 D5:1 F#5:1', 'G5:3 R:1',
           'F#5:.5 G5:.5 A5:1 D6:1 F#6:1', 'E6:1.5 D6:.5 C#6:1 A5:1',
           'B5:1 D6:1 G5:1 B5:1', 'A5:3 R:1',
           'D6:1 B5:1 G5:1 B5:1', 'C#6:1 A5:1 E5:1 A5:1',
           'F#5:1 A5:1 C#6:1.5 B5:.5', 'D6:2 B5:2',
           'G5:.5 B5:.5 D6:.5 G6:.5 F#6:1 E6:1', 'E6:1 C#6:1 A5:1 E6:1',
           'D6:1 A5:1 F#5:1 A5:1', 'D6:3 R:1']
    nb = len(ch) * bpb
    T = Track(bpm, nb * 2)
    M = melody_beats(mel)
    for rep in range(2):
        o = rep * nb
        for b, L, c in bars_to_beats(ch, bpb):
            r, iv, bass = chord_notes(c, 3)
            walk = [0, 7, 12, 7]
            for k in range(int(L)):
                T.note(bass + walk[k % 4], o + b + k, 1, kind='tri', gain=0.15, legato=0.8)
            for k in range(int(L / 0.5)):
                T.note(r + 12 + [0, iv[1], iv[2], iv[1]][k % 4], o + b + k * 0.5, 0.5, kind='pulse',
                       duty=0.25, gain=0.03, legato=0.55, pan=0.4)
        for beat in range(nb):
            if beat % 4 in (0, 2):
                T.kick(o + beat, 0.35)
            if beat % 4 == 2 or (rep == 1 and beat % 4 == 0 and beat % 8 == 4):
                T.snare(o + beat, 0.13)
            T.shaker(o + beat + 0.5, 0.04)
        T.line(M, o - 12 * 0, -12 if rep == 0 else 0, kind='pulse', duty=0.5, gain=0.09, vib=0.006, s=0.6)
        T.line(M, o, -12 if rep == 0 else 0, kind='sine', gain=0.04, a=0.01)
        if rep == 1:
            T.line(M, o + 0.5, -12, kind='bell', gain=0.05, decay=0.3, pan=-0.45)
    T.render(f'{OUT}/5_adventure_field.wav', reverb=0.2)


if __name__ == '__main__':
    which = sys.argv[1:] or ['lullaby', 'day', 'night', 'boss', 'adventure']
    for w in which:
        globals()[w]()
        print('done', w)
