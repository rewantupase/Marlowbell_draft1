import test from "node:test";
import assert from "node:assert/strict";
import "../demo/packs.js";
import "../demo/engine.js";
const { PACKS, Marlow } = globalThis;
const NOW = () => new Date(2026, 11, 28, 9, 0); // a Monday
const desk = (p, lang = "en") => { const d = Marlow.createDesk(PACKS[p], { now: NOW, lang }); d.talk = (...m) => { let r; for (const x of m) { r = d.brain(x); if (process.env.SHOW) console.log(`> ${x}\n< ${r[0]}  [${r[1].join(" / ")}]`); } return r[0]; }; return d; };

test("clinic: books in English from free speech", () => {
  const d = desk("clinic");
  assert.match(d.talk("Hello, I'd like to see a dermatologist tomorrow afternoon"), /PM.*free tomorrow/);
  const t = d.freeTimes("2026-12-29", 30).find((m) => m >= 720);
  assert.match(d.talk(`let's go with ${Marlow.clock(t)}`), /name/);
  assert.match(d.talk("My name is Asha Verma"), /booked, Asha Verma.*Dr\. Rao/);
  assert.deepEqual([d.state.bookings[0].offer, d.state.bookings[0].date, d.state.bookings[0].time], ["Skin consultation", "2026-12-29", t]);
  assert.equal(d.state.followups.length, 2);
  assert.ok(!d.freeTimes("2026-12-29", 30).includes(t));
});
test("clinic: books in Hindi", () => {
  const d = desk("clinic", "hi");
  assert.match(d.talk("नमस्ते, मुझे कल दोपहर त्वचा के डॉक्टर को दिखाना है"), /दोपहर/);
  const t = d.freeTimes("2026-12-29", 30).find((m) => m >= 720);
  d.talk(Marlow.clock(t, true)); assert.match(d.talk("मेरा नाम आशा है"), /आशा, आपका अपॉइंटमेंट/);
  assert.equal(d.state.bookings[0].name, "आशा"); assert.equal(d.state.bookings[0].offer, "Skin consultation");
});
test("clinic: Hinglish", () => { const d = desk("clinic"); d.talk("dentist ko dikhana hai parso"); assert.equal(d.state.captured.Service, "Dental cleaning"); assert.match(d.state.captured.Day, /Wed 30/); });
test("clinic: urgent goes to a person and mentions 112, once", () => {
  for (const [l, m] of [["en", "My father has chest pain since morning"], ["hi", "मेरे पिताजी को सुबह से सीने में दर्द है"]]) {
    const d = desk("clinic", l); assert.match(d.talk(m), /112/); d.talk(m); assert.equal(d.state.tasks.filter((t) => t.type === "urgent").length, 1);
  }
});
test("clinic: no medical advice", () => { const d = desk("clinic"); assert.match(d.talk("which antibiotic should I take?"), /can't give medical advice/); assert.equal(d.state.tasks[0].type, "question"); });
test("clinic: fee, hours, move, cancel", () => {
  const d = desk("clinic"); assert.match(d.talk("How much is a dental cleaning?"), /₹1,200/);
  d.newConversation(); assert.match(d.talk("Opening hours"), /10:00 AM to 7:00 PM/);
  d.seedBooking(); const was = d.state.bookings[0].date;
  assert.match(d.talk("I need to change my appointment"), /Meera/); assert.match(d.talk("Thursday"), /free/);
  const t = d.freeTimes("2026-12-31", 30, d.state.bookings[0])[1]; assert.match(d.talk(Marlow.clock(t)), /Done/);
  assert.equal(d.state.bookings[0].date, "2026-12-31"); assert.notEqual(was, "2026-12-31");
  d.talk("cancel my visit", "yes"); assert.equal(d.state.bookings.length, 0); assert.equal(d.state.followups.length, 0);
});
test("closed Sunday, and clashes refused", () => {
  const d = desk("clinic"); assert.match(d.talk("skin doctor on Sunday"), /closed on Sundays/);
  assert.ok(d.tools.book({ date: "2027-01-03", time: "11:00", name: "A", offer: "Skin consultation" }).error);
  const f = d.nextFree(30), time = `${String(f.time / 60 | 0).padStart(2, 0)}:${String(f.time % 60).padStart(2, 0)}`;
  assert.ok(d.tools.book({ ...f, time, name: "A", offer: "Skin consultation" }).ok); assert.ok(d.tools.book({ ...f, time, name: "B", offer: "Skin consultation" }).error);
});
test("coaching: qualifies, then books counselling", () => {
  const d = desk("coaching"); assert.match(d.talk("Do you have JEE coaching for class 11?"), /two-year.*₹1,45,000/);
  assert.match(d.talk("Yes, please"), /Which day/); assert.match(d.talk("tomorrow"), /free tomorrow/);
  d.talk(Marlow.clock(d.freeTimes("2026-12-29", 30)[0])); assert.match(d.talk("Rahul"), /booked, Rahul/);
  assert.equal(d.state.leads.length, 1); assert.equal(d.state.leads[0].intent, "High"); assert.ok(d.state.tasks.some((t) => t.type === "lead"));
});
test("coaching: right course by class, Hindi too", () => {
  const d = desk("coaching"); assert.match(d.talk("What are the fees for my son? He is in class 12 and wants JEE"), /one-year/); assert.equal(d.state.captured["Speaking as"], "Parent");
  const e = desk("coaching", "hi"); assert.match(e.talk("क्या 11वीं के लिए जेईई की कोचिंग है?"), /JEE two-year/);
  const f = desk("coaching"); assert.match(f.talk("neet class 11 fees"), /NEET/); assert.match(desk("coaching").talk("is there a hostel?"), /hostel/);
});
test("coaching: not ready means follow-ups on days 1, 3, 7, 14", () => {
  const d = desk("coaching"); d.talk("JEE class 11", "I'll discuss with my parents"); assert.deepEqual(d.state.followups.map((f) => f.due), [1, 3, 7, 14]); assert.equal(d.state.bookings.length, 0);
});
test("school: class, bus, visit, complaint", () => {
  assert.match(desk("school").talk("Is admission open for class 6?"), /Middle school/); assert.match(desk("school").talk("Do you have a school bus?"), /buses/);
  assert.match(desk("school").talk("Can we visit the campus tomorrow?"), /free tomorrow/); const d = desk("school"); d.talk("I have a complaint about my child's teacher"); assert.equal(d.state.tasks[0].type, "call");
});
test("every example works in both languages without falling through", () => {
  for (const p in PACKS) for (const [n, en, hi] of PACKS[p].stories) for (const [l, m] of [["en", en], ["hi", hi]]) { const d = desk(p, l); if (/Changes/.test(n)) d.seedBooking(); assert.doesNotMatch(d.talk(m), /not sure|पक्का जवाब/, `${p} ${l} ${n}`); }
});
test("sample figures add up and briefing names no undefined", () => {
  const sum = (p) => Object.values(PACKS[p].channels).reduce((a, r) => a.map((x, i) => x + r[i]), [0, 0, 0, 0]);
  assert.deepEqual(sum("coaching"), [1850, 620, 410, 146]);
  for (const p in PACKS) for (const c of ["call", "chat"]) assert.doesNotMatch(Marlow.briefing(desk(p), c), /undefined|NaN/);
});
test("savings", () => { const s = Marlow.savings({ enquiries: 60, missed: 12, book: 50, come: 50, value: 1000, minutes: 5, handled: 60, wage: 120, price: 9000 }); assert.equal(Math.round(s.income), 13000); assert.equal(s.cover, 18); assert.equal(Math.round(s.hours), 13); });

test("Hindi and Hinglish clock times", () => {
  for (const [a, b] of [["साढ़े दस बजे", "10:30 बजे"], ["सुबह सवा ग्यारह बजे", "सुबह 11:15 बजे"], ["पौने एक बजे", "12:45 बजे"], ["ढाई बजे", "2:30 बजे"], ["kal saade char baje", "kal 4:30 baje"], ["तीन बजे", "3 बजे"], ["10 बजे", "10 बजे"], ["एक अपॉइंटमेंट", "एक अपॉइंटमेंट"]]) assert.equal(Marlow.hindiTimes(a), b);
  const d = desk("clinic", "hi"); d.pack.close = 21; d.talk("मंगलवार को त्वचा के डॉक्टर को दिखाना है"); const t = d.freeTimes("2026-12-29", 30, undefined, "Dr. Rao").find((m) => m >= 1080); d.talk(Marlow.clock(t, true), "आशा"); assert.equal(d.state.bookings[0]?.time, t);
});
