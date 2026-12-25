// The gym's rules, with no screen: dates, who needs attention, renewals, plans. Used by gym.js and the tests.
globalThis.Gym = (() => {
  const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const date = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  const plus = (k, n) => { const d = date(k); d.setDate(d.getDate() + n); return key(d); };
  const gap = (a, b) => Math.round((date(b) - date(a)) / 864e5); // days from a to b
  const addMonths = (k, n) => { const d = date(k), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return key(d); };
  const AWAY = 10, SOON = 7, NEW = 14;

  const last = (m) => m.visits.at(-1);
  function status(m, today) {
    const left = gap(today, m.paidTill), since = gap(last(m) || m.joined, today);
    return { left, since, expired: left < 0, due: left <= SOON, away: left >= 0 && since >= AWAY, fresh: gap(m.joined, today) <= NEW, here: last(m) === today };
  }
  // One entry per member, the most pressing reason first. A member leaves the list for three days after a message.
  function attention(members, today) {
    return members.map((m) => ({ m, s: status(m, today) })).filter(({ m, s }) => (s.due || s.away) && !(m.messaged && gap(m.messaged, today) < 3))
      .map((x) => ({ ...x, why: x.s.expired ? "expired" : x.s.due ? "due" : "away" }))
      .sort((a, b) => ["expired", "due", "away"].indexOf(a.why) - ["expired", "due", "away"].indexOf(b.why) || a.s.left - b.s.left);
  }
  const visitsPerWeek = (m, today, weeks = 8) => Array.from({ length: weeks }, (_, i) => { const end = plus(today, -7 * (weeks - 1 - i)), start = plus(end, -6); return { start, n: m.visits.filter((v) => v >= start && v <= end).length }; });
  function checkIn(m, today) { if (status(m, today).expired) return "expired"; if (last(m) === today) return "already"; m.visits.push(today); return "ok"; }
  function renew(m, pass, today) { m.paidTill = addMonths(m.paidTill > today ? m.paidTill : today, pass.months); m.pass = pass.id; }
  function log(m, exercise, kg, reps, today) {
    kg = Number(kg) || 0; reps = Math.round(Number(reps)); if (kg < 0 || kg > 500 || !(reps > 0 && reps <= 200)) return false;
    const list = (m.logs[exercise] ||= []), old = list.find((x) => x.d === today); old ? Object.assign(old, { kg, reps }) : list.push({ d: today, kg, reps }); return true;
  }
  // "Push day: Bench press 3x8, Shoulder press 3x10" on each line
  function readPlan(text) {
    const days = [], bad = [];
    for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
      const i = line.indexOf(":"), name = i > 0 ? line.slice(0, i).trim() : `Day ${days.length + 1}`, moves = [];
      for (const part of line.slice(i + 1).split(",").map((x) => x.trim()).filter(Boolean)) { const m = part.match(/^(.+?)\s+(\d{1,2})\s*[x×]\s*(\d{1,3})$/i); m ? moves.push({ name: m[1], sets: +m[2], reps: +m[3] }) : bad.push(part); }
      if (moves.length) days.push({ name, moves });
    }
    return { days, bad };
  }
  const writePlan = (days) => days.map((d) => `${d.name}: ${d.moves.map((m) => `${m.name} ${m.sets}x${m.reps}`).join(", ")}`).join("\n");

  function sample(today) {
    const plans = [
      ["start", "Beginner, 3 days", "Full body A: Goblet squat 3x10, Bench press 3x10, Lat pulldown 3x12\nFull body B: Leg press 3x12, Shoulder press 3x10, Seated row 3x12\nFull body C: Deadlift 3x8, Push-up 3x10, Cable curl 3x12"],
      ["strong", "Strength, 4 days", "Push: Bench press 4x6, Shoulder press 3x8, Triceps pushdown 3x12\nLegs: Squat 4x6, Leg curl 3x10, Calf raise 3x15\nPull: Deadlift 4x5, Seated row 3x8, Cable curl 3x12\nUpper: Bench press 3x10, Lat pulldown 3x10, Lateral raise 3x15"],
      ["lean", "Fat loss, 3 days", "Circuit A: Goblet squat 3x15, Push-up 3x12, Seated row 3x15\nCircuit B: Leg press 3x15, Shoulder press 3x12, Lat pulldown 3x15\nCircuit C: Walking lunge 3x20, Bench press 3x12, Cable curl 3x15"]].map(([id, name, t]) => ({ id, name, days: readPlan(t).days }));
    const passes = [{ id: "m1", name: "Monthly", months: 1, price: 1500 }, { id: "m3", name: "Quarterly", months: 3, price: 4000 }, { id: "m12", name: "Yearly", months: 12, price: 13000 }];
    // name, goal, days since joining, pass, days left, plan, trainer, visits a week, days since last visit
    const rows = [["Arjun Menon", "Build strength", 190, "m12", 175, "strong", "Kavya", 4, 1], ["Sana Qureshi", "Lose weight", 75, "m3", 15, "lean", "Kavya", 3, 0], ["Rohit Bansal", "Build strength", 120, "m3", 40, "strong", "Imran", 3, 16], ["Meghna Das", "General fitness", 9, "m1", 21, "start", "Imran", 3, 1], ["Farhan Ali", "Lose weight", 58, "m1", 3, "lean", "Imran", 3, 2], ["Tara Joseph", "General fitness", 4, "m3", 86, "start", "Kavya", 3, 0], ["Nikhil Rao", "Build strength", 260, "m12", 105, "strong", "Imran", 4, 0], ["Pallavi Sen", "Lose weight", 95, "m1", -4, "lean", "Kavya", 2, 6], ["Dev Malhotra", "General fitness", 150, "m3", 30, "start", "Imran", 2, 12], ["Ira Kapoor", "Build strength", 64, "m3", 26, "strong", "Kavya", 4, 1]];
    const BASE = { "Goblet squat": 12, "Bench press": 30, "Lat pulldown": 30, "Leg press": 60, "Shoulder press": 15, "Seated row": 30, Deadlift: 50, "Push-up": 0, "Cable curl": 12, "Triceps pushdown": 15, Squat: 45, "Leg curl": 25, "Calf raise": 40, "Lateral raise": 5, "Walking lunge": 8 };
    const members = rows.map(([name, goal, ago, pass, left, plan, trainer, week, quiet], i) => {
      const visits = [], logs = {}, days = plans.find((p) => p.id === plan).days, span = Math.min(ago, 84); let turn = 0;
      for (let d = span; d >= quiet; d--) if ((d - quiet) % 7 < week * 2 && (d - quiet) % 2 === 0 || d === quiet) {
        const at = plus(today, -d); visits.push(at); if (d === 0) continue;
        for (const mv of days[turn % days.length].moves) (logs[mv.name] ||= []).push({ d: at, kg: BASE[mv.name] ? Math.round((BASE[mv.name] * (1 + i % 3 * .15) + (span - d) / 7 * BASE[mv.name] * .03) / 2.5) * 2.5 : 0, reps: mv.reps }); turn++;
      }
      return { id: i + 1, name, goal, phone: "", joined: plus(today, -ago), pass, paidTill: plus(today, left), plan, trainer, visits, logs, next: turn % days.length, note: "" };
    });
    return { gym: "Ironleaf Fitness", trainers: ["Kavya", "Imran"], plans, passes, members, nextId: 11 };
  }
  return { key, date, plus, gap, addMonths, status, attention, visitsPerWeek, checkIn, renew, log, readPlan, writePlan, sample, AWAY, SOON };
})();
