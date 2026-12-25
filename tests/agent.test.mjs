import assert from "node:assert/strict"; import test from "node:test";
import { createServer } from "node:http"; import { createHmac } from "node:crypto"; import { spawn } from "node:child_process"; import { mkdtempSync, rmSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
process.env.TZ = "Asia/Kolkata"; await import("../demo/packs.js");
const { createAgent, problemWith, phone } = await import("../agent/agent.js"); const { openStore } = await import("../agent/store.js");
const NOW = new Date("2026-12-28T10:00:00+05:30"), dir = mkdtempSync(join(tmpdir(), "desk-")); process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
const make = (o = {}) => { const t = { at: NOW }, store = o.store || openStore(":memory:"); return { t, store, agent: createAgent({ model: o.model, store, now: () => new Date(t.at), pack: { ...PACKS.clinic, breaks: [{ from: "13:00", to: "14:00" }], ...o.pack } }) }; };
const calls = (...c) => ({ role: "assistant", content: "", tool_calls: c.map(([name, args], i) => ({ id: `t${i}`, type: "function", function: { name, arguments: JSON.stringify(args) } })) });
const says = (content) => ({ role: "assistant", content });
const script = (...steps) => { const got = []; const f = async (m) => { got.push(structuredClone(m)); const s = steps.shift(); if (s instanceof Error) throw s; return s; }; f.got = got; return f; };
const say = (a, text, customer = "919800000001", channel = "whatsapp") => a.turn({ customer, channel, text });
const day = "2026-12-29";

test("phone numbers from calls and WhatsApp match", () => { for (const n of ["+91 98000 00001", "09800000001", "9800000001", "919800000001"]) assert.equal(phone(n), "919800000001"); });

test("model books through tools, and it's saved", async () => {
  const model = script(calls(["check_free_times", { date: day, offer: "Skin consultation" }]), says("Tomorrow I have 10:00 AM. What name?"), calls(["book", { date: day, time: "10:00", name: "Asha", offer: "Skin consultation" }]), says("You're booked, Asha, tomorrow at 10:00 AM."));
  const { agent, store } = make({ model }); assert.match((await say(agent, "skin doctor tomorrow")).reply, /10:00 AM/); assert.match((await say(agent, "10 AM, Asha")).reply, /booked/);
  assert.deepEqual(store.state.bookings.map((b) => [b.name, b.time, b.customer, b.who]), [["Asha", 600, "919800000001", "Dr. Rao"]]); assert.ok(store.state.tasks.some((t) => t.type === "booking"));
});
test("a false booking claim, an invented fee, medicine and an unchecked time never reach the customer", async () => {
  for (const [bad, why] of [["You're booked for tomorrow!", /has not succeeded/], ["आपका अपॉइंटमेंट बुक हो गया है।", /has not succeeded/], ["आपका नाम रजिस्टर कर दिया गया है।", /has not succeeded/], ["It costs ₹350.", /not one of the listed/], ["Take a paracetamol 500 mg.", /Never suggest/], ["4:30 PM works, what name?", /check_free_times/], ["Free times are 10:00, 11:00 and 16:30.", /check_free_times/], ["", /empty/]]) {
    const model = script(says(bad), says("Our team can help with that.")), { agent } = make({ model }); assert.equal((await say(agent, "hello there")).reply, "Our team can help with that."); assert.match(model.got[1].at(-1).content, why);
  }
});
test("a question the model can't answer still reaches staff", async () => { const { agent, store } = make({ model: script(says("I'm sorry, I can't send receipts.")) }); await say(agent, "send my last receipt"); assert.match(store.state.tasks[0].detail, /receipt/); });
test("true statements pass the checks", async () => {
  const { agent } = make(), desk = agent.deskFor("1"), ok = (t) => assert.equal(problemWith(t, { desk, done: new Set(), seen: new Set([600, 1140, 840]) }), "", t);
  ["We're open from 10:00 AM to 7:00 PM, Saturday until 2:00 PM.", "Skin consultation is ₹700 with Dr. Rao.", "I can't advise on paracetamol, but I can book a visit.", "हम सुबह 10 बजे खुलते हैं।", "Would you like to book a visit?", "The fee is Rs. 1,200."].forEach(ok);
});
test("booking a different day from the one asked for is questioned once", async () => {
  const b = (date) => calls(["book", { date, time: "10:00", name: "A", offer: "Skin consultation" }]); let { agent, store } = make({ model: script(b("2026-12-30"), b("2026-12-31"), says("You're booked on Thursday.")) }); await say(agent, "Thursday 10 AM, skin, my name is A"); assert.deepEqual(store.state.bookings.map((x) => x.date), ["2026-12-31"]);
  ({ agent, store } = make({ model: script(says("Thursday is hard. Is Wednesday fine?"), b("2026-12-30"), b("2026-12-30"), says("You're booked on Wednesday.")) })); await say(agent, "Thursday please"); await say(agent, "yes fine"); assert.deepEqual(store.state.bookings.map((x) => x.date), ["2026-12-30"]);
});
test("a customer who picks a time gets a booking, whatever the model's wording", async () => {
  const { agent, store } = make({ model: script(says("Lovely, see you tomorrow."), calls(["book", { date: day, time: "10:00", name: "A", offer: "Skin consultation" }]), says("You're booked for tomorrow at 10:00 AM.")) }); await say(agent, "tomorrow 10 AM for skin, I'm A"); assert.equal(store.state.bookings.length, 1);
});
test("a wrong date for a real booking is caught", () => {
  const { agent } = make(), desk = agent.deskFor("1"); desk.tools.book({ date: day, time: "10:00", name: "A", offer: "Skin consultation" }); const p = (t) => problemWith(t, { desk, done: new Set(["book"]), seen: new Set([600]) });
  assert.match(p("Your visit is booked for Tuesday, December 28th, 2026, at 10:00 AM."), /wrong/); for (const t of ["You're booked for Tuesday, 29 December at 10:00 AM.", "Booked: December 29, 2026 at 10:00.", "You're booked tomorrow at 10 AM."]) assert.equal(p(t), "", t);
});
test("model down or stuck: customer hears back and staff are told", async () => {
  for (const model of [script(new Error("down")), async () => says("You're booked!"), async () => calls(["nope", {}])]) { const { agent, store } = make({ model }); assert.match((await say(agent, "hi there")).reply, /asked our team/); assert.equal(store.state.tasks.filter((t) => t.type === "call").length, 1); }
});
test("emergencies skip the model, even when paused, and a second one is raised after the first is handled", async () => {
  const { agent, store } = make({ model: async () => { throw new Error("must not be called"); } }); store.customer("919800000001", "whatsapp"); store.setCustomer("919800000001", { paused: 1 });
  assert.match((await say(agent, "my father has chest pain")).reply, /112/); await say(agent, "chest pain again"); const u = () => store.state.tasks.filter((t) => t.type === "urgent"); assert.equal(u().length, 1); u()[0].done = true; await say(agent, "he is unconscious"); assert.equal(u().length, 2);
});
test("one customer can't see, move or cancel another's booking", async () => {
  const { agent, store } = make(), a = agent.deskFor("a"), b = agent.deskFor("b"); const r = a.tools.book({ date: day, time: "10:00", name: "A", offer: "Skin consultation" }); assert.ok(r.ok);
  assert.equal(b.tools.list_bookings().bookings.length, 0); assert.ok(b.tools.cancel_booking({ id: r.id }).error); assert.ok(b.tools.move_booking({ id: r.id, date: day, time: "11:00" }).error); assert.equal(store.state.bookings.length, 1);
  assert.ok(b.tools.book({ date: day, time: "10:00", name: "B", offer: "Skin consultation" }).error, "same doctor, same time"); assert.ok(b.tools.book({ date: day, time: "10:00", name: "B", offer: "Dental cleaning" }).ok, "another doctor is free");
});
test("breaks, holidays and blocked time are respected", () => {
  const { agent, store } = make({ pack: { holidays: ["2026-12-30"] } }), d = agent.deskFor("a"); assert.ok(!d.freeTimes(day, 30).some((m) => m >= 780 && m < 840)); assert.ok(d.freeTimes(day, 30).includes(840)); assert.equal(d.freeTimes("2026-12-30", 30).length, 0);
  store.state.blocks.push({ id: 1, date: day, from: "10:00", to: "12:00", who: "Dr. Rao" }); assert.ok(!d.freeTimes(day, 30, undefined, "Dr. Rao").includes(630)); assert.ok(d.freeTimes(day, 30, undefined, "Dr. Mehta").includes(630));
});
test("everything survives a restart", async () => {
  const f = join(dir, "a.db"); let store = openStore(f); let m = make({ store }); await say(m.agent, "book skin tomorrow 10 am"); await say(m.agent, "Asha"); assert.equal(store.state.bookings.length, 1); assert.ok(store.receive("w1", { id: "w1" }, 5)); store.close();
  store = openStore(f); m = make({ store }); assert.ok(!store.receive("w1", {}, 6)); assert.equal(store.waiting(0).length, 1); assert.match((await say(m.agent, "cancel my visit")).reply, /Asha/); await say(m.agent, "yes"); assert.equal(store.state.bookings.length, 0); store.forget("919800000001"); assert.equal(store.history("919800000001", 9).length, 0); store.close();
});
test("messages from one customer stay in order", async () => {
  let n = 0; const order = []; const model = async (m) => { const me = ++n; await new Promise((f) => setTimeout(f, me === 1 ? 40 : 1)); order.push(m.at(-1).content); return says("ok then"); }; const { agent } = make({ model }); await Promise.all([say(agent, "first"), say(agent, "second")]); assert.deepEqual(order, ["first", "second"]);
});
test("reminders: free text inside 24 hours, template after, staff job without one, nothing after STOP", async () => {
  for (const [wait, template, stopped, want] of [[0, 0, 0, "text"], [25, 1, 0, "template"], [25, 0, 0, "task"], [0, 0, 1, "none"]]) {
    const { agent, store, t } = make({ pack: { reminderTemplate: template ? { name: "r", language: "en" } : undefined } }); await say(agent, "book skin 2026"); agent.deskFor("919800000001").tools.book({ date: "2026-12-30", time: "10:00", name: "A", offer: "Skin consultation" }); if (stopped) await say(agent, "STOP");
    t.at = new Date("2026-12-29T11:00:00+05:30"); store.setCustomer("919800000001", { last_in: +t.at - wait * 36e5 }); const sent = []; const jobs = store.state.tasks.length;
    await agent.sendDue({ text: async () => sent.push("text"), template: async (...a) => { sent.push("template"); assert.deepEqual(a[3], ["A", "Sharma Clinic", "10:00 AM"]); } }); await agent.sendDue({ text: async () => sent.push("again") });
    assert.deepEqual(sent, want === "text" || want === "template" ? [want] : []); assert.equal(store.state.tasks.length - jobs, want === "task" ? 1 : 0);
  }
});

test("the running server: sign-in, signatures, repeats, buttons, voice notes, takeover", async () => {
  const sent = [], heard = []; const read = (q) => new Promise((f) => { const p = []; q.on("data", (c) => p.push(c)); q.on("end", () => f(Buffer.concat(p))); });
  const meta = createServer(async (q, r) => { const b = await read(q), base = `http://127.0.0.1:${meta.address().port}`; r.setHeader("content-type", "application/json");
    if (q.url === "/stt") { heard.push(b.toString()); return r.end('{"text":"I want a skin visit tomorrow"}'); } if (q.url === "/v26.0/voice1") return r.end(JSON.stringify({ url: `${base}/file`, file_size: 5 })); if (q.url === "/file") return r.end("OGG!!");
    assert.equal(q.headers.authorization, "Bearer tok"); const j = JSON.parse(b); if (!j.status) sent.push(j); r.end('{"messages":[{"id":"x"}]}'); });
  await new Promise((f) => meta.listen(0, "127.0.0.1", f)); const M = `http://127.0.0.1:${meta.address().port}`, port = 20000 + process.pid % 20000, U = `http://127.0.0.1:${port}`;
  const env = { ...process.env, PORT: port, DATA_FILE: join(dir, "s.db"), STAFF_PASSWORD: "test-password", AGENT_KEY: "k".repeat(20), WA_TOKEN: "tok", WA_NUMBER_ID: "55", WA_APP_SECRET: "sec", WA_VERIFY_TOKEN: "ver", WA_BASE: M, VOICE_URL: M, MODEL_URL: "", BUSINESS_FILE: "", NODE_NO_WARNINGS: "1" };
  const p = spawn(process.execPath, ["agent/server.js"], { env, stdio: ["ignore", "pipe", "inherit"] }); let logs = ""; p.stdout.on("data", (d) => logs += d);
  try {
    for (let i = 0; i < 60 && !(await fetch(U + "/health").catch(() => 0)); i++) await new Promise((f) => setTimeout(f, 50));
    const staff = { authorization: "Basic " + Buffer.from("staff:test-password").toString("base64"), "x-desk": "1", "content-type": "application/json" };
    const hook = (messages, secret = "sec", number = "55") => { const raw = JSON.stringify({ entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: number }, messages } }] }] }); return fetch(U + "/whatsapp", { method: "POST", body: raw, headers: { "x-hub-signature-256": "sha256=" + createHmac("sha256", secret).update(raw).digest("hex") } }).then((r) => r.status); };
    const until = async (n) => { for (let i = 0; i < 100 && sent.length < n; i++) await new Promise((f) => setTimeout(f, 20)); assert.equal(sent.length, n); return sent.at(-1); };
    const m = (id, text, more) => ({ id, from: "919800000009", type: "text", text: { body: text }, ...more });
    assert.equal(await (await fetch(U + "/whatsapp?hub.mode=subscribe&hub.verify_token=ver&hub.challenge=42")).text(), "42"); assert.equal((await fetch(U + "/whatsapp?hub.mode=subscribe&hub.verify_token=no&hub.challenge=42")).status, 403);
    assert.equal(await hook([m("a", "hi")], "wrong"), 401); assert.equal(await hook([m("a0", "hi")], "sec", "99"), 200);
    assert.equal(await hook([m("a", "hi")]), 200); const first = await until(1); assert.equal(first.to, "919800000009"); await hook([m("a", "hi")]);
    await hook([m("v", "", { type: "audio", text: undefined, audio: { id: "voice1" } })]); await until(2); assert.deepEqual(heard, ["OGG!!"]);
    await hook([m("b", "chest pain")]); const u = await until(3); assert.equal(u.type, "interactive"); assert.ok(u.interactive.action.buttons.every((b) => b.reply.title.length <= 20));
    await hook([m("i", "", { type: "image", text: undefined })]); assert.match((await until(4)).text.body, /asked our team/);
    assert.equal((await fetch(U + "/")).status, 401); assert.equal((await fetch(U + "/desk/data")).status, 401); assert.equal((await fetch(U + "/desk/pause", { method: "POST", headers: { authorization: staff.authorization }, body: "{}" })).status, 403);
    const post = (path, d) => fetch(U + path, { method: "POST", headers: staff, body: JSON.stringify(d) }); assert.equal((await post("/desk/reply", { customer: "919800000009", text: "This is Neha" })).status, 200); await until(5);
    await hook([m("c", "thanks")]); await new Promise((f) => setTimeout(f, 150)); assert.equal(sent.length, 5, "quiet once a person has taken over");
    const d = await (await fetch(U + "/desk/data", { headers: staff })).json(); assert.ok(d.tasks.some((t) => t.type === "urgent")); assert.equal(d.conversations.length, 1);
    assert.equal((await fetch(U + "/api/turn", { method: "POST", body: "{}" })).status, 401); const call = await (await fetch(U + "/api/turn", { method: "POST", headers: { authorization: "Bearer " + "k".repeat(20) }, body: JSON.stringify({ customer: "09800000009", text: "opening hours" }) })).json(); assert.match(call.reply, /open/);
    assert.ok(!/chest pain|Neha/.test(logs), "logs hold no customer words");
  } finally { p.kill(); meta.close(); }
});
