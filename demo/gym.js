{
const $ = (i) => document.getElementById(i), G = Gym;
const el = (t, d = {}, ...k) => { const e = Object.assign(document.createElement(t), d); e.append(...k.flat().filter((x) => x != null)); return e; };
const now = () => G.key(new Date()), nice = (k) => G.date(k).toLocaleDateString("en-IN", { day: "numeric", month: "short" }), rs = (n) => "₹" + Number(n).toLocaleString("en-IN"), days = (n) => `${n} day${n === 1 ? "" : "s"}`;
const KEY = "marlowbell-gym-1"; let D; try { D = JSON.parse(localStorage.getItem(KEY)); } catch {} if (!D?.members) D = G.sample(now());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch {} };
let view = "today", filter = "All", open = null, on = D.members[1]?.id ?? D.members[0].id, tab = "workout", lift = {}, timer;
const note = (t) => { $("note").textContent = t; $("note").hidden = false; clearTimeout(timer); timer = setTimeout(() => $("note").hidden = true, 4000); };
const by = (list, id) => list.find((x) => x.id === id), member = (id) => by(D.members, id), planOf = (m) => by(D.plans, m.plan), passOf = (m) => by(D.passes, m.pass);
const btn = (t, f, c = "") => el("button", { type: "button", textContent: t, className: c, onclick: f });
const opts = (s, list, v) => { s.replaceChildren(...list.map((x) => el("option", { value: x.id ?? x, textContent: x.name ?? x }))); if (v !== undefined) s.value = v; return s; };
const changed = () => { save(); draw(); };

const tagFor = (s) => s.expired ? ["Expired", "expired"] : s.due ? [s.left ? `Ends in ${days(s.left)}` : "Ends today", "due"] : s.away ? [`Away ${days(s.since)}`, "away"] : s.fresh ? ["New", "new"] : ["On track", ""];
const tag = (s) => { const [t, c] = tagFor(s); return el("span", { className: "tag " + c, textContent: t }); };
const FILTERS = { All: () => true, New: (s) => s.fresh, Away: (s) => s.away, "Renewal due": (s) => s.due };

function message(m, why) {
  const n = m.name.split(" ")[0], s = G.status(m, now());
  $("m-title").textContent = `Message ${m.name}`;
  $("m-text").value = why === "hello" ? `Hi ${n}, how is training going at ${D.gym}? Reply here if you'd like ${m.trainer} to change anything in your plan.` : why === "away" ? `Hi ${n}, we haven't seen you at ${D.gym} for ${days(s.since)}. Want to come in this week? Reply with a day and ${m.trainer} will be ready for you.` : why === "expired" ? `Hi ${n}, your ${D.gym} membership ended on ${nice(m.paidTill)}. Reply here and we'll restart it with your plan as you left it.` : `Hi ${n}, your ${D.gym} membership ends ${s.left ? `on ${nice(m.paidTill)}` : "today"}. Reply RENEW to carry on without a break.`;
  $("m-copy").onclick = async () => { let ok = true; try { await navigator.clipboard.writeText($("m-text").value); } catch { ok = false; $("m-text").select(); try { ok = document.execCommand("copy"); } catch {} } if (!ok) return note("Couldn't copy. Select the text and copy it yourself."); if (G.status(m, now()).due || G.status(m, now()).away) m.messaged = now(); $("d-msg").close(); changed(); note("Copied. Anyone on the list stays off it for three days."); };
  $("d-msg").showModal();
}
const renew = (m) => { const p = passOf(m); if (!confirm(`Renew ${m.name} for ${p.months} month${p.months > 1 ? "s" : ""} at ${rs(p.price)}? Do this once they've paid.`)) return; G.renew(m, p, now()); changed(); note(`${m.name} is paid until ${nice(m.paidTill)}.`); };
const show = (id) => { open = on = id; location.hash = "members"; go("members"); $("detail").scrollIntoView({ block: "nearest" }); };

