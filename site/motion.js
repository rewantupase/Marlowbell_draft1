// Everything that moves. One loop reads the scroll, smooths it, and hands each section its progress from 0 to 1.
{
const $ = (id) => document.getElementById(id), all = (q, r = document) => [...r.querySelectorAll(q)];
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches, mouse = matchMedia("(hover:hover) and (pointer:fine)").matches;
document.documentElement.classList.toggle("calm", calm);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = (t) => t * t * (3 - 2 * t);
let y = scrollY, W = innerWidth, H = innerHeight, px = 0, py = 0, mx = 0, my = 0;
const seen = new Set(), watch = new IntersectionObserver((es) => { for (const e of es) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target); }, { rootMargin: "20% 0px" });
const spot = new Map(), measure = () => { W = innerWidth; H = innerHeight; for (const e of spot.keys()) { const r = e.getBoundingClientRect(); spot.set(e, [r.top + scrollY, r.height]); } };
const track = (e) => { spot.set(e, [0, 1]); watch.observe(e); return e; };
const pinned = (e) => { const [t, h] = spot.get(e); return clamp((y - t) / Math.max(1, h - H)); };       // while it is held in place
const passing = (e) => { const [t, h] = spot.get(e); return clamp((y + H - t) / (h + H)); };              // from entering to leaving

/* 1. The lake: three depths, moved by the scroll and the pointer */
const stage = track($("stage").parentElement), layers = all(".layer", stage), word = stage.querySelector(".word");
const lake = liveLake(stage, calm);
function hero(time) {
  lake?.draw(time);
  const p = clamp(y / H, 0, 1.4);
  for (const l of layers) { const d = +l.dataset.d; l.style.transform = `translate3d(${px * d * .8}px,${py * d * .45 + p * (d < 0 ? 70 : -40)}px,0) scale(${1 + p * (d < 0 ? .03 : .16)})`; }
  word.style.transform = `translate3d(${px * 5}px,${p * -H * .16 + py * 3}px,0)`; word.style.opacity = clamp(1.5 - p * 1.3);
}
const rings = [
  ["21:40, clinic closed", "Can I get a cleaning on Tuesday?", "Yes, 10:30 or 14:00 are free. Which suits you?"],
  ["11:15, dentist with a patient", "I can't make it tomorrow, sorry", "No problem, that visit is cancelled. Want a new time?"],
  ["07:50, before opening", "My tooth really hurts", "I'm sorry. I've marked this urgent so the team can call you."],
  ["13:05, lunch break", "Are you open on Saturday?", "Yes, 09:00 to 13:00. Shall I find you a time?"],
];
let n = 0, audio;
const shine = () => { const s = $("stage"); s.classList.remove("lit"); void s.offsetWidth; s.classList.add("lit"); lake?.strike(); };
if (!calm) setTimeout(shine, 750);
$("ring").onclick = () => {
  if (!calm) shine();
  [$("when").textContent, $("q").textContent, $("r").textContent] = rings[++n % rings.length];
  for (const e of [$("q"), $("r")]) { e.style.animation = "none"; void e.offsetWidth; e.style.animation = ""; }
  const b = $("ring"); b.classList.remove("dinging"); void b.offsetWidth; b.classList.add("dinging");
  try { // a small brass bell, made from a few fading tones
    audio ??= new AudioContext(); audio.resume(); const t = audio.currentTime;
    for (const [f, v, d] of [[2093, .07, 1.9], [4214, .035, 1.2], [5630, .02, .7], [7990, .01, .35]]) { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + d); }
  } catch {}
};

