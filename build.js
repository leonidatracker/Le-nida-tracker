#!/usr/bin/env node
/*
  Netlify build: node build.js  ->  publishes ./dist   (never commit dist/)

  What it does
  - Reads the tracker data (REGIONS + CATEGORIES) straight out of index.html,
    so the scheduled data updates only ever need to edit index.html.
  - Writes one list page per category that has real (non-placeholder) items, e.g. /gta-6-missions/.
  - Writes one page per guide in guides/*.html (question pages, e.g. /how-many-missions-in-gta-6/)
    plus a /guides/ index. Guides use data tokens (see GUIDE TOKENS below) so numbers stay current.
  - Fills the tracker's "Full lists" links and the crawlable "About" section, adds FAQ structured data,
    and writes sitemap.xml and llms.txt.
  Fails loudly on duplicate ids, a broken DATA section, a bad guide header or an unknown token.

  GUIDE TOKENS (usable in a guide's body, answer and faq)
    {{count:CAT}}                 number of real items in a category (missions, collectibles, vehicles,
                                  properties, activities, trophies)
    {{count:CAT:PATTERN}}         items whose name or note matches PATTERN (case-insensitive regex)
    {{table:CAT}} / {{table:CAT:PATTERN}}   a table of those items (name + note, region if it varies)
    {{sumnum:CAT:PATTERN}}        sum of the first number in each matching item's note (e.g. "24 cards")
    {{sumcash:CAT:PATTERN}}       sum of the first $ amount in each matching item's note, formatted $12,345
    {{chapters}}                  table of story chapters with mission counts (from mission notes)
    {{tiers}}                     trophy tier breakdown, e.g. "1 Platinum, 3 Gold, 7 Silver and 44 Bronze"
    {{updated}}                   build date, e.g. 23 November 2026
    {{bycounty:CAT:PATTERN}}      tables grouped by the county named in each note
    {{cardsets}}                  every trading-card set with its confirmed card locations
    {{route:CAT:TITLE::PATTERN}}  loop diagram of matching items in data order (schematic, not to scale)
    {{missables}}                 every item marked missable, grouped by list
  Guide meta can also have "stats": { "cards": [[value, label], ...], "verified": [found, total, label] }
  and "icon" (flamingo, card, bank, stunt, garage, trophy, flag, tips, lotus, book, people, car, check, alert, pad).
*/
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = __dirname;
const OUT = path.join(ROOT, "dist");
const SITE = "https://leonida-tracker.com";
const ADSENSE = '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3997327230760263" crossorigin="anonymous"></script>';

const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

/* ---------- 1. Data ---------- */
const start = html.indexOf("const REGIONS");
const end = html.indexOf("/* Category icons");
if (start < 0 || end < 0 || end < start) throw new Error("Could not find the DATA section in index.html");
const ctx = {};
vm.createContext(ctx);
vm.runInContext(html.slice(start, end).replace(/\bconst (REGIONS|CATEGORIES)\b/g, "var $1"), ctx);
const CATEGORIES = ctx.CATEGORIES;
if (!Array.isArray(CATEGORIES) || !CATEGORIES.length) throw new Error("CATEGORIES is empty");
const ids = new Set();
for (const c of CATEGORIES) for (const i of c.items) {
  if (ids.has(i.id)) throw new Error("Duplicate item id: " + i.id);
  ids.add(i.id);
}
const realItems = c => c.items.filter(i => !i.placeholder);
// Items whose note says they can be missed (same rule as the tracker page)
const isMissable = i => /missable|can't be reached after|Chapter 1 only/i.test(i.note || "");
// "map region to be confirmed" is never shown – a region appears only once it's confirmed
const cleanNote = n => String(n || "").replace(/\s*[–-]\s*map region to be confirmed/gi, "").trim();
const catByKey = k => {
  const c = CATEGORIES.find(c => c.key === k);
  if (!c) throw new Error("Unknown category in guide token: " + k);
  return c;
};

/* ---------- 2. Helpers ---------- */
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
const now = new Date();
const today = now.toISOString().slice(0, 10);
const prettyDate = now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
const fmt = n => n.toLocaleString("en-GB");
const stripTags = s => String(s).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

/* ---------- 3. List-page copy (own words; counts filled in from data) ---------- */
const PAGES = {
  missions: {
    slug: "gta-6-missions", noun: "story missions", h1: "GTA 6 story missions",
    title: n => `GTA 6 Mission List: All ${n} Story Missions in Order`,
    intro: n => `Every main story mission in Grand Theft Auto VI that we've confirmed so far – ${n} in total – listed in the order you play them, with the chapter each one belongs to. Tick them off in the free tracker as you go and your progress saves automatically.`,
    faq: n => [[`How many story missions are in GTA 6?`, `Our list currently has ${n} confirmed main story missions across the game's chapters. We add more as they're verified, so the number may still grow.`]]
  },
  collectibles: {
    slug: "gta-6-collectibles", noun: "collectibles", h1: "GTA 6 collectibles",
    title: n => `GTA 6 Collectibles Checklist: ${n} Collectible Types & Sets`,
    intro: n => `A checklist of the collectibles in Grand Theft Auto VI – card sets, scans, hidden items and more, ${n} entries so far. Individual locations are added as players confirm them. Use the tracker to mark each one off as you complete it.`,
    faq: n => [[`How many collectibles are in GTA 6?`, `We currently track ${n} collectible types, sets and confirmed locations. Counts for each type are shown in the notes; exact locations are added once more than one source confirms them.`]]
  },
  vehicles: {
    slug: "gta-6-vehicles", noun: "vehicles", h1: "GTA 6 vehicles",
    title: n => `GTA 6 Vehicle List: ${n} Cars and Where to Find Them`,
    intro: n => `Vehicles you can find in Grand Theft Auto VI and where to get them – ${n} entries so far, including Randy's Wish List cars and their spawn spots. Tick off each one in the tracker as you add it to your collection.`,
    faq: n => [[`Where do I find the cars for Randy's Wish List in GTA 6?`, `Each Wish List car's known spawn spot is listed on this page. Some only appear at certain times of day, so check the note for each car.`]]
  },
  properties: {
    slug: "gta-6-properties", noun: "properties", h1: "GTA 6 properties and garages",
    title: n => `GTA 6 Properties & Garages: All ${n} With Prices`,
    intro: n => `Properties and garages you can own in Grand Theft Auto VI, with prices and locations where they're known – ${n} so far. Mark each one in the tracker to see how close you are to owning them all.`,
    faq: n => [[`How many garages can you buy in GTA 6?`, `We currently list ${n} garages and properties, including one you're given during the story. Prices are shown where they've been confirmed.`]]
  },
  activities: {
    slug: "gta-6-side-activities", noun: "side activities", h1: "GTA 6 side activities",
    title: n => `GTA 6 Side Activities Checklist: ${n} Activities, Jobs & Locations`,
    intro: n => `Side activities, robberies, races, stunts and Strangers & Freaks missions in Grand Theft Auto VI – ${n} entries on our list so far, with notes on what each involves and which trophies they count towards.`,
    faq: n => [[`How many side activities are in GTA 6?`, `Our checklist currently has ${n} side activity entries – activity types plus individual locations such as stunt jumps, drone races and robberies – and we add more as they're confirmed.`]]
  },
  cheats: {
    slug: "gta-6-cheats", noun: "cheats", h1: "GTA 6 cheats and how to unlock them",
    heading: n => `GTA 6 cheats: all ${n} cheats and how to unlock them`,
    title: n => `GTA 6 Cheats: All ${n} Cheats and How to Unlock Them`,
    intro: n => `All ${n} cheats in Grand Theft Auto VI, grouped by type, with the button code and the challenge that unlocks each one. Cheats only work once you've finished the story, and using one turns off trophies for that session.`,
    faq: n => [
      [`How many cheats are in GTA 6?`, `There are ${n} cheats: player, wanted level, weapon and combat, vehicle spawn, world and screen-filter cheats. Each one is unlocked by its own challenge.`],
      [`How do you enter cheats in GTA 6?`, `Finish the story first. Then press Up on the D-pad to open the phone, hold L1 (LB on Xbox), press R1 (RB), and enter the code on the D-pad.`],
      [`Do cheats disable trophies in GTA 6?`, `Yes. Using any cheat turns off trophies and achievements for the rest of that play session. Most guides also report that saving is blocked until you quit, so save first and reload a clean save afterwards.`],
      [`Do cheats affect 100% completion?`, `Unconfirmed. We haven't found two reliable sources that say whether progress made with a cheat active counts towards 100%. As saving is reported to be blocked while a cheat is on, the safe answer is to do your 100% run without cheats.`],
      [`Do you need cheats for any trophy?`, `Unconfirmed. No trophy on our list mentions cheats, but we haven't found two sources that confirm it either way.`]
    ],
    head: () => `<style>${CHEAT_CSS}</style>`,
    body: items => cheatsBody(items)
  },
  trophies: {
    slug: "gta-6-trophies", noun: "trophies", h1: "GTA 6 trophies and achievements",
    heading: n => `GTA 6 trophies: all ${n} and how to get the Platinum`,
    title: n => `GTA 6 Trophies: All ${n} and How to Get the Platinum`,
    intro: n => `The full Grand Theft Auto VI trophy and achievement list – all ${n}, including the Platinum – grouped by type, with what each one asks for, which checklist counts towards it, and a roadmap to the Platinum.`,
    faq: n => [
      [`How many trophies are in GTA 6?`, `${n} in total: ${tiers()}. On Xbox the same list is ${n} achievements.`],
      [`Is there a Platinum trophy in GTA 6?`, `Yes – Vice Got a Price!, for unlocking every other trophy. That includes A Long Road for reaching 100% completion.`],
      [`Are any GTA 6 trophies missable?`, `Possibly one. Most trophy guides say Positive Mental Attitude can be missed, because it needs every meditation spot and Jason's House on Key Lento is only available in Chapter 1. A few guides say nothing is missable, so do that meditation in Chapter 1 to be safe.`],
      [`Do cheats affect trophies in GTA 6?`, `Yes. Using a cheat turns off trophies and achievements for the rest of that play session. Load a save made before the cheat, or restart the game, to earn them again.`],
      [`Are there online trophies?`, `No. Every trophy is earned in the single-player game.`]
    ],
    head: () => `<style>${CHEAT_CSS}</style>`,
    body: items => trophiesBody(items)
  }
};
const fallbackPage = c => ({
  slug: "gta-6-" + c.key, noun: c.title.toLowerCase(), h1: "GTA 6 " + c.title.toLowerCase(),
  title: n => `GTA 6 ${c.title}: Full List (${n})`,
  intro: n => `${n} ${c.title.toLowerCase()} in Grand Theft Auto VI, with notes. Track them in the free checklist.`,
  faq: () => []
});
const live = CATEGORIES
  .filter(c => realItems(c).length > 0)
  .map(c => ({ cat: c, page: PAGES[c.key] || fallbackPage(c), items: realItems(c) }));

