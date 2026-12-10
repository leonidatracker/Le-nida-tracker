/*
  Extra pages for the Netlify build (called from build.js):
  - /map/                schematic county map with filterable pins, ticks shared with the tracker
  - /map-data.json       the pins, built from the tracker data (lazy-loaded by the map page)
  - /gta-6-best-setup/   "Best setup for a 100% run" (Amazon UK affiliate links)
  - /progress/           shareable progress card (reads numbers from the link, nothing stored)
  - /tell-us/            feedback form (Netlify Forms) + /tell-us/thanks/

  MAP RULES: the map is our own schematic drawing – no Rockstar map art. Pins are grouped by county,
  taken only from the county or region written in each item's note. Pins show the AREA, not the exact
  spot. Items with no confirmed county go in the "Area not confirmed yet" list – never guess one.
*/
module.exports = function extras(h) {
  const { CATEGORIES, realItems, isMissable, esc, shell, crumbsLD, faqLD, faqHTML, prettyDate, SITE, AD_SLOT, thumbSVG } = h;
  const ART = require("./art/products.json"); // our own product illustrations (not photos of specific products)
  const headline = h.updateHeadline || "New locations added";
  const TAG = "simonjwarnera-21";
  const amazon = q => `https://www.amazon.co.uk/s?k=${encodeURIComponent(q).replace(/%20/g, "+")}&amp;tag=${TAG}`;
  const pages = [], files = [];

  /* ---------------- Map data ---------------- */
  const GROUPS = [
    { key: "flamingo", label: "Cocaine Flamingos", color: "#ff4f87", test: i => /^Cocaine Flamingo:/.test(i.name) },
    { key: "card", label: "Trading cards", color: "#7b5cff", test: i => / card: /.test(i.name) },
    { key: "stunt", label: "Stunt jumps", color: "#ff8a3d", test: i => /^Stunt jump:/.test(i.name) },
    { key: "garage", label: "Garages", color: "#1f8f8a", test: (i, c) => c === "properties" },
    { key: "bank", label: "Bank jobs", color: "#c99700", test: i => /^Bank (job|vault):/.test(i.name) },
    { key: "waink", label: "WAiNK scans", color: "#2f6fd6", test: i => /^WAiNK [A-Za-z]+:/.test(i.name) },
    { key: "wreck", label: "Shipwrecks", color: "#123c47", test: i => /^Kenton shipwreck:/.test(i.name) }
  ];
  const COUNTIES = [
    { key: "kelly", label: "Kelly County", note: "Port Gellhorn, the north-west" },
    { key: "lummox", label: "Lummox County", note: "Mount Kalaga, the north" },
    { key: "leonard", label: "Leonard County", note: "the north-east coast" },
    { key: "ambrosia", label: "Ambrosia", note: "the middle of the state" },
    { key: "mariana", label: "Mariana County", note: "Grassrivers and the Keys" },
    { key: "vicedale", label: "Vice-Dale County", note: "Vice City" }
  ];
  // Only explicit county / region names count. Anything else stays "not confirmed".
  const countyOf = i => {
    const t = `${i.note || ""} | ${i.region || ""}`;
    if (/Vice-Dale County|Vice City/.test(t)) return "vicedale";
    if (/Mariana County|Leonida Keys|Grassrivers/.test(t)) return "mariana";
    if (/Kelly County|Port Gellhorn|\bGellhorn\b/.test(t)) return "kelly";
    if (/Lummox County|Mount Kalaga/.test(t)) return "lummox";
    if (/Leonard County/.test(t)) return "leonard";
    if (/Ambrosia/.test(t)) return "ambrosia";
    return "";
  };
  const mapItems = [];
  for (const c of CATEGORIES) for (const i of realItems(c)) {
    const g = GROUPS.find(g => g.test(i, c.key));
    if (!g) continue;
    mapItems.push({ id: i.id, name: i.name, note: i.note || "", cat: c.key, group: g.key,
      set: g.key === "card" ? i.name.split(" card:")[0] : "", county: countyOf(i), missable: isMissable(i) });
  }
  files.push({ name: "map-data.json", content: JSON.stringify({
    updated: prettyDate,
    groups: GROUPS.map(({ key, label, color }) => ({ key, label, color })),
    counties: COUNTIES,
    items: mapItems
  }) });
  const placed = mapItems.filter(i => i.county).length;

  /* ---------------- Map page ---------------- */
  const MAP_SVG = `<svg id="leo" viewBox="0 0 600 780" role="img" aria-label="Schematic map of Leonida's counties">
  <rect width="600" height="780" fill="#1f8f8a"/>
  <g stroke="#fffbf2" stroke-opacity=".35" stroke-width="2" fill="none"><path d="M20 720h90M40 740h50M480 30h80M500 50h40"/></g>
  <g class="counties" stroke="#123c47" stroke-width="3" stroke-linejoin="round">
    <path data-c="kelly" d="M40 60 L250 52 L262 250 L235 430 L170 380 L110 270 L48 170 Z" fill="#ffe08a"/>
    <path data-c="lummox" d="M250 52 L455 44 L470 200 L380 240 L262 250 Z" fill="#cfe7b6"/>
    <path data-c="leonard" d="M455 44 L530 70 L565 300 L545 410 L430 405 L405 265 L470 200 Z" fill="#ffd0b8"/>
    <path data-c="ambrosia" d="M262 250 L380 240 L470 200 L405 265 L430 405 L330 440 L235 430 Z" fill="#f4e3c8"/>
    <path data-c="mariana" d="M235 430 L330 440 L360 600 L330 650 L250 640 L195 560 L170 470 Z" fill="#bfe8a8"/>
    <path data-c="vicedale" d="M330 440 L430 405 L545 410 L540 560 L470 640 L360 600 Z" fill="#ffc2d6"/>
  </g>
  <g fill="#fffbf2" stroke="#123c47" stroke-width="2"><ellipse cx="300" cy="690" rx="16" ry="7"/><ellipse cx="345" cy="705" rx="20" ry="7"/><ellipse cx="395" cy="715" rx="18" ry="6"/><ellipse cx="440" cy="722" rx="22" ry="7"/><ellipse cx="490" cy="725" rx="16" ry="6"/></g>
  <text x="400" y="752" class="lbl small">The Keys (Mariana County)</text>
  <ellipse cx="300" cy="410" rx="26" ry="14" fill="#1f8f8a" stroke="#123c47" stroke-width="2"/>
  <path d="M268 240 l20 -34 l20 34 z" fill="#8fbf7a" stroke="#123c47" stroke-width="2"/>
  <g id="labels"></g>
  <g id="pins"></g>
</svg>`;

  const MAP_CSS = `
  .mapwrap{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:18px;align-items:start}
  @media (max-width:760px){.mapwrap{grid-template-columns:1fr}}
  .mapbox{background:var(--shell);border:3px solid var(--ink);border-radius:16px;overflow:hidden;box-shadow:5px 5px 0 var(--ink);position:sticky;top:8px}
  @media (max-width:760px){.mapbox{position:static}}
  #leo{display:block;width:100%;height:auto}
  #leo .counties path{cursor:pointer}
  #leo .counties path.sel{stroke-width:6}
  #leo .lbl{font:800 16px Figtree,sans-serif;fill:#123c47;text-anchor:middle;pointer-events:none;paint-order:stroke;stroke:#fffbf2;stroke-width:5px;stroke-linejoin:round}
  #leo .lbl.small{font-size:13px}
  #leo .cnt{font:800 14px Figtree,sans-serif;fill:#123c47;text-anchor:middle;pointer-events:none;paint-order:stroke;stroke:#fffbf2;stroke-width:4px;stroke-linejoin:round}
  #leo .pin{cursor:pointer;stroke:#123c47;stroke-width:1.5}
  .legend{display:flex;flex-wrap:wrap;gap:12px;padding:8px 12px;border-top:2px solid var(--ink);font-weight:700;font-size:14px;background:var(--shell)}
  .legend i{display:inline-block;width:14px;height:14px;border-radius:50%;border:2px solid var(--ink);margin-right:6px;vertical-align:-2px}
  .mapnote{font-size:13px;color:var(--ink-soft);padding:8px 12px;border-top:2px solid var(--ink);background:var(--done)}
  .chips{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 12px}
  .chip{display:inline-flex;align-items:center;gap:7px;border:2px solid var(--ink);background:var(--shell);border-radius:999px;padding:8px 13px;font:700 15px Figtree,sans-serif;color:var(--ink);cursor:pointer;min-height:44px}
  .chip i{width:12px;height:12px;border-radius:50%;border:2px solid var(--ink);display:inline-block}
  .chip[aria-pressed="false"]{opacity:.5;background:transparent}
  .chip em{font-style:normal;font-weight:400;font-size:13px}
  .row2{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:12px}
  .row2 select{background:var(--shell);border:2px solid var(--ink);border-radius:10px;padding:10px 12px;font:16px Figtree,sans-serif;color:var(--ink);min-height:44px}
  .row2 label{display:flex;gap:8px;align-items:center;font-weight:700;min-height:44px}
  .row2 input{width:20px;height:20px;accent-color:var(--ink)}
  .panel{background:var(--shell);border:2px solid var(--ink);border-radius:14px;padding:14px;box-shadow:5px 5px 0 var(--ink)}
  .panel h2{font-size:20px;margin:0 0 4px}
  .panel .sub{color:var(--ink-soft);font-size:14px;margin-bottom:10px}
  .areas{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
  .areas button{border:2px solid var(--ink);background:var(--pool);border-radius:10px;padding:7px 10px;font:700 14px Figtree,sans-serif;color:var(--ink);cursor:pointer;min-height:40px}
  .areas button.on{background:var(--ink);color:var(--shell)}
  .mi{display:flex;gap:12px;align-items:flex-start;border:2px solid var(--ink);border-radius:12px;padding:11px 12px;margin-bottom:8px;background:var(--shell)}
  .mi.done{background:var(--done)}
  .mi .tick{width:30px;height:30px;border-radius:8px;border:2px solid var(--ink);background:var(--shell);flex-shrink:0;cursor:pointer;display:flex;align-items:center;justify-content:center;font:800 18px Figtree,sans-serif;color:var(--shell)}
  .mi.done .tick{background:var(--ink)}
  .mi b{display:block;font-size:16px}
  .mi.done b{text-decoration:line-through;text-decoration-color:var(--flamingo);text-decoration-thickness:3px}
  .mi span{display:block;font-size:14px;color:var(--ink-soft)}
  .mi .dot{display:inline-block;width:10px;height:10px;border-radius:50%;border:2px solid var(--ink);margin-right:6px;vertical-align:-1px}
  .mi a{font-size:14px;font-weight:700}
  .mi.flash{box-shadow:0 0 0 4px var(--flamingo)}
  .empty{color:var(--ink-soft);font-size:15px;padding:10px 0}
  .missable{display:inline-block;font-size:12px;font-weight:800;color:var(--shell);background:#b3124a;border-radius:6px;padding:1px 7px;margin-left:6px;vertical-align:2px}`;

  const MAP_JS = `
(function(){
  var KEY = "leonida-tracker-v1", done = {};
  function load(){ try { done = JSON.parse(localStorage.getItem(KEY)) || {}; } catch(e){ done = {}; } }
  function save(){ try { localStorage.setItem(KEY, JSON.stringify(done)); localStorage.setItem("leonida-tracker-updated", String(Date.now())); } catch(e){} }
  load();
  var $ = function(id){ return document.getElementById(id); };
  var BOX = { kelly:[80,120,150,200], lummox:[300,90,150,115], leonard:[450,120,90,260], ambrosia:[275,280,130,105], mariana:[200,465,130,150], vicedale:[365,430,160,155] };
  var data, on = {}, county = "", setF = "", hide = false;
  var esc = function(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); };
  function visible(){ return data.items.filter(function(i){ return on[i.group] && (!setF || i.set === setF) && (!hide || !done[i.id]); }); }
  function color(g){ for (var k = 0; k < data.groups.length; k++) if (data.groups[k].key === g) return data.groups[k].color; return "#123c47"; }
  function drawPins(){
    var vis = visible(), out = "", lbl = "";
    data.counties.forEach(function(c){
      var b = BOX[c.key], its = vis.filter(function(i){ return i.county === c.key; });
      var all = data.items.filter(function(i){ return on[i.group] && (!setF || i.set === setF) && i.county === c.key; });
      var dn = all.filter(function(i){ return done[i.id]; }).length;
      lbl += '<text class="lbl" x="'+(b[0]+b[2]/2)+'" y="'+(b[1]-16)+'">'+esc(c.label)+'</text>';
      lbl += '<text class="cnt" x="'+(b[0]+b[2]/2)+'" y="'+(b[1]+1)+'">'+dn+' / '+all.length+'</text>';
      var n = its.length; if (!n) return;
      var cols = Math.max(1, Math.ceil(Math.sqrt(n * b[2] / b[3]))), rows = Math.ceil(n / cols);
      var sp = Math.min(b[2] / cols, (b[3] - 10) / rows, 22), r = Math.max(2.5, Math.min(7, sp * 0.38));
      its.forEach(function(i, k){
        var x = b[0] + (k % cols + 0.5) * (b[2] / cols), y = b[1] + 12 + (Math.floor(k / cols) + 0.5) * sp;
        // pin colours: teal = done, yellow = missable, pink = still to do
        var fill = done[i.id] ? "#1f8f8a" : i.missable ? "#ffcf3d" : "#ff4f87";
        out += '<circle class="pin'+(done[i.id]?' done':'')+'" data-id="'+i.id+'" cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="'+r.toFixed(1)+'" fill="'+fill+'"><title>'+esc(i.name)+(done[i.id]?' (done)':'')+'</title></circle>';
      });
    });
    $("pins").innerHTML = out; $("labels").innerHTML = lbl;
    [].forEach.call(document.querySelectorAll("#leo .counties path"), function(p){ p.classList.toggle("sel", p.getAttribute("data-c") === county); });
  }
  function drawList(){
    var vis = visible().filter(function(i){ return county === "none" ? !i.county : (!county || i.county === county); });
    var c = data.counties.filter(function(x){ return x.key === county; })[0];
    $("listTitle").textContent = county === "none" ? "Area not confirmed yet" : c ? c.label : "Everything on the map";
    $("listSub").textContent = county === "none" ? "Confirmed in the checklist, but no county is confirmed yet, so they aren't pinned." : c ? "Around " + c.note + ". Pins show the area, not the exact spot – the note has the location." : "Pick an area on the map or below to narrow the list.";
    var h = vis.slice(0, 300).map(function(i){
      return '<div class="mi'+(done[i.id]?' done':'')+'" id="m-'+i.id+'"><button class="tick" data-id="'+i.id+'" aria-pressed="'+(!!done[i.id])+'" aria-label="Mark '+esc(i.name)+' as done">'+(done[i.id]?'✓':'')+'</button><div><b><i class="dot" style="background:'+color(i.group)+'"></i>'+esc(i.name)+(i.missable?'<em class="missable">Missable</em>':'')+'</b><span>'+esc(i.note)+'</span><a href="/#'+i.id+'">Show in checklist</a></div></div>';
    }).join("");
    if (vis.length > 300) h += '<p class="empty">Showing the first 300 – pick an area to see the rest.</p>';
    $("mlist").innerHTML = h || '<p class="empty">Nothing here with the current filters.</p>';
  }
  function drawAreas(){
    var vis = visible();
    var h = '<button data-a=""'+(county===""?' class="on"':'')+'>All areas</button>' + data.counties.map(function(c){
      return '<button data-a="'+c.key+'"'+(county===c.key?' class="on"':'')+'>'+esc(c.label)+' ('+vis.filter(function(i){return i.county===c.key;}).length+')</button>';
    }).join("") + '<button data-a="none"'+(county==="none"?' class="on"':'')+'>Area not confirmed ('+vis.filter(function(i){return !i.county;}).length+')</button>';
    $("areas").innerHTML = h;
  }
  function drawChips(){
    $("chips").innerHTML = data.groups.map(function(g){
      var n = data.items.filter(function(i){ return i.group === g.key; }), d = n.filter(function(i){ return done[i.id]; }).length;
      return '<button class="chip" data-g="'+g.key+'" aria-pressed="'+(!!on[g.key])+'"><i style="background:'+g.color+'"></i>'+esc(g.label)+' <em>'+d+'/'+n.length+'</em></button>';
    }).join("");
  }
  function all(){ drawChips(); drawPins(); drawAreas(); drawList(); }
  function toggle(id){ if (done[id]) delete done[id]; else done[id] = 1; save(); all(); }
  document.addEventListener("click", function(e){
    var t = e.target.closest ? e.target : null; if (!t) return;
    var tick = t.closest(".tick"); if (tick) { toggle(tick.getAttribute("data-id")); return; }
    var chip = t.closest(".chip"); if (chip) { var g = chip.getAttribute("data-g"); on[g] = !on[g]; all(); return; }
    var ar = t.closest("#areas button"); if (ar) { county = ar.getAttribute("data-a"); all(); return; }
    var pin = t.closest(".pin"); if (pin) {
      var id = pin.getAttribute("data-id"), it = data.items.filter(function(i){ return i.id === id; })[0];
      county = it.county; all();
      var row = $("m-" + id); if (row) { row.scrollIntoView({ block: "center" }); row.classList.add("flash"); setTimeout(function(){ row.classList.remove("flash"); }, 1600); }
      return;
    }
    var path = t.closest("#leo .counties path"); if (path) { county = path.getAttribute("data-c"); all(); if (window.innerWidth < 760) $("listTitle").scrollIntoView({ block: "start" }); }
  });
  // /map/#col-117 opens that item's area, makes sure its type is shown, and highlights it
  function focusHash(){
    var id = location.hash.slice(1); if (!data || !id) return;
    var it = data.items.filter(function(i){ return i.id === id; })[0]; if (!it) return;
    on[it.group] = true; if (setF && it.set !== setF) { setF = ""; $("setSel").value = ""; } hide = false; $("hideDone").checked = false;
    county = it.county || "none"; all();
    var row = $("m-" + id); if (row) { row.scrollIntoView({ block: "center" }); row.classList.add("flash"); setTimeout(function(){ row.classList.remove("flash"); }, 1800); }
  }
  window.addEventListener("hashchange", focusHash);
  $("setSel").addEventListener("change", function(){ setF = this.value; if (setF) on.card = true; all(); });
  $("hideDone").addEventListener("change", function(){ hide = this.checked; all(); });
  window.addEventListener("storage", function(e){ if (e.key === KEY) { load(); all(); } });
  window.addEventListener("pageshow", function(){ if (data) { load(); all(); } });
  fetch("/map-data.json").then(function(r){ return r.json(); }).then(function(d){
    data = d; d.groups.forEach(function(g){ on[g.key] = true; });
    var sets = []; d.items.forEach(function(i){ if (i.set && sets.indexOf(i.set) < 0) sets.push(i.set); });
    $("setSel").innerHTML = '<option value="">All card sets</option>' + sets.sort().map(function(s){ return '<option>'+esc(s)+'</option>'; }).join("");
    all(); $("loading").style.display = "none"; focusHash();
  }).catch(function(){ $("loading").textContent = "The map data didn't load. Check your connection and refresh – your checklist still works as normal."; });
})();`;

  pages.push({ slug: "map", sitemap: true, html: shell({
    slug: "map", title: "GTA 6 Interactive Map: Cocaine Flamingos, Cards, Stunt Jumps & More",
    description: `Unofficial interactive GTA 6 map – Cocaine Flamingos, trading cards, stunt jumps, garages, bank jobs, WAiNK scans and shipwrecks by county, synced with your checklist.`,
    ogType: "website", ctaHash: "", ld: [crumbsLD("Map", `${SITE}/map/`)],
    head: `<style>${MAP_CSS}
.mapinfo{max-width:760px;margin-top:28px}.mapinfo h2{margin:22px 0 8px}.mapinfo ul{padding-left:20px}.mapinfo li{margin:6px 0}.mapinfo p{margin:8px 0}</style>`,
    content: `
  <div class="crumbs"><a href="/">Leonida Tracker</a> › Map</div>
  <h1>GTA 6 map: collectibles and locations</h1>
  <p class="lead">Filter by what you're hunting, pick an area, and tick things off. Ticks here and in the checklist are the same – do one and the other updates.</p>
  <div class="chips" id="chips" aria-label="Show on the map"></div>
  <div class="row2">
    <select id="setSel" aria-label="Card set"><option value="">All card sets</option></select>
    <label><input type="checkbox" id="hideDone"> Hide what I've done</label>
  </div>
  <div class="mapwrap">
    <div class="mapbox">
      ${MAP_SVG}
      <div class="legend"><span><i style="background:#ff4f87"></i>To do</span><span><i style="background:#1f8f8a"></i>Done</span><span><i style="background:#ffcf3d"></i>Missable</span></div>
      <p class="mapnote"><b>Unofficial schematic map – not to scale.</b> Counties are drawn from community mapping, and pins are grouped by county, so they show the area rather than the exact spot. Each item's note gives the location. ${placed} of ${mapItems.length} items have a confirmed county.</p>
    </div>
    <section class="panel">
      <p id="loading" class="empty">Loading the map…</p>
      <div class="areas" id="areas"></div>
      <h2 id="listTitle">Everything on the map</h2>
      <p class="sub" id="listSub"></p>
      <div id="mlist"></div>
    </section>
  </div>
  <section class="mapinfo">
    <h2>What's on the map</h2>
    <ul>
${GROUPS.map(g => { const n = mapItems.filter(i => i.group === g.key); const p = n.filter(i => i.county).length; return `      <li><b>${esc(g.label)}</b> – ${n.length} on our list, ${p} with a confirmed county</li>`; }).join("\n")}
    </ul>
    <p>Everything here comes from the same list as the checklist, so the numbers match. New locations are added as they're confirmed – usually every day.</p>
    <h2>How to use it</h2>
    <ul>
      <li><b>Pick what you're hunting</b> with the buttons at the top. Turn off the ones you've finished to keep it tidy.</li>
      <li><b>Tap a county</b> to list everything in it. Doing one county at a time saves a lot of driving.</li>
      <li><b>Tick an item</b> and it's ticked in the checklist too. Your ticks stay on your device – there's no account.</li>
      <li><b>Yellow pins are missable.</b> Do those first, because they can't be collected later in the story.</li>
    </ul>
    <h2>Why pins show the area, not the exact spot</h2>
    <p>This is our own drawing of Leonida's counties, not Rockstar's map, and it isn't to scale. Rather than guess at exact coordinates, each pin goes in the county its location is confirmed in, and the note under each item describes where to look – a landmark, street or building. Items whose county hasn't been confirmed yet are listed separately rather than placed somewhere they might not be.</p>
    <p>Found something that's missing or in the wrong place? <a href="/tell-us/?page=map">Tell us</a> and we'll check it.</p>
  </section>
  <script>${MAP_JS}</script>`
  }) });

  /* ---------------- Best setup (gear) page ---------------- */
  const gear = [
    ["headset", "A comfortable headset", "Long sessions are easier with a headset that doesn't pinch. A wired one plugs straight into the 3.5mm jack on a DualSense or Xbox controller; wireless ones need their own dongle or console support, so check the box says PS5 or Xbox Series X|S.", [["PS5 gaming headsets", "ps5 gaming headset"], ["Xbox Series X|S headsets", "xbox series x headset"]]],
    ["dock", "A second controller and a charger", "A spare controller on charge means you never stop mid-heist for a flat battery. A two-controller charging dock keeps both topped up.", [["DualSense controllers", "ps5 dualsense controller"], ["Xbox Wireless Controllers", "xbox wireless controller"], ["DualSense charging stations", "dualsense charging station"]]],
    ["ssd", "More storage", "On PS5 you can add an M.2 NVMe SSD inside the console – Sony asks for a PCIe Gen4 drive, recommends 5,500MB/s or faster, and says to use a heatsink. On Xbox Series X|S, games run from internal storage or an official Storage Expansion Card; an ordinary USB drive can hold Series X|S games but not run them.", [["PS5 M.2 SSDs with heatsink", "ps5 m.2 ssd heatsink 2tb"], ["Xbox Series storage expansion cards", "xbox series x storage expansion card"]]],
    ["tv", "A TV or monitor you can read text on", "Map labels, phone messages and the checklist all mean a lot of small text. Pick a screen size that suits how far away you sit – and if you play at a desk, a monitor can be easier on the eyes than a TV across the room.", [["4K TVs", "4k tv"], ["Gaming monitors", "gaming monitor 27 inch"]]],
    ["chair", "A chair you can sit in for hours", "100% runs take a long time. A supportive chair with adjustable height makes a real difference over a weekend of collectible hunting.", [["Gaming chairs", "gaming chair"], ["Ergonomic office chairs", "ergonomic office chair"]]],
    ["stand", "A stand for your phone or tablet", "Prop the tracker up next to the TV so you can tick things off without picking your phone up.", [["Phone and tablet stands", "phone tablet stand adjustable"]]]
  ];
  pages.push({ slug: "gta-6-best-setup", sitemap: true, html: shell({
    slug: "gta-6-best-setup", title: "Best Setup for a GTA 6 100% Run: Headset, Controller, Storage & More",
    description: "What's worth having for a long GTA 6 completion run – headset, spare controller, storage, screen, chair and a stand for the tracker.",
    head: `<style>.gh{display:flex;align-items:center;gap:12px}.gart{width:64px;height:64px;flex-shrink:0;background:var(--shell);border:2px solid var(--ink);border-radius:12px;display:flex;align-items:center;justify-content:center}.gart svg{width:52px;height:52px}</style>`,
    ld: [crumbsLD("Best setup", `${SITE}/gta-6-best-setup/`)],
    content: `
  <div class="crumbs"><a href="/">Leonida Tracker</a> › Best setup</div>
  <article>
  <h1>Best setup for a GTA 6 100% run</h1>
  <p class="answer"><b>For a long completion run, the things that make the most difference are comfort and not running out of charge:</b> a headset you can wear for hours, a spare controller on charge, enough storage, a screen you can read small text on, and a decent chair.</p>
  <p class="note" style="margin:8px 0 18px"><b>Affiliate disclosure:</b> the links below go to Amazon UK. As an Amazon Associate I earn from qualifying purchases – it doesn't cost you anything extra and it helps keep the tracker free. We don't list specific models we haven't checked; the links open Amazon searches so you can compare current prices and reviews. The pictures are our own illustrations, not photos of particular products.</p>
  ${gear.map(([art, t, d, links], k) => `<h2 class="gh">${ART[art] ? `<span class="gart">${ART[art]}</span>` : ""}${esc(t)}</h2><p>${esc(d)}</p><p>${links.map(([lt, q]) => `<a class="cta ghost" style="margin:4px 6px 4px 0;white-space:normal" href="${amazon(q)}" target="_blank" rel="sponsored nofollow noopener">${esc(lt)} on Amazon</a>`).join("")}</p>${k === 2 ? AD_SLOT("between gear sections") : ""}`).join("")}
  </article>
  <div class="box"><h2>Ready to start?</h2><p>The checklist is free and saves on your device.</p><a class="cta" href="/">Open the tracker</a></div>
  ${AD_SLOT("end of gear page")}`
  }) });

  /* ---------------- Shareable progress card ---------------- */
  pages.push({ slug: "progress", sitemap: false, html: shell({
    slug: "progress", title: "My GTA 6 progress", noindex: true, ogType: "website",
    description: "See how far through GTA 6 this player is – and track your own 100% run for free.",
    head: `<style>
  .pcard{background:var(--shell);border:3px solid var(--ink);border-radius:18px;box-shadow:7px 7px 0 var(--ink);overflow:hidden;max-width:560px;margin:18px 0}
  .pcard .top{background:linear-gradient(#ffcf3d,#ff8a3d);padding:22px 20px 18px;border-bottom:3px solid var(--ink)}
  .pcard .big{font-family:Bungee,sans-serif;font-size:72px;line-height:1;color:var(--shell);text-shadow:4px 4px 0 var(--ink)}
  .pcard .top p{font-weight:800;font-size:20px}
  .pcard ul{list-style:none;padding:14px 20px 18px}
  .pcard li{display:flex;justify-content:space-between;font-size:17px;padding:8px 0;border-bottom:2px dashed rgba(18,60,71,.2)}
  .pcard li b{font-weight:800}
</style>`,
    content: `
  <h1>Someone's GTA 6 progress</h1>
  <div class="pcard" id="pcard"><div class="top"><div class="big" id="pp">–</div><p>of GTA 6 done</p></div><ul id="plist"><li>This link doesn't include any progress.</li></ul></div>
  <p class="lead">Tracked with Leonida Tracker – a free GTA 6 100% checklist. No account needed.</p>
  <p style="margin-top:14px"><a class="cta" href="/">Start your own checklist</a></p>
  <script>
  (function(){
    var q = {}; location.hash.slice(1).split("&").forEach(function(p){ var kv = p.split("="); if (kv[0]) q[kv[0]] = decodeURIComponent(kv[1] || ""); });
    var num = function(v){ return /^\\d{1,4}$/.test(v || "") ? +v : null; };
    var pct = num(q.p); if (pct === null || pct > 100) return;
    document.getElementById("pp").textContent = pct + "%";
    var rows = [["m","Story missions"],["t","Trophies"],["c","Collectibles"],["h","Cheats unlocked"]], out = "";
    rows.forEach(function(r){ var v = (q[r[0]] || "").split("-"); var a = num(v[0]), b = num(v[1]); if (a !== null && b && a <= b) out += "<li><span>" + r[1] + "</span><b>" + a + " / " + b + "</b></li>"; });
    document.getElementById("plist").innerHTML = out || "<li>Overall progress only</li>";
  })();
  </script>`
  }) });

  /* ---------------- Tell us (Netlify Forms) ---------------- */
  pages.push({ slug: "tell-us", sitemap: false, html: shell({
    slug: "tell-us", title: "Tell us about a missing or wrong location", noindex: true,
    description: "Spotted something we missed or got wrong? Let us know and we'll check it against our sources.",
    content: `
  <h1>Tell us what we missed</h1>
  <p class="lead">Spotted a location we haven't got, or something that's wrong? Got a question? Send it here – no account needed. Leave an email if you'd like a reply.</p>
  <form name="feedback" method="POST" action="/tell-us/thanks/" data-netlify="true" netlify-honeypot="company" class="box" style="max-width:620px">
    <input type="hidden" name="form-name" value="feedback">
    <p style="display:none"><label>Leave this empty <input name="company"></label></p>
    <input type="hidden" name="page" id="pageField">
    <p><label><b>What's it about?</b><br>
      <select name="type" style="width:100%;margin-top:6px;padding:10px;border:2px solid var(--ink);border-radius:10px;font:16px Figtree,sans-serif">
        <option>A location we're missing</option><option>Something that's wrong</option><option>A cheat code</option><option>A question or something else</option>
      </select></label></p>
    <p style="margin-top:12px"><label><b>Details</b><br>
      <textarea name="details" required rows="6" style="width:100%;margin-top:6px;padding:10px;border:2px solid var(--ink);border-radius:10px;font:16px Figtree,sans-serif" placeholder="What is it and where? A landmark or nearby street helps."></textarea></label></p>
    <p style="margin-top:12px"><label><b>Your email</b> (optional, only if you'd like a reply)<br>
      <input type="email" name="email" style="width:100%;margin-top:6px;padding:10px;border:2px solid var(--ink);border-radius:10px;font:16px Figtree,sans-serif"></label></p>
    <p style="margin-top:14px"><button class="cta" type="submit" style="border-color:var(--ink);cursor:pointer;font-family:inherit">Send it</button></p>
  </form>
  <script>try { document.getElementById("pageField").value = new URLSearchParams(location.search).get("page") || document.referrer || ""; } catch(e){}</script>`
  }) });
  pages.push({ slug: "tell-us/thanks", sitemap: false, html: shell({
    slug: "tell-us/thanks", title: "Thanks – we got it", noindex: true, description: "Thanks for the tip.",
    content: `<h1>Thanks – we got it</h1><p class="lead">We'll check it against our sources and add it if it's confirmed.</p><p style="margin-top:14px"><a class="cta" href="/">Back to the tracker</a></p>`
  }) });

  /* ---------------- Update banner maker (for social posts; not linked from the site) ---------------- */
  pages.push({ slug: "banner", sitemap: false, html: shell({
    slug: "banner", title: "Update banner maker", noindex: true, description: "Make a sunset-style update banner for social posts.",
    content: `
  <h1>Update banner maker</h1>
  <p class="lead">Type the update, pick a size, and download the image for Reddit, X or Discord. The homepage banner uses the same style.</p>
  <div class="box" style="max-width:640px">
    <p><label><b>Headline</b><br><input id="bh" value="${esc(headline)}" maxlength="60" style="width:100%;margin-top:6px;padding:10px;border:2px solid var(--ink);border-radius:10px;font:16px Figtree,sans-serif"></label></p>
    <p style="margin-top:10px"><label><b>Second line</b><br><input id="bs" value="Free GTA 6 100% checklist – updated ${esc(prettyDate)}" maxlength="80" style="width:100%;margin-top:6px;padding:10px;border:2px solid var(--ink);border-radius:10px;font:16px Figtree,sans-serif"></label></p>
    <p style="margin-top:10px"><label><b>Size</b><br><select id="bz" style="margin-top:6px;padding:10px;border:2px solid var(--ink);border-radius:10px;font:16px Figtree,sans-serif"><option value="1200x630">Wide 1200×630 (X, Reddit, Discord)</option><option value="1080x1080">Square 1080×1080</option></select></label></p>
  </div>
  <canvas id="bc" style="width:100%;max-width:640px;height:auto;border:3px solid var(--ink);border-radius:14px;display:block"></canvas>
  <p style="margin-top:12px"><a class="cta" id="bd" download="leonida-tracker-update.png" href="#">Download image</a></p>
  <script>
  (function(){
    var c = document.getElementById("bc"), x = c.getContext("2d");
    function wrap(t, maxW){ var w = t.split(" "), lines = [], l = ""; w.forEach(function(word){ var tst = l ? l + " " + word : word; if (x.measureText(tst).width > maxW && l) { lines.push(l); l = word; } else l = tst; }); if (l) lines.push(l); return lines; }
    function draw(){
      var sz = document.getElementById("bz").value.split("x"), W = +sz[0], H = +sz[1]; c.width = W; c.height = H;
      var hz = Math.round(H * 0.62), g = x.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, "#ffcf3d"); g.addColorStop(1, "#ff8a3d");
      x.fillStyle = g; x.fillRect(0, 0, W, hz);
      x.fillStyle = "#ff4f87"; x.beginPath(); x.arc(W * 0.78, hz, H * 0.3, Math.PI, 0); x.fill();
      x.fillStyle = "#ff8a3d"; [0.05, 0.12, 0.2].forEach(function(f, k){ x.fillRect(W * 0.78 - H * 0.3, hz - H * f - 6, H * 0.6, 4 + k * 3); });
      x.fillStyle = "#1f8f8a"; x.fillRect(0, hz, W, 16); x.fillStyle = "#123c47"; x.fillRect(0, hz + 16, W, H - hz - 16);
      x.textAlign = "left"; x.textBaseline = "alphabetic"; x.font = "34px Bungee, sans-serif";
      x.fillStyle = "#123c47"; x.fillText("LEONIDA", 50, 70); var w1 = x.measureText("LEONIDA ").width; x.fillStyle = "#fffbf2"; x.fillText("TRACKER", 50 + w1, 70);
      var fs = W > 1100 ? 80 : 74, lines;
      do { x.font = fs + "px Bungee, sans-serif"; lines = wrap(document.getElementById("bh").value.toUpperCase(), W * 0.62); fs -= 4; } while (lines.length > 3 && fs > 36);
      fs += 4;
      var y0 = hz - 30 - (lines.length - 1) * fs * 1.05;
      x.shadowColor = "#123c47"; x.shadowOffsetX = 5; x.shadowOffsetY = 5; x.fillStyle = "#fffbf2";
      lines.forEach(function(l, k){ x.fillText(l, 50, y0 + k * fs * 1.05); });
      x.shadowOffsetX = 0; x.shadowOffsetY = 0;
      x.font = "800 34px Figtree, sans-serif"; x.fillStyle = "#fffbf2"; x.fillText(document.getElementById("bs").value, 50, hz + 16 + (H - hz - 16) / 2);
      x.fillStyle = "#ffcf3d"; x.font = "800 30px Figtree, sans-serif"; x.fillText("leonida-tracker.com", 50, H - 40);
      try { document.getElementById("bd").href = c.toDataURL("image/png"); } catch(e){}
    }
    ["bh", "bs", "bz"].forEach(function(id){ document.getElementById(id).addEventListener("input", draw); });
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(draw); draw();
  })();
  </script>`
  }) });

  /* ---------------- Private stats page (needs the stats key; not linked, not indexed) ---------------- */
  pages.push({ slug: "stats", sitemap: false, html: shell({
    slug: "stats", title: "Visitor stats", noindex: true, description: "Private visitor stats.",
    head: `<style>
  .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:14px 0}
  .tile{background:var(--shell);border:2px solid var(--ink);border-radius:12px;padding:12px;box-shadow:3px 3px 0 var(--ink)}
  .tile b{display:block;font-family:Bungee,sans-serif;font-weight:400;font-size:28px}
  .tile span{font-weight:700;font-size:14px}
  .chart{background:var(--shell);border:2px solid var(--ink);border-radius:14px;padding:12px;margin:10px 0}
  .chart svg{display:block;width:100%;height:auto}
  .cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
  .top{background:var(--shell);border:2px solid var(--ink);border-radius:14px;padding:12px}
  .top h2{font-size:17px;margin:0 0 6px}
  .top table{border-spacing:0}
  .top td{border:0;border-bottom:1px solid rgba(18,60,71,.15);border-radius:0!important;padding:6px 4px;background:none;font-size:14px}
  .top td:last-child{text-align:right;font-weight:800}
  .keyrow{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  .keyrow input,.keyrow select{padding:10px;border:2px solid var(--ink);border-radius:10px;font:16px Figtree,sans-serif;background:var(--shell)}
</style>`,
    content: `
  <h1>Visitor stats</h1>
  <p class="lead">Page views counted anonymously across leonida-tracker.com – no cookies and nothing personal. Bots are skipped.</p>
  <div class="keyrow" style="margin-top:14px">
    <input id="sk" type="password" placeholder="Stats key" aria-label="Stats key" autocomplete="off">
    <select id="sd" aria-label="Period"><option value="7">Last 7 days</option><option value="30" selected>Last 30 days</option><option value="90">Last 90 days</option></select>
    <button class="cta" id="sgo" type="button" style="border-color:var(--ink);cursor:pointer;font-family:inherit">Show stats</button>
  </div>
  <p id="smsg" class="note" style="margin-top:8px"></p>
  <div id="sout"></div>
  <script>
  (function(){
    var \$ = function(id){ return document.getElementById(id); };
    var esc = function(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); };
    var saved = ""; try { saved = (location.hash.match(/key=([^&]+)/) || [])[1] || localStorage.getItem("leonida-stats-key") || ""; } catch(e){}
    if (saved) { \$("sk").value = decodeURIComponent(saved); history.replaceState(null, "", location.pathname); }
    function merge(days, field){ var m = {}; days.forEach(function(d){ var o = d[field] || {}; for (var k in o) m[k] = (m[k] || 0) + o[k]; }); return Object.keys(m).map(function(k){ return [k, m[k]]; }).sort(function(a, b){ return b[1] - a[1]; }); }
    function table(title, rows){ return '<div class="top"><h2>' + title + '</h2><table>' + (rows.length ? rows.slice(0, 15).map(function(r){ return '<tr><td>' + esc(r[0]) + '</td><td>' + r[1] + '</td></tr>'; }).join("") : '<tr><td>Nothing yet</td><td></td></tr>') + '</table></div>'; }
    function render(days){
      var tot = days.reduce(function(s, d){ return s + d.views; }, 0), today = days[days.length - 1].views;
      var last7 = days.slice(-7).reduce(function(s, d){ return s + d.views; }, 0);
      var best = days.reduce(function(b, d){ return d.views > b.views ? d : b; }, days[0]);
      var max = Math.max(1, best.views), W = 720, H = 220, bw = W / days.length;
      var bars = days.map(function(d, i){ var h = Math.round((H - 40) * d.views / max); return '<rect x="' + (i * bw + 2).toFixed(1) + '" y="' + (H - 24 - h) + '" width="' + Math.max(2, bw - 4).toFixed(1) + '" height="' + h + '" rx="3" fill="' + (i === days.length - 1 ? "#ff4f87" : "#1f8f8a") + '"><title>' + d.day + ': ' + d.views + ' views</title></rect>'; }).join("");
      var labels = [0, Math.floor(days.length / 2), days.length - 1].map(function(i){ return '<text x="' + (i * bw + bw / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="13" font-weight="700" fill="#123c47">' + days[i].day.slice(5) + '</text>'; }).join("");
      \$("sout").innerHTML =
        '<div class="tiles"><div class="tile"><b>' + today + '</b><span>views today</span></div><div class="tile"><b>' + last7 + '</b><span>last 7 days</span></div><div class="tile"><b>' + tot + '</b><span>this period</span></div><div class="tile"><b>' + best.views + '</b><span>busiest day (' + best.day.slice(5) + ')</span></div></div>' +
        '<div class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Views per day">' + bars + labels + '</svg></div>' +
        '<div class="cols">' + table("Top pages", merge(days, "pages")) + table("Where visitors came from", merge(days, "refs")) + table("Devices", merge(days, "devices")) + table("Countries", merge(days, "countries")) + '</div>';
    }
    function go(){
      var k = \$("sk").value.trim(); if (!k) { \$("smsg").textContent = "Enter your stats key."; return; }
      \$("smsg").textContent = "Loading…";
      fetch("/api/hits?days=" + \$("sd").value, { headers: { "x-stats-key": k } }).then(function(r){
        if (r.status === 401) throw new Error("That key isn't right.");
        if (!r.ok) throw new Error("Stats aren't available right now.");
        return r.json();
      }).then(function(j){ try { localStorage.setItem("leonida-stats-key", k); } catch(e){} \$("smsg").textContent = "Updated " + new Date().toLocaleTimeString(); render(j.days); })
        .catch(function(e){ \$("smsg").textContent = e.message; });
    }
    \$("sgo").addEventListener("click", go); \$("sd").addEventListener("change", go);
    if (\$("sk").value) go();
  })();
  </script>`
  }) });


  /* ---------------- About ---------------- */
  const totals = CATEGORIES.map(c => [c.title, realItems(c).length]).filter(([, n]) => n);
  const totalAll = totals.reduce((s, [, n]) => s + n, 0);
  pages.push({ slug: "about", sitemap: true, html: shell({
    slug: "about", title: "About Leonida Tracker", ogType: "website",
    description: "Who runs Leonida Tracker, how the GTA 6 lists are checked and kept up to date, and how the site is paid for.",
    ld: [crumbsLD("About", `${SITE}/about/`)],
    content: `
  <div class="crumbs"><a href="/">Leonida Tracker</a> › About</div>
  <h1>About Leonida Tracker</h1>
  <p class="lead">Leonida Tracker is a free checklist for finishing GTA 6 – every mission, collectible, activity and trophy in one place, with your ticks saved on your own device.</p>
  <h2>Who runs it</h2>
  <p>It's a one-person fan project, run by Simon, a GTA player based in the UK. It started because keeping track of a 100% run across notes, videos and half a dozen websites was a pain, and a single list you can tick off seemed simpler.</p>
  <p>It's unofficial. It isn't made, approved or supported by Rockstar Games or Take-Two Interactive, and it doesn't use any of their artwork – the maps and pictures on the site are drawn for it.</p>
  <h2>What's on it</h2>
  <p>There are ${totalAll.toLocaleString("en-GB")} items on the checklist right now:</p>
  <ul>${totals.map(([t, n]) => `<li>${esc(t)}: ${n.toLocaleString("en-GB")}</li>`).join("")}</ul>
  <p>Alongside the checklist there's a <a href="/map/">map</a> that shares your ticks, <a href="/guides/">guides</a> for the bigger collections, and a list of missable items so you don't lock yourself out of 100%.</p>
  <h2>How the lists are checked</h2>
  <ul>
    <li><b>Two sources before anything goes in.</b> A location or requirement is only added when at least two independent sources agree, or one source shows it clearly.</li>
    <li><b>Unconfirmed means unconfirmed.</b> If a location isn't verified yet, the item is marked that way. We don't guess.</li>
    <li><b>Updated every day.</b> New confirmed items, fixes and corrections are added daily, and the date at the bottom of each page shows the last update.</li>
    <li><b>Corrections are welcome.</b> If something is wrong or missing, <a href="/tell-us/">tell us</a> and it's checked and fixed, usually within a day.</li>
  </ul>
  <h2>How it's paid for</h2>
  <p>The checklist, map and guides are free, with no account and no paywall, and they'll stay that way. The site is paid for by Amazon affiliate links on the <a href="/gta-6-best-setup/">setup page</a> (we earn a small commission if you buy something, at no extra cost to you), by <a href="https://ko-fi.com/simonjwarner" rel="noopener">coffees on Ko-fi</a>, and in future by ads that won't get in the way of the checklist.</p>
  <h2>Contact</h2>
  <p>The quickest way to reach us is the <a href="/tell-us/">contact form</a>. Leave an email address if you'd like a reply. How we handle your data is explained in the <a href="/privacy/">privacy policy</a>.</p>`
  }) });

  /* ---------------- Privacy policy ---------------- */
  pages.push({ slug: "privacy", sitemap: true, html: shell({
    slug: "privacy", title: "Privacy policy", ogType: "website",
    description: "What Leonida Tracker stores, what it doesn't, and how cookies from Google and Amazon are used.",
    ld: [crumbsLD("Privacy policy", `${SITE}/privacy/`)],
    content: `
  <div class="crumbs"><a href="/">Leonida Tracker</a> › Privacy policy</div>
  <h1>Privacy policy</h1>
  <p class="lead">The short version: your checklist stays on your device, we don't ask for an account, and our own visitor counter stores no cookies and nothing that identifies you.</p>
  <p class="note">Last updated 10 December 2026.</p>
  <h2>Who we are</h2>
  <p>Leonida Tracker (leonida-tracker.com) is an unofficial GTA 6 fan site run by one person in the UK. You can contact us through the <a href="/tell-us/">contact form</a>.</p>
  <h2>Your checklist progress</h2>
  <p>When you tick an item, it's saved in your browser's local storage on your own device. It isn't sent to us. You can clear it at any time with the reset button in the tracker or by clearing your browser's site data.</p>
  <h2>Sync between devices (optional)</h2>
  <p>If you choose to turn on sync, the list of item codes you've ticked is stored on our host, Netlify, under a random sync code. No name, email address or account is attached to it. Anyone who has your code can see and change that list, so only share it with your own devices. To have a sync list deleted, send us the code through the contact form.</p>
  <h2>Counting visits</h2>
  <p>To see which pages are useful, each page view is added to a daily total. We record the page visited, the website that linked to it (the site name only), the type of device (phone, tablet, desktop or console) and the country, which our host works out from the connection. We don't store IP addresses, use cookies or create any identifier for you, so the totals can't be linked to a person. If your browser sends a Do Not Track signal, the visit isn't counted.</p>
  <h2>The contact form</h2>
  <p>If you send us a message, we receive what you write, the page you came from and your email address if you give one. We use it only to check your report and reply, and we delete it when it's no longer needed. The form is handled by Netlify.</p>
  <h2>Hosting and fonts</h2>
  <p>The site is hosted by <a href="https://www.netlify.com/privacy/" rel="noopener">Netlify</a>, whose servers process technical data such as IP addresses to deliver pages and keep the service secure. Fonts are loaded from <a href="https://policies.google.com/privacy" rel="noopener">Google Fonts</a>, so Google receives your IP address when a page loads.</p>
  <h2>Advertising (Google AdSense)</h2>
  <p>The site includes Google AdSense code so that ads can be shown in future. Ads are not showing yet, and before they are, visitors in the UK and EEA will be asked for consent.</p>
  <p>Third-party vendors, including Google, use cookies to serve ads based on a user's prior visits to this website or other websites. Google's use of advertising cookies enables it and its partners to serve ads to you based on your visit to this site and/or other sites on the internet. You can opt out of personalised advertising in <a href="https://adssettings.google.com/" rel="noopener">Google's Ads Settings</a>, or opt out of some third-party vendors' cookies at <a href="https://www.aboutads.info/" rel="noopener">aboutads.info</a>. Google explains <a href="https://policies.google.com/technologies/partner-sites" rel="noopener">how it uses data from sites that use its services</a>.</p>
  <h2>Amazon affiliate links</h2>
  <p>As an Amazon Associate we earn from qualifying purchases. Links to Amazon on this site include our affiliate tag. If you click one, Amazon may use cookies on its own site to credit the purchase to us. That's covered by <a href="https://www.amazon.co.uk/gp/help/customer/display.html?nodeId=201909010" rel="noopener">Amazon's privacy notice</a>. We never see who you are or what you buy.</p>
  <h2>Ko-fi</h2>
  <p>The Ko-fi button takes you to ko-fi.com. Any support you give is handled by Ko-fi under its own privacy policy.</p>
  <h2>Your rights</h2>
  <p>Under UK data protection law you can ask what personal data we hold about you, and ask us to correct or delete it. Because we hold almost nothing that identifies anyone, in practice this means messages sent through the contact form and sync lists. Contact us through the form. If you're unhappy with how we've handled your data, you can complain to the <a href="https://ico.org.uk/" rel="noopener">Information Commissioner's Office</a>.</p>
  <h2>Changes</h2>
  <p>If this policy changes – for example when ads start showing – we'll update it here and change the date at the top.</p>`
  }) });

  return { pages, files };
};
