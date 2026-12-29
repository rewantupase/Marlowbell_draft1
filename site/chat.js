{
// Fill in one of these before sharing the page. WhatsApp: country code and number, digits only.
const CONTACT = { whatsapp: "", email: "" };
const $ = (id) => document.getElementById(id);

// Live demo: a small rule-based agent for a made-up clinic. It runs in the browser and sends nothing.
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SERVICES = [["Check-up", 30, /check.?up|exam/], ["Cleaning", 30, /clean|polish/], ["Filling", 60, /filling|cavity/], ["Whitening", 60, /whiten/]];
const MENU = ["Book a visit", "Cancel a visit", "Opening hours", "Talk to a person"];
const hm = (m) => `${String(m / 60 | 0).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function createAgent(tell, now = () => new Date()) {
  let service, day, time, step, visits = [], flagged = false;
  const clear = () => { service = day = time = step = undefined; };
  const dateOf = (offset) => { const d = now(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + offset); return d; };
  const label = (o) => o === 0 ? "Today" : o === 1 ? "Tomorrow" : `${DAYS[dateOf(o).getDay()]} ${dateOf(o).getDate()}`;
  const said = (o) => o < 2 ? label(o).toLowerCase() : `on ${label(o)}`;
  const free = (o, minutes) => {
    const d = dateOf(o), end = [0, 1080, 1080, 1080, 1080, 1080, 780][d.getDay()], list = [];
    const from = o === 0 ? now().getHours() * 60 + now().getMinutes() + 30 : 0;
    const busy = (m) => (d.getDate() * 7 + m / 30 * 5) % 3 === 0 || visits.some((v) => v.day === o && m >= v.time && m < v.time + v.service[1]);
    for (let m = 540; m + minutes <= end; m += 30) {
      if (m >= from && !busy(m) && (minutes < 60 || !busy(m + 30))) list.push(m);
    }
    return list;
  };
  const openDays = (minutes) => [0, 1, 2, 3, 4, 5, 6].filter((o) => free(o, minutes).length);
  const findDay = (t) => {
    if (/\btoday\b/.test(t)) return 0;
    if (/\b(tomorrow|tmrw)\b/.test(t)) return 1;
    const m = t.match(/\b(sun|mon|tue|wed|thu|fri|sat)(s|r|rs|nes|ur)?(day)?s?\b/);
    return m ? (DAYS.findIndex((d) => d.toLowerCase() === m[1]) - now().getDay() + 7) % 7 : undefined;
  };
  const findTime = (t) => {
    const m = t.match(/\b(\d{1,2})[:.](\d{2})\s*(am|pm)?\b/) || t.match(/\b(\d{1,2})()\s*(am|pm)\b/) || t.match(/\bat (\d{1,2})()()\b/) || (step === "time" && t.match(/^(\d{1,2})()()$/));
    if (!m) return undefined;
    let h = +m[1];
    if (m[3] === "pm" && h < 12) h += 12;
    if (!m[3] && h < 8) h += 12;
    return h < 24 && +m[2] < 60 ? h * 60 + +m[2] : undefined;
  };
  const spread = (list) => list.length < 5 ? list : [0, 1, 2, 3].map((i) => list[Math.round(i * (list.length - 1) / 3)]);

  function next() { // ask for whatever is still missing
    if (!service) { step = "service"; return ["What would you like to come in for?", SERVICES.map((s) => s[0])]; }
    const what = service[0].toLowerCase(), days = openDays(service[1]).slice(0, 5).map(label);
    if (day === undefined) { step = "day"; return [`Which day suits you for a ${what}?`, days]; }
    const list = free(day, service[1]);
    if (!list.length) {
      const closed = dateOf(day).getDay() === 0, was = label(day); day = time = undefined; step = "day";
      return [closed ? "We're closed on Sundays. Which other day suits you?" : `${was} has no free times left. Which other day suits you?`, days];
    }
    if (time === undefined) { step = "time"; return [`These times are free ${said(day)}. Which suits you?`, spread(list).map(hm)]; }
    if (!list.includes(time)) {
      const near = [...list].sort((a, b) => Math.abs(a - time) - Math.abs(b - time)).slice(0, 3).sort((a, b) => a - b), asked = hm(time);
      time = undefined; step = "time";
      return [`${asked} isn't free ${said(day)}. The closest times are ${near.map(hm).join(", ")}.`, near.map(hm)];
    }
    step = "name";
    return [`${label(day)} at ${hm(time)} works for a ${what}. What name should I book it under?`, []];
  }

  function reply(text) {
    const t = text.toLowerCase().trim();
    const wantsOther = findTime(t) !== undefined || /\b(today|tomorrow|\w+day)\b/.test(t) || /\b(another|different|other) (day|time)\b/.test(t);
    if (/\b(pain\w*|hurt\w*|ach(e|es|ing)|\w+ache|bleed\w*|swell\w*|swollen|emergency|broke\w*|knocked)\b/.test(t)) {
      if (!flagged) tell("Urgent: call this patient", `"${text}"`, true);
      flagged = true; clear(); service = SERVICES[0];
      const first = openDays(30)[0], at = free(first, 30)[0];
      return [`I'm sorry to hear that. I've marked this as urgent so the team can call you.\n\nIf you have trouble breathing or swallowing, or swelling that's spreading, contact emergency services now.\n\nThe earliest visit is ${said(first)} at ${hm(at)}. Would you like it?`, [`${label(first)} at ${hm(at)}`, "Another day", "Just call me"]];
    }
    if (/^(menu|start over|restart)\b/.test(t)) { clear(); return ["No problem. How can I help?", MENU]; }
    if (step === "name" && !wantsOther) {
      if (/^(no|stop|cancel|back|never ?mind)\b/.test(t)) { clear(); return ["No problem, I haven't booked anything. How can I help?", MENU]; }
      const name = text.trim().replace(/^(my name is|my name's|i am|i'm|it's|this is|under)\s+/i, "").replace(/[.!]+$/, "").slice(0, 40);
      if (!/\p{L}/u.test(name) || /\?/.test(name)) return ["What name should I put on the visit?", []];
      const v = { service, day, time, name }; visits.push(v); clear();
      tell(`New visit: ${label(v.day)}, ${hm(v.time)}`, `${name}, ${v.service[0].toLowerCase()}, ${v.service[1]} minutes`);
      return [`You're booked, ${name}: ${v.service[0].toLowerCase()} ${said(v.day)} at ${hm(v.time)}. Message here if you need to change it.`, ["Cancel a visit", "Opening hours"]];
    }
    if (step === "cancel") {
      const v = visits[visits.length - 1]; clear();
      if (/^(yes|yeah|yep|ok|okay|sure|please|cancel)\b/.test(t)) {
        visits.pop();
        tell(`Cancelled: ${label(v.day)}, ${hm(v.time)}`, `${v.name}, ${v.service[0].toLowerCase()}. The time is free again.`);
        return ["Done, it's cancelled. Would you like a new time?", ["Book a visit", "No, thanks"]];
      }
      if (/^(no|keep)\b/.test(t)) return ["Okay, nothing has changed. Anything else?", MENU];
    }
    if (/\b(person|human|someone|call me|call back|receptionist)\b/.test(t)) {
      clear();
      if (!flagged) tell("Please call back", `"${text}"`);
      return [flagged ? "The team has your message and will call you." : "I've asked the team to call you. In the real one, they'd see your number.", MENU];
    }
    if (/\b(cancel\w*|resched\w*|change|move|can't (make|come)|cannot (make|come))\b/.test(t)) {
      clear();
      const v = visits[visits.length - 1];
      if (!v) return ["You don't have a visit booked yet. Shall I find you a time?", MENU];
      step = "cancel";
      return [`You have a ${v.service[0].toLowerCase()} ${said(v.day)} at ${hm(v.time)}. Shall I cancel it?`, ["Yes, cancel it", "Keep it"]];
    }
    if (/\b(price\w*|cost\w*|how much|insurance|pay\w*)\b/.test(t)) {
      tell("Question for the team", `"${text}"`);
      return ["I don't want to guess a price, so I've passed your question to the team. Shall I find you a time while you wait?", ["Book a visit", "No, thanks"]];
    }
    if (/\b(antibiotic\w*|medicine\w*|painkiller\w*|ibuprofen|paracetamol|dose|diagnos\w*|infect\w*)\b/.test(t)) {
      tell("Question for the dentist", `"${text}"`);
      return ["I can't give medical advice, so I've passed this to the team. Would you like to see the dentist?", ["Book a visit", "Talk to a person"]];
    }
    if (/\b(hours?|open|close[sd]?|opening)\b/.test(t)) return ["We're open Monday to Friday 09:00 to 18:00, and Saturday 09:00 to 13:00. We're closed on Sunday.", ["Book a visit", "Talk to a person"]];
    if (/^(no|no,? thanks?|thanks?|thank you|bye|that's all)\b/.test(t)) { clear(); return ["You're welcome. Message here any time.", MENU]; }

    const s = SERVICES.find((x) => x[2].test(t)), d = findDay(t), h = findTime(t);
    if (/\b(another|different|other) (day|time)\b/.test(t)) { time = undefined; if (/day/.test(t)) day = undefined; return next(); }
    if (s || d !== undefined || h !== undefined || /\b(book\w*|appointment\w*|visit|slot|available|see (a|the) dentist)\b/.test(t)) {
      if (s) service = s;
      if (d !== undefined) { if (d !== day) time = undefined; day = d; }
      if (h !== undefined) time = h;
      return next();
    }
    if (step === "service" || step === "day" || step === "time") { const [q, o] = next(); return [`Sorry, I didn't catch that. ${q}`, o]; }
    if (/^(hi|hello|hey|good (morning|afternoon|evening))\b/.test(t)) return ["Hello! How can I help?", MENU];
    tell("Question for the team", `"${text}"`);
    return ["I'm not sure about that one, so I've passed it to the team. Can I help with anything else?", MENU];
  }
  const seed = () => { const o = openDays(60).find((x) => x > 0); visits.push({ service: SERVICES[2], day: o, time: free(o, 60)[0], name: "Meera Nair" }); };
  return { reply, seed };
}

const clockNow = () => { const d = new Date(); return hm(d.getHours() * 60 + d.getMinutes()); };
const opts = document.createElement("div"); opts.className = "opts"; opts.id = "opts";
let agent, turn = 0;
const bottom = () => { $("talk").scrollTop = $("talk").scrollHeight; };
function bubble(text, me) {
  if (!me) for (const x of $("talk").querySelectorAll(".me")) x.classList.add("read");   // two blue ticks once it has replied
  const d = document.createElement("div"), s = document.createElement("span"), t = document.createElement("time");
  d.className = me ? "m me" : "m"; s.textContent = text; t.textContent = clockNow(); d.append(s, t); $("talk").append(d); bottom();
  return d;
}
function options(list) {
  opts.className = "opts" + (list.length > 3 ? " two" : "");
  opts.replaceChildren(...list.map((o) => { const b = document.createElement("button"); b.type = "button"; b.textContent = o; b.onclick = () => { say(o); $("msg").focus({ preventScroll: true }); }; return b; }));
  $("talk").append(opts); bottom();
}
function tell(title, detail, hot) {
  $("sees").querySelector("p")?.remove();
  const d = document.createElement("div"), b = document.createElement("b");
  if (hot) d.className = "hot";
  b.textContent = title; d.append(b, detail); $("sees").prepend(d);
}
function say(text) {
  if (!text.trim()) return;
  const mine = ++turn;
  bubble(text, true); options([]);
  const [answer, choices] = agent.reply(text);
  setTimeout(() => {
    if (mine !== turn) return;
    $("state").textContent = "typing…"; const wait = bubble("…"); wait.classList.add("live");
    setTimeout(() => {
      if (mine === turn) $("state").textContent = "online"; else return wait.remove();
      wait.classList.remove("live"); wait.firstChild.textContent = answer; options(choices);
    }, 700);
  }, 350);
}
function start(name, first) {
  turn++; $("state").textContent = "online";
  for (const b of $("picks").children) b.setAttribute("aria-pressed", b.dataset.name === name);
  const day = document.createElement("p"); day.className = "day"; day.textContent = "Today"; $("talk").replaceChildren(day);
  const empty = document.createElement("p"); empty.textContent = "Nothing yet. Book a visit and it appears here."; $("sees").replaceChildren(empty);
  agent = createAgent(tell);
  if (name === "Cancel a visit") agent.seed();
  bubble("Hi, this is the automated front desk at Sample Dental Clinic. How can I help?");
  first ? say(first) : options(MENU);
}
for (const [name, first] of [["Book a cleaning", "Hi, do you have anything for a cleaning this week?"], ["Cancel a visit", "I can't make it to my visit, sorry"], ["Tooth pain", "My tooth has been hurting since last night"]]) {
  const b = document.createElement("button"), t = document.createElement("strong"), q = document.createElement("span");
  b.type = "button"; b.dataset.name = name; t.textContent = name; q.textContent = first; b.append(t, q);
  b.onclick = () => start(name, first); $("picks").append(b);
}
$("again").onclick = () => start();
$("write").onsubmit = (e) => { e.preventDefault(); const t = $("msg").value; $("msg").value = ""; say(t); };
start();

$("form").onsubmit = (e) => {
  e.preventDefault();
  const text = encodeURIComponent(`Hi, I'd like to hear about the Marlowbell pilot. Business: ${$("clinic").value.trim()}, ${$("city").value.trim()}.`);
  if (CONTACT.whatsapp) location.href = `https://wa.me/${CONTACT.whatsapp}?text=${text}`;
  else if (CONTACT.email) location.href = `mailto:${CONTACT.email}?subject=Marlowbell%20pilot&body=${text}`;
  else $("status").textContent = "This page is a draft, so messages can't be sent yet.";
};
}
