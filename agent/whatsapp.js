// WhatsApp Business Platform (Meta's official Cloud API).
import { createHmac, timingSafeEqual } from "node:crypto";

export const same = (a, b) => { const x = createHmac("sha256", "cmp").update(String(a)).digest(), y = createHmac("sha256", "cmp").update(String(b)).digest(); return timingSafeEqual(x, y); };
export const signed = (raw, header, secret) => !!secret && !!header && same(header, "sha256=" + createHmac("sha256", secret).update(raw).digest("hex"));

/* Only messages for our own number; delivery receipts are ignored. */
export const messagesIn = (body, numberId) => (body?.entry || []).flatMap((e) => e.changes || []).filter((c) => c.field === "messages" && String(c.value?.metadata?.phone_number_id) === String(numberId)).flatMap((c) => c.value.messages || [])
  .map((m) => ({ id: m.id, from: m.from, type: m.type, audio: m.audio?.id, text: m.text?.body || m.button?.text || m.interactive?.button_reply?.title || m.interactive?.list_reply?.title || "" }));

export function openWhatsApp({ token, numberId, base = "https://graph.facebook.com", version = "v26.0" }) {
  const auth = { authorization: `Bearer ${token}` };
  async function call(path, body) {
    for (let i = 0; ; i++) {
      const r = await fetch(`${base}/${version}/${path}`, { method: "POST", signal: AbortSignal.timeout(20000), headers: { ...auth, ...(body instanceof FormData ? {} : { "content-type": "application/json" }) }, body: body instanceof FormData ? body : JSON.stringify(body) });
      if (r.ok) return r.json();
      const code = await r.json().then((j) => j.error?.code, () => 0);
      if (i < 2 && r.status === 429) { await new Promise((f) => setTimeout(f, 500 * 4 ** i)); continue; }
      throw new Error(code === 131047 ? "It's more than 24 hours since they last wrote, so WhatsApp only allows an approved template." : `WhatsApp refused it (${r.status}, code ${code || "none"}).`);
    }
  }
  const send = (to, d) => call(`${numberId}/messages`, { messaging_product: "whatsapp", recipient_type: "individual", to, ...d });
  return {
    text: (to, body) => send(to, { type: "text", text: { body: body.slice(0, 4096) } }),
    /* up to three tap-to-answer buttons, 20 characters each */
    choices(to, body, options) {
      const o = [...new Set(options)].filter((x) => x.length <= 20).slice(0, 3);
      if (!o.length || o.length !== options.length || body.length > 1024) return this.text(to, body);
      return send(to, { type: "interactive", interactive: { type: "button", body: { text: body }, action: { buttons: o.map((title, i) => ({ type: "reply", reply: { id: `c${i}`, title } })) } } });
    },
    template: (to, name, code, values) => send(to, { type: "template", template: { name, language: { code }, components: [{ type: "body", parameters: values.map((text) => ({ type: "text", text })) }] } }),
    seen: (id) => call(`${numberId}/messages`, { messaging_product: "whatsapp", status: "read", message_id: id, typing_indicator: { type: "text" } }),
    async audio(id) {
      const m = await fetch(`${base}/${version}/${id}`, { headers: auth, signal: AbortSignal.timeout(20000) }).then((r) => r.ok ? r.json() : Promise.reject(new Error(`Media lookup ${r.status}`)));
      if (m.file_size > 16e6) throw new Error("Voice note too large");
      const r = await fetch(m.url, { headers: auth, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`Media download ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    },
    async voice(to, ogg) {
      const f = new FormData(); f.set("messaging_product", "whatsapp"); f.set("type", "audio/ogg"); f.set("file", new Blob([ogg], { type: "audio/ogg" }), "reply.ogg");
      const { id } = await call(`${numberId}/media`, f); return send(to, { type: "audio", audio: { id } });
    },
  };
}
