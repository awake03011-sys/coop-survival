"""Track 3, candidate D: '등불 지키기' — steady, brave night watch (original)."""
from synth import Track, chord_notes
from songs2 import bars, mel, tom, crash, wind

OUT = '/home/claude/bgm/out'


def night_d():
    bpm, bpb = 100, 4
    ch = ['Bm', 'G', 'D', 'A', 'Bm', 'G', 'Em', 'F#',
          'G', 'A', 'Bm', 'Bm', 'G', 'A', 'F#sus4 F#', 'F#']
    m = ['F#5:2 B5:1 C#6:1', 'D6:3 B5:1', 'A5:2 F#5:1 A5:1', 'E5:4',
         'F#5:2 B5:1 D6:1', 'E6:2 D6:1 B5:1', 'G5:1 B5:1 E6:1 D6:1', 'C#6:4',
         'D6:2 E6:1 D6:1', 'C#6:2 A5:2', 'B5:1 C#6:1 D6:1 F#6:1', 'F#6:4',
         'G6:2 F#6:1 E6:1', 'E6:2 C#6:1 A5:1', 'B5:2 A#5:2', 'F#5:4']
    nb = len(ch) * bpb
    T = Track(bpm, nb * 2)
    M = mel(m)
    wind(T, nb * 2, 0.012)
    for rep in range(2):
        o = rep * nb
        for i, (b, L, c) in enumerate(bars(ch, bpb)):
            r, iv, bass = chord_notes(c, 2)
            # pedal bass in steady eighths (root, root, fifth, root…)
            for k in range(int(L / 0.5)):
                p = [0, 0, 7, 0, 12, 0, 7, 0][k % 8]
                T.note(bass + 12 + p, o + b + k * 0.5, 0.5, kind='tri', gain=0.17, legato=0.75)
            # watchful 16th arpeggio with an echo (quiet)
            for k in range(int(L / 0.25)):
                p = [0, 7, 12, iv[1] + 12][k % 4]
                T.note(r + 24 + p, o + b + k * 0.25, 0.25, kind='pulse', duty=0.25, gain=0.016, legato=0.45, pan=0.35)
                T.note(r + 24 + p, o + b + k * 0.25 + 0.75, 0.25, kind='pulse', duty=0.25, gain=0.006, legato=0.45, pan=-0.35)
            # string pad
            for p in iv:
                for dt in (-5, 5):
                    T.note(r + 24 + p, o + b, L, kind='sine', gain=0.018, a=0.6, s=0.9, r=0.5, legato=1.0, detune=dt)
            # drums grow: rep 0 = soft kick + shaker, rep 1 adds snare and toms
            T.kick(o + b, 0.3); T.kick(o + b + 2, 0.24)
            for s in (0.5, 1.5, 2.5, 3.5):
                T.shaker(o + b + s, 0.03)
            if rep == 1:
                T.snare(o + b + 1, 0.1); T.snare(o + b + 3, 0.12)
                for s in (0.25, 0.75, 1.25, 1.75, 2.25, 2.75, 3.25, 3.75):
                    T.hat(o + b + s, 0.02)
            if i % 4 == 3:
                for s in (3, 3.25, 3.5, 3.75):
                    tom(T, o + b + s, 0.1 + 0.05 * rep, 100 + s * 12)
            if rep == 1 and i % 8 == 0:
                crash(T, o + b, 0.05)
        # brave "horn" lead: triangle + soft sine octave, slow attack, vibrato
        T.line(M, o, kind='tri', gain=0.14, a=0.06, s=0.85, r=0.25, vib=0.007, pan=-0.05)
        T.line(M, o, 12, kind='sine', gain=0.03, a=0.08, s=0.8, r=0.25)
        if rep == 1:   # bell counter-melody a sixth below, offset
            T.line(M, o + 0.5, -9, kind='bell', gain=0.05, decay=0.5, pan=0.4)
    T.render(f'{OUT}/3d_night_lantern.wav', reverb=0.3, lowpass=9500)


if __name__ == '__main__':
    night_d(); print('done')