/* 2. The river of stars: every point is computed on the graphics card */
const river = track($("river")), starBox = $("stars"), say = $("say"); let drawStars;
say.innerHTML = say.textContent.trim().split(/\s+/).map((w) => `<span>${w}</span>`).join(" ");
const words = all("span", say);
{
  const gl = starBox.getContext("webgl", { alpha: true, antialias: false, depth: false, powerPreference: "high-performance" });
  if (gl) {
    const N = W < 800 ? 42000 : 110000, D = new Float32Array(N * 4), g = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2);
    for (let i = 0; i < N; i++) {
      const k = Math.random(); // bright inner ring, wide drifting bands, then loose stars everywhere
      const r = k < .34 ? 1 + g() * .085 : k < .62 ? 1.2 + g() * .3 : k < .9 ? 1.25 + Math.random() ** 1.5 * 2.6 : .9 + Math.random() * 7;
      D.set([r, Math.random() * 6.2832, k < .9 ? g() : g() * 26, Math.random()], i * 4);
    }
    const make = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }, P = gl.createProgram();
    gl.attachShader(P, make(gl.VERTEX_SHADER, `attribute vec4 p;uniform float t,a,z,px;uniform vec3 c;varying vec3 v;
void main(){float r=p.x,q=p.y+t*.055/(.35+r*r*.5);
 float w=sin(q*3.+r*5.)*.05+sin(q*7.-r*9.+1.3)*.026+sin(q*13.+r*21.)*.012;           // ragged edges, like smoke
 float d=r+w*(.5+r);vec3 o=vec3(cos(q)*d,p.z*.017*(.5+r*.5)+sin(q*2.+r*3.)*.03,sin(q)*d)-c;
 float s=sin(z),k=cos(z);o=vec3(o.x,o.y*k+o.z*s,o.z*k-o.y*s);float e=-o.z;gl_Position=vec4(o.x*1.5/a,o.y*1.5,e*.1,e);
 float band=.45+.55*sin(q*2.+r*4.6)*sin(r*11.+q);float hot=step(.9955,p.w);
 float near=smoothstep(.06,.5,e);gl_PointSize=clamp((1.+p.w*1.5+hot*3.)*px*1.6/max(e,.25),1.,8.*px);
 float ring=exp(-pow((r-1.)*8.,2.));float l=(.34+.5*max(band,0.)+ring*.75)*(.4+.6*p.w)*near*smoothstep(7.,2.,e);
 v=mix(vec3(.86,.91,1.),vec3(1.,.55,.36),step(.985,p.w))*(l+hot*.5);if(e<.05)gl_Position=vec4(9.);}`));
    gl.attachShader(P, make(gl.FRAGMENT_SHADER, `precision mediump float;varying vec3 v;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(v*smoothstep(.5,.05,d),0.);}`));
    gl.linkProgram(P);
    if (gl.getProgramParameter(P, gl.LINK_STATUS)) {
      gl.useProgram(P); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, D, gl.STATIC_DRAW);
      const at = gl.getAttribLocation(P, "p"), u = Object.fromEntries(["t", "a", "z", "px", "c"].map((k) => [k, gl.getUniformLocation(P, k)])); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 0, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      const dpr = Math.min(devicePixelRatio || 1, 1.75), tiny = $("tiny");
      drawStars = (time) => {
        const w = starBox.clientWidth, h = starBox.clientHeight; if (starBox.width !== (w * dpr | 0) || starBox.height !== (h * dpr | 0)) { starBox.width = w * dpr; starBox.height = h * dpr; gl.viewport(0, 0, starBox.width, starBox.height); }
        const p = passing(river), a = w / h, wide = a > 1, c = wide ? [-.62 + p * .3 + px * .03, .66 - p * .14 - py * .02, 2.15 - p * .6] : [p * .2 - .1, 1.12 - p * .1, 3.5 - p * .5], z = wide ? -.1 - p * .05 : -.2;
        gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1f(u.t, time / 1000 + p * 9); gl.uniform1f(u.a, a); gl.uniform1f(u.z, z); gl.uniform1f(u.px, dpr); gl.uniform3f(u.c, ...c); gl.drawArrays(gl.POINTS, 0, N);
        const q = wide ? 2.62 : 2.05, o = [Math.cos(q) - c[0], .0 - c[1], Math.sin(q) - c[2]], s = Math.sin(z), k = Math.cos(z), Y = o[1] * k + o[2] * s, e = -(o[2] * k - o[1] * s);   // the same sums, for the little bell
        tiny.style.transform = `translate3d(${(o[0] * 1.5 / a / e * .5 + .5) * w}px,${(.5 - Y * 1.5 / e * .5) * h}px,0) translate(-50%,-82%) scale(${1.7 / e})`;
      };
    }
  }
  if (!drawStars) { starBox.remove(); $("tiny").remove(); }
}

