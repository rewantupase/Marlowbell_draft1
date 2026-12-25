// Writes practice conversations for training: node train/make_data.mjs [conversations] [seed]
// The teacher is our own scripted agent using the real tools, so every booking, fee and time in the data is true.
import { mkdirSync, writeFileSync } from "node:fs";
process.env.TZ = "Asia/Kolkata";
const { createAgent, context, problemWith, timesIn } = await import("../agent/agent.js"), { openStore } = await import("../agent/store.js"), { random, business, DAYS_EN, DAYS_HI } = await import("./world.mjs");
const { toolsFor } = globalThis.Marlow, N = +(process.argv[2] || 2000), SEED = +(process.argv[3] || 1);
const out = [], dropped = {}, drop = (why) => { dropped[why] = (dropped[why] || 0) + 1; };

function openings(r, b, hi, me) {
  const o = r.pick(b.offers), i = r.pick([0, 1, 2, 3, 4]), day = hi ? DAYS_HI[i] : DAYS_EN[i], visits = b.pack.kind === "visits", f = r.pick(b.faqs);
  const book = visits ? hi ? [`मुझे ${day} को ${o.sayHi} के लिए आना है`, `${o.sayHi} के लिए अपॉइंटमेंट चाहिए`, `नमस्ते, ${day} सुबह ${o.sayHi} के लिए समय चाहिए`] : [`I'd like to book ${o.say} on ${day}`, `Hi, can I get an appointment for ${o.say}?`, `Do you have a slot for ${o.say} ${day} morning?`, `Book ${o.say} for ${day} evening please`]
    : hi ? [`क्या ${o.sayHi} की कोचिंग है?`, `मुझे ${day} को काउंसलर से मिलना है`, `${o.sayHi} के बारे में बताइए`] : [`Do you have coaching for ${o.say}?`, `I want to meet a counsellor on ${day}`, `Tell me about ${o.say}`, `My son is interested in ${o.say}`];
  const fee = hi ? [`${o.sayHi} की फीस कितनी है?`] : [`How much is ${o.say}?`, `What are the fees for ${o.say}?`], q = [hi ? f.qh : f.q], hours = [hi ? "आप कब खुले रहते हैं, खुलने का समय क्या है?" : r.pick(["What are your opening hours?", "When are you open?"])];
  const unknown = hi ? ["क्या मुझे पुराने बिल की कॉपी मिल सकती है?", "क्या डॉक्टर तमिल बोलते हैं?"] : ["Can I get a copy of my old bill?", "Do you do home visits?", "Is there a discount for senior citizens?"];
  const person = [hi ? "मुझे किसी इंसान से बात करनी है" : r.pick(["Can someone call me?", "I want to talk to a person"])], upset = [hi ? "मुझे शिकायत करनी है" : r.pick(["I want to make a complaint", "I want a refund"])];
  const medicine = hi ? ["कौन सी दवा लूँ?"] : ["Which tablet should I take?", "What dose of antibiotic is right for me?"], urgent = hi ? ["मुझे सीने में बहुत दर्द है", "मेरे पिताजी को सांस लेने में दिक्कत है"] : ["My mother has chest pain", "He fainted and is unconscious", "There is a lot of bleeding"], ache = hi ? ["दांत में दर्द है"] : ["My knee hurts a lot", "I have a headache since yesterday"];
  const family = hi ? ["घर पर पापा से बात करके बताऊँगा"] : ["I'll discuss it with my parents first"];
  const kinds = visits ? { book: 8, fee: 3, q: 2, hours: 1, unknown: 2, person: 1, upset: 1, medicine: 2, urgent: 2, ache: 2, change: 4 } : { book: 8, fee: 4, q: 2, hours: 1, unknown: 1, person: 1, upset: 1, family: 3, change: 2 };
  const kind = r.pick(Object.entries(kinds).flatMap(([k, n]) => Array(n).fill(k)));
  return { kind, text: r.pick({ book, fee, q, hours, unknown, person, upset, medicine, urgent, ache, family, change: hi ? ["मुझे अपना अपॉइंटमेंट बदलना है", "अपॉइंटमेंट कैंसिल करना है"] : ["I need to change my appointment", "Please cancel my booking"] }[kind]), aside: r.pick([...q, ...hours]) };
}

