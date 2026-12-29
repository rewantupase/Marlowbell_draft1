// Starts the agent: WhatsApp webhook, staff desk, and the address the voice service calls. No packages to install.
import { createServer } from "node:http";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import "../demo/packs.js";
import { createAgent, openModel, phone } from "./agent.js";
import { openStore } from "./store.js";
import { openWhatsApp, messagesIn, signed, same } from "./whatsapp.js";

const env = process.env, here = import.meta.dirname;
env.TZ = env.TIMEZONE || "Asia/Kolkata";
const PORT = +(env.PORT || 8080), HOST = env.HOST || "127.0.0.1";
const log = (what, d = {}) => console.log(JSON.stringify({ at: new Date().toISOString(), what, ...d })); // never logs what customers wrote
const stop = (why) => { console.error(why); process.exit(1); };

// The look the staff desk shares with the demo, and nothing else from that folder
const LOOK = { "/style.css": "text/css; charset=utf-8", "/night.css": "text/css; charset=utf-8", "/calendar.js": "text/javascript; charset=utf-8", "/glass.js": "text/javascript; charset=utf-8", "/backdrop.webp": "image/webp" };
for (const f of ["gloock-latin-400", "hanken-grotesk-latin-wght", "hanken-grotesk-latin-ext-wght"]) LOOK[`/fonts/${f}-normal.woff2`] = "font/woff2";
const pack = env.BUSINESS_FILE ? JSON.parse(readFileSync(resolve(env.BUSINESS_FILE), "utf8")) : { ...globalThis.PACKS.clinic, lang: "en" };
for (const k of ["name", "city", "kind", "offers", "faqs", "open", "close", "satClose", "person", "people", "staff", "unit", "unitHi"]) if (pack[k] === undefined) stop(`The business file is missing "${k}".`);
for (const k of ["offers", "faqs"]) if (Array.isArray(pack[k])) pack[k] = pack[k].join("\n");
if (!env.STAFF_PASSWORD || env.STAFF_PASSWORD.length < 10) stop("Set STAFF_PASSWORD to at least 10 characters. It protects customer conversations.");
if (env.AGENT_KEY && env.AGENT_KEY.length < 16) stop("AGENT_KEY must be at least 16 characters.");
const wa = env.WA_TOKEN && env.WA_NUMBER_ID ? openWhatsApp({ token: env.WA_TOKEN, numberId: env.WA_NUMBER_ID, ...(env.WA_BASE && { base: env.WA_BASE }), ...(env.WA_VERSION && { version: env.WA_VERSION }) }) : null;
if (wa && !(env.WA_APP_SECRET && env.WA_VERIFY_TOKEN)) stop("WhatsApp needs WA_APP_SECRET and WA_VERIFY_TOKEN too.");

const file = resolve(env.DATA_FILE || `${here}/data/desk.db`); mkdirSync(dirname(file), { recursive: true });
const store = openStore(file);
const model = env.MODEL_URL ? openModel({ url: env.MODEL_URL, name: env.MODEL_NAME, key: env.MODEL_KEY, timeout: +(env.MODEL_TIMEOUT || 60) * 1000 }) : null;
const agent = createAgent({ pack, store, model, log });
const VOICE = env.VOICE_URL?.replace(/\/$/, "");