const mini = (l) => { const top = Math.max(1, ...l); return el("span", { className: "mini", ariaHidden: "true" }, l.map((n) => { const i = el("i"); i.style.height = n / top * 100 + "%"; return i; })); };
function drawToday() {
  const t = now(), S = D.members.map((m) => ({ m, s: G.status(m, t) })), n = (f) => S.filter(({ s }) => f(s)).length;
  $("counts").replaceChildren(...[["Active members", n((s) => !s.expired), "All", 0, Array.from({ length: 10 }, (_, i) => { const d = G.plus(t, i - 9); return D.members.filter((m) => m.visits.includes(d)).length; })], ["New in two weeks", n((s) => s.fresh), "New"], [`Away ${G.AWAY} days or more`, n((s) => s.away), "Away", 1], ["Renewals due", n((s) => s.due), "Renewal due", 1]].map(([label, x, f, hot, bars]) => el("button", { type: "button", className: bars ? "key" : hot && x ? "hot" : "", title: bars ? "Check-ins over the last ten days" : "", onclick: () => { filter = f; open = null; location.hash = "members"; go("members"); } }, bars ? mini(bars) : null, el("b", { textContent: x }), label)));
  const list = G.attention(D.members, t);
  $("attention").replaceChildren(...(list.length ? list.map(({ m, s, why }) => el("div", { className: "row" }, avatar(m.name), el("div", { className: "grow" }, el("b", { textContent: m.name }), el("span", { textContent: why === "away" ? `Last came ${s.since} days ago. ${m.trainer} trains them.` : why === "expired" ? `Membership ended ${nice(m.paidTill)}` : `Membership ends ${s.left ? `in ${days(s.left)}` : "today"}` })), el("div", { className: "act" }, btn("Message", () => message(m, why)), why === "away" ? btn("Open", () => show(m.id)) : btn("Renew", () => renew(m))))) : [el("p", { className: "soft", textContent: "Nobody needs a nudge today." })]));
  const here = S.filter(({ s }) => s.here);
  $("here").replaceChildren(...(here.length ? here.map(({ m }) => { const k = Object.values(m.logs).filter((l) => l.at(-1)?.d === t).length; return el("div", { className: "row" }, avatar(m.name), el("div", { className: "grow" }, el("b", { textContent: m.name }), el("span", { textContent: k ? `${k} exercise${k > 1 ? "s" : ""} logged` : planOf(m).name })), btn("Open", () => show(m.id))); }) : [el("p", { className: "soft", textContent: "Check-ins show up here." })]));
}
function drawMembers() {
  const t = now(), q = $("find").value.trim().toLowerCase();
  $("filter").replaceChildren(...Object.keys(FILTERS).map((f) => { const b = btn(f, () => { filter = f; drawMembers(); }); b.setAttribute("aria-pressed", f === filter); return b; }));
  const list = D.members.filter((m) => m.name.toLowerCase().includes(q) && FILTERS[filter](G.status(m, t))).sort((a, b) => a.name.localeCompare(b.name));
  $("list").replaceChildren(list.length ? el("table", {}, el("thead", {}, el("tr", {}, ["Member", "Status", "Last visit", "Plan", "Trainer"].map((h, i) => el("th", { textContent: h, className: i > 2 ? "wide" : "" })))), el("tbody", {}, list.map((m) => { const s = G.status(m, t); return el("tr", { className: open === m.id ? "on" : "", onclick: () => { open = on = m.id; draw(); $("detail").scrollIntoView({ block: "nearest" }); } }, el("td", {}, el("div", { className: "who" }, avatar(m.name), btn(m.name))), el("td", {}, tag(s)), el("td", { textContent: s.here ? "Today" : m.visits.length ? nice(m.visits.at(-1)) : "Not yet" }), el("td", { className: "wide", textContent: planOf(m).name }), el("td", { className: "wide", textContent: m.trainer })); }))) : el("p", { className: "soft", style: "padding:16px", textContent: "Nobody matches." }));
  const m = member(open); $("detail").hidden = !m; if (!m) return; const s = G.status(m, t);
  const pick = (label, list, k) => el("label", { className: "field" }, label, (() => { const x = opts(el("select"), list, m[k]); x.onchange = () => { m[k] = x.value; if (k === "plan") m.next = 0; changed(); }; return x; })());
  $("detail").replaceChildren(el("div", { className: "h" }, el("h2", { textContent: m.name }), el("div", { className: "act" }, btn("Message", () => message(m, s.expired ? "expired" : s.due ? "due" : s.away ? "away" : "hello")), btn("Renew", () => renew(m)))),
    el("dl", { className: "facts" }, [["Goal", m.goal], ["Joined", nice(m.joined)], ["Membership", `${passOf(m).name}, ${s.expired ? "ended" : "until"} ${nice(m.paidTill)}`], ["Phone", m.phone || "Not added"]].map(([a, b]) => el("div", {}, el("dt", { textContent: a }), el("dd", { textContent: b })))),
    el("div", { className: "split" }, el("div", {}, el("h2", { textContent: "Visits each week" }), weeks(m)), el("div", { className: "lift" }, el("h2", { textContent: "Weight lifted" }), chart(m, () => draw()))),
    el("div", { className: "split", style: "grid-template-columns:repeat(auto-fit,minmax(180px,1fr))" }, pick("Workout plan", D.plans, "plan"), pick("Trainer", D.trainers, "trainer")),
    el("label", { className: "field" }, "Trainer's note, the member sees this", el("textarea", { className: "note", id: "tnote", maxLength: 300, value: m.note, onchange: (e) => { m.note = e.target.value.trim(); save(); drawPhone(); note("Note saved."); } })));
}
function weeks(m) { const w = G.visitsPerWeek(m, now()), top = Math.max(4, ...w.map((x) => x.n)); return el("div", { className: "weeks" }, w.map((x, i) => { const b = el("i"); b.style.height = x.n / top * 62 + "%"; return el("div", {}, String(x.n), b, el("small", { textContent: i === 0 || i === 4 ? nice(x.start) : i === 7 ? "Now" : "\u00a0" })); })); }
function chart(m, redraw) {
  const names = Object.keys(m.logs).filter((k) => m.logs[k].some((x) => x.kg)); if (!names.length) return el("p", { className: "soft", textContent: "Shows after the first logged workout." });
  if (!names.includes(lift[m.id])) lift[m.id] = names.sort((a, b) => m.logs[b].length - m.logs[a].length)[0];
  const l = m.logs[lift[m.id]], sel = opts(el("select", { onchange: () => { lift[m.id] = sel.value; redraw(); } }), Object.keys(m.logs).filter((k) => m.logs[k].some((x) => x.kg)).sort(), lift[m.id]); sel.setAttribute("aria-label", "Exercise");
  const lo = Math.min(...l.map((x) => x.kg)), hi = Math.max(...l.map((x) => x.kg)), a = G.gap(l[0].d, l.at(-1).d) || 1, X = (x) => 8 + G.gap(l[0].d, x.d) / a * 244, Y = (x) => 88 - (x.kg - lo) / (hi - lo || 1) * 58;
  const ns = "http://www.w3.org/2000/svg", s = (t, o, text) => { const e = document.createElementNS(ns, t); for (const k in o) e.setAttribute(k, o[k]); if (text) e.textContent = text; return e; };
  const f = l[0], z = l.at(-1), svg = s("svg", { viewBox: "0 0 260 120", role: "img", "aria-label": `${lift[m.id]}: ${f.kg} kg on ${nice(f.d)}, ${z.kg} kg on ${nice(z.d)}` });
  svg.append(s("path", { d: "M8 98H252", stroke: "#e4dfe1" }));
  if (l.length > 1) svg.append(s("path", { d: "M" + l.map((x) => `${X(x).toFixed(1)} ${Y(x).toFixed(1)}`).join("L"), fill: "none", stroke: "#8a1034", "stroke-width": 2.5, "stroke-linejoin": "round" }));
  const T = (x, y, t, anchor, bold) => svg.append(s("text", { x, y, "font-size": 13, "text-anchor": anchor, fill: bold ? "#1f1a1d" : "#5f575b", "font-weight": bold ? 600 : 400 }, t));
  const zx = l.length > 1 ? X(z) : 8; svg.append(s("circle", { cx: zx, cy: Y(z), r: 4.5, fill: "#8a1034" })); T(l.length > 1 ? 252 : 8, Y(z) - 10, `${z.kg} kg`, l.length > 1 ? "end" : "start", 1); T(8, 115, l.length > 1 ? `${nice(f.d)}, ${f.kg} kg` : nice(f.d), "start"); if (l.length > 1) { T(252, 115, nice(z.d), "end"); }
  return el("div", { className: "lift" }, sel, svg);
}
function drawPlans() {
  $("plans").replaceChildren(...D.plans.map((p) => { const users = D.members.filter((m) => m.plan === p.id).length, box = el("div", { className: "panel plan" });
    const read = () => box.replaceChildren(el("div", { className: "h" }, el("div", {}, el("h2", { textContent: p.name, style: "margin:0" }), el("p", { className: "soft", textContent: `${users} member${users === 1 ? "" : "s"}` })), btn("Edit", edit)), el("div", { className: "days2" }, p.days.map((d) => el("div", {}, el("b", { textContent: d.name }), el("ol", {}, d.moves.map((m) => el("li", {}, el("span", { textContent: m.name }), el("span", { textContent: `${m.sets} × ${m.reps}` }))))))));
    const edit = () => { const name = el("input", { value: p.name, maxLength: 50 }), text = el("textarea", { rows: 6, value: G.writePlan(p.days), spellcheck: false }), bad = el("p", { className: "bad" });
      bad.setAttribute("role", "alert");
      box.replaceChildren(el("label", { className: "field", style: "margin-top:0" }, "Plan name", name), el("label", { className: "field" }, "One day per line, such as Push: Bench press 4x6, Push-up 3x10", text), bad, el("div", { className: "end", style: "margin-top:10px" }, btn("Cancel", () => { if (!p.days.length) { D.plans = D.plans.filter((x) => x !== p); drawPlans(); } else read(); }), btn("Save plan", () => { const r = G.readPlan(text.value); if (r.bad.length || !r.days.length || !name.value.trim()) { bad.textContent = r.bad.length ? `Add sets and reps, such as 3x10, to: ${r.bad.join(", ")}` : "Give the plan a name and at least one day."; return; } p.name = name.value.trim(); p.days = r.days; for (const m of D.members) if (m.plan === p.id) m.next %= p.days.length; changed(); note("Plan saved."); }, "go"))); if (!p.days.length) name.focus(); };
    p.days.length ? read() : edit(); return box; }));
  $("passes").replaceChildren(...D.passes.map((p) => el("div", { className: "pass" }, [["name", "text", "Name"], ["months", "number", "Months"], ["price", "number", "Price"]].map(([k, type, label]) => { const i = el("input", { type, value: p[k], min: k === "months" ? 1 : 0, max: k === "months" ? 36 : 999999, ariaLabel: `${label}, ${p.name}`, onchange: () => { const v = type === "text" ? i.value.trim() : Math.round(+i.value); if (!i.checkValidity() || v === "" || (k === "months" && !v)) return i.value = p[k]; p[k] = v; save(); drawPhone(); } }); return i; }))));
}