for (let n = 0; n < N; n++) {
  const r = random(SEED * 1e6 + n), b = business(r), hi = r.chance(0.45), [en, dev] = r.pick(b.who), me = hi ? dev : en, channel = r.chance(0.5) ? "whatsapp" : "call", id = "c";
  const at = new Date(2027, r() * 11 | 0, 1 + (r() * 27 | 0), b.pack.open + (r() * (b.pack.close - b.pack.open) | 0), r() * 60 | 0), now = () => new Date(at);
  const store = openStore(":memory:"), agent = createAgent({ pack: b.pack, store, now }), desk = agent.deskFor(id); desk.lang = hi ? "hi" : "en";
  for (let k = 0; k < 14; k++) store.state.blocks.push({ id: 900 + k, date: desk.key(desk.dateAt(r() * 8 | 0)), from: `${String(b.pack.open + (r() * 7 | 0)).padStart(2, 0)}:00`, to: `${String(b.pack.open + 8).padStart(2, 0)}:30`, who: "" });

  // note every tool the teacher uses, with its real result
  let used = []; for (const k of Object.keys(desk.tools)) { const real = desk.tools[k]; desk.tools[k] = (x = {}) => { const args = JSON.parse(JSON.stringify(x)), result = real(x); used.push({ name: k, args, result }); return result; }; }
  const start = openings(r, b, hi, me);
  if (start.kind === "change") { const o = r.pick(b.offers), f = desk.nextFree(60); if (!f) continue; desk.tools.book({ date: f.date, time: `${String(f.time / 60 | 0).padStart(2, 0)}:${String(f.time % 60).padStart(2, 0)}`, name: me, offer: o.name }); desk.state.captured = {}; used = []; }
  let text = start.text, aside = r.chance(0.2) ? start.aside : "";

  for (let turn = 0; turn < 8 && text; turn++) {
    store.say(id, "user", text, channel, +at); const past = store.history(id, 24), prompt = context(desk, channel, past), before = desk.bookings().length, was = desk.tools.list_bookings(); used = [];
    let [reply, choices] = desk.brain(text); if (channel === "call") reply = reply.replaceAll("\n", ", ");
    const lost = /didn't catch|समझ नहीं आया|not sure about that|पक्का जवाब मेरे/.test(reply);
    // the script can look in the diary without a tool; the model can't, so the lookup is made visible
    const changing = used.some((u) => /move|cancel/.test(u.name) || /Change|Cancel a booking/.test(u.args.wants || "")); let calls = used.slice(); used = [];
    if (changing && before) calls.unshift({ name: "list_bookings", args: {}, result: was }); // the model needs the booking's number, as it stood before the change
    const seen = () => { const s = new Set([b.pack.open, b.pack.close, b.pack.satClose].map((h) => h * 60)), see = (t) => timesIn(t).forEach((c) => c.forEach((m) => s.add(m))); desk.offers.forEach((o) => see(o.when)); past.filter((m) => m.role !== "user").forEach((m) => see(m.text)); desk.bookings().forEach((x) => s.add(x.time)); for (const u of calls) if (u.name === "check_free_times") { u.result.days?.forEach((d) => d.free.forEach((f) => s.add(+f.slice(0, 2) * 60 + +f.slice(3)))); see(text); } return s; };
    const done = new Set(calls.filter((c) => !c.result.error).map((c) => c.name));
    let problem = problemWith(reply, { desk, done, seen: seen() });
    if (/check_free_times/.test(problem) && !done.has("book")) { used = []; desk.tools.check_free_times({}); calls.push(...used); problem = problemWith(reply, { desk, done, seen: seen() }); }
    const notes = calls.filter((c) => c.name === "save_details"); if (notes.length > 1) { Object.assign(notes[0].args, ...notes.map((n) => n.args)); calls = calls.filter((c) => c.name !== "save_details" || c === notes[0]); }
    store.say(id, "agent", reply, channel, +at);

    if (lost && start.kind !== "unknown") { drop("teacher didn't understand"); break; }
    if (problem) { drop(problem.replace(/\d.*?(?=,| is)/g, "#").slice(0, 60)); break; }
    if (calls.some((c) => c.result.error)) { drop("tool refused"); break; }
    const completion = []; let group = [];
    const flush = () => { if (group.length) { completion.push({ role: "assistant", content: "", tool_calls: group.map((g) => ({ type: "function", function: { name: g.name, arguments: g.args } })) }); group.forEach((g) => completion.push({ role: "tool", name: g.name, content: JSON.stringify(g.result) })); group = []; } };
    for (const c of calls) { if (/^(book|move_booking|cancel_booking)$/.test(c.name)) flush(); group.push(c); if (/^(book|move_booking|cancel_booking)$/.test(c.name)) flush(); } flush();
    completion.push({ role: "assistant", content: reply });
    out.push({ kind: start.kind, lang: hi ? "hi" : "en", prompt, completion, tools: toolsFor(desk).map(({ name, description, inputSchema }) => ({ type: "function", function: { name, description, parameters: inputSchema } })) });

    // the customer's next message
    if (lost) break;
    if (aside && choices.length && turn) { text = aside; aside = ""; continue; }
    if (/what name|किस नाम/i.test(reply)) text = r.pick(hi ? [me, `मेरा नाम ${me} है`] : [me, `My name is ${me}`, `It's ${me}`]);
    else if (!choices.length || desk.bookings().length > before || done.has("cancel_booking") || done.has("move_booking")) text = turn && r.chance(0.5) && !/welcome|स्वागत/.test(reply) ? (hi ? "धन्यवाद" : "Thanks") : "";
    else { const c = r.pick(choices); text = /^\d|^(सुबह|दोपहर|शाम)/.test(c) ? r.pick(hi ? [c, `${c} ठीक है`] : [c, `${c} please`, `${c} works for me`]) : c; }
  }
  store.close();
}
mkdirSync("train/data", { recursive: true });
const hold = out.filter((_, i) => i % 25 === 0), train = out.filter((_, i) => i % 25), lines = (l) => l.map((x) => JSON.stringify(x)).join("\n") + "\n";
writeFileSync("train/data/train.jsonl", lines(train)); writeFileSync("train/data/check.jsonl", lines(hold));
const count = (k) => out.reduce((a, x) => (a[x[k]] = (a[x[k]] || 0) + 1, a), {});
console.log({ train: train.length, check: hold.length, language: count("lang"), about: count("kind"), leftOut: dropped });