/* 3. The bell comes apart: 40 rendered frames drawn by scroll position */
const parts = track($("how")), bell = $("bell"), pen = bell.getContext("2d"), frames = [], caps = [...$("caps").children], rail = [...$("rail").children]; let last = -1;
new IntersectionObserver((es, o) => { if (!es[0].isIntersecting) return; o.disconnect(); for (let i = 0; i < 40; i++) { const im = new Image(); im.onload = () => { last = -1; }; im.src = `img/parts/${String(i).padStart(2, "0")}.webp`; frames[i] = im; } }, { rootMargin: "150% 0px" }).observe(parts);
function apart() {
  const p = calm ? 1 : pinned(parts), f = clamp(p * 1.12 - .04) * 39, at = Math.min(3, p * 4 | 0);
  caps.forEach((c, i) => { c.classList.toggle("on", i === at); c.classList.toggle("past", i < at); }); rail.forEach((r, i) => r.style.setProperty("--f", clamp(p * 4 - i)));
  const dpr = Math.min(devicePixelRatio || 1, 2), w = bell.clientWidth * dpr | 0, h = bell.clientHeight * dpr | 0; if (!w) return;
  if (bell.width !== w || bell.height !== h) { bell.width = w; bell.height = h; last = -1; }
  if (Math.abs(f - last) < .01) return; let im = frames[Math.round(f)]; if (!im?.complete || !im.naturalWidth) im = frames.find((x) => x?.complete && x.naturalWidth); if (!im) return; last = f;
  const s = Math.min(w / im.naturalWidth, h / im.naturalHeight); pen.clearRect(0, 0, w, h); pen.imageSmoothingQuality = "high"; pen.drawImage(im, (w - im.naturalWidth * s) / 2, (h - im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s);
}

/* 4. The street picture opens out, and it rains */
const grow = track($("grow")), rain = $("rain"), rp = rain.getContext("2d"), drops = Array.from({ length: 150 }, () => [Math.random(), Math.random(), .4 + Math.random() * .6]), splash = Array.from({ length: 46 }, () => [Math.random(), Math.random(), Math.random()]); let was = 0;
function street(time) {
  grow.style.setProperty("--g", calm ? 1 : ease(clamp((y - spot.get(grow)[0] + H * .35) / (H * 1.15))));
  const w = rain.clientWidth, h = rain.clientHeight, dt = Math.min(50, time - was); was = time; if (rain.width !== w || rain.height !== h) { rain.width = w; rain.height = h; }
  rp.clearRect(0, 0, w, h); rp.lineWidth = 1; for (const d of drops) { d[1] += dt * .0011 * d[2]; if (d[1] > 1.05) { d[1] = -.05; d[0] = Math.random(); } const X = d[0] * w * 1.1 - d[1] * h * .06, Y = d[1] * h; rp.strokeStyle = `rgba(215,225,240,${.17 * d[2]})`; rp.beginPath(); rp.moveTo(X, Y); rp.lineTo(X - 1.6, Y + 34 * d[2]); rp.stroke(); }
  for (const s of splash) { s[2] += dt * .0019; if (s[2] > 1) { s[0] = Math.random(); s[1] = Math.random(); s[2] = 0; } const k = .25 + s[1], R = s[2] * h * .03 * k; rp.strokeStyle = `rgba(225,228,235,${.24 * (1 - s[2]) * k})`; rp.beginPath(); rp.ellipse(s[0] * w, h * (.6 + s[1] * .42), R, R * .24, 0, 0, 7); rp.stroke(); }   // rings where drops land on the wet road
}

/* 5. The screens travel sideways. On touch, it is an ordinary swipe */
const reel = track($("reel")), lane = $("track"); let far = 0;
function layReel() { const swipe = calm || !mouse || W < 900; reel.classList.toggle("swipe", swipe); if (swipe) { far = 0; reel.style.height = ""; lane.tabIndex = 0; } else { lane.style.transform = ""; far = lane.scrollWidth - W; reel.style.height = far + H + "px"; } }
function slide() { if (!far) return; const p = pinned(reel); lane.style.transform = `translate3d(${-p * far}px,0,0)`; }

/* 6. Small things */
const steps = track($("steps")), road = track($("contact")), pic = $("street"), bar = $("prog"), top = $("top"); let before = scrollY;
addEventListener("scroll", () => { const s = scrollY; top.classList.toggle("solid", s > H * .8); top.classList.toggle("away", s > before + 2 && s > H * .6 && !top.matches(":hover")); before = s; }, { passive: true });
for (const b of all(".qs button")) b.onclick = () => { const on = b.parentElement.parentElement.classList.toggle("open"); b.setAttribute("aria-expanded", on); };
const taken = [0, 2, 3, 7, 8, 10, 13, 15, 16, 20, 21];
$("week").innerHTML = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => `<span>${d}</span>`).join("") + Array.from({ length: 24 }, (_, i) => `<i class="${i === 14 ? "new" : taken.includes(i) ? "x" : ""}"></i>`).join("");

