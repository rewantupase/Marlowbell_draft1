// The rules behind the student app, with no screen: attendance, marks, fees and who needs help. Used by campus.js and the tests.
globalThis.Campus = (() => {
  const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const date = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  const plus = (k, n) => { const d = date(k); d.setDate(d.getDate() + n); return key(d); };
  const gap = (a, b) => Math.round((date(b) - date(a)) / 864e5);
  const classDay = (k) => (date(k).getDay() === 0 ? plus(k, -1) : k); // no classes on Sunday, so Sunday shows Saturday
  const LOW = 75, DROP = 10, ROW = 3;

  function attendance(s, today, last = 30) { // late counts as present
    const days = Object.keys(s.att).filter((d) => d <= today).sort().slice(-last), here = days.filter((d) => s.att[d] !== "a").length;
    let row = 0; for (const d of [...days].reverse()) { if (s.att[d] !== "a") break; row++; }
    return { days: days.length, here, pct: days.length ? Math.round(here / days.length * 100) : null, row };
  }
  const testsOf = (D, group) => D.tests.filter((t) => t.group === group).sort((a, b) => a.date.localeCompare(b.date));
  const total = (t, m) => (m && t.subjects.every((x) => m[x] != null) ? t.subjects.reduce((a, x) => a + m[x], 0) : null);
  const pct = (t, m) => { const x = total(t, m); return x == null ? null : Math.round(x / (t.max * t.subjects.length) * 100); };
  const results = (D, s) => testsOf(D, s.group).map((t) => ({ t, m: t.marks[s.id], pct: pct(t, t.marks[s.id]) })).filter((r) => r.pct != null);
  function standing(D, t) { // same total, same rank
    const all = D.students.filter((s) => t.marks[s.id]).map((s) => ({ id: s.id, n: total(t, t.marks[s.id]) })).filter((x) => x.n != null).sort((a, b) => b.n - a.n);
    return { of: all.length, avg: all.length ? Math.round(all.reduce((a, x) => a + x.n, 0) / all.length / (t.max * t.subjects.length) * 100) : null, rank: (id) => { const me = all.find((x) => x.id === id); return me ? all.filter((x) => x.n > me.n).length + 1 : null; } };
  }
  const weakest = (r) => (r ? [...r.t.subjects].sort((a, b) => r.m[a] - r.m[b])[0] : null);
  const overdue = (s, today) => s.fees.filter((f) => !f.paid && f.due < today), sum = (l) => l.reduce((a, f) => a + f.amount, 0);

  // Every reason a student needs help, the most pressing student first. A messaged family is left alone for three days.
  function attention(D, today) {
    const at = classDay(today);
    return D.students.filter((s) => !(s.messaged && gap(s.messaged, today) < 3)).map((s) => {
      const a = attendance(s, at), r = results(D, s), n = r.length, why = [], late = overdue(s, today);
      if (a.row >= ROW) why.push({ k: "row", text: `Absent ${a.row} class days in a row`, w: 4 });
      if (a.days >= 10 && a.pct < LOW) why.push({ k: "low", text: `Attendance ${a.pct}%`, w: 3 });
      if (n > 1 && r[n - 2].pct - r[n - 1].pct >= DROP) why.push({ k: "drop", text: `Marks fell from ${r[n - 2].pct}% to ${r[n - 1].pct}%`, w: 3 });
      if (late.length) why.push({ k: "fee", text: `Fee overdue by ${gap(late[0].due, today)} day${gap(late[0].due, today) === 1 ? "" : "s"}`, w: 1 });
      return { s, why, w: why.reduce((x, y) => x + y.w, 0) };
    }).filter((x) => x.why.length).sort((a, b) => b.w - a.w || a.s.name.localeCompare(b.s.name));
  }
  function setMark(t, id, subject, text) { // an empty box removes the mark
    const m = (t.marks[id] ||= {}); if (String(text).trim() === "") { delete m[subject]; if (!Object.keys(m).length) delete t.marks[id]; return true; }
    const n = Number(text); if (!Number.isFinite(n) || n < 0 || n > t.max) { if (!Object.keys(m).length) delete t.marks[id]; return false; } m[subject] = n; return true;
  }
  const work = (D, s) => D.homework.filter((h) => h.group === s.group).sort((a, b) => a.due.localeCompare(b.due));

  const A = ["Aarav", "Diya", "Kabir", "Ishita", "Rehan", "Tanvi", "Yash", "Nandini", "Ayaan", "Riya", "Vihaan", "Sneha", "Arnav", "Fatima", "Dhruv", "Kavya", "Manav", "Pihu", "Omkar", "Zara", "Siddharth", "Meera", "Joel", "Anushka"];
  const B = ["Patil", "Nair", "Sheikh", "Gupta", "Reddy", "Bose", "Chauhan", "Iyer", "D'Souza", "Mishra", "Kulkarni", "Singh", "Joshi", "Ansari", "Pillai", "Mehta", "Rao", "Das", "Verma", "Thomas", "Yadav", "Shah", "Sen", "Jain"];
  const SET = {
    coaching: { name: "Apex JEE Academy", group: "Batch", max: 100, fee: 48000, subjects: ["Physics", "Chemistry", "Maths"], groups: ["JEE 11 A", "JEE 12 A", "Foundation 10"], teachers: ["Mr Kulkarni", "Ms Fernandes", "Mr Ansari"], times: ["4:00 PM", "5:15 PM", "6:30 PM"], test: "Mock test",
      topics: ["Rotational motion, problems 1 to 15", "Chemical bonding worksheet", "Quadratic equations, set B"], doubts: ["Why does the normal force become zero at the top of the loop?", "How do I choose between SN1 and SN2?"],
      leads: [["Harsh Vora", "JEE two-year programme", "New"], ["Simran Kaur", "Foundation 10", "Met"], ["Aditya Ghosh", "JEE one-year programme", "New"]], notice: "Mock test on Saturday at 9 AM. Bring your admit card and a blue pen." },
    school: { name: "Greenfield Public School", group: "Class", max: 50, fee: 28000, subjects: ["English", "Maths", "Science", "Social studies"], groups: ["Class 8 A", "Class 9 A", "Class 10 B"], teachers: ["Ms Thomas", "Mr Joshi", "Ms Banerjee", "Mr Khan"], times: ["8:30 AM", "9:20 AM", "10:30 AM", "11:20 AM"], test: "Unit test",
      topics: ["Letter to the editor, 150 words", "Exercise 7.2, questions 1 to 8", "Draw and label the human eye"], doubts: ["Is question 5 of exercise 7.2 in the unit test?", "Can I submit the science model on Monday?"],
      leads: [["Myra Saxena", "Class 6", "New"], ["Neil Dsilva", "Class 9", "Met"], ["Aarohi Shetty", "Class 1", "New"]], notice: "Parent and teacher meeting on Saturday, 9 AM to 12 PM, in the main hall." },
  };
  function sample(kind, today) {
    const S = SET[kind], at = classDay(today), h = (...n) => { let x = 7; for (const v of n) x = Math.imul(x ^ (v + 11) * 2654435761, 1597334677) ^ x >>> 13; return (x >>> 0) % 1000 / 1000; }, shift = kind === "school" ? 9 : 0;
    const groups = S.groups.map((name, i) => ({ id: "g" + (i + 1), name, slots: S.times.map((time, j) => ({ time, by: (i + j) % S.subjects.length })) }));
    const past = []; for (let d = at; past.length < 40; d = plus(d, -1)) if (date(d).getDay()) past.push(d);
    const students = A.map((a, i) => {
      const g = i / 8 | 0, att = {}; past.forEach((d, j) => { if (j === 0 && g) return; const r = h(i, j, 3), miss = i === 4 ? .34 : .06; att[d] = r < miss ? "a" : r < miss + .05 ? "l" : "p"; }); if (i === 10) for (const d of past.slice(1, 4)) att[d] = "a"; if (i === 4) att[at] = "p";
      const lateFee = i % 9 === 5, fees = [["First instalment", -110], ["Second instalment", lateFee ? -6 - i % 4 : -20], ["Third instalment", 40]].map(([name, d], j) => ({ name, due: plus(today, d), amount: S.fee, paid: j === 0 || j === 1 && !lateFee ? plus(today, d - 2) : "" }));
      return { id: i + 1, name: `${a} ${B[(i + shift) % 24]}`, group: groups[g].id, parent: "", phone: "", joined: plus(today, -200), att, fees, work: {}, note: i === 0 ? "Good week. Keep showing every step in your working." : "" };
    });
    const tests = []; groups.forEach((g, gi) => [49, 35, 21, 7].forEach((ago, n) => {
      const marks = {}; for (const s of students) if (s.group === g.id) { marks[s.id] = {}; S.subjects.forEach((x, j) => { const base = .5 + h(s.id, 1) * .32 + (h(s.id, j, 5) - .5) * .16 + n * .015 + (h(s.id, j, n, 9) - .5) * .06 - (s.id === 16 && n === 3 ? .2 : 0); marks[s.id][x] = Math.round(Math.min(.97, Math.max(.2, base)) * S.max); }); }
      tests.push({ id: tests.length + 1, group: g.id, name: `${S.test} ${n + 1}`, date: classDay(plus(today, -ago)), max: S.max, subjects: S.subjects, marks });
    }));
    const homework = []; groups.forEach((g) => S.topics.forEach((title, j) => homework.push({ id: homework.length + 1, group: g.id, subject: S.subjects[j], title, due: classDay(plus(today, j + 1)) < today ? today : classDay(plus(today, j + 1)) })));
    for (const s of students) for (const w of homework) if (w.group === s.group && h(s.id, w.id, 2) < .35 && s.id !== 1) s.work[w.id] = today;
    return { kind, name: S.name, word: S.group, subjects: S.subjects, teachers: S.teachers, fee: S.fee, max: S.max, groups, students, tests, homework, nextId: 100,
      notices: [{ id: 1, group: "", text: S.notice, date: today }],
      doubts: S.doubts.map((text, i) => ({ id: i + 1, student: [2, 12][i], subject: S.subjects[kind === "school" ? i + 1 : i], text, date: plus(today, -i), answer: "" })),
      leads: S.leads.map(([name, wants, stage], i) => ({ id: i + 1, name, wants, stage, date: plus(today, -i * 2) })) };
  }
  return { key, date, plus, gap, classDay, attendance, testsOf, total, pct, results, standing, weakest, overdue, sum, attention, setMark, work, sample, LOW };
})();
