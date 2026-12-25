"""Voice service: speech for WhatsApp voice notes and the test page, and the phone line.

/phone speaks Exotel's Voicebot protocol: 8 kHz, 16-bit, base64 in JSON over a websocket.
"""
import asyncio
import base64
import hmac
import json
import os
import re
import time

import numpy as np
from aiohttp import ClientSession, ClientTimeout, WSMsgType, web

from speech import RATE, Speech, audio_in, audio_out

KEY = os.environ.get("AGENT_KEY", "")
AGENT = os.environ.get("AGENT_URL", "http://127.0.0.1:8080").rstrip("/")
if len(KEY) < 16:
    raise SystemExit("Set AGENT_KEY, the same one the agent uses.")
speech = None
log = lambda what, **d: print(json.dumps({"what": what, **d}), flush=True)  # never logs what callers said


def allowed(given: str) -> bool:
    return hmac.compare_digest(given.encode(), KEY.encode())


def signed_in(req):
    if not allowed(req.headers.get("Authorization", "").removeprefix("Bearer ")):
        raise web.HTTPUnauthorized()


async def stt(req):
    signed_in(req)
    data = await req.read()
    try:
        x = await asyncio.to_thread(audio_in, data)
    except Exception:
        raise web.HTTPBadRequest(text="That isn't audio I can read.")
    return web.json_response({"text": await asyncio.to_thread(speech.hear, x)})


async def tts(req):
    signed_in(req)
    d = await req.json()
    kind = "ogg" if d.get("format") == "ogg" else "wav"
    x, rate = await asyncio.to_thread(speech.say, str(d.get("text", ""))[:1500])
    return web.Response(body=await asyncio.to_thread(audio_out, x, rate, kind), content_type=f"audio/{kind}")


def resample(x, a, b):
    if a == b:
        return x
    if b < a:  # soften what the phone line can't carry, or it turns into hiss
        n = 63
        t = np.arange(n) - n // 2
        f = np.sinc(t * b / a * 0.92) * np.hamming(n)
        x = np.convolve(x, f / f.sum(), "same")
    return np.interp(np.arange(int(len(x) * b / a)) * a / b, np.arange(len(x)), x).astype("f4")


SORRY = {"en": "Sorry, I'm having trouble. I've asked the team to call you back.", "hi": "माफ़ कीजिए, अभी दिक्कत आ रही है। टीम आपको वापस कॉल करेगी।"}


class Call:
    """One phone call. Listens all the time; if the caller speaks over the agent, the agent stops."""

    def __init__(self, ws, http):
        self.ws, self.http = ws, http
        self.sid = self.caller = ""
        self.rate = 8000
        self.vad = speech.vad()
        self.left = np.zeros(0, "f4")
        self.job = None
        self.until = 0.0  # when the audio already sent will finish playing
        self.heard = asyncio.Queue()
        self.stops = 0

    async def send(self, **d):
        if not self.ws.closed:
            await self.ws.send_str(json.dumps({**d, "stream_sid": self.sid}))

    async def play(self, text):
        stops = self.stops
        for part in [p for p in re.split(r"(?<=[.?!।])\s+", text) if p.strip()]:  # first sentence plays while the next is made
            x, rate = await asyncio.to_thread(speech.say, part)
            if self.stops != stops:
                return
            pcm = (np.clip(resample(x, rate, self.rate), -1, 1) * 32767).astype("<i2").tobytes()
            step = self.rate // 10 * 2  # 100 ms
            pcm += b"\0" * (-len(pcm) % step)
            self.until = max(self.until, time.monotonic()) + len(pcm) / 2 / self.rate
            for i in range(0, len(pcm), step):
                await self.send(event="media", media={"payload": base64.b64encode(pcm[i:i + step]).decode()})
        await self.send(event="mark", mark={"name": "said"})

    async def hush(self):
        self.stops += 1
        self.until = 0
        await self.send(event="clear")

    async def talk(self):
        async with self.http.get(f"{AGENT}/api/greeting") as r:
            g = await r.json()
        await self.play(g[g["lang"]])
        while True:
            parts = [await self.heard.get()]
            text = ""
            try:
                t0 = time.monotonic()
                while parts:
                    text = f"{text} {await asyncio.to_thread(speech.hear, parts.pop(0))}".strip()
                    while not self.heard.empty():  # they carried on talking, so answer it all together
                        parts.append(self.heard.get_nowait())
                if not text:
                    continue
                t1 = time.monotonic()
                async with self.http.post(f"{AGENT}/api/turn", json={"customer": self.caller, "text": text}, headers={"Authorization": f"Bearer {KEY}"}) as r:
                    r.raise_for_status()
                    reply = (await r.json())["reply"]
                log("turn", hear=round(t1 - t0, 2), think=round(time.monotonic() - t1, 2))
            except Exception as e:
                log("turn failed", error=type(e).__name__)
                reply = SORRY["hi" if re.search(r"[\u0900-\u097F]", text) else "en"]
            if reply and self.heard.empty():  # if they have said more since, that comes first
                await self.play(reply)

    async def audio(self, pcm):
        x = np.frombuffer(pcm[:len(pcm) // 2 * 2], "<i2").astype("f4") / 32768
        self.left = np.concatenate([self.left, resample(x, self.rate, RATE)])
        while len(self.left) >= 512:
            self.vad.accept_waveform(self.left[:512])
            self.left = self.left[512:]
        if self.vad.is_speech_detected() and self.until > time.monotonic():
            await self.hush()
        while not self.vad.empty():
            x = np.array(self.vad.front.samples, "f4")
            self.vad.pop()
            self.heard.put_nowait(x)

    async def run(self):
        async for m in self.ws:
            if m.type != WSMsgType.TEXT:
                continue
            d = json.loads(m.data)
            kind = d.get("event")
            if kind == "start":
                s = d.get("start", {})
                self.sid = s.get("stream_sid") or d.get("stream_sid", "")
                self.caller = s.get("from") or f"call-{s.get('call_sid', self.sid)}"
                self.rate = int(s.get("media_format", {}).get("sample_rate") or 8000)
                self.job = asyncio.create_task(self.talk())
                log("call started")
            elif kind == "media" and self.sid:
                await self.audio(base64.b64decode(d["media"]["payload"]))
            elif kind == "stop":
                break
        if self.job:
            self.job.cancel()
        log("call ended")


async def phone(req):
    given = req.query.get("key", "")
    auth = req.headers.get("Authorization", "")
    if auth.startswith("Basic "):
        given = base64.b64decode(auth[6:]).decode(errors="ignore").partition(":")[2]
    if not allowed(given):
        raise web.HTTPUnauthorized()
    ws = web.WebSocketResponse(heartbeat=20, max_msg_size=1 << 20)
    await ws.prepare(req)
    async with ClientSession(timeout=ClientTimeout(total=60)) as http:
        await Call(ws, http).run()
    return ws


async def health(_):
    return web.json_response({"ok": True})


if __name__ == "__main__":
    here = os.path.dirname(os.path.abspath(__file__))
    speech = Speech(os.environ.get("VOICE_MODELS", f"{here}/models"), int(os.environ.get("THREADS", "4")), os.environ.get("PROVIDER", "cpu"))
    app = web.Application(client_max_size=16 << 20)
    app.add_routes([web.get("/health", health), web.post("/stt", stt), web.post("/tts", tts), web.get("/phone", phone)])
    web.run_app(app, host=os.environ.get("HOST", "127.0.0.1"), port=int(os.environ.get("PORT", "8090")), access_log=None)