const hear = async (audio) => { const r = await fetch(`${VOICE}/stt`, { method: "POST", body: audio, headers: { authorization: `Bearer ${env.AGENT_KEY}` }, signal: AbortSignal.timeout(90000) }); if (!r.ok) throw new Error(`Voice service ${r.status}`); return (await r.json()).text; };
const speak = async (text, format) => { const r = await fetch(`${VOICE}/tts`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${env.AGENT_KEY}` }, body: JSON.stringify({ text, format }), signal: AbortSignal.timeout(90000) }); if (!r.ok) throw new Error(`Voice service ${r.status}`); return Buffer.from(await r.arrayBuffer()); };

async function fromWhatsApp(m) {
  try {
    wa.seen(m.id).catch(() => {});
    let text = m.text; const spoken = m.type === "audio" && m.audio;
    if (spoken && VOICE) text = await hear(await wa.audio(m.audio));
    if (!text) {
      store.customer(m.from, "whatsapp"); store.setCustomer(m.from, { last_in: Date.now(), channel: "whatsapp" }); store.say(m.from, "user", `[${m.type}]`, "whatsapp", Date.now());
      if (["reaction", "system"].includes(m.type) || store.customer(m.from).paused) return store.finish(m.id);
      agent.deskFor(m.from).tools.tell_team({ kind: "question", summary: `Sent a ${m.type} on WhatsApp. Please look at it.` }); store.save();
      const r = "I can only read text here, so I've asked our team to look at this. You can also type your question."; store.say(m.from, "agent", r, "whatsapp", Date.now()); await wa.text(m.from, r); return store.finish(m.id);
    }
    const { reply, choices } = await agent.turn({ customer: m.from, channel: "whatsapp", text });
    if (reply) {
      if (spoken && env.VOICE_REPLIES === "1") await wa.voice(m.from, await speak(reply, "ogg")).catch(() => wa.text(m.from, reply));
      else await wa.choices(m.from, reply, choices);
    }
  } catch (e) {
    log("whatsapp", { error: e.message });
    try { agent.deskFor(m.from).tools.tell_team({ kind: "call", summary: "A WhatsApp message couldn't be answered. Please reply to them." }); store.save(); } catch { /* already logged */ }
  }
  store.finish(m.id);
}

const body = (req, max = 1e6) => new Promise((ok, no) => { const parts = []; let n = 0; req.on("data", (c) => { n += c.length; if (n > max) { no(Object.assign(new Error("Too large"), { status: 413 })); req.destroy(); } else parts.push(c); }); req.on("end", () => ok(Buffer.concat(parts))); req.on("error", no); });
const json = async (req) => { try { return JSON.parse((await body(req)).toString() || "{}"); } catch (e) { throw e.status ? e : Object.assign(new Error("That isn't valid JSON."), { status: 400 }); } };
const bad = (message, status = 400) => Object.assign(new Error(message), { status });

const actions = {
  test: ({ text }) => agent.turn({ customer: "test", channel: "test", text }),
  async reply({ customer, text }) {
    if (!wa) throw bad("WhatsApp isn't connected yet."); if (!String(text || "").trim()) throw bad("Write a message first.");
    await wa.text(customer, text).catch((e) => { throw bad(e.message, 502); });
    store.say(customer, "staff", text, "whatsapp", Date.now()); store.setCustomer(customer, { paused: 1 }); return { ok: true };
  },
  pause({ customer, on }) { store.setCustomer(customer, { paused: on ? 1 : 0 }); return { ok: true }; },
  done({ id }) { const t = store.state.tasks.find((x) => x.id === +id); if (t) t.done = true; store.save(); return { ok: true }; },
  block({ date, from, to, who }) {
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || !/^\d\d:\d\d$/.test(from) || !/^\d\d:\d\d$/.test(to) || from >= to) throw bad("Give a date, a start and a later end.");
    store.state.blocks.push({ id: (store.state.seq = (store.state.seq || 0) + 1), date, from, to, who: who || "" }); store.save(); return { ok: true };
  },
  unblock({ id }) { store.state.blocks = store.state.blocks.filter((b) => b.id !== +id); store.save(); return { ok: true }; },
  book(d) { const id = phone(d.phone); if (id.length < 10) throw bad("Add the phone number."); const r = agent.deskFor(id).tools.book(d); if (r.error) throw bad(r.error); store.save(); return r; },
  cancel({ id }) { const b = store.state.bookings.find((x) => x.id === +id); if (b) { agent.deskFor(b.customer).tools.cancel_booking({ id }); store.save(); } return { ok: true }; },
  forget({ customer }) { store.forget(customer); return { ok: true }; },
};

createServer(async (req, res) => {
  const url = new URL(req.url, "http://x"), path = url.pathname;
  const send = (code, data, type = "application/json; charset=utf-8", more = {}) => { res.writeHead(code, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "no-referrer", ...more }); res.end(typeof data === "string" || Buffer.isBuffer(data) ? data : JSON.stringify(data)); };
  try {
    if (path === "/health") return send(200, { ok: true, business: pack.name, model: !!model, whatsapp: !!wa, voice: !!VOICE });

    if (path === "/whatsapp") {
      if (!wa) return send(404, {});
      if (req.method === "GET") return url.searchParams.get("hub.mode") === "subscribe" && same(url.searchParams.get("hub.verify_token"), env.WA_VERIFY_TOKEN) ? send(200, url.searchParams.get("hub.challenge") || "", "text/plain") : send(403, {});
      const raw = await body(req, 4e6); if (!signed(raw, req.headers["x-hub-signature-256"], env.WA_APP_SECRET)) return send(401, {});
      const fresh = messagesIn(JSON.parse(raw), env.WA_NUMBER_ID).filter((m) => store.receive(m.id, m, Date.now()));
      send(200, {}); // answer Meta at once, then do the work
      return void fresh.forEach(fromWhatsApp);
    }

    if (path === "/api/turn" && req.method === "POST") { // used by the voice service
      if (!env.AGENT_KEY || !same(req.headers.authorization, `Bearer ${env.AGENT_KEY}`)) return send(401, {});
      const d = await json(req), customer = phone(d.customer) || String(d.customer || "").slice(0, 60);
      if (!customer) throw bad("Say which customer."); return send(200, await agent.turn({ customer, channel: "call", text: d.text }));
    }
    if (path === "/api/greeting") return send(200, { en: `Hello, ${pack.name}. This is the automated ${pack.staff}. How can I help?`, hi: `नमस्ते, ${pack.name}. मैं यहाँ की ऑटोमेटेड असिस्टेंट हूँ। कैसे मदद करूँ?`, lang: pack.lang || "en" });

    // everything below is for staff
    const [, given = ""] = Buffer.from((req.headers.authorization || "").replace(/^Basic /, ""), "base64").toString().match(/^[^:]*:([\s\S]*)$/) || [];
    if (!same(given, env.STAFF_PASSWORD)) { await new Promise((f) => setTimeout(f, 300)); return send(401, "Staff only", "text/plain", { "www-authenticate": 'Basic realm="Staff desk"' }); }
    if (path === "/" && req.method === "GET") return send(200, readFileSync(`${here}/desk.html`), "text/html; charset=utf-8", { "content-security-policy": "default-src 'none'; img-src 'self'; font-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; media-src blob:; base-uri 'none'; form-action 'none'" });
    if (LOOK[path]) return send(200, readFileSync(`${here}/../demo${path}`), LOOK[path]);
    if (path === "/desk/data") { const d = agent.deskFor("staff"), s = store.state; return send(200, { business: pack.name, unit: pack.unit, who: [...new Set(d.offers.map((o) => pack.kind === "visits" ? o.who : "").filter(Boolean))], visits: pack.kind === "visits", person: pack.person, offers: d.offers.map((o) => ({ name: o.name, who: pack.kind === "visits" ? o.who : "" })), open: pack.open, close: pack.close, satClose: pack.satClose, breaks: pack.breaks || [], holidays: pack.holidays || [], today: d.key(new Date()), connected: { model: !!model, whatsapp: !!wa, voice: !!VOICE }, tasks: s.tasks.filter((t) => !t.done).reverse(), bookings: s.bookings.filter((b) => b.date >= d.key(new Date())).sort((a, b) => a.date.localeCompare(b.date) || a.time - b.time), blocks: s.blocks.filter((b) => b.date >= d.key(new Date())), conversations: store.conversations() }); }
    if (path === "/desk/chat") return send(200, store.history(url.searchParams.get("customer") || "", 200));
    if (req.method === "POST" && path.startsWith("/desk/")) {
      if (req.headers["x-desk"] !== "1") return send(403, {}); // other websites can't add this header, so they can't act for a signed-in person
      if (path === "/desk/listen" || path === "/desk/speak") {
        if (!VOICE) throw bad("The voice service isn't connected.");
        return path === "/desk/listen" ? send(200, { text: await hear(await body(req, 16e6)) }) : send(200, await speak((await json(req)).text, "wav"), "audio/wav");
      }
      const act = path.slice(6); if (Object.hasOwn(actions, act)) return send(200, await actions[act](await json(req)));
    }
    send(404, {});
  } catch (e) { if (!e.status) log("error", { path, error: e.message }); if (!res.headersSent) send(e.status || 500, { error: e.status ? e.message : "Something went wrong here." }); }
}).listen(PORT, HOST, () => {
  log("ready", { url: `http://${HOST}:${PORT}`, business: pack.name, model: model ? "connected" : "none, using the scripted version", whatsapp: !!wa, voice: !!VOICE });
  if (!env.BUSINESS_FILE) log("note", { text: "No BUSINESS_FILE set, so this is the made-up sample clinic." });
  if (wa) store.waiting(Date.now() - 6 * 36e5).forEach(fromWhatsApp); // anything that arrived just before a restart
});
const due = () => agent.sendDue(wa).catch((e) => log("followups", { error: e.message }));
const keep = +(env.KEEP_DAYS || 180); setInterval(due, 3e5); setInterval(() => store.tidy(Date.now() - keep * 864e5), 36e5);
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { store.save(); store.close(); process.exit(0); });