const covers = all(".cover,.nextup").map(track);
if (!calm) { // headings rise out of their own line, a word at a time, as they arrive
  const up = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { up.unobserve(e.target); all(".rise>i", e.target).forEach((w, i) => w.animate([{ transform: "translateY(112%) rotate(4deg)" }, { transform: "none" }], { duration: 1100, delay: i * 70, easing: "cubic-bezier(.16,.9,.2,1)", fill: "backwards" })); } }, { rootMargin: "0px 0px -6% 0px" });
  for (const t of all("h2:not(.caps h2),.cover h1,.rows h3")) { const words = t.textContent.split(/\s+/); t.replaceChildren(...words.flatMap((w, i) => { const a = document.createElement("span"), b = document.createElement("i"); a.className = "rise"; b.textContent = w; a.append(b); return i ? [" ", a] : [a]; })); up.observe(t); }
}
/* The wheel glides instead of stepping. Touch, keys and the scroll bar keep their own feel */
let goal = null;
if (mouse && !calm) {
  addEventListener("wheel", (e) => {
    if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    for (let n = e.target; n instanceof Element && n !== document.body; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return;
    e.preventDefault(); goal = clamp((goal ?? scrollY) + e.deltaY * (e.deltaMode ? 32 : 1), 0, document.documentElement.scrollHeight - H);
  }, { passive: false });
  for (const k of ["pointerdown", "keydown", "hashchange"]) addEventListener(k, () => { goal = null; });
}
function glide() { if (goal === null) return; const d = goal - scrollY; if (Math.abs(d) < 1) { goal = null; return; } scrollTo({ top: scrollY + (Math.abs(d * .12) < 1 ? Math.sign(d) : d * .12), behavior: "instant" }); }

/* 7. The pointer: a trailing ring that names the action, buttons that lean towards it, and light on the cards */
const cur = $("cur"), label = cur.querySelector("b"); let cx = W / 2, cy = H / 2, hx = cx, hy = cy;
if (mouse && !calm) {
  addEventListener("pointermove", (e) => {
    if (e.clientY < 70) top.classList.remove("away");
    cur.hidden = false; hx = e.clientX; hy = e.clientY; mx = hx / W * 2 - 1; my = hy / H * 2 - 1;
    const t = e.target.closest?.("[data-cur]"); cur.classList.toggle("on", !!t); if (t) label.textContent = t.dataset.cur;
    const c = e.target.closest?.(".tile"); if (c) { const r = c.getBoundingClientRect(); c.style.setProperty("--mx", hx - r.left + "px"); c.style.setProperty("--my", hy - r.top + "px"); }
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { cur.hidden = true; });
  for (const b of all("[data-mag]")) { b.addEventListener("pointermove", (e) => { const r = b.getBoundingClientRect(); b.style.setProperty("--tx", (e.clientX - r.left - r.width / 2) * .22 + "px"); b.style.setProperty("--ty", (e.clientY - r.top - r.height / 2) * .3 + "px"); }); b.addEventListener("pointerleave", () => { b.style.removeProperty("--tx"); b.style.removeProperty("--ty"); }); }
}

/* the loop */
function frame(time) {
  glide();
  y = calm || Math.abs(scrollY - y) > H * 2 ? scrollY : y + (scrollY - y) * .16; px += (mx - px) * .06; py += (my - py) * .06;
  if (!calm && seen.has(stage)) hero(time);
  if (seen.has(river)) { const p = passing(river); words.forEach((s, i) => s.style.setProperty("--o", calm ? 1 : clamp((p - .2) * 3.1 * words.length / 1 - i, .3, 1))); drawStars?.(calm ? 0 : time); }
  if (seen.has(parts)) apart();
  if (seen.has(grow)) street(calm ? was : time);
  if (seen.has(reel)) slide();
  if (seen.has(steps)) [...steps.children].forEach((li, i, a) => li.style.setProperty("--o", calm ? 1 : clamp((passing(steps) - .12) * 2.6 * a.length - i, .32, 1)));
  if (!calm) for (const c of covers) if (seen.has(c)) c.firstElementChild.style.transform = `translate3d(0,${(passing(c) - .5) * 90}px,0) scale(1.1)`;
  if (seen.has(road) && !calm) pic.style.transform = `translate3d(0,${(passing(road) - .5) * 60}px,0)`;
  bar.style.transform = `scaleX(${clamp(y / Math.max(1, document.documentElement.scrollHeight - H))})`;
  if (!cur.hidden) { cx += (hx - cx) * .2; cy += (hy - cy) * .2; cur.style.transform = `translate3d(${cx}px,${cy}px,0)`; }
  requestAnimationFrame(frame);
}

/* Pages. Each lives at its own #name, and the picture you chose grows into the next page */
const PAGES = ["clinics", "coaching", "gyms"]; let now = "home", homeY = 0, chosen = null;
const jump = (t) => { goal = null; before = t + 1e4; scrollTo({ top: t, behavior: "instant" }); };
function show(page, spotId) {
  for (const v of all(".view")) v.hidden = v.id !== "v-" + page;
  document.title = { home: "Marlowbell", clinics: "Clinics, Marlowbell", coaching: "Coaching and schools, Marlowbell", gyms: "Gyms, Marlowbell" }[page];
  now = page; layReel(); measure(); const e = spotId && $(spotId); jump(e ? e.getBoundingClientRect().top + scrollY - 10 : page === "home" ? homeY : 0); y = scrollY; measure(); top.classList.toggle("away", false);
}
async function route() {
  const h = location.hash.slice(1), page = PAGES.includes(h) ? h : h === "contact" ? now : "home", id = PAGES.includes(h) || h === "home" || !h ? "" : h;
  if (page === now) { if (h === "home" || !h) scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" }); return; }
  const from = chosen || $("v-" + now).querySelector(".cover img"), name = page; chosen = null;
  if (now === "home") homeY = scrollY;
  const back = page === "home" && !id && $("v-home").querySelector(`[data-pic=${now}]`);
  if (!document.startViewTransition || calm) return show(page, id);
  const small = from?.closest(".view") && (page !== "home" || back); if (small) from.style.viewTransitionName = "pic"; let to;
  const vt = document.startViewTransition(() => { if (small) from.style.viewTransitionName = ""; show(page, id); to = page === "home" ? back : $("v-" + name).querySelector(".cover img"); if (small && to) to.style.viewTransitionName = "pic"; });
  try { await vt.finished; } catch {} if (to) to.style.viewTransitionName = "";
}
addEventListener("click", (e) => { const a = e.target.closest?.('a[href^="#"]'); if (!a) return; chosen = a.querySelector("img"); const h = a.getAttribute("href").slice(1), t = !PAGES.includes(h) && $(h);
  if (h === "home" && now !== "home" && !a.closest(".nextup")) homeY = 0;
  if (t && t.offsetParent !== null) { e.preventDefault(); history.replaceState(null, "", "#" + h); scrollTo({ top: t.getBoundingClientRect().top + scrollY - (t.classList.contains("parts") ? 0 : 6), behavior: calm ? "auto" : "smooth" }); } });
addEventListener("hashchange", route);
const resize = () => { layReel(); measure(); }; addEventListener("resize", resize); addEventListener("load", resize); new ResizeObserver(() => measure()).observe(document.body);
layReel(); measure(); const first = location.hash.slice(1); if (PAGES.includes(first)) show(first); else if (first && first !== "home" && $(first)) show("home", first);
requestAnimationFrame(frame);
}
