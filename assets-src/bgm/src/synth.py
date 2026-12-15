"""Tiny chiptune synth + sequencer for Goodnight Critters BGM (all original)."""
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

SR = 44100
NOTE = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6,
        'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}


def midi(n):
    name, octv = n[:-1], int(n[-1])
    return 12 * (octv + 1) + NOTE[name]


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def parse(s):
    """'A4:1 C5:.5 R:1' -> [(midi|None, beats)]"""
    out = []
    for tok in s.split():
        n, b = tok.split(':')
        out.append((None if n == 'R' else midi(n), float(b)))
    return out


CHORD = {'': [0, 4, 7], 'm': [0, 3, 7], '7': [0, 4, 7, 10], 'm7': [0, 3, 7, 10], 'maj7': [0, 4, 7, 11], 'sus4': [0, 5, 7]}


def chord_notes(sym, octv=3):
    """'F#m' -> root midi and intervals; slash bass 'G/B'."""
    bass = None
    if '/' in sym:
        sym, b = sym.split('/')
        bass = NOTE[b]
    root = sym[0] + (sym[1] if len(sym) > 1 and sym[1] in '#b' else '')
    qual = sym[len(root):]
    r = 12 * (octv + 1) + NOTE[root]
    iv = CHORD[qual]
    bm = r if bass is None else 12 * (octv + 1) + bass
    if bm > r:
        bm -= 12
    return r, iv, bm


# ---------- oscillators ----------

def osc(kind, f, n, duty=0.5, vib=0.0, vib_rate=5.5, vib_delay=0.15, t0=0.0):
    t = np.arange(n) / SR
    if vib > 0:
        depth = np.clip((t - vib_delay) / 0.2, 0, 1) * vib
        fm = f * (1 + depth * np.sin(2 * np.pi * vib_rate * t))
        ph = np.cumsum(fm) / SR
    else:
        ph = f * t
    ph = ph % 1.0
    if kind == 'pulse':
        return np.where(ph < duty, 1.0, -1.0) - (2 * duty - 1)
    if kind == 'tri':
        x = 4 * np.abs(ph - 0.5) - 1
        return np.round(x * 7.5) / 7.5  # 4-bit stepped triangle
    if kind == 'sine':
        return np.sin(2 * np.pi * ph)
    if kind == 'bell':
        return (np.sin(2 * np.pi * ph) + 0.35 * np.sin(2 * np.pi * ph * 3.0) * np.exp(-t * 6)
                + 0.2 * np.sin(2 * np.pi * ph * 5.4) * np.exp(-t * 9))
    raise ValueError(kind)


def env(n, a=0.005, d=0.08, s=0.6, r=0.06, gate=None):
    gate = n if gate is None else min(gate, n)
    t = np.arange(n) / SR
    e = np.ones(n) * s
    an = max(1, int(a * SR))
    dn = max(1, int(d * SR))
    e[:an] = np.linspace(0, 1, an)[:min(an, n)] if an <= n else np.linspace(0, 1, n)
    if an < n:
        seg = e[an:an + dn]
        seg[:] = np.linspace(1, s, dn)[:len(seg)]
    rn = int(r * SR)
    g = gate
    if g < n:
        lvl = e[g - 1] if g > 0 else 0
        tail = n - g
        e[g:] = lvl * np.linspace(1, 0, tail) if tail > 0 else 0
    return e


def decay_env(n, a=0.002, tau=0.35):
    t = np.arange(n) / SR
    e = np.exp(-t / tau)
    an = max(1, int(a * SR))
    e[:an] *= np.linspace(0, 1, an)
    return e


