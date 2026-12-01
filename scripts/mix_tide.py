#!/usr/bin/env python3
"""Sound for the Tide short: voice + sound effects (pack in public/sfx) + synthesised beast ambience, heartbeat, gurgles and music.
Every effect is placed on a word or a cut of the picture (times come from the voiceover alignment in src/tide/words.ts and the shot list in src/tide/Film.tsx).
Output: public/audio/tide_mix.wav (48 kHz stereo, -15 LUFS)."""
import json, subprocess, os, glob, numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile

SR = 48000
D = 69.3
N = int(D * SR)
T = np.arange(N) / SR
rng = np.random.default_rng(21)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SFXDIR = os.path.join(ROOT, "public", "sfx")
PACK = json.load(open(os.path.join(SFXDIR, "pack.json")))


def ff(args):
    subprocess.run(["ffmpeg", "-y", "-v", "error"] + args, check=True)


def load_f32(path):
    tmp = "/tmp/_l.f32"
    ff(["-i", path, "-ar", str(SR), "-ac", "1", "-f", "f32le", tmp])
    return np.fromfile(tmp, dtype=np.float32)


def lp(x, f, o=2): return sosfilt(butter(o, f, "low", fs=SR, output="sos"), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, "high", fs=SR, output="sos"), x)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], "band", fs=SR, output="sos"), x)
def noise(n): return rng.standard_normal(n).astype(np.float32)
def smoothstep(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def ramp(t, a, b): return smoothstep((t - a) / (b - a))
def db(g): return 10 ** (g / 20)


def put(x, t0, sig, g=1.0):
    i = int(round(t0 * SR))
    if i >= N or i + len(sig) <= 0: return
    a = max(0, -i); n = min(len(sig) - a, N - max(i, 0))
    if n > 0: x[max(i, 0):max(i, 0) + n] += sig[a:a + n] * g


# ---------------- voice ----------------
ff(["-i", os.path.join(ROOT, "public", "audio", "tide_voice.mp3"), "-af", "loudnorm=I=-16:TP=-1.5:LRA=7", "-ar", str(SR), "-ac", "1", "/tmp/voice_n.wav"])
vr, v = wavfile.read("/tmp/voice_n.wav"); v = v.astype(np.float32) / (32768 if v.dtype == np.int16 else 1)
voice = np.zeros(N, np.float32); voice[: min(N, len(v))] = v[:N]
# the "voice echoed down" line: a cave echo on those words (37.7 - 38.7)
seg = voice[int(37.7 * SR): int(38.7 * SR)].copy()
for k, (dt, g) in enumerate(((0.26, 0.34), (0.55, 0.2), (0.88, 0.11), (1.25, 0.06))):
    put(voice, 37.7 + dt, lp(seg, 3200 - 500 * k), g)

# ---------------- sfx library ----------------
LIB = {}
for p in glob.glob(os.path.join(SFXDIR, "*.wav")):
    n = os.path.basename(p)[:-4]
    LIB[n] = load_f32(p)


def sfx_ev(x, t, name, g=0.0, rate=1.0, lead=None):
    s = LIB[name]
    if rate != 1.0:
        idx = np.arange(0, len(s) - 1, rate); s = np.interp(idx, np.arange(len(s)), s).astype(np.float32)
    pk = PACK.get(name, {})
    ld = pk.get("lead", 0.0) if lead is None else lead
    put(x, t - ld, s, db(g + pk.get("gain", 0)))


sfx = np.zeros(N, np.float32)
E = lambda t, name, g=0.0, rate=1.0: sfx_ev(sfx, t, name, g, rate)

# ---------------- synth helpers ----------------
def whoosh(t0, dur=0.5, g=0.4, f0=250, f1=3800, x=None):
    x = sfx if x is None else x
    n = int(dur * SR); w = noise(n); k = np.arange(n) / n
    fc = f0 * (f1 / f0) ** k; out = np.zeros(n, np.float32); B = 24
    for b in range(B):
        a, e = int(b * n / B), int((b + 1) * n / B)
        out[a:e] = bp(w[a:e], max(60, fc[a] * 0.6), min(SR / 2 - 100, fc[a] * 1.4), 1)
    out *= np.sin(np.pi * k) ** 1.4; put(x, t0, out, g)


def boom(t0, g=0.8, f=46, d=1.6, x=None):
    x = sfx if x is None else x
    tt = np.arange(int(d * SR)) / SR
    s = np.sin(2 * np.pi * (f + 70 * np.exp(-tt * 12)) * tt) * np.exp(-tt * 2.8) + 0.35 * lp(noise(len(tt)), 380) * np.exp(-tt * 6)
    put(x, t0, s.astype(np.float32), g)


def thump(t0, g=0.7, f=52, x=None):  # lub-dub
    x = sfx if x is None else x
    for dt, gg in ((0, 1.0), (0.2, 0.7)):
        tt = np.arange(int(0.28 * SR)) / SR
        put(x, t0 + dt, (np.sin(2 * np.pi * f * tt) * np.exp(-tt * 16)).astype(np.float32), g * gg)


def gurgle(t0, g=0.3, dur=0.9, x=None):
    x = sfx if x is None else x
    n = int(dur * SR); tt = np.arange(n) / SR
    base = bp(noise(n), 90, 420, 2)
    am = 0.5 + 0.5 * np.sin(2 * np.pi * (5 + 4 * rng.random()) * tt + rng.random() * 6) * np.sin(2 * np.pi * (2 + rng.random()) * tt)
    bub = np.zeros(n, np.float32)
    for _ in range(int(dur * 9)):
        a = int(rng.random() * (n - 4000)); f = 180 + rng.random() * 360; m = 3600 + int(rng.random() * 2000)
        b = np.arange(min(m, n - a)) / SR; bub[a:a + len(b)] += np.sin(2 * np.pi * (f + 900 * b) * b) * np.exp(-b * 38) * 0.35
    out = (base * am * 0.6 + bub) * np.sin(np.pi * np.arange(n) / n) ** 0.7
    put(x, t0, out.astype(np.float32), g)


def sizzle(t0, dur=1.5, g=0.3):
    n = int(dur * SR); k = np.arange(n) / n
    s = hp(noise(n), 3500) * 0.5 * (rng.random(n) > 0.55) * (0.6 + 0.4 * np.sin(np.arange(n) / SR * 40))
    s = lp(s, 9000) * (1 - k) ** 0.8 * np.minimum(1, k * 30)
    put(sfx, t0, s.astype(np.float32), g)


def bell(t0, f=330, g=0.3, d=2.2, x=None):
    x = sfx if x is None else x
    tt = np.arange(int(d * SR)) / SR
    s = (np.sin(2 * np.pi * f * tt) + 0.5 * np.sin(2 * np.pi * f * 2.76 * tt) * np.exp(-tt * 2) + 0.3 * np.sin(2 * np.pi * f * 5.4 * tt) * np.exp(-tt * 4)) * np.exp(-tt * 1.7)
    put(x, t0, s.astype(np.float32), g)


def riser(t0, dur=1.8, g=0.35, f0=120, f1=2400):
    n = int(dur * SR); k = np.arange(n) / n
    fc = f0 * (f1 / f0) ** k; ph = 2 * np.pi * np.cumsum(fc) / SR
    s = (np.sin(ph) * 0.4 + lp(noise(n), 2200) * 0.35 * k) * k ** 1.5
    put(sfx, t0, s.astype(np.float32), g)


def cough(t0, g=0.9):  # the beast coughs: low pressure burst + wet crackle + rush
    n = int(1.6 * SR); tt = np.arange(n) / SR
    s = lp(noise(n), 500) * np.exp(-tt * 3.2) * 1.4 + np.sin(2 * np.pi * (38 + 90 * np.exp(-tt * 9)) * tt) * np.exp(-tt * 3.5)
    s += bp(noise(n), 800, 4000) * np.exp(-tt * 7) * 0.7
    put(sfx, t0, s.astype(np.float32), g)


def retch(t0, g=0.5):  # gagging spasm
    n = int(0.55 * SR); tt = np.arange(n) / SR
    f = 95 + 70 * np.sin(np.pi * tt / 0.55)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * (np.sin(np.pi * tt / 0.55) ** 1.3) * 0.7 + bp(noise(n), 200, 900) * np.sin(np.pi * tt / 0.55) * 0.6
    put(sfx, t0, s.astype(np.float32), g)


# ---------------- ambience (continuous) ----------------
def env_t(*pts):  # piecewise-linear gain curve over time: (t, v) pairs
    ts, vs = zip(*pts); return np.interp(T, ts, vs).astype(np.float32)


# deep belly drone + slow breathing wind in the throat
wnd = bp(noise(N), 120, 700) * (0.55 + 0.45 * np.sin(2 * np.pi * T / 7.5 + 1.1) * np.sin(2 * np.pi * T / 3.4)) + 0.5 * lp(noise(N), 250)
wnd *= env_t((0, 0.5), (13, 0.5), (14, 0.25), (22, 0.3), (24, 0.9), (29, 0.8), (33, 0.5), (34, 0.2), (42, 0.25), (45, 0.9), (47, 1.2), (52, 1.5), (60, 1.5), (69.3, 1.8))
# water wash under the tide scenes
wash = lp(noise(N), 1400) * (0.5 + 0.5 * np.sin(2 * np.pi * T / 4.3)) * env_t((0, 0), (2.2, 0), (3.5, 0.5), (9.3, 0.9), (13, 0.8), (13.4, 0), (29.5, 0), (31.2, 0.5), (33, 1.0), (33.5, 0), (45, 0), (46.5, 0.6), (52, 0.9), (69.3, 1.0))
# synth pads (A minor-ish, tension on the dark parts)
def pad(f, amp, det=0.004):
    s = np.zeros(N, np.float32)
    for d in (-det, 0, det):
        ph = 2 * np.pi * np.cumsum(np.full(N, f * (1 + d))) / SR
        s += (np.sin(ph) + 0.33 * np.sin(2 * ph) + 0.15 * np.sin(3 * ph)).astype(np.float32)
    return s * amp / 3
mus = pad(55.0, 1.0) + pad(82.4, 0.5) + pad(110.0, 0.45) + pad(130.8, 0.3)
mus += pad(58.3, 0.35) * ramp(T, 45, 52) * (1 - ramp(T, 55, 56)) + pad(116.5, 0.3) * ramp(T, 61.5, 69)
mus = lp(mus, 800) * env_t((0, 0.55), (13, 0.6), (13.4, 0.9), (22, 0.9), (33, 1.0), (42, 0.8), (45, 0.5), (47, 1.0), (55, 1.1), (61, 1.4), (69.3, 1.5))
# plucked bell motif: wonder (when the light appears) and dread (the end)
bells = np.zeros(N, np.float32)
for t0, notes in ((13.4, [330, 392, 494, 392]), (23.5, [494, 587, 740, 988]), (33.6, [330, 392, 494, 659]), (58.6, [311, 294, 277, 233])):
    for i, f in enumerate(notes):
        tt = np.arange(int(2.0 * SR)) / SR
        put(bells, t0 + i * 0.42, (np.sin(2 * np.pi * f * tt) * np.exp(-tt * 2.4) * 0.5 + np.sin(2 * np.pi * f * 2 * tt) * np.exp(-tt * 5) * 0.18).astype(np.float32), 0.12)
mus = mus + bells
# the beast's heartbeat: slow at first, racing at the end
hb = np.zeros(N, np.float32)
t = 1.0
while t < D - 0.5:
    period = 1.35 - 0.7 * ramp(np.array([t]), 40, 66)[0]
    thump(t, 0.5 + 0.5 * ramp(np.array([t]), 30, 66)[0], 50 + 6 * ramp(np.array([t]), 40, 66)[0], hb)
    t += period

# ---------------- sound effects on the picture ----------------
CUTS = [2.2, 4.6, 7.0, 9.3, 10.9, 13.3, 14.4, 15.5, 16.85, 17.7, 18.7, 20.4, 22.6, 23.4, 25.2, 27.3, 29.4, 31.2, 33.5, 35.3, 38.9, 40.5, 41.3, 42.0, 43.0, 45.0, 47.0, 48.8, 50.5, 52.4, 54.4, 55.9, 57.1, 58.45, 59.7, 61.7, 63.45, 64.5, 66.7]
BIG = {4.6, 9.3, 22.6, 40.5, 52.4, 54.4, 61.7, 63.45, 64.5, 20.4, 31.2, 55.9, 14.4, 41.3}
for c in CUTS:
    whoosh(c - 0.14, 0.42, 0.55 if c in BIG else 0.28, 300, 3800 if c in BIG else 2600)
whoosh(0.0, 1.5, 0.45, 150, 2200); E(0.05, "rise", -9)                      # the dive from the throat
E(3.9, "splat", -12); E(4.4, "splat", -14)                                     # the floor gets wetter
boom(5.0, 0.55, 52, 1.4); E(5.0, "glitch", -14)                               # THE TIDE
bell(7.1, 260, 0.28); E(7.1, "thud", -10)                                      # MIDNIGHT
E(8.4, "splat", -7); gurgle(8.3, 0.5, 1.2)                                     # knees
E(9.3, "gasp", -6); sizzle(9.4, 1.5, 0.35)                                     # burns
for tt in (11.0, 11.8, 12.6): E(tt, "footsteps", -10)
E(11.4, "rope", -10); E(12.1, "rope", -12)                                     # climbing the ribs
E(13.3, "sparkle", -10)                                                        # morning
E(13.96, "place", -4); E(14.42, "thud", -6)                                    # Houses ... bones
E(15.9, "stomp", -10); E(16.88, "clink", -3); E(17.2, "clink", -8, 0.8); E(17.68, "thud", -5)   # paved / anchors / boots
E(18.74, "pop", -5); E(19.78, "ding", -8); E(19.78, "pop", -8)                # Eli, twelve
E(20.98, "sparkle", -12)                                                       # Leah
riser(22.2, 1.2, 0.3, 200, 2600)                                               # tilt up the throat
E(23.4, "rise", -7); E(24.22, "sparkle", -2); E(24.3, "ding", -4)             # a crack of light
E(25.3, "pop", -10)
boom(27.3, 0.5, 44, 1.6); E(27.3, "zombie", -9, 0.7)                           # NOBODY
E(30.0, "splat", -8); E(30.35, "thud", -6)                                     # Leah slips on the wall
E(31.2, "rise", -9); E(32.12, "rise", -11, 0.9); gurgle(31.4, 0.45, 1.6)       # the tide rises higher
E(33.5, "sparkle", -9)                                                         # dawn
E(34.9, "rope", -4)
for tt in (35.6, 36.4, 37.2): E(tt, "rope", -9)
E(37.95, "sparkle", -9, 0.8)                                                   # the echo
riser(38.2, 0.7, 0.35, 300, 3200); boom(38.9, 0.5, 60, 1.0); E(39.1, "sparkle", -2); E(39.3, "ding", -2)   # THE LIGHT IS REAL
E(40.5, "cheer", -1); E(40.5, "crowd", -4); E(41.3, "cheer", -3); E(41.3, "pop", -6); E(41.6, "pop", -8)
E(42.0, "crickets", -11)
whoosh(43.0, 1.0, 0.45, 400, 2400); E(43.0, "rope", -2, 1.4)                  # sliding down the rope
E(44.2, "thud", -1); E(44.3, "gasp", -6); E(44.45, "stomp", -8)               # hard landing
boom(47.0, 0.9, 40, 2.2); E(47.0, "zombie", -3, 0.55); E(47.0, "glitch", -9)  # It's a throat
boom(47.82, 0.35, 70, 1.0)
E(48.9, "splat", -8); gurgle(48.8, 0.45, 1.6)
boom(50.5, 0.7, 48, 1.4); retch(50.6, 0.6); retch(51.26, 0.7); E(50.7, "zombie", -5, 0.8)    # gagging
boom(52.7, 0.55, 55, 1.2); retch(53.2, 0.45)                                   # 100
riser(53.7, 0.75, 0.4, 150, 1800)
cough(54.4, 1.0); boom(54.4, 0.9, 38, 2.0); E(54.5, "splat", -2); E(54.4, "stomp", -3)        # COUGH
for i, tt in enumerate(np.arange(55.95, 57.9, 0.34)):                          # hammering anchors
    E(tt, "hammer", -4); 
    if i % 2: E(tt + 0.06, "clink", -9)
bell(58.7, 207, 0.3, 3.0); E(58.8, "ding", -8, 0.6)                           # the mayor smiles
E(60.5, "rope", -4); boom(60.74, 0.5, 60, 1.2)                                 # hold tighter
whoosh(59.7, 1.8, 0.35, 150, 1800)
quake = lp(noise(N), 140, 3) * 3 * env_t((0, 0), (61.5, 0), (62.0, 0.6), (63.4, 0.7), (63.5, 1.2), (66.7, 1.5), (69.3, 1.8)) * (0.6 + 0.4 * np.sin(T * 17))
sfx += quake.astype(np.float32) * 0.5
for tt in (62.3, 62.9, 63.25, 63.7, 64.1): E(tt, "stomp", -6)
boom(63.45, 0.9, 42, 1.4); E(63.45, "boom", -2)                                # harder
riser(64.4, 2.2, 0.5, 100, 2200); E(64.54, "zombie", -3, 0.5); boom(64.8, 0.7, 36, 2.0)    # something enormous
cough(65.6, 0.7); retch(66.1, 0.6)                                            # choking
bell(66.74, 196, 0.25, 4.0)                                                   # my town...
boom(68.8, 0.5, 34, 2.5)

# ---------------- balance ----------------
def rms(x): return float(np.sqrt(np.mean(x ** 2)) + 1e-9)
vr_ = rms(voice[voice != 0])
mus *= (vr_ * 0.055) / rms(mus)
wnd *= (vr_ * 0.07) / rms(wnd)
wash *= (vr_ * 0.05) / rms(wash)
hb *= vr_ * 0.5
sfx *= vr_ * 1.05
# duck music / ambience / heartbeat under the voice
vo_env = lp(np.abs(voice), 7, 1); vo_env = np.clip(vo_env / (vo_env.max() + 1e-9) * 5, 0, 1)
duck = 1 - 0.55 * vo_env
sduck = 1 - 0.22 * vo_env     # sound effects dip a little so they never mask words
rest = (mus + wnd + wash + hb) * duck + sfx * sduck
mix = voice + rest
if os.environ.get("MIXDEBUG"):
    W = SR // 2
    for i in range(0, N - W, W * 2):
        vv, rr = rms(voice[i:i + W]), rms(rest[i:i + W])
        if vv > 0.02: print(f"{i / SR:5.1f}s voice {20 * np.log10(vv):6.1f} dB  rest {20 * np.log10(rr):6.1f} dB  diff {20 * np.log10(rr / vv):6.1f}")
mix *= np.clip(T / 0.04, 0, 1) * np.clip((D - T) / 1.2, 0, 1)
mix = np.tanh(mix * 0.9) / np.tanh(0.9)
wavfile.write("/tmp/mix_raw.wav", SR, (mix * 32767 * 0.9).astype(np.int16))
out = os.path.join(ROOT, "public", "audio", "tide_mix.wav")
ff(["-i", "/tmp/mix_raw.wav", "-af", "loudnorm=I=-15:TP=-1.5:LRA=9", "-ar", str(SR), "-ac", "2", out])
print("tide mix ok", out)