/* ---------- 4. Guide tokens ---------- */
function itemsMatching(catKey, pattern) {
  const items = realItems(catByKey(catKey));
  if (!pattern) return items;
  const re = new RegExp(pattern, "i");
  return items.filter(i => re.test(i.name) || re.test(i.note || "") || re.test(i.name + " | " + (i.note || "")));
}
function tableHTML(items) {
  if (!items.length) return `<p class="note">Nothing confirmed yet – check back soon.</p>`;
  const showRegion = new Set(items.map(i => i.region)).size > 1 && items.some(i => i.region !== "Leonida");
  return `<table><tbody>${items.map((i, idx) => `
    <tr><td class="num">${idx + 1}</td><td><b>${esc(i.name)}${isMissable(i) ? '<span class="missable">Missable</span>' : ""}</b>${cleanNote(i.note) ? `<span class="note">${esc(cleanNote(i.note))}</span>` : ""}${"code" in i ? (i.code ? `<span class="code">${i.code.split(" ").map(k => `<kbd>${esc(k)}</kbd>`).join("")}</span>` : `<span class="note"><i>Code not found yet</i></span>`) : ""}</td>${showRegion ? `<td class="reg">${esc(i.region)}</td>` : ""}</tr>`).join("")}
  </tbody></table>`;
}
// Group items by the county (or region) named in their note; unknown areas go last, marked as not yet verified.
function areaOf(i) {
  const t = (i.note || "") + " | " + (i.region || "");
  const m = /\b((?:North |South |East |West )?[A-Z][a-z]+(?:-[A-Z][a-z]+)? County)\b/.exec(t);
  if (m) return m[1].replace(/^(North|South|East|West) /, "");
  for (const r of ["Vice City", "Ambrosia", "Port Gellhorn", "Mount Kalaga", "Grassrivers", "Leonida Keys"]) if (t.includes(r)) return r;
  return "";
}
function byCounty(items) {
  if (!items.length) return `<p class="note">Nothing confirmed yet – check back soon.</p>`;
  const groups = new Map();
  for (const i of items) { const a = areaOf(i) || "Area not yet verified"; if (!groups.has(a)) groups.set(a, []); groups.get(a).push(i); }
  const keys = [...groups.keys()].sort((a, b) => (a === "Area not yet verified") - (b === "Area not yet verified") || groups.get(b).length - groups.get(a).length);
  return keys.map(k => `<h3>${esc(k)} (${groups.get(k).length})</h3>${tableHTML(groups.get(k))}`).join("");
}
// One section per trading-card set: how many cards, how many locations are confirmed, then the confirmed ones.
function cardSets() {
  const coll = realItems(catByKey("collectibles"));
  return coll.filter(i => / card set$/.test(i.name)).map(set => {
    const name = set.name.replace(/ card set$/, "");
    const total = +((/(\d+)/.exec(set.note || "") || [])[1] || 0);
    const found = coll.filter(i => i.name.startsWith(name + " card: "));
    return `<h3>${esc(name)} – ${total} cards</h3><p class="note" style="margin:2px 0 6px">${Math.min(found.length, total)} of ${total} locations confirmed${found.length < total ? "; the rest are not yet verified and will be added once they are." : "."}</p>${found.length ? tableHTML(found) : ""}`;
  }).join("");
}
function chapters() {
  const map = new Map();
  for (const m of realItems(catByKey("missions"))) {
    const g = /Chapter\s+(\d+)(?:\s*\(([^)]+)\))?/i.exec(m.note || "");
    const key = g ? `Chapter ${g[1]}${g[2] ? " – " + g[2] : ""}` : "Chapter not yet confirmed";
    map.set(key, (map.get(key) || 0) + 1);
  }
  return `<table><tbody>${[...map].sort((a, b) => a[0].localeCompare(b[0], "en", { numeric: true })).map(([k, v]) => `<tr><td><b>${esc(k)}</b></td><td class="reg">${v} missions</td></tr>`).join("")}</tbody></table>`;
}
function tiers() {
  const order = ["Platinum", "Gold", "Silver", "Bronze"], counts = {};
  for (const t of realItems(catByKey("trophies"))) {
    const tier = order.find(o => (t.note || "").startsWith(o));
    if (tier) counts[tier] = (counts[tier] || 0) + 1;
  }
  const parts = order.filter(o => counts[o]).map(o => `${counts[o]} ${o}`);
  return parts.length > 1 ? parts.slice(0, -1).join(", ") + " and " + parts.at(-1) : parts.join("");
}
// Every item marked missable, grouped by list.
function missables() {
  return CATEGORIES.map(c => [c, realItems(c).filter(isMissable)]).filter(([, l]) => l.length)
    .map(([c, l]) => `<h3>${esc(c.title)} (${l.length})</h3>${tableHTML(l)}`).join("") || `<p class="note">Nothing confirmed as missable yet.</p>`;
}
function render(text) {
  return String(text).replace(/\{\{([^}]+)\}\}/g, (_, tok) => {
    const [name, cat, ...rest] = tok.split(":");
    const pattern = rest.join(":");
    switch (name) {
      case "count": return String(itemsMatching(cat, pattern).length);
      case "table": return tableHTML(itemsMatching(cat, pattern));
      case "sumnum": return fmt(itemsMatching(cat, pattern).reduce((s, i) => { const m = /(\d[\d,]*)/.exec(i.note || ""); return s + (m ? +m[1].replace(/,/g, "") : 0); }, 0));
      case "sumcash": return "$" + fmt(itemsMatching(cat, pattern).reduce((s, i) => { const m = /\$(\d[\d,]*)/.exec(i.note || ""); return s + (m ? +m[1].replace(/,/g, "") : 0); }, 0));
      case "chapters": return chapters();
      case "bycounty": return byCounty(itemsMatching(cat, pattern));
      case "cardsets": return cardSets();
      case "route": { const [title, ...rest] = pattern.split("::"); return routeHTML({ cat, title, pattern: rest.join("::") }); }
      case "missables": return missables();
      case "tiers": return tiers();
      case "updated": return prettyDate;
      default: throw new Error("Unknown guide token: {{" + tok + "}}");
    }
  });
}

