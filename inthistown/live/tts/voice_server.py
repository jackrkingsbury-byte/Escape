"""The overlay's ONE neural voice: the young, bright "In this town" narrator from our videos.

  Kokoro TTS (kokoro-onnx, offline) voice 'am_fenrir', speed 1.05, en-us  →  youthify(raw, 24000, 1.45, 1.12, 1.1)
  (WORLD vocoder: pitch x1.45, vocal tract x1.12, contour x1.1) — the same recipe as ../audio/build_audio.py VOICES['narr'].

A persistent worker: server.js spawns it once, it loads the model once, warms up, then renders one request at a time.

  stdin  (one JSON object per line):  {"id": 1, "text": "Ava says hi!", "speed": 1.0, "out": "C:/.../cache/<key>.wav"}
                                      {"id": 2, "cmd": "ping"}
  stdout (one JSON object per line):  {"type": "ready", "model": "...", "rtf": 0.4, "loadMs": 900, "warmMs": 1200, ...}
                                      {"id": 1, "ok": true, "out": "...", "dur": 1.84, "ms": 950, "sentences": 1, "reused": 0}
                                      {"id": 1, "ok": false, "error": "..."}
                                      {"type": "fatal", "error": "..."}    (then it exits; server.js falls back)

"speed" is a small factor on the voice's own speed (clamped to 0.95..1.05: the streamer wants "the exact same voice,
all around"). Text is rendered sentence by sentence (a sentence cache makes repeated bits like "Straight to the
front!" free). Emoji / symbols are dropped, masked words arrive as "beep", unicode is handled; nothing here ever
prints the text it speaks.
"""
import json
import os
import re
import sys
import time
import unicodedata
import wave
from collections import OrderedDict

# stdin/stdout are UTF-8 JSON lines on every OS (Windows' console code page would garble the text)
try:
    sys.stdin.reconfigure(encoding='utf-8', errors='replace')
    sys.stdout.reconfigure(encoding='utf-8', errors='replace', line_buffering=True)
except Exception:  # pragma: no cover - very old Python
    pass

SR = 24000                     # Kokoro's output rate (the overlay plays any rate)
VOICE = 'am_fenrir'
BASE_SPEED = 1.05
LANG = 'en-us'
YOUTH = (1.45, 1.12, 1.1)       # f0_scale, formant, expr (build_audio.py VOICES['narr'])
MAX_CHARS = 400
SENT_PAUSE = 0.2               # seconds between sentences
SENT_CACHE = 240               # youthified sentences kept in memory


def emit(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=True) + '\n')
    sys.stdout.flush()


def arg(name, default=None):
    flag = '--' + name
    if flag in sys.argv:
        i = sys.argv.index(flag)
        if i + 1 < len(sys.argv):
            return sys.argv[i + 1]
    return default


import warnings
# pyworld 0.3.5 imports pkg_resources (setuptools < 81, installed by setup-voice): its deprecation note is just noise
warnings.filterwarnings('ignore', message='pkg_resources is deprecated')

try:
    import numpy as np
    import pyworld as pw
    import onnxruntime as rt
    from kokoro_onnx import Kokoro
except Exception as e:  # missing packages: say so once, clearly, and stop (server.js falls back to Windows voices)
    emit({'type': 'fatal', 'error': f'missing Python package ({type(e).__name__}: {e}). Run: npm run setup-voice'})
    sys.exit(2)


