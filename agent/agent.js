// The agent itself: takes one customer message, returns the reply. WhatsApp, phone calls and the test page all use this.
import "../demo/engine.js";
const { createDesk, briefing, toolsFor, clock, hindiTimes } = globalThis.Marlow;
const HOUR = 36e5, minutesOf = (s) => { const [h, m = 0] = String(s).split(":").map(Number); return h * 60 + m; };

export const phone = (n) => { const d = String(n || "").replace(/\D/g, "").replace(/^0+/, ""); return d.length === 10 ? "91" + d : d; };

/* Talks to any server that speaks the OpenAI chat format: llama.cpp, vLLM, Ollama. */
export function openModel({ url, name = "default", key = "", timeout = 60000, thinking = false }) {
  return async (messages, tools) => {
    const r = await fetch(`${url.replace(/\/$/, "")}/chat/completions`, {
      method: "POST", signal: AbortSignal.timeout(timeout),
      headers: { "content-type": "application/json", ...(key && { authorization: `Bearer ${key}` }) },
      body: JSON.stringify({ model: name, messages, tools: tools.map(({ name, description, inputSchema }) => ({ type: "function", function: { name, description, parameters: inputSchema } })), temperature: 0.2, max_tokens: 400, chat_template_kwargs: { enable_thinking: thinking } }),
    });
    if (!r.ok) throw new Error(`Model server answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return (await r.json()).choices[0].message;
  };
}

const tidy = (t) => String(t || "").replace(/<think>[\s\S]*?(<\/think>|$)/g, "").replace(/\*\*|__|^#+\s*/gm, "").trim();
export const timesIn = (text) => [...String(text).matchAll(/(?<![\d:.,₹])(\d{1,2})(?:(?:[:.](\d{2}))?\s*(a\.?m\b|p\.?m\b|बजे|baje)|:(\d{2})(?!\d))/gi)].map((m) => {
  const h = +m[1], min = +(m[2] || m[4] || 0), mark = (m[3] || "").toLowerCase().replace(".", "");
  return mark === "am" ? [h % 12 * 60 + min] : mark === "pm" ? [(h % 12 + 12) * 60 + min] : [h * 60 + min, (h % 12 + 12) * 60 + min];
});

/* Small open models make mistakes, so the reply is checked against what really happened before a customer sees it. */
export function problemWith(text, { desk, done, seen }) {
  if (!text) return "Your reply was empty. Answer the customer.";
  const visits = desk.pack.kind === "visits";
  const booked = /\b(you'?re|you are|is|are|has been|have|i'?ve) (now |all |successfully )?(booked|confirmed|scheduled|registered|reserved|fixed|set for)\b|\byou'?re all set\b|\bbook (ho gaya|ho gayi|kar diya|kar di)\b|(बुक|कन्फर्म|कंफर्म|तय|रजिस्टर|दर्ज|पक्का|पक्की|फिक्स|शेड्यूल|निर्धारित|बुकिंग) (हो गई|हो गया|हो चुक|कर दिया|कर दी|कर ली|कर लिया|है)/i.test(text);
  if (booked && !done.has("book") && !done.has("move_booking") && !desk.bookings().length) return "You said something is booked, but book has not succeeded. Call book if you have the date, time and name. Otherwise ask for what is missing.";
  const on = booked && desk.bookings().length && text.match(/(?<!\d)(\d{1,2})(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?!\d)/i);
  if (on && !desk.bookings().some((b) => +b.date.slice(8) === +(on[1] || on[2]))) return `The date you gave is wrong. The booking is on ${desk.bookings().map((b) => `${desk.dayName(b.date)} (${b.date})`).join(" and ")}.`;
  if (/\b(is|been|have|i'?ve) cancell?ed\b|(रद्द|कैंसिल) (हो|कर) (गया|गई|दिया|दी)/i.test(text) && !done.has("cancel_booking") && desk.bookings().length) return "You said it is cancelled, but cancel_booking has not been called. Use list_bookings, then cancel_booking.";
  const known = new Set([...desk.offers.map((o) => o.fee), ...desk.faqs.flatMap((f) => (f.en.match(/\d[\d,]*/g) || []).map((x) => +x.replace(/,/g, "")))]);
  for (const m of text.matchAll(/(?:₹|\brs\.?|\binr)\s*(\d[\d,]*)|(\d[\d,]*)\s*(?:rupees|रुपये|रुपए|rupaye)/gi)) if (!known.has(+(m[1] || m[2]).replace(/,/g, ""))) return `${m[0].trim()} is not one of the listed fees. Use only the listed fees, or say the team will confirm.`;
  if (visits && /\b(paracetamol|crocin|dolo|ibuprofen|combiflam|amoxicillin|azithromycin|aspirin|cetirizine|disprin)\b|\d+\s*mg\b|पैरासिटामोल|क्रोसिन/i.test(text) && !/can'?t|cannot|not able|unable|नहीं|nahi/i.test(text)) return "Never suggest medicine. Say you can't advise on medicine, pass the question on with tell_team, and offer a visit.";
  const odd = timesIn(text).find((c) => !c.some((m) => seen.has(m)));
  if (odd) return `You mentioned ${clock(odd[0])}, which did not come from check_free_times. Call check_free_times and offer only the times it returns.`;
  return "";
}

/* What the model is shown. The training data is built with this same function, so practice matches the real job. */
export function context(desk, channel, past) {
  const facts = Object.entries(desk.state.captured).map(([k, v]) => `${k}: ${v}`).join("; ");
  const messages = [{ role: "system", content: briefing(desk, channel) + (facts ? `\nAlready noted about this customer: ${facts}.` : "") }];
  for (const m of past) { const role = m.role === "user" ? "user" : "assistant", last = messages.at(-1); if (last.role === role) last.content += "\n" + m.text; else messages.push({ role, content: m.text }); }
  return messages;
}

export function createAgent({ pack, store, model, now = () => new Date(), log = () => {}, guard = true, scriptedUrgent = true }) {
  const { state } = store, live = new Map(), queue = new Map();
  const nextId = () => (state.seq = (state.seq || 0) + 1);
  const blocked = (date, from, to, who) => {
    const [y, m, d] = date.split("-").map(Number), day = new Date(y, m - 1, d).getDay();
    const hit = (b) => (!b.who || !who || b.who === who) && from < minutesOf(b.to || "24:00") && minutesOf(b.from || "00:00") < to;
    return (pack.holidays || []).includes(date) || (pack.breaks || []).some((b) => (!b.days || b.days.includes(day)) && hit(b)) || state.blocks.some((b) => b.date === date && hit(b));
  };

  function deskFor(id, channel) {
    const c = store.customer(id, channel), was = live.get(id);
    if (was && now() - was.used < 6 * HOUR) { was.used = now(); return was; }
    // one customer's view of the shared records: engine.js filters everything by "customer"
    const mine = { captured: {} };
    for (const k of ["bookings", "tasks", "leads", "followups", "log"]) Object.defineProperty(mine, k, { get: () => state[k], set: (v) => { state[k] = v; }, enumerable: true });
    const desk = createDesk(pack, { now, lang: c.lang || pack.lang || "en", state: mine, customer: id, nextId, blocked });
    const l = { desk, used: now() }; live.set(id, l);
    for (const [k, v] of live) if (now() - v.used > 6 * HOUR) live.delete(k);
    return l;
  }

  async function think(desk, id, channel, text) {
    const done = new Set(), seen = new Set([pack.open, pack.close, pack.satClose].map((h) => h * 60));
    const see = (t) => timesIn(t).forEach((c) => c.forEach((m) => seen.add(m)));
    desk.offers.forEach((o) => see(o.when)); desk.faqs.forEach((f) => see(f.en));
    const past = store.history(id, 24, +now() - 72 * HOUR); past.filter((m) => m.role !== "user").forEach((m) => see(m.text));
    desk.bookings().forEach((b) => seen.add(b.time));
    const tools = toolsFor(desk), messages = context(desk, channel, past);

    const asked = past.filter((m) => m.role === "user").map((m) => desk.brain.day(m.text)).findLast(Boolean); let queried = false;
    // models often turn "Thursday" into the wrong date, so a mismatch is questioned once before anything is booked
    const wrongDay = (name, d) => { if (!guard || queried || !/^(book|move_booking)$/.test(name) || !asked || !d?.date || d.date === asked) return; queried = true; return { error: `The customer asked for ${desk.dayName(asked)}, which is ${asked}, not ${d.date}. Use ${asked}, unless they have since agreed to ${d.date}.` }; };
    for (let round = 0, warned = 0, nudged = false; round < 8; round++) {
      const m = await model(messages, tools);
      if (m.tool_calls?.length) {
        messages.push({ role: "assistant", content: m.content || "", tool_calls: m.tool_calls });
        for (const call of m.tool_calls.slice(0, 6)) {
          const t = tools.find((x) => x.name === call.function?.name); let out;
          try { const raw = call.function.arguments; const d = typeof raw === "string" ? JSON.parse(raw || "{}") : raw; out = t ? wrongDay(t.name, d) || t.execute(d) : { error: "There is no such tool." }; } catch { out = { error: "Those arguments weren't valid. Try again." }; }
          if (!out.error) done.add(call.function.name);
          if (call.function?.name === "check_free_times") { out.days?.forEach((d) => d.free.forEach((f) => seen.add(minutesOf(f)))); see(text); }
          desk.bookings().forEach((b) => seen.add(b.time));
          log("tool", { name: call.function?.name, ok: !out.error });
          messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(out) });
        }
        continue;
      }
      const reply = tidy(m.content), chose = guard && !nudged && timesIn(text).length && !["book", "move_booking", "check_free_times"].some((k) => done.has(k)) && !desk.bookings().length;
      // wording checks can miss a phrase, so when a customer names a time and nothing was booked or looked up, always ask
      const problem = guard ? problemWith(reply, { desk, done, seen }) || (chose && (nudged = true) ? "The customer named a time, but nothing is booked yet. If you know the day, time and name, call book now. If something is missing, ask for it, and don't suggest it's done." : "") : "";
      if (!problem) {
        // "I can't help with that" must still reach a person, even if the model forgot to pass it on
        const looked = ["tell_team", "check_free_times", "book", "move_booking", "cancel_booking"].some((k) => done.has(k));
        if (guard && !looked && /\b(can'?t|cannot|not able|unable|don'?t (have|know)|not sure)\b|नहीं (कर |भेज |दे |बता )?(सकत|पता|जानत)|जानकारी नहीं/i.test(reply)) desk.tools.tell_team({ kind: "question", summary: `"${text}"` });
        return reply;
      }
      log("caught", { problem });
      if (++warned > 2) break;
      messages.push({ role: "assistant", content: reply || "..." }, { role: "user", content: `[Automatic check, not the customer: ${problem} Then write the corrected reply only.]` });
    }
    return "";
  }

  async function answer({ customer: id, channel = "whatsapp", text }) {
    text = hindiTimes(text || "").trim().slice(0, 2000); if (!id || !text) return { reply: "", choices: [] };
    const c = store.customer(id, channel), at = +now(), { desk } = deskFor(id, channel);
    const hi = /[\u0900-\u097F]/.test(text); if (hi) desk.lang = "hi"; else if (/[a-z]{3}/i.test(text)) desk.lang = "en";
    const L = (en, h) => desk.lang === "hi" ? h : en;
    store.say(id, "user", text, channel, at); store.setCustomer(id, { lang: desk.lang, ...(channel === "whatsapp" && { last_in: at, channel }) });
    const finish = (reply, choices = []) => {
      if (reply) store.say(id, "agent", reply, channel, +now());
      store.setCustomer(id, { captured: desk.state.captured, name: desk.state.captured.Name }); store.save();
      return { reply, choices };
    };
    if (/^(stop|unsubscribe|बंद करो)[.!]?$/i.test(text)) { store.setCustomer(id, { stopped: 1 }); return finish(L("Done. You won't get reminders or follow-ups from us. Write START to turn them back on.", "ठीक है। अब आपको याद दिलाने वाले संदेश नहीं आएँगे। फिर से चाहिए तो START लिखें।")); }
    if (/^start$/i.test(text) && c.stopped) { store.setCustomer(id, { stopped: 0 }); return finish(L("Reminders are on again. How can I help?", "याद दिलाने वाले संदेश फिर चालू हैं। मैं कैसे मदद करूँ?")); }

    // an emergency never waits for the model, even while a person has taken over the chat
    if (scriptedUrgent && desk.brain.urgent(text)) return finish(...desk.brain(text));
    if (c.paused && channel === "whatsapp") return finish("");
    if (store.received(id, at - HOUR) > (pack.maxPerHour || 60)) return finish("");
    if (!model) return finish(...desk.brain(text));
    try { const reply = await think(desk, id, channel, text); if (reply) return finish(reply); } catch (e) { log("model", { error: e.message }); }
    desk.tools.tell_team({ kind: "call", summary: `The agent couldn't answer: "${text}"` });
    return finish(L("I want to get this right, so I've asked our team to reply to you.", "मैं आपको सही जवाब देना चाहती हूँ, इसलिए मैंने टीम से कहा है कि आपसे बात करें।"));
  }

  /* messages from one customer are handled in order; different customers don't wait for each other */
  const turn = (m) => { const p = (queue.get(m.customer) || Promise.resolve()).then(() => answer(m)); const quiet = p.catch(() => {}); queue.set(m.customer, quiet); quiet.then(() => { if (queue.get(m.customer) === quiet) queue.delete(m.customer); }); return p; };

  /* Reminders and follow-ups that are due. WhatsApp allows free text only within 24 hours of the customer's last message;
     after that it needs a template Meta has approved, and without one the message becomes a job for staff. */
  async function sendDue(send) {
    const today = deskFor("staff", "").desk.key(now()), h = now().getHours(); let sent = 0;
    if (h < pack.open || h >= Math.min(pack.close, 20)) return 0;
    for (const f of state.followups.filter((x) => x.date && x.date <= today)) {
      state.followups = state.followups.filter((x) => x !== f);
      const c = f.customer && store.customer(f.customer), b = state.bookings.find((x) => x.id === f.ref);
      const task = (title) => state.tasks.push({ id: nextId(), type: "call", title, detail: `${f.who}: ${f.text}`.slice(0, 300), at: now(), done: false, customer: f.customer });
      if (!c || c.stopped || new Date(today) - new Date(f.date) > 864e5) { store.save(); continue; }
      if (/a person calls/.test(f.why)) task("Call this customer today");
      else if (c.channel !== "whatsapp" || !send) task(`${f.why}: send this`);
      else try {
        const open = now() - c.last_in < 24 * HOUR - 6e5, t = /^Reminder/.test(f.why) && b && pack.reminderTemplate;
        if (open) await send.text(f.customer, f.text);
        else if (t) await send.template(f.customer, t.name, t.language || "en", [b.name, pack.name, clock(b.time)]);
        else { task(`${f.why}: send this`); store.save(); continue; }
        store.say(f.customer, "agent", f.text, "whatsapp", +now()); sent++;
      } catch (e) { log("send", { error: e.message }); task(`${f.why}: sending failed, please contact them`); }
      store.save();
    }
    return sent;
  }
  return { turn, sendDue, deskFor: (id) => deskFor(id, "").desk, blocked };
}