/* ---- the member's phone ---- */
function drawPhone() {
  const m = member(on) || D.members[0], t = now(), s = G.status(m, t), p = planOf(m), d = p.days[m.next % p.days.length], body = $("body"), top = body.scrollTop; on = m.id;
  opts($("who"), [...D.members].sort((a, b) => a.name.localeCompare(b.name)), m.id); $("p-name").textContent = `Hi ${m.name.split(" ")[0]}`; $("p-sub").textContent = D.gym;
  for (const b of $("tabs").children) b.setAttribute("aria-pressed", b.dataset.t === tab);
  if (tab === "workout") {
    const done = (x) => m.logs[x.name]?.at(-1)?.d === t, finished = m.finished === t, shown = finished ? p.days[(m.next + p.days.length - 1) % p.days.length] : d;
    body.replaceChildren(s.here ? el("p", { className: "done1", textContent: "You're checked in" }) : btn("Check in", () => { const r = G.checkIn(m, t); if (r === "expired") { tab = "pass"; draw(); return note("The membership has ended. Renew it at the desk first."); } changed(); }, "go big1"),
      ...(m.note ? [el("p", { className: "slip", style: "margin-bottom:12px" }, el("small", { textContent: `From ${m.trainer}` }), m.note)] : []),
      el("h2", { textContent: finished ? `${shown.name}, done for today` : `Today: ${shown.name}` }), el("p", { className: "soft", textContent: p.name }),
      ...shown.moves.map((x) => { const l = m.logs[x.name], was = l?.filter((y) => y.d !== t).at(-1), cur = done(x) ? l.at(-1) : null, kg = el("input", { type: "number", inputMode: "decimal", step: "0.5", min: 0, max: 500, value: cur?.kg ?? was?.kg ?? "", placeholder: "0" }), reps = el("input", { type: "number", inputMode: "numeric", min: 1, max: 200, value: cur?.reps ?? x.reps });
        return el("div", { className: "move" + (cur ? " ok" : "") }, el("b", { textContent: x.name }), el("small", { textContent: `${x.sets} sets of ${x.reps}${was ? `. Last time ${was.kg ? was.kg + " kg" : was.reps + " reps"}` : ""}` }), el("form", { onsubmit: (e) => { e.preventDefault(); if (!s.here) return note("Check in first, then log your sets."); G.log(m, x.name, kg.value, reps.value, t) ? changed() : note("Enter the reps you did."); } }, el("label", {}, "Weight, kg", kg), el("label", {}, "Reps", reps), el("button", { textContent: cur ? "Saved" : "Save" }))); }),
      finished ? el("p", { className: "done1", textContent: `Next time: ${d.name}` }) : btn("Finish workout", () => { if (!shown.moves.some(done)) return note("Save at least one exercise first."); m.next = (m.next + 1) % p.days.length; m.finished = t; changed(); body.scrollTop = 0; }, "big1"));
  } else if (tab === "progress") {
    const n = m.visits.filter((v) => G.gap(v, t) < 30).length;
    body.replaceChildren(el("p", { className: "stat", textContent: n }), el("p", { className: "soft", textContent: `visit${n === 1 ? "" : "s"} in the last 30 days` }), el("h2", { textContent: "Visits each week" }), weeks(m), el("h2", { textContent: "Weight lifted" }), chart(m, () => draw()));
  } else {
    body.replaceChildren(el("p", { className: "stat", textContent: s.expired ? "Ended" : days(s.left) }), el("p", { className: "soft", textContent: s.expired ? `on ${nice(m.paidTill)}` : `left, until ${nice(m.paidTill)}` }),
      el("h2", { textContent: "Renew" }), ...D.passes.map((x) => el("div", { className: "row" }, el("div", {}, el("b", { textContent: x.name }), el("span", { textContent: `${x.months} month${x.months > 1 ? "s" : ""}` })), el("b", { textContent: rs(x.price) }))), el("p", { className: "soft", style: "margin-top:12px", textContent: "Pay at the front desk to renew." }), el("h2", { textContent: "Your trainer" }), el("p", { textContent: m.trainer }));
  }
  body.scrollTop = top;
}
for (const b of $("tabs").children) b.onclick = () => { tab = b.dataset.t; $("body").scrollTop = 0; drawPhone(); };
$("who").onchange = (e) => { on = +e.target.value; $("body").scrollTop = 0; drawPhone(); };

