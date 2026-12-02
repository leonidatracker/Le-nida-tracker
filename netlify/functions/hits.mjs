// Privacy-friendly visit counter for Leonida Tracker – no cookies, no IP addresses, nothing personal stored.
// POST /api/hit   { p: path, r: referrer }  -> counts one page view in today's totals
// GET  /api/hits?days=30   (header x-stats-key) -> daily totals for the private /stats/ page
// Totals per day: views, pages, referring sites, device type and country (from Netlify's geo lookup).
import { getStore } from "@netlify/blobs";

// SHA-256 of the private stats key (the key itself is never stored in the code).
const KEY_HASH = "6022432e3a8a3d882c691f2e399a357e647914f06b8bca4e625e48a189904651";
const BOT_RE = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|curl|wget|python|java\/|facebookexternalhit|embedly|discordbot|whatsapp|telegram/i;
const MAX_KEYS = 400; // per list per day, to keep each day small

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json", "cache-control": "no-store" }
});
const day = (d = new Date()) => d.toISOString().slice(0, 10);
const bump = (obj, key) => {
  if (!key) return;
  if (obj[key] === undefined && Object.keys(obj).length >= MAX_KEYS) key = "(other)";
  obj[key] = (obj[key] || 0) + 1;
};
async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export default async (req, context) => {
  const url = new URL(req.url);
  const store = getStore("hits");

  if (url.pathname === "/api/hit") {
    if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
    const ua = req.headers.get("user-agent") || "";
    if (!ua || BOT_RE.test(ua)) return json({ ok: true, skipped: "bot" });
    let body = {};
    try { const t = await req.text(); if (t.length < 2000) body = JSON.parse(t || "{}"); } catch {}
    const path = typeof body.p === "string" && body.p.startsWith("/") ? body.p.slice(0, 120).split(/[?#]/)[0] : "/";
    let ref = "";
    try {
      if (body.r) {
        const h = new URL(body.r).hostname.replace(/^www\./, "");
        ref = /(^|\.)leonida-tracker\.com$/.test(h) ? "" : h.slice(0, 80);
      }
    } catch {}
    const device = /PlayStation|Xbox|Nintendo/i.test(ua) ? "Console" : /iPad|Tablet/i.test(ua) ? "Tablet" : /Mobi|Android|iPhone/i.test(ua) ? "Phone" : "Desktop";
    const country = (context && context.geo && context.geo.country && context.geo.country.name) || "Unknown";
    const key = day();
    const d = (await store.get(key, { type: "json" })) || { views: 0, pages: {}, refs: {}, devices: {}, countries: {} };
    d.views += 1;
    bump(d.pages, path);
    bump(d.refs, ref || "(direct or search)");
    bump(d.devices, device);
    bump(d.countries, country);
    await store.setJSON(key, d);
    return json({ ok: true });
  }

  if (url.pathname === "/api/hits") {
    const given = req.headers.get("x-stats-key") || "";
    if (!given || (await sha256(given)) !== KEY_HASH) return json({ error: "wrong key" }, 401);
    const days = Math.min(Math.max(parseInt(url.searchParams.get("days") || "30", 10) || 30, 1), 120);
    const out = [];
    for (let i = days - 1; i >= 0; i--) {
      const k = day(new Date(Date.now() - i * 86400000));
      out.push({ day: k, ...((await store.get(k, { type: "json" })) || { views: 0, pages: {}, refs: {}, devices: {}, countries: {} }) });
    }
    return json({ days: out });
  }
  return json({ error: "not found" }, 404);
};

export const config = { path: ["/api/hit", "/api/hits"] };