/* ---------- 5. Guides ---------- */
const GUIDE_DIR = path.join(ROOT, "guides");
const guides = fs.existsSync(GUIDE_DIR) ? fs.readdirSync(GUIDE_DIR).filter(f => f.endsWith(".html")).sort().map(f => {
  const raw = fs.readFileSync(path.join(GUIDE_DIR, f), "utf8");
  const m = /^\s*<!--meta\s*([\s\S]*?)-->\s*([\s\S]*)$/.exec(raw);
  if (!m) throw new Error(`guides/${f}: missing <!--meta {...} --> header`);
  let meta;
  try { meta = JSON.parse(m[1]); } catch (e) { throw new Error(`guides/${f}: meta is not valid JSON – ${e.message}`); }
  for (const k of ["title", "h1", "description", "answer"]) if (!meta[k]) throw new Error(`guides/${f}: meta.${k} is required`);
  for (const k of ["title", "h1", "description"]) meta[k] = stripTags(render(meta[k]));
  meta.slug = f.replace(/\.html$/, "");
  meta.body = m[2];
  return meta;
}).sort((a, b) => (b.published || "").localeCompare(a.published || "") || a.slug.localeCompare(b.slug)) : [];
const slugs = new Set([...live.map(l => l.page.slug), ...guides.map(g => g.slug), "guides"]);
if (slugs.size !== live.length + guides.length + 1) throw new Error("A guide slug clashes with another page");

