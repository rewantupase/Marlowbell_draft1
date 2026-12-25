"""Ears and mouth: open speech models, running on your own machine.

Whisper large-v3-turbo (MIT) turns speech into text. Kokoro 82M (Apache 2.0) speaks English and Hindi.
"""
import base64
import io
import re
import threading
from pathlib import Path

import av
import numpy as np
import sherpa_onnx as so

RATE = 16000
VOICES = {"en": 3, "hi": 31}  # Kokoro speaker numbers: af_heart, hf_alpha


def audio_in(data: bytes) -> np.ndarray:
    """Any audio file (WhatsApp OGG, browser WebM, WAV) to 16 kHz mono samples."""
    out = []
    with av.open(io.BytesIO(data)) as f:
        change = av.AudioResampler(format="s16", layout="mono", rate=RATE)
        for frame in f.decode(audio=0):
            out += [r.to_ndarray().reshape(-1) for r in change.resample(frame)]
            if sum(map(len, out)) > RATE * 180:
                break
        out += [r.to_ndarray().reshape(-1) for r in change.resample(None)]
    return np.concatenate(out).astype("f4") / 32768 if out else np.zeros(0, "f4")


def audio_out(samples: np.ndarray, rate: int, kind: str) -> bytes:
    pcm = (np.clip(samples, -1, 1) * 32767).astype("<i2")
    buf = io.BytesIO()
    ogg = kind == "ogg"
    with av.open(buf, "w", format="ogg" if ogg else "wav") as f:
        s = f.add_stream("libopus" if ogg else "pcm_s16le", rate=48000 if ogg else rate, layout="mono")
        frame = av.AudioFrame.from_ndarray(pcm.reshape(1, -1), format="s16", layout="mono")
        frame.rate = rate
        change = av.AudioResampler(format=s.format, layout="mono", rate=s.rate, frame_size=s.frame_size or 1024)
        for r in change.resample(frame) + change.resample(None):
            f.mux(s.encode(r))
        f.mux(s.encode(None))
    return buf.getvalue()


ONES = "शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे".split()