# ───────────────────────────────────────────── youthify (copied from ../audio/youth.py, WORLD vocoder)
def youthify(y, sr, f0_scale=1.5, formant=1.1, expr=1.15, period=5.0, f0='harvest'):
    """Turn an adult TTS voice into a younger, brighter, more expressive one (WORLD vocoder).

    f0_scale: pitch multiplier · formant: vocal-tract shortening (>1 = smaller/younger) ·
    expr: exaggerate the pitch contour around its median (1 = unchanged).
    f0: 'harvest' (the videos' exact recipe) or 'dio' (about 3x cheaper F0 tracking, for a very slow PC).
    """
    x = y.astype(np.float64)
    if f0 == 'dio':
        f, t = pw.dio(x, sr, f0_floor=60, f0_ceil=520, frame_period=period)
    else:
        f, t = pw.harvest(x, sr, f0_floor=60, f0_ceil=520, frame_period=period)
    f = pw.stonemask(x, f, t, sr)
    sp = pw.cheaptrick(x, f, t, sr)
    ap = pw.d4c(x, f, t, sr)
    v = f > 0
    f0n = f.copy()
    if v.any():
        lf = np.log(f[v]); m = np.median(lf)
        f0n[v] = np.exp(m + (lf - m) * expr) * f0_scale
    nb = sp.shape[1]
    bins = np.arange(nb, dtype=np.float64)
    src = np.clip(bins / formant, 0, nb - 1)
    # the same linear interpolation as np.interp per frame (youth.py), done for all frames at once
    i0 = np.floor(src).astype(np.int64); i1 = np.minimum(i0 + 1, nb - 1); fr = src - i0
    sp2 = np.ascontiguousarray(sp[:, i0] * (1 - fr) + sp[:, i1] * fr)
    ap2 = np.ascontiguousarray(ap[:, i0] * (1 - fr) + ap[:, i1] * fr)
    out = pw.synthesize(f0n, sp2, ap2, sr, period)
    out = out[: len(y)] if len(out) >= len(y) else np.pad(out, (0, len(y) - len(out)))
    pk = np.abs(out).max() + 1e-9
    return (out / pk * min(0.95, np.abs(y).max() / (np.abs(y).max() + 1e-9))).astype(np.float32)