/* ---------- 5a. Guide graphics: thumbnails, stat cards, route diagrams (all inline SVG, no image requests) ---------- */
const THUMB_ICONS = {
  flamingo: '<path d="M15 3.5a2 2 0 1 0 0 4c-2.2 1.8-2.5 4.3-.6 5.6 2.3 1.6 1.8 5-1.9 5H9.2c-2.6 0-3.4-2.8-1-3.8 1.8-.7 3.7-.3 5.3.6"/><path d="M12 18v3.5M10 21.5h4"/><path d="M17 5l2.2.9"/>',
  card: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6"/><path d="M12 16.5h.01"/>',
  bank: '<path d="M3 9l9-5 9 5"/><path d="M5 10v8M9.7 10v8M14.3 10v8M19 10v8"/><path d="M3 20h18"/>',
  stunt: '<path d="M3 19h9l6-7"/><path d="M5 19v-2.5"/><path d="M13 8.5c2.2-3.5 6-3.6 8-.8"/><path d="M19.4 5.4l1.7 2.4-2.8.6"/>',
  garage: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M8 20v-6h8v6M8 17h8"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M9 20h6"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  tips: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  lotus: '<path d="M12 20c-4 0-8-2-9-6 3 0 6 1 9 4 3-3 6-4 9-4-1 4-5 6-9 6z"/><path d="M12 18c-2-3-2-7 0-11 2 4 2 8 0 11z"/>',
  book: '<path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1z"/><path d="M12 6v14"/>',
  people: '<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2.5 20c.5-4 3-6 5.5-6s5 2 5.5 6M13.5 19c.4-3 2-4.5 3.5-4.5s3.2 1.5 3.5 4.5"/>',
  car: '<path d="M3 16v-3l2.2-5h13.6l2.2 5v3z"/><path d="M5 13h14"/><circle cx="7.5" cy="17" r="1.8"/><circle cx="16.5" cy="17" r="1.8"/>',
  check: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 9l2 2 4-4M8 15h8"/>',
  alert: '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17h.01"/>',
  pad: '<rect x="3" y="7" width="18" height="10" rx="5"/><path d="M8 10v4M6 12h4"/><path d="M15 11h.01M17 13h.01"/>'
};
const thumbIconFor = slug => [["flamingo","flamingo"],["card","card"],["bank","bank"],["stunt","stunt"],["garage","garage"],["trophy","trophy"],["trophies","trophy"],["mission","flag"],["beginner","tips"],["meditation","lotus"],["book","book"],["strangers","people"],["randy","car"],["100-percent","check"],["chapter-1","alert"],["cheat","pad"],["setup","pad"]].find(([k]) => slug.includes(k))?.[1] || "check";
function thumbSVG(icon, size = 64) {
  return `<svg class="thumb" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><rect x="1.5" y="1.5" width="61" height="61" rx="12" fill="#ffcf3d" stroke="#123c47" stroke-width="3"/><path d="M3 30h58v20H3z" fill="#ff8a3d"/><path d="M12 50a20 20 0 0 1 40 0z" fill="#ff4f87"/><path d="M3 50h58v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6z" fill="#123c47"/><circle cx="32" cy="27" r="16" fill="#fffbf2" stroke="#123c47" stroke-width="2.5"/><g transform="translate(20 15)" fill="none" stroke="#123c47" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${THUMB_ICONS[icon] || THUMB_ICONS.check}</g></svg>`;
}
// Stat card: meta.stats = { cards: [[value, label], ...], verified: [found, total, label] } – values may use tokens
function statsHTML(st) {
  if (!st) return "";
  const cards = (st.cards || []).map(([v, l]) => `<div class="stat"><b>${render(v)}</b><span>${render(l)}</span></div>`).join("");
  let bar = "";
  if (st.verified) {
    const f = +stripTags(render(st.verified[0])), t = +stripTags(render(st.verified[1]));
    const pct = t ? Math.min(100, Math.round(f / t * 100)) : 0;
    bar = `<div class="vwrap"><div class="vlabel"><b>${f} of ${t}</b> ${esc(render(st.verified[2] || "verified so far"))}${f < t ? " – the rest are not yet verified" : ""}</div><div class="vbar" role="img" aria-label="${f} of ${t} verified"><i style="width:${pct}%"></i></div></div>`;
  }
  return `<div class="statcard">${cards ? `<div class="stats">${cards}</div>` : ""}${bar}</div>`;
}
// Route diagram: stops in the order the data lists them, drawn as one loop. Schematic, not to scale.
function routeHTML(r) {
  const stops = itemsMatching(r.cat, r.pattern);
  if (stops.length < 2) return "";
  const W = 640, H = 340, cx = 320, cy = 170, rx = 140, ry = 108, n = stops.length;
  const pts = stops.map((_, k) => { const a = -Math.PI * 0.75 + k * 2 * Math.PI / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
  const loop = pts.map((p, k) => `${k ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ") + " Z";
  const label = i => esc(i.name.replace(/^[^:]+:\s*/, "").replace(/^Belpoint |^Vice City /, ""));
  const dots = pts.map((p, k) => {
    const right = p[0] >= cx, lx = p[0] + (right ? 22 : -22), ly = p[1] + (p[1] < cy ? -16 : 26);
    return `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="16" fill="${k ? "#ff4f87" : "#1f8f8a"}" stroke="#123c47" stroke-width="3"/><text x="${p[0].toFixed(1)}" y="${(p[1] + 6).toFixed(1)}" class="rn">${k + 1}</text><text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" class="rl" text-anchor="${right ? "start" : "end"}">${label(stops[k])}</text>`;
  }).join("");
  return `<figure class="route"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(r.title)}: ${stops.map(label).join(", ")}"><rect width="${W}" height="${H}" rx="16" fill="#bfe8de"/><path d="${loop}" fill="none" stroke="#123c47" stroke-width="4" stroke-dasharray="10 8" stroke-linejoin="round"/>${dots}</svg><figcaption><b>${esc(r.title)}</b> – suggested order, not to scale. Start at 1 (teal) and follow the loop; each stop's note below says exactly where it is.</figcaption><ol>${stops.map(i => `<li><b>${esc(i.name.replace(/^[^:]+:\s*/, ""))}</b> – ${esc(cleanNote(i.note))}</li>`).join("")}</ol></figure>`;
}

/* ---------- 5b. Small shared helpers ---------- */
// TODO(AdSense): replace each AD_SLOT comment with an ad unit once approval is confirmed. Never place one inside the checklist or over the map.
const AD_SLOT = where => `\n<!-- AD SLOT (${where}) – disabled until AdSense approval is confirmed. Paste the ad unit code here later. -->\n`;
const SHARE_JS = `document.querySelectorAll(".share-guide").forEach(b => b.addEventListener("click", async () => {
  const url = location.origin + location.pathname, msg = b.parentNode.querySelector(".share-msg");
  try { if (navigator.share) { await navigator.share({ title: b.dataset.title, url }); return; } await navigator.clipboard.writeText(url); msg.textContent = "Link copied"; }
  catch (e) { if (e && e.name !== "AbortError") msg.textContent = url; }
}));`;
// Guides shown in "Popular guides" on the homepage, in this order (missing slugs are skipped).
const popList = sl => { const l = live.find(l => l.page.slug === sl); return l && { slug: sl, h1: l.page.heading ? l.page.heading(l.items.length) : l.page.h1, icon: thumbIconFor(sl) }; };
const POPULAR = ["gta-6-cheats", "gta-6-trophies", "gta-6-cocaine-flamingo-locations", "gta-6-collectible-cards", "gta-6-bank-robbery-locations", "gta-6-stunt-jumps", "gta-6-garages-prices", "what-to-do-before-finishing-chapter-1-gta-6", "gta-6-beginner-tips", "gta-6-100-percent-completion-checklist"];

// Anonymous visit counter (same snippet as index.html); not added to private/noindex pages
const HIT_SNIPPET = `<script>
/* Anonymous visit counter – no cookies, nothing personal (see netlify/functions/hits.mjs) */
(function(){try{if(navigator.doNotTrack==="1"||(/^(localhost|127\\.)/.test(location.hostname)&&!/[?&]hit=1/.test(location.search)))return;var d=JSON.stringify({p:location.pathname,r:document.referrer});if(navigator.sendBeacon)navigator.sendBeacon("/api/hit",d);else fetch("/api/hit",{method:"POST",body:d,keepalive:true});}catch(e){}})();
</script>`;

/* ---------- 6. Shared page shell ---------- */
const STYLE = `
  :root{--pool:#bfe8de;--tile:rgba(18,60,71,.03);--ink:#123c47;--ink-soft:#1f434b;--flamingo:#ff4f87;--sun:#ffcf3d;--sea:#1f8f8a;--shell:#fffbf2;--done:#fff0b3}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:Figtree,system-ui,sans-serif;font-size:17px;background:var(--pool);color:var(--ink);line-height:1.6;
    background-image:linear-gradient(var(--tile) 1px,transparent 1px),linear-gradient(90deg,var(--tile) 1px,transparent 1px);background-size:30px 30px}
  a{color:var(--ink);text-decoration-color:var(--flamingo);text-decoration-thickness:2px;text-underline-offset:3px}
  :focus-visible{outline:3px solid var(--flamingo);outline-offset:2px}
  .wrap{max-width:820px;margin:0 auto;padding:0 16px}
  .bar{background:var(--ink);border-bottom:3px solid var(--flamingo)}
  .bar .wrap{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:12px;padding-bottom:12px}
  .logo{font-family:Bungee,sans-serif;font-size:20px;text-decoration:none;color:var(--shell);line-height:1}
  .logo span{color:var(--sun)}
  .cta{display:inline-block;background:var(--flamingo);color:var(--ink);text-decoration:none;font-weight:700;font-size:15px;padding:9px 15px;border-radius:10px;border:2px solid var(--shell);white-space:nowrap}
  nav.cats{display:flex;flex-wrap:wrap;gap:8px;padding:14px 0}
  @media (max-width:700px){
    nav.cats{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin;scrollbar-color:var(--ink) transparent;padding-bottom:10px}
    nav.cats::-webkit-scrollbar{height:4px}
    nav.cats::-webkit-scrollbar-thumb{background:var(--ink);border-radius:4px}
  }
  nav.cats a{flex-shrink:0;text-decoration:none;color:var(--ink);border:2px solid var(--ink);background:var(--shell);border-radius:999px;padding:6px 13px;font-size:14px;font-weight:700}
  nav.cats a[aria-current]{background:var(--ink);color:var(--shell)}
  .crumbs{font-size:14px;color:var(--ink-soft);margin-top:14px}
  .crumbs a{color:var(--ink-soft)}
  h1{font-family:Bungee,sans-serif;font-weight:400;font-size:clamp(27px,6vw,42px);line-height:1.08;margin:10px 0 14px}
  .lead{font-size:18px;max-width:660px}
  .answer{background:var(--shell);border:3px solid var(--ink);border-radius:14px;padding:16px 18px;font-size:18px;margin:14px 0 8px;box-shadow:5px 5px 0 var(--flamingo)}
  .meta{display:flex;gap:8px;flex-wrap:wrap;margin:16px 0 22px;align-items:center}
  .pill{font-size:13px;font-weight:700;color:var(--shell);background:var(--sea);border-radius:6px;padding:3px 9px}
  article{max-width:700px}
  article h2{font-size:23px;margin:32px 0 10px}
  article h3{font-size:18px;margin:20px 0 6px}
  article p{margin:10px 0}
  article ul,article ol{margin:10px 0 10px 22px}
  article li{margin:6px 0}
  table{width:100%;border-collapse:separate;border-spacing:0 6px;margin:8px 0}
  td{background:var(--shell);border-top:2px solid var(--ink);border-bottom:2px solid var(--ink);padding:11px 12px;vertical-align:top;font-size:16px}
  td:first-child{border-left:2px solid var(--ink);border-radius:10px 0 0 10px}
  td:last-child{border-right:2px solid var(--ink);border-radius:0 10px 10px 0}
  td.num{color:var(--ink-soft);width:46px;font-variant-numeric:tabular-nums;font-size:14px;padding-top:13px}
  td.reg{font-size:13px;font-weight:700;white-space:nowrap;color:var(--sea)}
  td b{display:block}
  .note{display:block;color:var(--ink-soft);font-size:14px;margin-top:2px}
  .code{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
  .code kbd{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:7px;background:var(--ink);color:var(--sun);font:700 16px Figtree,sans-serif;box-shadow:0 2px 0 var(--flamingo)}
  .box{background:var(--shell);border:2px solid var(--ink);border-radius:14px;padding:18px;margin:28px 0;box-shadow:5px 5px 0 var(--ink)}
  .box h2{font-size:20px;margin:0 0 8px}
  .box p{color:var(--ink-soft);font-size:16px}
  .box .cta{margin-top:14px;border-color:var(--ink)}
  .faq h3{font-size:17px;margin:16px 0 4px}
  .glist{display:grid;gap:8px;margin:10px 0}
  .glist a{display:block;text-decoration:none;color:var(--ink);background:var(--pool);border:2px solid var(--ink);border-radius:12px;padding:13px 16px}
  .glist a:hover{background:var(--sun)}
  .glist a b{display:block;font-size:16px}
  .glist a span{display:block;color:var(--ink-soft);font-size:14px;margin-top:2px}
  .ghead{display:flex;gap:14px;align-items:center;margin:10px 0 4px}
  .ghead h1{margin:0}
  .ghead .thumb{flex-shrink:0}
  .statcard{background:var(--shell);border:2px solid var(--ink);border-radius:14px;padding:14px;margin:14px 0 6px;box-shadow:4px 4px 0 var(--ink)}
  .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px}
  .stat{background:var(--pool);border:2px solid var(--ink);border-radius:12px;padding:10px 12px}
  .stat b{display:block;font-family:Bungee,sans-serif;font-weight:400;font-size:26px;line-height:1.1}
  .stat span{font-size:14px;font-weight:700}
  .vwrap{margin-top:12px}
  .vlabel{font-size:15px;margin-bottom:6px}
  .vbar{height:16px;border:2px solid var(--ink);border-radius:99px;background:var(--pool);overflow:hidden}
  .vbar i{display:block;height:100%;background:repeating-linear-gradient(-45deg,var(--flamingo) 0 10px,#ff6f9d 10px 20px)}
  .route{background:var(--shell);border:2px solid var(--ink);border-radius:14px;padding:12px;margin:16px 0;box-shadow:4px 4px 0 var(--ink)}
  .route svg{display:block;width:100%;height:auto}
  .route .rn{font:800 17px Figtree,sans-serif;fill:#fffbf2;text-anchor:middle}
  .route .rl{font:800 17px Figtree,sans-serif;fill:#123c47;paint-order:stroke;stroke:#bfe8de;stroke-width:5px;stroke-linejoin:round}
  .route figcaption{font-size:14px;margin:8px 2px}
  .route ol{margin:6px 0 0 22px;font-size:15px}
  .glist a{display:flex !important;gap:12px;align-items:center}
  .glist a .gtext{display:block;min-width:0}
  .sharebar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:26px 0 6px}
  .sharebar .cta{border-color:var(--ink);cursor:pointer;font-family:inherit}
  .cta.ghost{background:var(--shell);border-color:var(--ink)}
  .share-msg{font-weight:700;font-size:14px}
  .tellus{font-size:15px;margin:10px 0 0}
  .missable{display:inline-block;font-size:12px;font-weight:800;color:var(--shell);background:#b3124a;border-radius:6px;padding:1px 7px;margin-left:6px;vertical-align:2px}
  footer{background:var(--ink);color:#d9ecea;margin-top:40px;padding:24px 0 40px;font-size:14px}
  footer a{color:var(--sun)}
  footer p+p{margin-top:8px}
  .flinks a{margin-right:16px;display:inline-block;padding:6px 0}
`;
const navLinks = active => live.map(({ cat, page }) =>
  `<a href="/${page.slug}/"${page.slug === active ? ' aria-current="page"' : ""}>${esc(cat.title)}</a>`).join("") +
  (guides.length ? `<a href="/guides/"${active === "guides" ? ' aria-current="page"' : ""}>Guides</a>` : "") +
  `<a href="/map/"${active === "map" ? ' aria-current="page"' : ""}>Map</a><a href="/gta-6-best-setup/"${active === "gta-6-best-setup" ? ' aria-current="page"' : ""}>Best setup</a>`;

function shell({ slug, title, description, ogType = "article", ld = [], ctaHash = "", content, head = "", noindex = false }) {
  const url = `${SITE}/${slug}/`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | Leonida Tracker</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
${noindex ? '<meta name="robots" content="noindex">\n' : ""}<meta name="theme-color" content="#123c47">
${ADSENSE}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="Leonida Tracker">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${SITE}/og-image.png">
${ld.length ? `<script type="application/ld+json">${JSON.stringify(ld)}</script>` : ""}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Bungee&family=Figtree:ital,wght@0,400;0,700;0,800;1,400&display=swap" rel="stylesheet">
<style>${STYLE}</style>
${head}
</head>
<body>
<div class="bar"><div class="wrap">
  <a class="logo" href="/">Leonida <span>Tracker</span></a>
  <a class="cta" href="/${ctaHash ? "#" + esc(ctaHash) : ""}">Open the tracker</a>
</div></div>
<main class="wrap">
  <nav class="cats" aria-label="Lists">${navLinks(slug)}</nav>
${content}
</main>
<footer><div class="wrap">
  <p><b>Leonida Tracker is an unofficial fan site.</b> It isn't affiliated with, endorsed by or connected to Rockstar Games or Take-Two Interactive. Game titles and trademarks belong to their owners.</p>
  <p>Lists are compiled from multiple sources and checked before being added. Last updated ${esc(prettyDate)}.</p>
  <p>As an Amazon Associate I earn from qualifying purchases. Our visit counter uses no cookies and stores nothing personal.</p>
  <p class="flinks"><b>Guides:</b> <a href="/gta-6-cheats/">Cheats</a> <a href="/gta-6-trophies/">Trophies</a> <a href="/gta-6-100-percent-completion-checklist/">100% checklist</a> <a href="/what-to-do-before-finishing-chapter-1-gta-6/">Missables</a> <a href="/map/">Map</a> <a href="/guides/">All guides</a></p>
  <p class="flinks"><a href="/about/">About</a> <a href="/privacy/">Privacy policy</a> <a href="/tell-us/">Contact</a></p>
</div></footer>
${noindex ? "" : HIT_SNIPPET}
</body>
</html>
`;
}
const crumbsLD = (name, url) => ({
  "@context": "https://schema.org", "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Leonida Tracker", item: SITE + "/" },
    { "@type": "ListItem", position: 2, name, item: url }
  ]
});
const faqLD = faq => faq.length ? [{
  "@context": "https://schema.org", "@type": "FAQPage",
  mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: stripTags(q), acceptedAnswer: { "@type": "Answer", text: stripTags(a) } }))
}] : [];
const faqHTML = faq => faq.length ? `<section class="box faq"><h2>Quick answers</h2>${faq.map(([q, a]) => `<h3>${q}</h3><p>${a}</p>`).join("")}</section>` : "";

/* ---------- 7. Category list pages ---------- */
/* ---------- 7a. "Track it as you play" box – the same on every list and guide page ---------- */
// t = { cat, find, href, label }: cat opens that checklist tab, find pre-fills its search box (/?find=X#cat).
function trackHref(t) { return t.href || `/${t.find ? "?find=" + encodeURIComponent(t.find) : ""}${t.cat ? "#" + t.cat : ""}`; }
function trackBox(t = {}) {
  const noun = t.cat ? (PAGES[t.cat] ? PAGES[t.cat].noun : catByKey(t.cat).title.toLowerCase()) : "";
  const label = t.label || (t.cat ? `Track ${noun} in the checklist` : "Open the tracker");
  return `<div class="box track">
    <h2>Track it as you play</h2>
    <p>Tick things off in the free checklist as you go. Your progress saves on your device – no sign-up.</p>
    <a class="cta" href="${esc(trackHref(t))}">${esc(label)}</a>
  </div>`;
}
// Which checklist holds most items matching a search, so a link opens the right tab.
function catForFind(find) {
  let best = null, bestN = 0;
  for (const c of CATEGORIES) { const n = realItems(c).filter(i => (i.name + " " + i.note).toLowerCase().includes(find.toLowerCase())).length; if (n > bestN) { best = c.key; bestN = n; } }
  return best;
}

/* ---------- 7b. Cheats page body: grouped, searchable list ---------- */
const CHEAT_CSS = `
.fbar{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}
.fbar input{flex:1 1 220px;min-height:48px;padding:10px 12px;border:2px solid var(--ink);border-radius:12px;font:16px Figtree,sans-serif;background:var(--shell)}
.chipset{display:flex;flex-wrap:wrap;gap:8px}
.chipset button{min-height:44px;padding:8px 14px;border:2px solid var(--ink);border-radius:999px;background:var(--shell);font:700 15px Figtree,sans-serif;color:var(--ink);cursor:pointer}
.chipset button[aria-pressed="true"]{background:var(--ink);color:var(--shell)}
.cgroup h2{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.cgroup h2 small{font:400 15px Figtree,sans-serif;color:var(--ink-soft)}
.cgroup>p{margin:4px 0 10px}
.clist{list-style:none;padding:0;margin:0;display:grid;gap:10px}
.clist li{background:var(--shell);border:2px solid var(--ink);border-radius:14px;padding:12px 14px}
.clist .cn{font-weight:800;font-size:17px}
.clist .cu,.clist .cc{display:block;margin-top:4px;font-size:15px;overflow-wrap:anywhere}
.clist kbd{display:inline-block;min-width:26px;margin:2px 2px 0 0;padding:2px 6px;border:2px solid var(--ink);border-radius:6px;background:#fff;font:700 15px Figtree,sans-serif;text-align:center}
.clist .links{display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:8px;font-size:15px}
.clist .links a{display:inline-block;padding:6px 0}
.tier{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;font:700 12px Figtree,sans-serif;border:2px solid var(--ink);vertical-align:2px}
.tier.Platinum{background:#e6f3f2}.tier.Gold{background:var(--sun)}.tier.Silver{background:#e8e8e8}.tier.Bronze{background:#f4c7a1}
.flag{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;font:700 12px Figtree,sans-serif;background:#fff0b3;border:2px solid var(--ink);vertical-align:2px}
.noresult{display:none;margin:12px 0}
.steps{padding-left:22px}.steps li{margin:8px 0}`;
const FILTER_JS = `(function(){
  var q=document.getElementById("fq"),chips=document.querySelectorAll(".chipset button"),g="",none=document.getElementById("noresult");
  function run(){var t=(q.value||"").trim().toLowerCase(),shown=0;
    document.querySelectorAll(".cgroup").forEach(function(sec){var n=0;
      sec.querySelectorAll("li[data-s]").forEach(function(li){var ok=(!g||sec.dataset.g===g)&&(!t||li.dataset.s.indexOf(t)>-1);li.hidden=!ok;if(ok)n++;});
      sec.hidden=!n;shown+=n;});
    none.style.display=shown?"none":"block";}
  q.addEventListener("input",run);
  chips.forEach(function(b){b.addEventListener("click",function(){g=b.dataset.g;chips.forEach(function(c){c.setAttribute("aria-pressed",c===b?"true":"false");});run();});});
})();`;
function filterBar(groups, placeholder) {
  return `<div class="fbar"><input type="search" id="fq" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}"></div>
  <div class="chipset" role="group" aria-label="Show"><button type="button" data-g="" aria-pressed="true">All</button>${groups.map(g => `<button type="button" data-g="${g.key}" aria-pressed="false">${esc(g.title)}</button>`).join("")}</div>
  <p class="noresult note" id="noresult">Nothing matches – try another word.</p>`;
}
function groupItems(items, groups) {
  const out = groups.map(g => ({ ...g, items: [] })), other = { key: "other", title: "Other", desc: "", items: [] };
  for (const i of items) (out.find(g => g.test(i)) || other).items.push(i);
  return [...out, other].filter(g => g.items.length);
}
const CHEAT_GROUPS = [
  { key: "wanted", title: "Wanted level", desc: "Push your wanted or heat level up.", test: i => /^Player cheat/.test(i.note) && /Wanted|Heat/.test(i.name) },
  { key: "player", title: "Player", desc: "Money, armour, Focus and other boosts for your character.", test: i => /^Player cheat/.test(i.note) },
  { key: "combat", title: "Weapons and combat", desc: "Ammo, explosive weapons and other combat cheats.", test: i => /^Combat cheat/.test(i.note) },
  { key: "vehicle", title: "Vehicles", desc: "Each one spawns the vehicle it's named after.", test: i => /^Vehicle spawn/.test(i.note) },
  { key: "world", title: "World", desc: "Time of day and weather.", test: i => /^World cheat/.test(i.note) },
  { key: "filter", title: "Screen filters", desc: "Change how the game looks.", test: i => /^Screen filter/.test(i.note) }
];
function cheatsBody(items) {
  const groups = groupItems(items, CHEAT_GROUPS);
  const withCode = items.filter(i => i.code).length;
  const unlockOf = i => ((/unlock:\s*(.*)$/i.exec(i.note || "") || [])[1] || "").trim();
  return `
  <h2>How to use cheats</h2>
  <ol class="steps">
    <li><b>Finish the story.</b> Cheats can't be used until the credits have rolled.</li>
    <li><b>Unlock the cheat.</b> Each one has its own challenge, listed below. Story-only cheats unlock when you finish the story.</li>
    <li><b>Save first.</b> A cheat turns off trophies for the rest of that session, and most guides say saving is blocked too.</li>
    <li><b>Enter the code.</b> Press Up on the D-pad to open the phone, hold L1 (LB on Xbox), press R1 (RB), then enter the code on the D-pad.</li>
  </ol>
  <p>${withCode} of ${items.length} codes are confirmed. Search for a cheat or pick a type:</p>
  ${filterBar(groups, "Search cheats, e.g. ammo or Banshee")}
  ${groups.map(g => `<section class="cgroup" data-g="${g.key}">
    <h2>${esc(g.title)} <small>${g.items.length} cheats</small></h2>${g.desc ? `<p>${esc(g.desc)}</p>` : ""}
    <ul class="clist">${g.items.map(i => `<li data-s="${esc((i.name + " " + unlockOf(i)).toLowerCase())}">
      <span class="cn">${esc(i.name)}</span>
      <span class="cu"><b>Unlock:</b> ${esc(unlockOf(i) || "not yet confirmed")}</span>
      <span class="cc"><b>Code:</b> ${i.code ? i.code.split(" ").map(k => `<kbd>${esc(k)}</kbd>`).join("") : "<i>not found yet</i>"}</span>
      <span class="links"><a href="/#${i.id}">Tick it off in the tracker</a></span>
    </li>`).join("")}</ul>
  </section>`).join("")}
  <h2>Cheats and the rest of the checklist</h2>
  <p>Many cheats unlock from things you'll be doing anyway on the way to 100% – shooting range medals, challenges, stunt jumps and collectibles. Work through the <a href="/gta-6-missions/">story missions</a> first, then use the <a href="/gta-6-collectibles/">collectibles</a> and <a href="/gta-6-side-activities/">side activities</a> lists. Keep cheats away from your trophy save – see the <a href="/gta-6-trophies/">trophy list</a>.</p>
  <script>${FILTER_JS}</script>`;
}

/* ---------- 7c. Trophies page body: grouped list + Platinum roadmap ---------- */
const tnum = i => +i.id.replace(/\D/g, "");
const TROPHY_GROUPS = [
  { key: "platinum", title: "Platinum", desc: "", test: i => tnum(i) === 1 },
  { key: "story", title: "Story", desc: "These come naturally as you play the main story.", test: i => tnum(i) >= 2 && tnum(i) <= 13 },
  { key: "collect", title: "Collectibles and completion", desc: "The long ones. They overlap heavily with 100% completion.", test: i => [14, 28, 30, 31, 35, 42, 54].includes(tnum(i)) },
  { key: "side", title: "Side activities and characters", desc: "Races, challenges, robberies and side characters' missions.", test: i => [15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 29, 32, 34, 39, 40, 41, 43, 46, 47, 52].includes(tnum(i)) },
  { key: "misc", title: "Miscellaneous", desc: "One-offs – most are quick once you know what to do.", test: () => true }
];
// Checklist that counts towards a trophy. Only added where the trophy clearly maps to items we track.
const TROPHY_LINKS = {
  2: { cat: "missions" }, 3: { cat: "missions" }, 4: { cat: "missions" }, 5: { cat: "missions" }, 6: { cat: "missions" }, 7: { cat: "missions" },
  8: { cat: "missions" }, 9: { cat: "missions" }, 10: { cat: "missions" }, 11: { cat: "missions" }, 12: { cat: "missions" }, 13: { cat: "missions" },
  14: { href: "/", label: "The whole checklist" }, 17: { find: "Shooting Range" }, 18: { find: "Drone race" }, 25: { find: "Strangers & Freaks" },
  28: { find: "Meditation:" }, 30: { find: "card set" }, 31: { find: "WAiNK" }, 40: { find: "Bank job" }, 43: { find: "Gang operation" }, 54: { cat: "properties" }
};
function trophyLink(i) {
  const t = TROPHY_LINKS[tnum(i)]; if (!t) return "";
  const cat = t.cat || (t.find ? catForFind(t.find) : null);
  if (!t.href && !cat) return "";
  const label = t.label || (t.find ? `${t.find.replace(/:$/, "")} in the ${catByKey(cat).title} checklist` : `${catByKey(cat).title} checklist`);
  return `<a href="${esc(trackHref({ ...t, cat }))}">Counts towards it: ${esc(label)}</a>`;
}
function trophiesBody(items) {
  const groups = groupItems(items, TROPHY_GROUPS);
  const tierOf = i => ["Platinum", "Gold", "Silver", "Bronze"].find(o => (i.note || "").startsWith(o)) || "";
  const req = i => { const r = (i.note || "").replace(/^(Platinum|Gold|Silver|Bronze)\s*[–-]\s*/, ""); return r.charAt(0).toUpperCase() + r.slice(1); };
  const missable = i => tnum(i) === 28;
  return `
  <p>${esc(tiers())}. Every trophy is earned in the single-player game.</p>
  <h2>Roadmap to the Platinum</h2>
  <ol class="steps">
    <li><b>Missables first.</b> In Chapter 1, meditate at Jason's House on Key Lento – it's the one spot for Positive Mental Attitude that most guides say you can miss. The <a href="/what-to-do-before-finishing-chapter-1-gta-6/">Chapter 1 guide</a> covers everything else to do before moving on.</li>
    <li><b>Play the story.</b> ${items.filter(i => tnum(i) >= 2 && tnum(i) <= 13).length} trophies come from story missions and chapters, and many activities only open up as the story goes on.</li>
    <li><b>Collectibles and side activities.</b> Go county by county with the <a href="/map/">map</a> – flamingos, cards, WAiNK spots, races, robberies and Strangers &amp; Freaks.</li>
    <li><b>Clean-up.</b> Mop up the one-off trophies and whatever's left for A Long Road (100%). The tracker shows exactly what's still to do.</li>
  </ol>
  <p>For more detail on each stage, see the <a href="/gta-6-trophy-guide-platinum-roadmap/">full trophy guide and roadmap</a> and the <a href="/gta-6-100-percent-completion-checklist/">100% checklist guide</a>.</p>
  <h2>All ${items.length} trophies</h2>
  ${filterBar(groups, "Search trophies, e.g. bank or meditate")}
  ${groups.map(g => `<section class="cgroup" data-g="${g.key}">
    <h2>${esc(g.title)} <small>${g.items.length} ${g.items.length === 1 ? "trophy" : "trophies"}</small></h2>${g.desc ? `<p>${esc(g.desc)}</p>` : ""}
    <ul class="clist">${g.items.map(i => `<li data-s="${esc((i.name + " " + req(i)).toLowerCase())}">
      <span class="cn">${esc(i.name)}${tierOf(i) ? `<span class="tier ${tierOf(i)}">${tierOf(i)}</span>` : ""}${missable(i) ? '<span class="flag">Possibly missable</span>' : ""}</span>
      <span class="cu">${esc(req(i))}</span>
      <span class="links"><a href="/#${i.id}">Tick it off in the tracker</a>${trophyLink(i)}</span>
    </li>`).join("")}</ul>
  </section>`).join("")}
  <h2>Cheats and trophies</h2>
  <p>Using any cheat turns off trophies for the rest of that session. Keep cheats for a separate save – the <a href="/gta-6-cheats/">cheats list</a> shows what each one needs.</p>
  <script>${FILTER_JS}</script>`;
}

function categoryPage({ cat, page, items }) {
  const n = items.length, url = `${SITE}/${page.slug}/`, faq = page.faq(n);
  const related = guides.filter(g => (g.related || []).includes(page.slug));
  const ld = [{
    "@context": "https://schema.org", "@type": "ItemList", name: page.title(n), url, numberOfItems: n,
    itemListElement: items.slice(0, 200).map((i, idx) => ({ "@type": "ListItem", position: idx + 1, name: i.name }))
  }, crumbsLD(cat.title, url), ...faqLD(faq)];
  return shell({
    slug: page.slug, title: page.title(n), description: page.intro(n).slice(0, 155), ld, ctaHash: cat.key, head: page.head ? page.head() : "",
    content: `
  <div class="crumbs"><a href="/">Leonida Tracker</a> › ${esc(cat.title)}</div>
  <h1>${esc(page.heading ? page.heading(n) : `${page.h1} (${n})`)}</h1>
  <p class="lead">${esc(page.intro(n))}</p>
  <div class="meta"><span class="pill">${n} ${esc(page.noun)}</span><span class="pill">Updated ${esc(prettyDate)}</span></div>
  ${page.body ? page.body(items) : tableHTML(items)}
  ${trackBox({ cat: cat.key })}
  ${related.length ? `<section class="box"><h2>Related guides</h2><div class="glist">${related.map(g => `<a href="/${g.slug}/">${thumbSVG(g.icon || thumbIconFor(g.slug), 44)}<span class="gtext"><b>${esc(g.h1)}</b><span>${esc(g.description)}</span></span></a>`).join("")}</div></section>` : ""}
  ${faqHTML(faq.map(([q, a]) => [esc(q), esc(a)]))}`
  });
}

/* ---------- 8. Guide pages ---------- */
function guidePage(g) {
  const url = `${SITE}/${g.slug}/`;
  const answer = render(g.answer);
  let body = render(g.body);
  // TODO(AdSense): prepared slot between guide sections – disabled until AdSense approval is confirmed.
  const h2s = [...body.matchAll(/<h2[\s>]/g)];
  if (h2s.length >= 3) body = body.slice(0, h2s[2].index) + AD_SLOT("between guide sections") + body.slice(h2s[2].index);
  const faq = (g.faq || []).map(([q, a]) => [render(q), render(a)]);
  const rel = (g.related || []).map(s => {
    const l = live.find(l => l.page.slug === s); if (l) return { href: `/${s}/`, title: l.page.h1, sub: `Full list – ${l.items.length} ${l.page.noun}` };
    const og = guides.find(x => x.slug === s); if (og) return { href: `/${s}/`, title: og.h1, sub: og.description };
    return null;
  }).filter(Boolean);
  const ld = [{
    "@context": "https://schema.org", "@type": "Article", headline: g.h1, description: g.description,
    datePublished: g.published || today, dateModified: today, mainEntityOfPage: url, image: `${SITE}/og-image.png`,
    author: { "@type": "Organization", name: "Leonida Tracker", url: SITE + "/" },
    publisher: { "@type": "Organization", name: "Leonida Tracker", url: SITE + "/" }
  }, crumbsLD(g.h1, url), ...faqLD(faq)];
  return shell({
    slug: g.slug, title: g.title, description: g.description, ld, ctaHash: g.cat || "",
    content: `
  <div class="crumbs"><a href="/">Leonida Tracker</a> › <a href="/guides/">Guides</a> › ${esc(g.h1)}</div>
  <article>
  <div class="ghead">${thumbSVG(g.icon || thumbIconFor(g.slug), 64)}<h1>${esc(g.h1)}</h1></div>
  <p class="answer">${answer}</p>
  ${statsHTML(g.stats)}
  <div class="meta"><span class="pill">Updated ${esc(prettyDate)}</span>${g.cat ? `<span class="pill">Tracked in the ${esc(catByKey(g.cat).title)} checklist</span>` : ""}</div>
  ${body}
  </article>
  <div class="sharebar">
    <button class="cta share-guide" type="button" data-title="${esc(g.h1)}">Share this guide</button>
    <a class="cta ghost" href="https://www.reddit.com/submit?url=${encodeURIComponent(url)}&amp;title=${encodeURIComponent(g.h1)}" target="_blank" rel="noopener">Post to Reddit</a>
    <a class="cta ghost" href="https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&amp;text=${encodeURIComponent(g.h1)}" target="_blank" rel="noopener">Post on X</a>
    <span class="share-msg" aria-live="polite"></span>
  </div>
  <p class="tellus">Found a location we missed, or something that's wrong? <a href="/tell-us/?page=${encodeURIComponent(g.slug)}">Tell us</a> and we'll check it.</p>
  ${trackBox(g.track || { cat: g.cat })}
  ${rel.length ? `<section class="box"><h2>Related</h2><div class="glist">${rel.map(r => `<a href="${r.href}">${thumbSVG(thumbIconFor(r.href), 44)}<span class="gtext"><b>${esc(r.title)}</b><span>${esc(r.sub)}</span></span></a>`).join("")}</div></section>` : ""}
  ${faqHTML(faq)}
  ${AD_SLOT("end of guide")}
  <script>${SHARE_JS}</script>`
  });
}
function guidesIndex() {
  const url = `${SITE}/guides/`;
  return shell({
    slug: "guides", title: "GTA 6 Guides: Quick Answers, Locations & Checklists", ogType: "website",
    description: "Straight answers to common GTA 6 questions – missions, trophies, 100% completion, collectibles, garages and locations – kept up to date.",
    ld: [crumbsLD("Guides", url)],
    content: `
  <div class="crumbs"><a href="/">Leonida Tracker</a> › Guides</div>
  <h1>GTA 6 guides</h1>
  <p class="lead">Straight answers to the questions players ask most, built from the same checked data as the tracker – so the numbers stay current.</p>
  <div class="glist" style="margin-top:20px">${guides.map(g => `<a href="/${g.slug}/">${thumbSVG(g.icon || thumbIconFor(g.slug), 52)}<span class="gtext"><b>${esc(g.h1)}</b><span>${esc(g.description)}</span></span></a>`).join("")}</div>`
  });
}

/* ---------- 9. Homepage additions (crawlable text + FAQ data) ---------- */
const countOf = k => { const c = CATEGORIES.find(c => c.key === k); return c ? realItems(c).length : 0; };
const homeFaq = [
  ["What is Leonida Tracker?", "A free, unofficial GTA 6 completion checklist. Tick off story missions, collectibles, vehicles, properties, side activities and trophies as you play – progress saves on your device with no account needed."],
  ["How many story missions are in GTA 6?", `Our list currently has ${countOf("missions")} confirmed main story missions.`],
  ["How many trophies are in GTA 6?", `There are ${countOf("trophies")} trophies on our list, including the Platinum.`],
  ["Does Leonida Tracker work on phones and consoles?", "It runs in any web browser – phones, tablets, PCs and the Microsoft Edge browser on Xbox. Use the save code or optional sync to move your progress between devices."]
];
const about = `
  <section class="panel" id="about">
    <h3>About this GTA 6 checklist</h3>
    <p>Leonida Tracker is a free GTA 6 100% checklist. It currently tracks ${countOf("missions")} story missions, ${countOf("trophies")} trophies, all ${countOf("cheats")} cheats and their unlock challenges, ${countOf("collectibles")} collectible entries, ${countOf("vehicles")} vehicles, ${countOf("properties")} properties and ${countOf("activities")} side activities and locations. Everything is checked against more than one source before it's added, and the lists are updated daily (last update ${esc(prettyDate)}).</p>
    ${guides.length ? `<p style="margin-top:10px"><b>Popular guides:</b></p><div class="poplist">${POPULAR.map(sl => guides.find(g => g.slug === sl) || popList(sl)).filter(Boolean).map(g => `<a href="/${g.slug}/">${thumbSVG(g.icon || thumbIconFor(g.slug), 40)}<span>${esc(g.h1)}</span></a>`).join("")}<a href="/guides/">${thumbSVG("check", 40)}<span>All ${guides.length} guides</span></a></div>` : ""}
    <p style="margin-top:10px">Leonida Tracker is an unofficial fan site. It isn't affiliated with, endorsed by or connected to Rockstar Games or Take-Two Interactive.</p>
    ${homeFaq.map(([q, a]) => `<p style="margin-top:10px"><b>${esc(q)}</b><br>${esc(a)}</p>`).join("")}
  </section>`;

/* ---------- 10. Write dist/ ---------- */
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const f of ["og-image.png", "favicon.svg", "robots.txt", "ads.txt"]) {
  if (fs.existsSync(path.join(ROOT, f))) fs.copyFileSync(path.join(ROOT, f), path.join(OUT, f));
}
const writePage = (slug, content) => {
  fs.mkdirSync(path.join(OUT, slug), { recursive: true });
  fs.writeFileSync(path.join(OUT, slug, "index.html"), content);
};
for (const p of live) writePage(p.page.slug, categoryPage(p));
for (const g of guides) writePage(g.slug, guidePage(g));
if (guides.length) writePage("guides", guidesIndex());

// Map, gear, progress-share and feedback pages + map data (see extras.js)
const updateHeadline = stripTags((/<b id="updateHeadline">([\s\S]*?)<\/b>/.exec(html) || [])[1] || "");
const extras = require("./extras.js")({ CATEGORIES, realItems, isMissable, esc, shell, crumbsLD, faqLD, faqHTML, prettyDate, today, SITE, AD_SLOT, SHARE_JS, thumbSVG, updateHeadline });
for (const pg of extras.pages) writePage(pg.slug, pg.html);
for (const f of extras.files) fs.writeFileSync(path.join(OUT, f.name), f.content);

let indexOut = html;
const glinks = live.map(({ cat, page, items }) => `<a href="/${page.slug}/">${esc(cat.title)} <em>${items.length}</em></a>`).join("") +
  (guides.length ? `<a href="/guides/">Guides <em>${guides.length}</em></a>` : "");
indexOut = indexOut.replace("<!--GUIDES-->", glinks).replace("<!--ABOUT-->", about)
  .replace("</head>", `<script type="application/ld+json">${JSON.stringify(faqLD(homeFaq)[0])}</script>\n</head>`);
fs.writeFileSync(path.join(OUT, "index.html"), indexOut);

const urls = [`${SITE}/`, ...live.map(({ page }) => `${SITE}/${page.slug}/`), ...(guides.length ? [`${SITE}/guides/`] : []), ...guides.map(g => `${SITE}/${g.slug}/`), ...extras.pages.filter(pg => pg.sitemap).map(pg => `${SITE}/${pg.slug}/`)];
fs.writeFileSync(path.join(OUT, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map(u => `  <url><loc>${u}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq></url>`).join("\n") + `\n</urlset>\n`);

fs.writeFileSync(path.join(OUT, "llms.txt"), `# Leonida Tracker

> Free, unofficial GTA 6 (Grand Theft Auto VI) 100% completion checklist and guides. Lists are checked against multiple sources and updated daily. Last updated ${prettyDate}.

The interactive tracker is at ${SITE}/ (progress saves in the browser, no account). Every list and guide below is plain HTML.

## Lists
${live.map(({ cat, page, items }) => `- [${page.heading ? page.heading(items.length) : page.h1 + " (" + items.length + ")"}](${SITE}/${page.slug}/): ${page.intro(items.length)}`).join("\n")}

## Guides
${guides.map(g => `- [${g.h1}](${SITE}/${g.slug}/): ${g.description}`).join("\n")}

## Notes
- Unofficial fan site; not affiliated with Rockstar Games or Take-Two Interactive.
`);

console.log(`Built ${live.length} list pages (${live.map(l => `${l.page.slug} ${l.items.length}`).join(", ")}) and ${guides.length} guides.`);
