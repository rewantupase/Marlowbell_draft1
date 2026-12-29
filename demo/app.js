{
const $ = (id) => document.getElementById(id);
const { createDesk, briefing, toolsFor, oldLeadMessage, savings, clock, rupees } = Marlow;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const press = (box, on) => { for (const b of box.children) b.setAttribute("aria-pressed", !!on(b)); };

// What this browser remembers: each business's details, the calculator, the last choices.
const KEY = "marlowbell-demo-1";
let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };
let kind = PACKS[saved.kind] ? saved.kind : "clinic", lang = saved.lang === "hi" ? "hi" : "en", channel = saved.channel === "chat" ? "chat" : "call";
const packNow = () => ({ ...PACKS[kind], ...(saved.packs?.[kind] || {}) });
const L = (en, hi) => (lang === "hi" ? hi : en);

let desk, history = [], turn = 0, stop, day = 0;
let ask = null, live = false;             // Claude, when the page is allowed to use it
let tts = null, hiVoice = false;          // speech out
let calling = false, began = 0, rec = null, micDead = false;

/* ---- conversation ---- */
const mood = (m) => { $("phone").classList.toggle("speaking", m === "speaking"); $("phone").classList.toggle("listening", m === "listening"); if (channel === "call") $("status").textContent = !calling ? "Ready" : { speaking: "Speaking", listening: "Listening", thinking: "Checking" }[m] || "On the call"; };
function bubble(text, me, extra = "") {
  if (!me) for (const x of $("talk").querySelectorAll(".me")) x.classList.add("read");
  const d = el("div", { className: `m ${me ? "me" : ""} ${extra}` }, el("span", { textContent: text }), el("time", { textContent: clock(new Date().getHours() * 60 + new Date().getMinutes()) }));
  $("talk").append(d); $("talk").scrollTop = $("talk").scrollHeight; return d;
}
const setText = (d, t) => { d.firstChild.textContent = t; $("talk").scrollTop = $("talk").scrollHeight; };
const OPTS = $("opts");   // sits under the last message on WhatsApp, and under the whole conversation on a call
function options(list) { if (channel === "chat") $("talk").append(OPTS); else $("write").before(OPTS); OPTS.className = "opts" + (list.length > 3 ? " two" : ""); OPTS.replaceChildren(...list.map((o) => el("button", { type: "button", textContent: o, onclick: () => say(o) }))); OPTS.scrollLeft = 0; $("talk").scrollTop = $("talk").scrollHeight; }
const greeting = () => { const p = desk.pack; return L(`Hello, this is the automated ${p.staff} at ${p.name}. How can I help?`, `नमस्ते, मैं ${p.name} की ऑटोमेटेड असिस्टेंट हूँ। मैं आपकी कैसे मदद कर सकती हूँ?`); };

function reset() { // new conversation, same desk
  turn++; stop?.abort(); quiet(); calling = false; history = [];
  desk.lang = lang; desk.newConversation();
  $("talk").replaceChildren(); options([]);
  $("phone").classList.toggle("chat", channel === "chat"); $("phone").classList.toggle("wa", channel === "chat"); $("who").textContent = $("wa-who").textContent = desk.pack.name; $("wa-state").textContent = "online";
  $("dial").textContent = "Start call"; $("dial").className = ""; $("mic").disabled = true;
  $("msg").placeholder = channel === "call" ? "Or type what the caller says" : "Message";
  if (channel === "chat") { $("status").textContent = "Automated front desk"; opening(); } else { mood(); $("talk").append(el("p", { textContent: L("Start the call, then speak or type.", "कॉल शुरू करें, फिर बोलें या लिखें।"), style: "text-align:center;opacity:.8" })); }
}
function opening() { $("talk").replaceChildren(...(channel === "chat" ? [el("p", { className: "day", textContent: L("Today", "आज") })] : [])); const g = greeting(); history = [{ role: "assistant", content: g }]; bubble(g); return g; }
async function startCall() { calling = true; began = Date.now(); $("dial").textContent = "End call"; $("dial").className = "end"; const g = opening(), mine = ++turn; await speak(g, mine); listen(mine); }
function endCall() { const s = Math.round((Date.now() - began) / 1000); turn++; stop?.abort(); quiet(); calling = false; $("dial").textContent = "Start call"; $("dial").className = ""; $("mic").disabled = true; options([]); mood(); $("status").textContent = `Call ended, ${s / 60 | 0}:${String(s % 60).padStart(2, "0")}`; desk.state.log.push({ text: "Call ended. Summary left on the desk", at: new Date() }); draw(); }