def trim(a, sr=SR, thr=0.012, pad_s=0.015):
    """cut leading / trailing silence (build_audio.py trim, at the voice's own rate) with 6 ms fades"""
    win = max(1, int(0.01 * sr))
    if len(a) < win * 2:
        return a
    e = np.sqrt(np.convolve(a ** 2, np.ones(win) / win, mode='same'))
    idx = np.where(e > thr)[0]
    if len(idx) == 0:
        return a
    i0 = max(0, idx[0] - int(pad_s * sr)); i1 = min(len(a), idx[-1] + int(pad_s * sr))
    out = a[i0:i1].copy()
    f = min(int(0.006 * sr), len(out) // 4)
    if f > 0:
        out[:f] *= np.linspace(0, 1, f); out[-f:] *= np.linspace(1, 0, f)
    return out


# ───────────────────────────────────────────── text → sentences
_KEEP_CATS = ('L', 'N', 'P', 'Zs')


def clean_text(text):
    """safe text for the phonemizer: NFC, no control chars / emoji / symbols, a few symbols spelled out, <= MAX_CHARS"""
    s = unicodedata.normalize('NFKC', str(text or ''))
    s = s.replace('…', '...').replace('&', ' and ').replace('%', ' percent').replace('+', ' plus ').replace('@', ' ')
    s = s.replace('#', ' ').replace('_', ' ').replace('*', ' ').replace('~', ' ')
    out = []
    for ch in s:
        cat = unicodedata.category(ch)
        out.append(ch if cat[0] in ('L', 'N', 'P') or cat == 'Zs' or ch in "'" else ' ')
    s = re.sub(r'\s+', ' ', ''.join(out)).strip()
    s = re.sub(r'([!?.,])\1{2,}', r'\1\1', s)                  # "!!!!!" → "!!"
    if len(s) > MAX_CHARS:
        s = s[:MAX_CHARS]
        sp = s.rfind(' ')
        if sp > MAX_CHARS * 0.6:
            s = s[:sp]
    return s


def sentences(s):
    """split into sentences ("In this town, we share. Welcome!" → 2); tiny fragments stay with the previous one"""
    parts = [p.strip() for p in re.findall(r'[^.!?]+(?:[.!?]+|$)', s) if p.strip()]
    out = []
    for p in parts:
        if out and (len(re.sub(r'[^\w]', '', p)) < 2 or len(p) < 4):
            out[-1] = out[-1] + ' ' + p
        else:
            out.append(p)
    return out or ([s] if s else [])


def has_words(s):
    return any(unicodedata.category(c)[0] in ('L', 'N') for c in s)


# ───────────────────────────────────────────── the voice
class Voice:
    def __init__(self, model, voices, threads=0, f0='harvest'):
        so = rt.SessionOptions()
        cpus = os.cpu_count() or 2
        n = int(threads) if threads and int(threads) > 0 else max(1, min(2, cpus // 2))
        so.intra_op_num_threads = n
        so.inter_op_num_threads = 1
        so.graph_optimization_level = rt.GraphOptimizationLevel.ORT_ENABLE_ALL
        t = time.time()
        sess = rt.InferenceSession(model, sess_options=so, providers=['CPUExecutionProvider'])
        self.k = Kokoro.from_session(sess, voices)
        self.style = self.k.get_voice_style(VOICE)
        self.load_ms = int((time.time() - t) * 1000)
        self.threads = n
        self.f0 = f0 if f0 in ('harvest', 'dio') else 'harvest'
        self.cache = OrderedDict()

    def sentence(self, text, speed):
        key = (text, round(speed, 3), self.f0)
        hit = self.cache.get(key)
        if hit is not None:
            self.cache.move_to_end(key)
            return hit, True
        raw, sr = self.k.create(text, voice=self.style, speed=speed, lang=LANG)
        raw = np.asarray(raw, dtype=np.float32)
        if sr != SR:  # pragma: no cover - kokoro is 24 kHz
            raise RuntimeError(f'unexpected sample rate {sr}')
        y = trim(youthify(raw, SR, *YOUTH, f0=self.f0)) if len(raw) > SR * 0.05 else raw
        self.cache[key] = y
        while len(self.cache) > SENT_CACHE:
            self.cache.popitem(last=False)
        return y, False

    def render(self, text, speed_factor=1.0):
        f = max(0.95, min(1.05, float(speed_factor or 1.0)))
        speed = BASE_SPEED * f
        s = clean_text(text)
        chunks = []
        n = reused = 0
        if has_words(s):
            for sent in sentences(s):
                if not has_words(sent):
                    continue
                y, hit = self.sentence(sent, speed)
                n += 1; reused += 1 if hit else 0
                if chunks:
                    chunks.append(np.zeros(int(SENT_PAUSE * SR), dtype=np.float32))
                chunks.append(y)
        if not chunks:   # nothing speakable (only emoji / symbols): a short silence, so the line still "plays"
            chunks = [np.zeros(int(0.3 * SR), dtype=np.float32)]
        lead = np.zeros(int(0.02 * SR), dtype=np.float32)
        y = np.concatenate([lead] + chunks + [np.zeros(int(0.04 * SR), dtype=np.float32)])
        pk = float(np.abs(y).max())
        if pk > 1e-6:
            y = y * (0.89 / pk)
        return y, n, reused


def write_wav(path, y):
    pcm = (np.clip(y, -1, 1) * 32767).astype('<i2').tobytes()
    tmp = path + '.part'
    with wave.open(tmp, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm)
    os.replace(tmp, path)          # atomic: the server never serves a half-written file


def main():
    model = arg('model'); voices = arg('voices')
    if not model or not os.path.isfile(model) or not voices or not os.path.isfile(voices):
        emit({'type': 'fatal', 'error': 'voice model files not found. Run: npm run setup-voice'})
        return 2
    try:
        v = Voice(model, voices, threads=int(arg('threads', '0') or 0), f0=arg('f0', 'harvest'))
        t = time.time()
        warm, _, _ = v.render('In this town, we warm up first. Welcome!')
        warm_ms = int((time.time() - t) * 1000)
        rtf = (warm_ms / 1000) / max(0.1, len(warm) / SR)
        v.cache.clear()
        # the fixed half of every "<name> has a priority pass! Straight to the front!" is made now, so on the night
        # only the name half is new (the sentence cache)
        v.render('Straight to the front!')
    except Exception as e:
        emit({'type': 'fatal', 'error': f'{type(e).__name__}: {e}'})
        return 3
    emit({'type': 'ready', 'model': os.path.basename(model), 'voice': VOICE, 'speed': BASE_SPEED, 'youth': list(YOUTH),
          'f0': v.f0, 'threads': v.threads, 'sr': SR, 'loadMs': v.load_ms, 'warmMs': warm_ms, 'rtf': round(rtf, 3),
          'python': sys.version.split()[0]})
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except Exception:
            emit({'ok': False, 'error': 'bad json'})
            continue
        rid = req.get('id')
        if req.get('cmd') == 'ping':
            emit({'id': rid, 'ok': True, 'pong': True})
            continue
        if req.get('cmd') == 'quit':
            break
        try:
            out = str(req.get('out') or '')
            if not out:
                raise ValueError('missing out path')
            t = time.time()
            y, n, reused = v.render(req.get('text', ''), req.get('speed', 1.0))
            write_wav(out, y)
            emit({'id': rid, 'ok': True, 'out': out, 'dur': round(len(y) / SR, 3), 'ms': int((time.time() - t) * 1000),
                  'sentences': n, 'reused': reused})
        except Exception as e:
            emit({'id': rid, 'ok': False, 'error': f'{type(e).__name__}: {str(e)[:200]}'})
    return 0


if __name__ == '__main__':
    sys.exit(main())
