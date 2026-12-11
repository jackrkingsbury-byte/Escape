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

Cloud mode (--engine cloud, for a PC too slow for Kokoro, e.g. a 2-core Celeron): the raw am_fenrir voice comes from
a hosted Kokoro-82M (an OpenAI-style /audio/speech endpoint, default DeepInfra), and ONLY youthify runs here. The API
key is read from the environment (VOICE_CLOUD_KEY, else DEEPINFRA_API_KEY) and is never printed or sent anywhere else.

Free-voice mode (--engine piper, for a slow PC with no cloud key): a small Piper TTS model (en_US-libritts_r-medium,
speaker 631: the free CC BY 4.0 voice that measured closest to the narrator) makes the raw voice, about 10x cheaper
than Kokoro, then the same youthify, with the pitch scaled so it lands on the narrator's pitch (--youth-pitch).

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
F0_LEVELS = ('harvest', 'dio', 'dio-fast')   # youthify's pitch tracking, best → cheapest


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

ENGINE = arg('engine', 'local') if arg('engine', 'local') in ('local', 'cloud', 'piper') else 'local'
try:
    import numpy as np
    import pyworld as pw
    if ENGINE in ('local', 'piper'):
        import onnxruntime as rt
    if ENGINE == 'local':
        from kokoro_onnx import Kokoro
    if ENGINE == 'piper':
        try:
            from piper_tts import PiperVoice, SynthesisConfig
            from piper_tts.config import PiperConfig
        except ImportError:                 # piper-tts before 1.9 named its package "piper"
            from piper import PiperVoice, SynthesisConfig
            from piper.config import PiperConfig
except Exception as e:  # missing packages: say so once, clearly, and stop (server.js falls back to Windows voices)
    emit({'type': 'fatal', 'error': f'missing Python package ({type(e).__name__}: {e}). Run: npm run setup-voice'})
    sys.exit(2)


# ───────────────────────────────────────────── youthify (copied from ../audio/youth.py, WORLD vocoder)
def youthify(y, sr, f0_scale=1.5, formant=1.1, expr=1.15, period=5.0, f0='harvest'):
    """Turn an adult TTS voice into a younger, brighter, more expressive one (WORLD vocoder).

    f0_scale: pitch multiplier · formant: vocal-tract shortening (>1 = smaller/younger) ·
    expr: exaggerate the pitch contour around its median (1 = unchanged).
    f0: 'harvest' (the videos' exact recipe) or 'dio' (about 3x cheaper F0 tracking, for a very slow PC) or
    'dio-fast' (dio with 10 ms frames: cheaper again, for the slowest PCs).
    """
    x = y.astype(np.float64)
    if f0 == 'dio-fast':
        f0, period = 'dio', 10.0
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


# ───────────────────────────────────────────── the cloud half (cloud mode only)
class CloudKokoro:
    """the raw am_fenrir voice from a hosted Kokoro-82M (OpenAI-style /audio/speech). Returns float32 mono at SR."""

    def __init__(self, url, model, key, timeout=15.0):
        if not key:
            raise RuntimeError('no cloud voice key: put DEEPINFRA_API_KEY=... in live/.env')
        self.url, self.model, self.key, self.timeout = url, model, key, timeout

    def create(self, text, speed):
        import io
        import urllib.request
        import urllib.error
        body = json.dumps({'model': self.model, 'input': text, 'voice': VOICE, 'speed': round(float(speed), 3),
                           'response_format': 'wav'}).encode('utf-8')
        last = None
        for attempt in range(2):                      # one quick retry: a dropped connection mid-stream is common
            req = urllib.request.Request(self.url, data=body, method='POST', headers={
                'Authorization': 'Bearer ' + self.key, 'Content-Type': 'application/json', 'Accept': 'audio/wav'})
            try:
                with urllib.request.urlopen(req, timeout=self.timeout) as r:
                    data = r.read()
                return decode_wav(data)
            except urllib.error.HTTPError as e:
                # never echo the request (it holds the key); the provider's short error text is enough
                try:
                    msg = e.read(300).decode('utf-8', 'replace')
                except Exception:
                    msg = ''
                last = RuntimeError(f'cloud voice HTTP {e.code}: {re.sub(r"[^ -~]", " ", msg)[:160]}')
                if e.code in (400, 401, 402, 403, 404, 422):
                    break                             # a wrong key / voice / model: retrying will not help
            except Exception as e:
                last = RuntimeError(f'cloud voice: {type(e).__name__}: {str(e)[:120]}')
        raise last


def decode_wav(data):
    """WAV bytes (16-bit / 32-bit float, any rate, mono or stereo) → float32 mono at SR"""
    import io
    if data[:4] != b'RIFF':
        raise RuntimeError('cloud voice did not send a WAV')
    with wave.open(io.BytesIO(data), 'rb') as w:
        ch, sw, rate, n = w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getnframes()
        frames = w.readframes(n)
    if sw == 2:
        y = np.frombuffer(frames, dtype='<i2').astype(np.float32) / 32768.0
    elif sw == 4:
        y = np.frombuffer(frames, dtype='<i4').astype(np.float32) / 2147483648.0
    else:
        raise RuntimeError(f'cloud voice WAV has {sw * 8}-bit samples')
    if ch > 1:
        y = y.reshape(-1, ch).mean(axis=1)
    if rate != SR and len(y):
        x_new = np.linspace(0, len(y) - 1, int(round(len(y) * SR / rate)))
        y = np.interp(x_new, np.arange(len(y)), y).astype(np.float32)
    return y


