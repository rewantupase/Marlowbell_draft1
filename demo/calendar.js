// The diary both screens share: the sales demo and the real staff desk.
// draw(box, { columns: [{ title, sub, date, who }], open, close, items: [{ date, who, time, minutes, title, sub, tone, fresh, onclick }], now, onslot })
globalThis.Diary = (() => {
  const el = (t, d = {}, ...k) => { const e = Object.assign(document.createElement(t), d); e.append(...k.filter((x) => x != null)); return e; };
  const label = (m) => `${(m / 60 | 0) % 12 || 12}${m % 60 ? ":" + String(m % 60).padStart(2, "0") : ""} ${m < 720 ? "AM" : "PM"}`;
  const ROW = 34; // pixels for half an hour
  function draw(box, o) {
    const top = box.scrollTop, was = box.dataset.for, from = o.open * 60, to = o.close * 60, h = (to - from) / 30 * ROW, y = (m) => (m - from) / 30 * ROW;
    const grid = el("div", { className: "cal" }); grid.style.setProperty("--n", o.columns.length); if (o.columns.length > 4) grid.classList.add("many"); grid.style.setProperty("--row", ROW + "px");
    grid.append(el("div", { className: "cal-corner" }), ...o.columns.map((c) => el("div", { className: "cal-head" + (c.today ? " today" : "") }, c.tone !== undefined ? el("i", { className: `dot tone${c.tone}` }) : null, el("b", { textContent: c.title }), c.sub ? el("small", { textContent: c.sub }) : null)));
    const hours = el("div", { className: "cal-hours" }); hours.style.height = h + "px"; for (let m = from; m < to; m += 60) { const s = el("span", { textContent: label(m) }); s.style.top = y(m) + "px"; hours.append(s); } grid.append(hours);
    let first = null;
    for (const c of o.columns) {
      const col = el("div", { className: "cal-col" }); col.style.height = h + "px"; const end = Math.min(to, c.close ?? to);
      if (o.onslot) for (let m = from; m < end; m += 30) { const b = el("button", { type: "button", className: "cal-slot", title: `Book ${label(m)}`, onclick: () => o.onslot(c, m) }); b.setAttribute("aria-label", `Book ${c.title}, ${label(m)}`); b.style.top = y(m) + "px"; col.append(b); }
      if (end < to) { const s = el("div", { className: "cal-shut", textContent: "Closed" }); s.style.top = y(Math.max(end, from)) + "px"; s.style.bottom = 0; col.append(s); }
      const mine = o.items.filter((i) => i.date === c.date && (c.who === undefined || !i.who || i.who === c.who)).sort((a, b) => a.time - b.time);
      // items at the same time sit side by side
      const lanes = []; for (const i of mine) { let l = lanes.findIndex((x) => x <= i.time); if (l < 0) l = lanes.push(0) - 1; lanes[l] = i.time + i.minutes; i.lane = l; }
      for (const i of mine) {
        const e = el(i.onclick ? "button" : "div", { className: `cal-item ${i.fresh ? "fresh" : ""} ${i.off ? "off" : `tone${i.tone ?? 0}`}`, title: `${label(i.time)} ${i.title}${i.sub ? ", " + i.sub : ""}`, onclick: i.onclick || null }, el("b", { textContent: i.title }), i.sub ? el("small", { textContent: i.sub }) : null);
        const t = Math.max(i.time, from), n = lanes.length; e.style.cssText = `top:${y(t) + 1}px;height:${Math.max(ROW, y(Math.min(i.time + i.minutes, to)) - y(t)) - 2}px;left:calc(${i.lane / n * 100}% + 2px);width:calc(${100 / n}% - 4px)`;
        col.append(e); if (i.fresh) first = y(t);
      }
      if (c.today && o.now >= from && o.now < to) { const n = el("div", { className: "cal-now" }); n.style.top = y(o.now) + "px"; col.append(n); first ??= y(o.now); }
      grid.append(col);
    }
    box.replaceChildren(grid); box.dataset.for = o.id; // stay where the person scrolled to, unless there is something new to see
    box.scrollTop = was === o.id && !o.reveal ? top : Math.max(0, (first ?? 0) - 90);
  }
  return { draw, label };
})();
