// Everything the agent must remember, in one SQLite file. One business, one file.
import { DatabaseSync } from "node:sqlite";

export function openStore(file) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS desk(id INTEGER PRIMARY KEY CHECK(id=1), json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS customers(id TEXT PRIMARY KEY, channel TEXT, name TEXT, lang TEXT, captured TEXT DEFAULT '{}', paused INTEGER DEFAULT 0, stopped INTEGER DEFAULT 0, last_in INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, customer TEXT NOT NULL, role TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, channel TEXT);
    CREATE INDEX IF NOT EXISTS by_customer ON messages(customer, id);
    CREATE TABLE IF NOT EXISTS inbox(id TEXT PRIMARY KEY, json TEXT NOT NULL, at INTEGER NOT NULL, done INTEGER DEFAULT 0);`);
  const one = (sql, ...a) => db.prepare(sql).get(...a), all = (sql, ...a) => db.prepare(sql).all(...a), run = (sql, ...a) => db.prepare(sql).run(...a);

  // tasks and bookings live in one record: a single process owns it, so two people can't take the same slot
  const empty = { seq: 0, bookings: [], tasks: [], leads: [], followups: [], log: [], blocks: [] };
  const state = { ...empty, ...JSON.parse(one("SELECT json FROM desk WHERE id=1")?.json || "{}") };
  const save = () => { state.log = state.log.slice(-300); state.tasks = state.tasks.slice(-500); run("INSERT INTO desk VALUES(1,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json", JSON.stringify(state)); };

  return {
    state, save, close: () => db.close(),
    customer(id, channel) {
      run("INSERT INTO customers(id,channel) VALUES(?,?) ON CONFLICT(id) DO NOTHING", id, channel || "");
      const c = one("SELECT * FROM customers WHERE id=?", id); return { ...c, captured: JSON.parse(c.captured) };
    },
    setCustomer(id, d) { for (const k of ["channel", "name", "lang", "captured", "paused", "stopped", "last_in"]) if (d[k] !== undefined) run(`UPDATE customers SET ${k}=? WHERE id=?`, k === "captured" ? JSON.stringify(d[k]) : d[k], id); },
    say: (customer, role, text, channel, at) => run("INSERT INTO messages(customer,role,text,at,channel) VALUES(?,?,?,?,?)", customer, role, text, at, channel || ""),
    history: (customer, limit, since = 0) => all("SELECT role,text,at,channel FROM messages WHERE customer=? AND at>=? ORDER BY id DESC LIMIT ?", customer, since, limit).reverse(),
    received: (customer, since) => one("SELECT count(*) n FROM messages WHERE customer=? AND role='user' AND at>=?", customer, since).n,
    conversations: () => all(`SELECT c.id,c.channel,c.name,c.paused,c.stopped,c.last_in,c.captured,m.text last,m.role lastRole,m.at FROM customers c JOIN messages m ON m.id=(SELECT max(id) FROM messages WHERE customer=c.id) ORDER BY m.id DESC LIMIT 100`).map((c) => ({ ...c, captured: JSON.parse(c.captured) })),
    // WhatsApp can deliver the same message twice; the first arrival wins, and unanswered ones survive a restart
    receive: (id, json, at) => run("INSERT INTO inbox(id,json,at) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING", id, JSON.stringify(json), at).changes > 0,
    finish: (id) => run("UPDATE inbox SET done=1, json='{}' WHERE id=?", id),
    waiting: (since) => all("SELECT id,json FROM inbox WHERE done=0 AND at>=? ORDER BY at", since).map((r) => JSON.parse(r.json)),
    forget(customer) {
      run("DELETE FROM messages WHERE customer=?", customer); run("DELETE FROM customers WHERE id=?", customer);
      for (const k of ["bookings", "tasks", "leads", "followups", "log"]) state[k] = state[k].filter((x) => x.customer !== customer);
      save();
    },
    tidy(before) { run("DELETE FROM messages WHERE at<?", before); run("DELETE FROM inbox WHERE at<?", before); },
  };
}