def hindi_number(n: int) -> str:
    parts = []
    for size, word in ((10**7, "करोड़"), (10**5, "लाख"), (1000, "हज़ार"), (100, "सौ")):
        if n >= size:
            parts += [hindi_number(n // size), word]
            n %= size
    return " ".join(parts + ([ONES[n]] if n or not parts else []))


SHORT = {"Mon": "Monday", "Tue": "Tuesday", "Wed": "Wednesday", "Thu": "Thursday", "Fri": "Friday", "Sat": "Saturday", "Sun": "Sunday"}
MONTHS = {m[:3]: m for m in "January February March April May June July August September October November December".split()}


def spoken(text: str, lang: str) -> str:
    """Rewrite things that read well but sound wrong."""
    text = re.sub(r"[*_#•]", " ", text)
    text = re.sub(r"\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b(?=,? \d)", lambda m: SHORT[m[1]], text)
    text = re.sub(rf"(?<=\d )({'|'.join(MONTHS)})\b", lambda m: MONTHS[m[1]], text)
    if lang == "en":
        text = re.sub(r"(?:₹|\bRs\.?)\s*(\d[\d,]*(?<!,))", r"\1 rupees", text).replace("Dr.", "Doctor")
        text = re.sub(r"\b(\d{1,2}):00\s*(AM|PM)\b", r"\1 \2", text)
        return re.sub(r"(?<=\d),(?=\d)", "", text)
    text = re.sub(r"(?:₹|\bRs\.?)\s*(\d[\d,]*(?<!,))", r"\1 रुपये", text).replace("Dr.", "डॉक्टर")
    text = re.sub(r"(?<=\d),(?=\d)", "", text)
    text = re.sub(r"\b112\b", "एक एक दो", text)
    text = re.sub(r"(\d{1,2}):30 बजे", lambda m: {1: "डेढ़", 2: "ढाई"}.get(int(m[1]), "साढ़े " + hindi_number(int(m[1]))) + " बजे", text)
    text = re.sub(r"(\d{1,2}):00", r"\1", text)
    return re.sub(r"\d+", lambda m: hindi_number(int(m[0])) if len(m[0]) < 8 else " ".join(ONES[int(c)] for c in m[0]), text)


def language(text: str) -> str:
    return "hi" if re.search(r"[\u0900-\u097F]", text) else "en"


class Speech:
    def __init__(self, models: str, threads: int = 4, provider: str = "cpu"):
        m = Path(models)
        w = m / "sherpa-onnx-whisper-turbo"
        # Hindi letters can be split across Whisper's tokens, and the library drops the broken halves.
        # So each token is relabelled as its hex bytes, and the whole sentence is decoded here instead.
        hexed = w / "tokens-hex.txt"
        if not hexed.exists():
            rows = [r.split() for r in (w / "turbo-tokens.txt").read_text().splitlines() if r.strip()]
            hexed.write_text("".join(f"{base64.b64encode(base64.b64decode(t).hex().encode()).decode() if t != '=' else t} {i}\n" for t, i in rows))
        self._hear = {lang: None for lang in ("", "hi")}
        self._new = lambda lang: so.OfflineRecognizer.from_whisper(encoder=str(w / "turbo-encoder.int8.onnx"), decoder=str(w / "turbo-decoder.int8.onnx"), tokens=str(hexed), language=lang, num_threads=threads, provider=provider)
        self._hear[""] = self._new("")
        k = m / "kokoro-multi-lang-v1_0"
        self._voice = {}
        for lang in VOICES:
            c = so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(kokoro=so.OfflineTtsKokoroModelConfig(model=str(k / "model.onnx"), voices=str(k / "voices.bin"), tokens=str(k / "tokens.txt"), data_dir=str(k / "espeak-ng-data"), lexicon=str(k / "lexicon-us-en.txt") if lang == "en" else "", lang=lang), num_threads=threads, provider=provider), max_num_sentences=1)
            if not c.validate():
                raise SystemExit(f"Voice files are missing in {k}. Run voice/get_models.sh first.")
            self._voice[lang] = so.OfflineTts(c)
        self._vad = str(m / "silero_vad.onnx")
        self._listen, self._speak = threading.Lock(), threading.Lock()

    def _read(self, x, lang):
        if self._hear[lang] is None:
            self._hear[lang] = self._new(lang)
        # The library allows about 6 tokens per second of audio, too few for Hindi, so quiet is added at the end.
        room = min(28 * RATE, int(len(x) * 2.6) + 2 * RATE)
        s = self._hear[lang].create_stream()
        s.accept_waveform(RATE, np.concatenate([x, np.zeros(max(0, room - len(x)), "f4")]))
        self._hear[lang].decode_stream(s)
        raw = s.result.text.replace(" ", "")
        return bytes.fromhex(raw).decode("utf-8", "ignore").strip(), s.result.lang

    def hear(self, x: np.ndarray) -> str:
        if len(x) < RATE * 0.25 or np.sqrt(np.mean(x**2)) < 0.003:
            return ""
        with self._listen:
            out = []
            for a in range(0, len(x), 25 * RATE):
                text, lang = self._read(x[a:a + 25 * RATE], "")
                if lang not in ("en", "hi"):  # short Hindi is often mistaken for Urdu, Marathi or Nepali
                    text, _ = self._read(x[a:a + 25 * RATE], "hi")
                out.append(text)
        text = " ".join(out).strip()
        # what Whisper writes when it hears silence or line noise
        return "" if re.fullmatch(r"(thank(s| you)( for watching)?|you|bye|\.|\W)*", text, re.I) else text

    def say(self, text: str):
        lang = language(text)
        with self._speak:
            a = self._voice[lang].generate(spoken(text, lang), sid=VOICES[lang], speed=1.0)
        return np.asarray(a.samples, "f4"), a.sample_rate

    def vad(self):
        c = so.VadModelConfig()
        c.silero_vad.model = self._vad
        c.silero_vad.threshold = 0.5
        c.silero_vad.min_silence_duration = 0.6
        c.silero_vad.min_speech_duration = 0.2
        c.silero_vad.max_speech_duration = 20
        c.sample_rate = RATE
        return so.VoiceActivityDetector(c, buffer_size_in_seconds=40)
