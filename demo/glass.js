// Finishing touches shared by every screen: light that follows the pointer, and a page that rises in when opened.
{
  const main = document.querySelector("main"); let t;
  const enter = () => { main.scrollTo(0, 0); main.classList.remove("enter"); void main.offsetWidth; main.classList.add("enter"); clearTimeout(t); t = setTimeout(() => main.classList.remove("enter"), 900); };
  addEventListener("hashchange", enter); for (const b of document.querySelectorAll("nav button")) b.addEventListener("click", enter); enter();
  if (matchMedia("(hover:hover)").matches) main.addEventListener("pointermove", (e) => { const p = e.target.closest(".panel,.result"); if (!p) return; const r = p.getBoundingClientRect(); p.style.setProperty("--mx", e.clientX - r.left + "px"); p.style.setProperty("--my", e.clientY - r.top + "px"); }, { passive: true });
}
// A round badge with a person's initials
globalThis.avatar = (name) => { const e = document.createElement("i"); e.className = "av a" + [...name].reduce((a, c) => a + c.codePointAt(0), 0) % 4; e.textContent = name.split(/\s+/).map((w) => [...w][0]).filter(Boolean).slice(0, 2).join("").toUpperCase(); e.setAttribute("aria-hidden", "true"); return e; };