async function think(text, mine) {
  if (!(live && ask)) { await new Promise((r) => setTimeout(r, channel === "chat" ? 550 : 250)); return mine === turn ? desk.brain(text) : null; }
  let acted = false; stop = new AbortController();
  const tools = toolsFor(desk).map((t) => ({ ...t, execute: (i) => { if (mine !== turn) throw new Error("This conversation has ended."); acted ||= !["check_free_times", "list_bookings", "save_details"].includes(t.name); return t.execute(i); } }));
  try {
    const { text: out } = await ask([{ role: "user", content: briefing(desk, channel) }, ...history], { tools, modelTier: "default", cache: false, signal: stop.signal });
    const clean = out.replace(/[*_#`]/g, "").trim();
    if (clean) return [clean, []];
    throw new Error("empty");
  } catch (e) {
    if (mine !== turn) return null;
    if (e?.code === "not_granted") { ask = null; live = false; brainLabel(); }
    note(e?.code === "rate_limited" ? "Claude is busy, so the scripted version answered this one." : "Claude didn't answer, so the scripted version stepped in.");
    return acted ? [L("Sorry, the line dropped for a second. Could you say that again?", "माफ़ कीजिए, आवाज़ कट गई थी। एक बार फिर बताइए?"), []] : desk.brain(text);
  }
}
async function say(text) {
  text = text.trim(); if (!text) return;
  if (channel === "call" && !calling) { calling = true; began = Date.now(); opening(); $("dial").textContent = "End call"; $("dial").className = "end"; }
  const mine = ++turn; stop?.abort(); quiet();
  $("talk").querySelector(".live")?.remove(); bubble(text, true); options([]); history.push({ role: "user", content: text });
  const wait = bubble("…", false, "live"); mood("thinking"); $("wa-state").textContent = L("typing…", "लिख रहे हैं…");
  const got = await think(text, mine);
  if (mine === turn) $("wa-state").textContent = "online";
  if (mine !== turn || !got) { wait.remove(); return; }
  history.push({ role: "assistant", content: got[0] }); wait.classList.remove("live"); setText(wait, got[0]); options(got[1]);
  if (channel === "call") { await speak(got[0], mine); listen(mine); }
}

/* ---- voice ---- */
const note = (t) => { $("voice").textContent = t; };
const Rec = self.SpeechRecognition || self.webkitSpeechRecognition;
const voices = () => { hiVoice = !!self.speechSynthesis?.getVoices().some((v) => /^hi/i.test(v.lang)); };
if (self.speechSynthesis) { voices(); speechSynthesis.addEventListener?.("voiceschanged", voices); }
function quiet() { try { rec?.abort(); } catch {} rec = null; try { speechSynthesis.cancel(); } catch {} try { tts?.stop(); } catch {} $("phone").classList.remove("speaking", "listening"); }
async function speak(text, mine) {
  if (mine !== turn) return;
  mood("speaking"); $("mic").disabled = false; $("mic").textContent = "Interrupt";
  const plain = text.replace(/\s*\n\s*/g, ". "), hindi = /[\u0900-\u097F]/.test(plain);
  let spoken = false;
  if (tts && !(hindi && hiVoice)) { try { await tts.speak(plain.slice(0, 1900)); spoken = true; } catch {} }
  if (!spoken && mine === turn && self.speechSynthesis) await new Promise((done) => {
    const u = new SpeechSynthesisUtterance(plain); u.lang = hindi ? "hi-IN" : "en-IN";
    const v = speechSynthesis.getVoices(); u.voice = v.find((x) => x.lang.replace("_", "-") === u.lang) || v.find((x) => x.lang.startsWith(u.lang.slice(0, 2))) || null;
    u.onend = u.onerror = done; setTimeout(done, 2500 + plain.length * 95); speechSynthesis.speak(u); // some browsers never fire onend
  });
  if (mine === turn) mood();
}
function listen(mine) {
  if (mine !== turn || !calling) return;
  $("mic").textContent = "Speak"; $("mic").disabled = !Rec || micDead; mood();
  if (!Rec || micDead) { note("Voice input isn't available in this browser. Type what the caller says, or use Chrome on a computer."); return; }
  const r = rec = new Rec(); let words = "", shown = null; r.lang = lang === "hi" ? "hi-IN" : "en-IN"; r.interimResults = true;
  r.onstart = () => { if (rec === r) { mood("listening"); $("mic").textContent = "Listening"; } };
  r.onresult = (e) => { if (rec !== r) return; words = [...e.results].map((x) => x[0].transcript).join(" "); shown ||= bubble("", true, "live"); setText(shown, words); };
  r.onerror = (e) => {
    if (["not-allowed", "service-not-allowed", "audio-capture"].includes(e.error)) { micDead = true; $("mic").disabled = true; note("The microphone isn't allowed here. Type what the caller says, or allow the microphone and reload."); }
    else if (e.error === "network") note("Speech needs internet. You can type instead.");
  };
  r.onend = () => { shown?.remove(); if (rec !== r) return; rec = null; if (mine === turn && calling) { mood(); $("mic").textContent = "Speak"; if (words.trim()) say(words); } };
  try { r.start(); } catch { rec = null; }
}
$("mic").onclick = () => { if (!calling) return; const mine = ++turn; stop?.abort(); quiet(); micDead = false; listen(mine); };
$("dial").onclick = () => (calling ? endCall() : startCall());
$("write").onsubmit = (e) => { e.preventDefault(); const t = $("msg").value; $("msg").value = ""; say(t); };
$("wave").innerHTML = Array.from({ length: 25 }, (_, i) => `<i style="--h:${(.25 + .7 * Math.abs(Math.sin(i * 1.7))).toFixed(2)};animation-delay:-${(i * .13 % .7).toFixed(2)}s"></i>`).join("");

/* ---- the live view ---- */
function brainLabel() { const b = $("brain"); b.textContent = ask ? (live ? "Live AI" : "Scripted") : "Scripted, works offline"; b.classList.toggle("on", live); b.disabled = !ask; b.title = ask ? "Switch between Claude and the scripted version" : ""; }
$("brain").onclick = () => { live = !live; saved.scripted = !live; save(); brainLabel(); reset(); };
function draw() {
  const s = desk.state, caught = Object.entries(s.captured);
  $("caught").replaceChildren(...(caught.length ? caught.map(([k, v]) => el("div", {}, el("dt", { textContent: k }), el("dd", { textContent: v }))) : [el("p", { textContent: "Details appear here as the customer talks." })]));
  const rank = (t) => (t.done ? 2 : t.type === "urgent" ? 0 : 1);
  const list = [...s.tasks].sort((a, b) => rank(a) - rank(b) || b.id - a.id);
  $("tasks").replaceChildren(...(list.length ? list.map((t) => el("div", { className: `t ${t.type} ${t.done ? "done" : ""}` }, el("div", {}, el("b", { textContent: t.title }), el("span", { textContent: t.detail })), el("button", { type: "button", textContent: t.done ? "Undo" : "Done", onclick: () => { t.done = !t.done; draw(); } }))) : [el("p", { textContent: "Bookings, call-backs and urgent messages land here." })]));
  $("log").replaceChildren(...(s.log.length ? [...s.log].reverse().slice(0, 40).map((x) => el("li", { textContent: x.text })) : [el("li", { textContent: "Each action it takes is listed here." })]));
  drawDue(); drawSession(); drawCal();
}

/* ---- the diary ---- */
let from = 0, view = "day", known = new Set(); // days ahead of today, day or week
const PEOPLE = ["Sunita Joshi", "Aman Verma", "Leela Pillai", "Rohit Shah", "Nisha Gupta", "Karan Mehta", "Divya Rao", "Sameer Khan", "Pooja Iyer", "Vivek Das", "Anita Kulkarni", "Harish Nair", "Zoya Ansari", "Mohan Lal"];
const wide = () => desk.pack.kind !== "visits" || !desk.doctors.length || view === "week";
function drawCal() {
  const p = desk.pack, week = wide(), shut = (o) => !desk.closing(desk.key(desk.dateAt(o))), days = [from], start = from, tone = (w) => Math.max(0, desk.doctors.indexOf(w)) % 6, at = new Date();
  if (week) for (let o = from + 1; days.length < 6 && o < from + 9; o++) if (!shut(o)) days.push(o); // the next six open days
  const fresh = desk.state.bookings.filter((b) => !known.has(b.id + b.date + b.time));
  if (fresh.length) { const o = desk.offsetOf(fresh.at(-1).date); if (!days.includes(o)) { from = o; return drawCal(); } desk.state.bookings.forEach((b) => known.add(b.id + b.date + b.time)); }
  const day = (o) => ({ date: desk.key(desk.dateAt(o)), today: o === 0, close: desk.closing(desk.key(desk.dateAt(o))) });
  const columns = week ? days.map((o) => { const d = desk.dateAt(o); return { ...day(o), title: d.toLocaleDateString("en-IN", { weekday: "short" }), sub: String(d.getDate()) }; }) : desk.doctors.map((w) => ({ ...day(from), title: w, sub: desk.offers.find((o) => o.who === w)?.name, who: w, tone: tone(w) }));
  const items = desk.state.bookings.map((b) => ({ ...b, title: b.name, sub: `${clock(b.time)}${b.offer ? ", " + b.offer : ""}`, fresh: true, tone: tone(b.who) }));
  for (const c of columns) for (const w of c.who ? [c.who] : desk.doctors.length ? desk.doctors : [undefined]) for (let m = p.open * 60; m < c.close; m += 30) { const n = desk.sample(c.date, m, w); if (n && !desk.state.bookings.some((b) => b.date === c.date && (!w || b.who === w) && b.time < m + 30 && m < b.time + b.minutes)) items.push({ date: c.date, who: w, time: m, minutes: 30, title: PEOPLE[(n + m / 30) % PEOPLE.length], tone: tone(w) }); }
  $("caltitle").textContent = week ? `${desk.dateAt(start).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} to ${desk.dateAt(days.at(-1)).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : desk.dateAt(from).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
  $("cardtitle").textContent = p.person[0].toUpperCase() + p.person.slice(1) + " details"; $("span").hidden = p.kind !== "visits" || !desk.doctors.length; press($("span"), (b) => (b.dataset.v === "week") === week);
  $("back").disabled = start <= 0;
  Diary.draw($("calendar"), { id: [kind, p.name, week, start].join(), columns, items, open: p.open, close: Math.max(p.close, p.satClose), now: at.getHours() * 60 + at.getMinutes(), reveal: fresh.length > 0 });
}
const openDay = (o) => { from = o; while (desk.closing(desk.key(desk.dateAt(from))) === 0) from++; };
$("today").onclick = () => { openDay(0); drawCal(); };
$("next").onclick = () => { openDay(Math.min(30, from + (wide() ? 7 : 1))); drawCal(); };
$("back").onclick = () => { from = Math.max(0, from - (wide() ? 7 : 1)); if (desk.closing(desk.key(desk.dateAt(from))) === 0) from = from ? from - 1 : 1; drawCal(); };
for (const b of $("span").children) b.onclick = () => { view = b.dataset.v; drawCal(); };
$("wipe").onclick = () => { build(); };
function build() { // apply the business details
  const pack = packNow();
  desk = createDesk(pack, { lang, onChange: () => draw() });
  known = new Set(); openDay(new Date().getHours() >= pack.close ? 1 : 0);
  $("biz").textContent = pack.name;
  press($("industry"), (b) => b.dataset.k === kind); press($("langs"), (b) => b.dataset.l === lang); press($("channel"), (b) => b.dataset.c === channel);
  $("stories").replaceChildren(...pack.stories.map(([name, en, hi]) => el("button", { type: "button", textContent: name, onclick: () => { reset(); if (/Changes/.test(name)) desk.seedBooking(); say(L(en, hi)); } })));
  reset(); draw(); drawOld(); drawNumbers();
}
$("industry").replaceChildren(...Object.entries(PACKS).map(([k, p]) => { const b = el("button", { type: "button", textContent: p.label, onclick: () => { kind = saved.kind = k; save(); day = 0; build(); drawCalc(); drawSetup(); } }); b.dataset.k = k; return b; }));
for (const b of $("langs").children) b.onclick = () => { lang = saved.lang = b.dataset.l; save(); press($("langs"), (x) => x === b); reset(); draw(); drawOld(); };
for (const b of $("channel").children) b.onclick = () => { channel = saved.channel = b.dataset.c; save(); press($("channel"), (x) => x === b); reset(); };

/* ---- follow-ups ---- */
const copy = (text) => el("button", { type: "button", textContent: "Copy", onclick: async (e) => { const b = e.target; try { await navigator.clipboard.writeText(text); b.textContent = "Copied"; } catch { b.textContent = "Select the text to copy"; } setTimeout(() => (b.textContent = "Copy"), 1600); } });
const slip = (f) => el("div", { className: "slip" }, el("small", { textContent: f.why }), el("b", { textContent: f.name || f.who }), el("p", { textContent: f.text }), copy(f.text));
function drawDue() {
  const f = desk.state.followups, days = [...new Set([0, 1, 3, 7, 14, ...f.map((x) => x.due)])].sort((a, b) => a - b); if (!days.includes(day)) day = 0;
  $("days").replaceChildren(...days.map((d) => { const n = f.filter((x) => x.due === d).length, b = el("button", { type: "button", onclick: () => { day = d; drawDue(); } }, d ? `In ${d} day${d > 1 ? "s" : ""}` : "Today", el("small", { textContent: n ? `${n} message${n > 1 ? "s" : ""}` : "Nothing due" })); b.setAttribute("aria-pressed", d === day); return b; }));
  const due = f.filter((x) => x.due === day);
  $("due").replaceChildren(...(due.length ? due.map(slip) : [el("p", { className: "empty", textContent: f.length ? "Nothing goes out on this day." : "Nothing planned yet. Make a booking or an enquiry in the live demo and its messages show up here." })]));
}
function drawOld() { const p = desk.pack; $("old").value = saved.old?.[kind] ?? p.old; const out = () => $("oldout").replaceChildren(...$("old").value.split("\n").map((l) => l.trim() && oldLeadMessage(l, p, lang === "hi")).filter(Boolean).slice(0, 30).map(slip)); out(); $("old").oninput = () => { (saved.old ||= {})[kind] = $("old").value; save(); out(); }; }

/* ---- numbers ---- */
const SHARE = [9, 17, 11, 9, 12, 17, 15, 6, 1, 0, 1, 2]; // % of enquiries in each two hours, from 08:00
const pc = (a, b) => Math.round(100 * a / b) + "%", num = (n) => n.toLocaleString("en-IN");
function drawNumbers() {
  const p = desk.pack, rows = Object.entries(p.channels), sum = [0, 1, 2, 3].map((i) => rows.reduce((a, [, r]) => a + r[i], 0));
  $("numtitle").textContent = `${num(sum[0])} enquiries, ${num(sum[3])} ${p.kind === "visits" ? "visits" : "admissions"}`;
  $("funnel").replaceChildren(...p.stages.map((s, i) => { const bar = el("i"); bar.style.width = `calc((100% - 95px) * ${sum[i] / sum[0]})`; return el("div", {}, s, el("span", {}, bar, el("span", { className: "big", textContent: num(sum[i]) }))); }));
  const out = (i) => { const h = (8 + i * 2) % 24; return h < p.open || h >= p.close; }, late = SHARE.reduce((a, x, i) => a + (out(i) ? x : 0), 0);
  $("hours").replaceChildren(...SHARE.map((x, i) => { const b = el("i"); b.style.height = `${x / 17 * 82}%`; return el("div", { className: out(i) ? "out" : "" }, b, `${((8 + i * 2 + 11) % 12) + 1}${(8 + i * 2) % 24 < 12 ? "a" : "p"}`); }));
  $("hourtext").textContent = `About ${late}% arrive while you're closed, shown in brass.`; $("hours").setAttribute("aria-label", $("hourtext").textContent);
  const by = (f) => rows.map(([n, r]) => [n, f(r)]).sort((a, b) => b[1] - a[1]), drops = [1, 2, 3].map((i) => [p.stages[i - 1], p.stages[i], sum[i - 1] - sum[i]]).sort((a, b) => b[2] - a[2])[0];
  const best = by((r) => r[3] / r[0]), most = by((r) => r[3]), qs = [
    ["Which channel brings the most?", `${most[0][0]}, with ${num(most[0][1])} ${p.stages[3].toLowerCase()}. ${most[1][0]} follows with ${num(most[1][1])}.`],
    ["Which channel converts best?", `${best[0][0]}: ${Math.round(best[0][1] * 100)}% of its enquiries end as ${p.stages[3].toLowerCase()}. ${best.at(-1)[0]} is lowest at ${Math.round(best.at(-1)[1] * 100)}%.`],
    ["Where do we lose people?", `Mostly between ${drops[0].toLowerCase()} and ${drops[1].toLowerCase()}: ${num(drops[2])} people drop off there.`],
    ["How much comes after hours?", `About ${late}%, or ${num(Math.round(sum[0] * late / 100))} enquiries in this month.`]];
  const pick = (i) => { $("asked").textContent = qs[i][1]; press($("asks"), (b) => b.textContent === qs[i][0]); };
  $("asks").replaceChildren(...qs.map(([q], i) => el("button", { type: "button", textContent: q, onclick: () => pick(i) }))); pick(0);
  $("channels").replaceChildren(el("table", {}, el("thead", {}, el("tr", {}, ...["Channel", ...p.stages].map((h) => el("th", { textContent: h })))), el("tbody", {}, ...rows.map(([n, r]) => el("tr", {}, el("td", { textContent: n }), ...r.map((x) => el("td", { textContent: num(x) })))))));
}
function drawSession() { const s = desk.state, n = (x, one, many = one + "s") => `${x} ${x === 1 ? one : many}`; $("session").textContent = `In this demo so far: ${n(s.bookings.length, "booking")}, ${n(s.tasks.filter((t) => ["urgent", "call", "question"].includes(t.type)).length, "message")} for the team, ${n(s.followups.length, "follow-up")} planned.`; }

/* ---- value calculator ---- */
const FIELDS = () => { const v = desk.pack.kind === "visits"; return [["enquiries", "Calls and messages in a week"], ["missed", "How many go unanswered or get a late reply"], ["book", `Of those, % who would have booked a ${desk.pack.unit}`], ["come", v ? "Of those, % who come in" : "Of those, % who join"], ["value", v ? "Earned per visit, ₹" : "Fee per admission, ₹"], ["minutes", "Staff minutes per enquiry"], ["handled", "% the agent could handle alone"], ["wage", "Staff cost per hour, ₹"], ["price", "Our monthly price, ₹"]]; };
function drawCalc() {
  const vals = { ...desk.pack.calc, price: "", ...(saved.calc?.[kind] || {}) };
  $("calc").replaceChildren(...FIELDS().map(([k, t]) => { const i = el("input", { id: "c-" + k, type: "number", min: 0, inputMode: "decimal", value: vals[k], placeholder: k === "price" ? "Not set" : "", oninput: () => { ((saved.calc ||= {})[kind] ||= {})[k] = i.value; vals[k] = i.value; save(); show(); } }); return el("label", { htmlFor: i.id }, t, i); }),
    el("button", { type: "button", textContent: "Back to sample figures", onclick: () => { delete saved.calc?.[kind]; save(); drawCalc(); } }));
  const show = () => { const r = savings(vals), v = desk.pack.kind === "visits", one = (x) => x < 10 ? String(Math.round(x * 10) / 10) : num(Math.round(x));
    $("result").replaceChildren(
      el("div", {}, "Lost to missed enquiries each month, about", el("span", { className: "big", textContent: rupees(r.income) }), `${one(r.missed)} missed, ${one(r.booked)} would have booked, ${one(r.won)} would have ${v ? "come in" : "joined"}.`),
      el("div", {}, "Staff time on enquiries it could take", el("span", { className: "mid", textContent: `${one(r.hours)} hours a month` }), `Worth about ${rupees(r.wages)}.`),
      r.cover ? el("div", {}, "To cover our price you need", el("span", { className: "mid", textContent: `${num(r.cover)} extra ${v ? "visit" : "admission"}${r.cover > 1 ? "s" : ""} booked a month` }), v && Number(vals.come) < 100 ? "Allows for the ones who don't come in." : "") : "",
      el("small", { textContent: "An estimate of income, not profit, from the figures on this page. Not a promise. The pilot measures the real ones." })); };
  $("calc").onsubmit = (e) => e.preventDefault(); show();
}

/* ---- set up ---- */
function drawSetup() {
  const p = packNow(), v = p.kind === "visits", F = [["name", "Name of the business"], ["city", "City"], ["open", "Opens at (hour, 0 to 23)", 1], ["close", "Closes at (hour)", 1], ["satClose", "Closes on Saturday at (hour, 0 if closed)", 1]];
  const set = (k, x) => { ((saved.packs ||= {})[kind] ||= {})[k] = x; save(); build(); };
  const area = (k, title, help, rows) => el("label", { className: "full", htmlFor: "s-" + k }, title, el("small", { textContent: help }), el("textarea", { id: "s-" + k, rows, value: p[k], spellcheck: false, onchange: (e) => set(k, e.target.value) }));
  $("setup").replaceChildren(
    el("label", { htmlFor: "s-kind" }, "Type of business", (() => { const s = el("select", { id: "s-kind", style: "font-weight:400", onchange: () => { kind = saved.kind = s.value; save(); build(); drawCalc(); drawSetup(); } }, ...Object.entries(PACKS).map(([k, x]) => el("option", { value: k, textContent: x.label }))); s.value = kind; return s; })()),
    ...F.map(([k, t, n]) => el("label", { htmlFor: "s-" + k }, t, el("input", { id: "s-" + k, type: n ? "number" : "text", min: 0, max: 23, maxLength: 60, value: p[k], onchange: (e) => { const x = n ? Math.min(23, Math.max(0, Math.round(+e.target.value) || 0)) : e.target.value.trim(); if (x === "") { e.target.value = p[k]; return; } e.target.value = x; set(k, x); } }))),
    area("offers", v ? "Doctors and services" : "Courses", v ? "One per line: service | doctor | minutes | fee | words patients use for it" : "One per line: course | who it's for | timings | yearly fee | words people use, including class numbers", 7),
    area("faqs", "Common questions", "One per line: words to listen for | answer in English | answer in Hindi", 6),
    el("div", { className: "full row" }, el("button", { type: "button", className: "go", textContent: "Try it", onclick: () => { location.hash = "live"; } }), el("button", { type: "button", textContent: "Back to the sample", onclick: () => { delete saved.packs?.[kind]; save(); build(); drawSetup(); } })));
}

/* ---- pages ---- */
const VIEWS = ["live", "followups", "numbers", "value", "setup"];
function route() { const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "live"; for (const x of VIEWS) $("view-" + x).hidden = x !== v; for (const a of document.querySelectorAll("nav a")) a.getAttribute("href") === "#" + v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); if (v !== "live" && calling) endCall(); if (innerWidth <= 940) scrollTo(0, 0); }
addEventListener("hashchange", route);
build(); drawCalc(); drawSetup(); brainLabel(); route();

// On claude.ai the page can use Claude to think and speak. Anywhere else these stay off and the scripted version runs.
self.claude?.use?.("sample").then((s) => { if (!s) return; ask = s; live = !saved.scripted; brainLabel(); }).catch(() => {});
self.claude?.use?.("tts").then((t) => { tts = t; }).catch(() => {});
}