def to_sr(y, rate):
    """float32 mono at `rate` → at SR (linear interpolation: plenty for speech, and cheap)"""
    if rate == SR or not len(y):
        return np.asarray(y, dtype=np.float32)
    x_new = np.linspace(0, len(y) - 1, int(round(len(y) * SR / rate)))
    return np.interp(x_new, np.arange(len(y)), y).astype(np.float32)


# ───────────────────────────────────────────── the free-voice half (piper mode only)
class PiperRaw:
    """the raw voice from a Piper model (one speaker of a multi-speaker model). Returns (float32 mono, its rate)."""

    def __init__(self, model, speaker, threads):
        so = rt.SessionOptions()
        so.intra_op_num_threads = threads
        so.inter_op_num_threads = 1
        so.graph_optimization_level = rt.GraphOptimizationLevel.ORT_ENABLE_ALL
        with open(model + '.json', 'r', encoding='utf-8') as f:
            conf = PiperConfig.from_dict(json.load(f))
        # our own session (PiperVoice.load would use every core: the stream encoder needs them)
        self.v = PiperVoice(config=conf, session=rt.InferenceSession(model, sess_options=so, providers=['CPUExecutionProvider']))
        self.rate = int(conf.sample_rate)
        n = int(conf.num_speakers or 1)
        if n > 1:
            spk = int(speaker)
            if not 0 <= spk < n:
                raise ValueError(f'speaker {spk} is not in this voice (it has 0..{n - 1})')
            self.speaker = spk
        else:
            self.speaker = None

    def create(self, text, speed):
        syn = SynthesisConfig(speaker_id=self.speaker, length_scale=round(1.0 / float(speed), 4))
        parts = [np.asarray(c.audio_float_array, dtype=np.float32) for c in self.v.synthesize(text, syn_config=syn)]
        return (np.concatenate(parts) if parts else np.zeros(0, dtype=np.float32)), self.rate