class Track:
    def __init__(self, bpm, total_beats, tail=2.0):
        self.bpm = bpm
        self.spb = 60.0 / bpm
        self.n = int((total_beats * self.spb + tail) * SR)
        self.L = np.zeros(self.n)
        self.R = np.zeros(self.n)
        self.loop_samples = int(total_beats * self.spb * SR)

    def put(self, sig, beat, pan=0.0, gain=1.0):
        i = int(beat * self.spb * SR)
        if i >= self.n:
            return
        sig = sig[: self.n - i] * gain
        l = np.cos((pan + 1) * np.pi / 4)
        r = np.sin((pan + 1) * np.pi / 4)
        self.L[i:i + len(sig)] += sig * l * 1.414
        self.R[i:i + len(sig)] += sig * r * 1.414

    # instruments
    def note(self, m, beat, beats, kind='pulse', duty=0.5, gain=0.2, pan=0.0, vib=0.0,
             a=0.005, d=0.08, s=0.6, r=0.06, legato=0.92, decay=None, detune=0.0):
        dur = beats * self.spb
        n = int((dur + r + (decay or 0) * 3) * SR) if decay else int((dur + r) * SR)
        f = hz(m) * (2 ** (detune / 1200))
        x = osc(kind, f, n, duty=duty, vib=vib)
        if decay:
            e = decay_env(n, tau=decay)
        else:
            e = env(n, a, d, s, r, gate=int(dur * legato * SR))
        self.put(x * e, beat, pan, gain)

    def line(self, notes, start, transpose=0, **kw):
        b = start
        for m, beats in notes:
            if m is not None:
                self.note(m + transpose, b, beats, **kw)
            b += beats
        return b

    # drums
    def kick(self, beat, gain=0.5):
        n = int(0.18 * SR)
        t = np.arange(n) / SR
        f = 55 + 110 * np.exp(-t * 35)
        x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 18)
        self.put(x, beat, 0, gain)

    def snare(self, beat, gain=0.25):
        n = int(0.16 * SR)
        t = np.arange(n) / SR
        rng = np.random.default_rng(int(beat * 1000) % 99991)
        nz = rng.uniform(-1, 1, n)
        nz = sosfilt(butter(2, 1500, 'hp', fs=SR, output='sos'), nz)
        x = nz * np.exp(-t * 22) + 0.4 * np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30)
        self.put(x, beat, 0.05, gain)

    def hat(self, beat, gain=0.08, open_=False, pan=-0.2):
        n = int((0.12 if open_ else 0.035) * SR)
        t = np.arange(n) / SR
        rng = np.random.default_rng(int(beat * 997) % 99991 + 7)
        nz = sosfilt(butter(2, 7000, 'hp', fs=SR, output='sos'), rng.uniform(-1, 1, n))
        x = nz * np.exp(-t * (25 if open_ else 90))
        self.put(x, beat, pan, gain)

    def shaker(self, beat, gain=0.035):
        n = int(0.06 * SR)
        t = np.arange(n) / SR
        rng = np.random.default_rng(int(beat * 991) % 99991 + 3)
        nz = sosfilt(butter(2, [4000, 10000], 'bp', fs=SR, output='sos'), rng.uniform(-1, 1, n))
        x = nz * np.sin(np.pi * np.clip(t / 0.06, 0, 1))
        self.put(x, beat, 0.3, gain)

    def render(self, path, reverb=0.18, lowpass=12000, loop_fade=True):
        st = np.stack([self.L, self.R])
        sos = butter(2, lowpass, 'lp', fs=SR, output='sos')
        st = sosfilt(sos, st, axis=1)
        st = sosfilt(butter(2, 35, 'hp', fs=SR, output='sos'), st, axis=1)
        if reverb > 0:
            ir_n = int(1.6 * SR)
            t = np.arange(ir_n) / SR
            rng = np.random.default_rng(5)
            irL = rng.normal(0, 1, ir_n) * np.exp(-t * 3.2)
            irR = rng.normal(0, 1, ir_n) * np.exp(-t * 3.2)
            irL[: int(0.02 * SR)] = 0
            irR[: int(0.025 * SR)] = 0
            irL /= np.sqrt((irL ** 2).sum())
            irR /= np.sqrt((irR ** 2).sum())
            wetL = fftconvolve(st[0], irL)[: st.shape[1]]
            wetR = fftconvolve(st[1], irR)[: st.shape[1]]
            st = st + reverb * np.stack([wetL, wetR])
        # loop: fold the tail back onto the start so the file loops seamlessly
        L = self.loop_samples
        out = st[:, :L].copy()
        tail = st[:, L:]
        k = min(tail.shape[1], L)
        out[:, :k] += tail[:, :k]
        # soft limiter
        peak = np.max(np.abs(out))
        out = out / peak * 0.95
        out = np.tanh(out * 1.3) / np.tanh(1.3)
        out = out / np.max(np.abs(out)) * 0.89
        pcm = (out.T * 32767).astype(np.int16)
        import wave
        with wave.open(path, 'wb') as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm.tobytes())