function draw() { $("gym").textContent = D.gym; drawToday(); drawMembers(); if (view === "plans") drawPlans(); drawPhone(); }
function go(v) { view = ["today", "members", "plans", "phone"].includes(v) ? v : "today"; for (const x of ["today", "members", "plans"]) $("v-" + x).hidden = x !== view && !(view === "phone" && x === "today"); $("app").classList.toggle("p", view === "phone"); for (const a of document.querySelectorAll("nav a")) a.dataset.v === view ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); draw(); }
addEventListener("hashchange", () => { go(location.hash.slice(1)); if (innerWidth <= 940) scrollTo(0, 0); });
$("find").oninput = drawMembers;
$("newplan").onclick = () => { D.plans.push({ id: "p" + Date.now(), name: "", days: [] }); drawPlans(); $("plans").lastChild.scrollIntoView({ block: "nearest" }); };
$("reset").onclick = () => { if (confirm("Replace everything here with the sample gym?")) { D = G.sample(now()); open = null; on = 2; filter = "All"; changed(); } };
$("add").onclick = () => { const f = $("f-add"); f.reset(); opts(f.pass, D.passes); opts(f.trainer, D.trainers); opts(f.plan, D.plans.filter((p) => p.days.length)); $("d-add").showModal(); };
$("f-add").onsubmit = (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)), t = now(), name = v.name.trim(); if (!name) return; const m = { ...v, name, id: D.nextId++, joined: t, paidTill: G.addMonths(t, by(D.passes, v.pass).months), visits: [], logs: {}, next: 0, note: "" }; D.members.push(m); $("d-add").close(); save(); filter = "All"; $("find").value = ""; tab = "workout"; show(m.id); note(`${name} is added. Their phone is ready to check in.`); };
for (const b of document.querySelectorAll("[data-close]")) b.onclick = () => b.closest("dialog").close();
addEventListener("focus", () => { if (draw.day !== now()) { draw.day = now(); draw(); } }); draw.day = now();
go(location.hash.slice(1));
}