# ───────────────────────────────────────────── the voice
class Voice:
    def __init__(self, model, voices, threads=0, f0='harvest', cloud=None, piper=None, youth=YOUTH):
        self.cache = OrderedDict()
        self.f0 = f0 if f0 in F0_LEVELS else 'harvest'
        self.cloud = cloud
        self.piper = None
        self.youth = tuple(youth)
        if cloud is not None:
            self.k = None; self.load_ms = 0; self.threads = 1
            return
        cpus = os.cpu_count() or 2
        n = int(threads) if threads and int(threads) > 0 else max(1, min(2, cpus // 2))
        if piper is not None:                  # piper = (model path, speaker)
            t = time.time()
            self.piper = PiperRaw(piper[0], piper[1], n)
            self.k = None; self.load_ms = int((time.time() - t) * 1000); self.threads = n
            return
        so = rt.SessionOptions()
        so.intra_op_num_threads = n
        so.inter_op_num_threads = 1
        so.graph_optimization_level = rt.GraphOptimizationLevel.ORT_ENABLE_ALL
        t = time.time()
        sess = rt.InferenceSession(model, sess_options=so, providers=['CPUExecutionProvider'])
        self.k = Kokoro.from_session(sess, voices)
        self.style = self.k.get_voice_style(VOICE)
        self.load_ms = int((time.time() - t) * 1000)
        self.threads = n

    def sentence(self, text, speed):
        key = (text, round(speed, 3), self.f0)
        hit = self.cache.get(key)
        if hit is not None:
            self.cache.move_to_end(key)
            return hit, True
        y = self.young(*self.raw(text, speed))
        self.cache[key] = y
        while len(self.cache) > SENT_CACHE:
            self.cache.popitem(last=False)
        return y, False

    def raw(self, text, speed):
        """the adult voice for one sentence: (float32 mono, its rate)"""
        if self.cloud is not None:
            return self.cloud.create(text, speed), SR
        if self.piper is not None:
            return self.piper.create(text, speed)
        raw, sr = self.k.create(text, voice=self.style, speed=speed, lang=LANG)
        return np.asarray(raw, dtype=np.float32), sr

    def young(self, raw, rate):
        """youthify at the voice's own rate (cheapest), trim, then to SR"""
        if len(raw) <= rate * 0.05:
            return to_sr(raw, rate)
        return to_sr(trim(youthify(raw, rate, *self.youth, f0=self.f0), rate), rate)

    def prefetch(self, sents, speed):
        """cloud mode: ask for every new sentence of a line at once (network waits overlap), youthify one by one"""
        todo = [t for t in dict.fromkeys(sents) if (t, round(speed, 3), self.f0) not in self.cache]
        if self.cloud is None or len(todo) < 2:
            return {}
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(max_workers=min(4, len(todo))) as ex:
            futs = {t: ex.submit(self.cloud.create, t, speed) for t in todo}
        return {t: f for t, f in futs.items()}

    def render(self, text, speed_factor=1.0):
        f = max(0.95, min(1.05, float(speed_factor or 1.0)))
        speed = BASE_SPEED * f
        s = clean_text(text)
        chunks = []
        n = reused = 0
        if has_words(s):
            sents = [t for t in sentences(s) if has_words(t)]
            got = self.prefetch(sents, speed)
            for sent in sents:
                if sent in got:   # fetched in parallel: youthify it now (an error surfaces here, like a local one)
                    raw = got.pop(sent).result()
                    key = (sent, round(speed, 3), self.f0)
                    y = self.young(raw, SR)
                    self.cache[key] = y; hit = False
                    while len(self.cache) > SENT_CACHE:
                        self.cache.popitem(last=False)
                else:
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
    cloud = piper = None
    youth = YOUTH
    voice_name = VOICE
    if ENGINE == 'piper':
        model = arg('piper-model')
        if not model or not os.path.isfile(model) or not os.path.isfile(model + '.json'):
            emit({'type': 'fatal', 'error': 'the free voice model is not installed. Run: npm run setup-voice'})
            return 2
        spk = int(arg('piper-speaker', '631') or 0)
        pitch = max(1.0, min(2.5, float(arg('youth-pitch', '1.95') or 1.95)))
        piper = (model, spk)
        youth = (round(pitch, 3), YOUTH[1], YOUTH[2])
        voice_name = f"{os.path.basename(model).replace('.onnx', '')}#{spk}"
    elif ENGINE == 'cloud':
        key = os.environ.get('VOICE_CLOUD_KEY') or os.environ.get('DEEPINFRA_API_KEY') or ''
        try:
            cloud = CloudKokoro(arg('cloud-url', 'https://api.deepinfra.com/v1/openai/audio/speech'),
                                arg('cloud-model', 'hexgrad/Kokoro-82M'), key)
        except Exception as e:
            emit({'type': 'fatal', 'error': str(e)})
            return 2
        model = 'cloud:' + cloud.model
    elif not model or not os.path.isfile(model) or not voices or not os.path.isfile(voices):
        emit({'type': 'fatal', 'error': 'voice model files not found. Run: npm run setup-voice'})
        return 2
    try:
        want_f0 = arg('f0', 'harvest')
        v = Voice(model, voices, threads=int(arg('threads', '0') or 0),
                  f0='harvest' if want_f0 == 'auto' else want_f0, cloud=cloud, piper=piper, youth=youth)

        def warm_up():
            t = time.time()
            w, _, _ = v.render('In this town, we warm up first. Welcome!')
            ms = int((time.time() - t) * 1000)
            v.cache.clear()
            return ms, (ms / 1000) / max(0.1, len(w) / SR)

        if piper is not None:
            v.render('Hi.'); v.cache.clear()  # the first run of a model is slow (memory set-up): not a fair measure
        warm_ms, rtf = warm_up()
        if want_f0 == 'auto' and v.f0 == 'harvest' and rtf > 0.8:
            v.f0 = 'dio'                      # a slow PC: the ~3x cheaper pitch tracker keeps the voice live
            warm_ms, rtf = warm_up()
        if want_f0 == 'auto' and v.f0 == 'dio' and rtf > 0.9:
            # the slowest PCs: coarser frames too (~13 % less work). From 0.9x, not 1x: on a 2-core laptop TikTok LIVE
            # Studio's video encoder shares the CPU on the night, so the voice needs headroom (Celeron N4020: 1.06x → ~0.9x)
            v.f0 = 'dio-fast'
            warm_ms, rtf = warm_up()
        # the fixed half of every Rosa cut-in "<name>! Skipped the line!" is made now, so on the night only the name
        # half is new (the sentence cache) and the cut-in comes out fast
        v.render('Skipped the line!')
    except Exception as e:
        emit({'type': 'fatal', 'error': f'{type(e).__name__}: {e}'})
        return 3
    emit({'type': 'ready', 'model': model if cloud else os.path.basename(model), 'engine': ENGINE, 'voice': voice_name, 'speed': BASE_SPEED, 'youth': list(v.youth),
          'f0': v.f0, 'threads': v.threads, 'sr': SR, 'loadMs': v.load_ms, 'warmMs': warm_ms, 'rtf': round(rtf, 3),
          'python': sys.version.split()[0]})
    for line in sys.stdin:
        line = line.lstrip('\ufeff').strip()   # Windows PowerShell 5.1 puts a byte-order mark before piped text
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
        if req.get('cmd') == 'warm':
            # made into the sentence cache only (no file): fixed bits said often, e.g. the endings of Gus's answers
            try:
                t = time.time()
                v.render(req.get('text', ''), req.get('speed', 1.0))
                emit({'id': rid, 'ok': True, 'warm': True, 'ms': int((time.time() - t) * 1000)})
            except Exception as e:
                emit({'id': rid, 'ok': False, 'error': f'{type(e).__name__}: {str(e)[:200]}'})
            continue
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
