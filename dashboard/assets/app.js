/* Dashboard Data Induk Jaringan — PLN UP3 Nabire
   Data: window.DIJ (dashboard/data/data.js, dihasilkan oleh tools/build_data.py dari datagis2.xls) */
(() => {
  "use strict";
  const D = window.DIJ;
  if (!D) { document.body.innerHTML = "<p style='padding:24px'>data/data.js tidak ditemukan. Jalankan <code>python tools/build_data.py</code>.</p>"; return; }

  // ---------------------------------------------------------------- util
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = (v, d = 0) => (v ?? 0).toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
  const short = (f) => (f || "").replace(/^FEEDER\s+/i, "").replace(/\s+NABIRE$/i, "");
  const sum = (a, k) => a.reduce((t, r) => t + (typeof k === "function" ? k(r) : r[k] || 0), 0);
  const groupBy = (a, k) => a.reduce((m, r) => ((m[r[k] || ""] ||= []).push(r), m), {});
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Palet kategorikal (urutan tetap), varian terang & gelap. Penyulang ke-9 dst. dalam satu sistem = warna sama + garis putus-putus.
  const PAL_LIGHT = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
  const PAL_DARK = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];
  const isDark = () => document.documentElement.dataset.theme === "dark";
  let PAL = isDark() ? PAL_DARK : PAL_LIGHT;

  const SYS = D.sistem.filter((s) => s.id !== "lain");
  const LIS = D.lisdes;
  const sysById = Object.fromEntries([...D.sistem, LIS].map((s) => [s.id, s]));
  const sysColor = (id) => (sysById[id] || {}).warna || "#64748b";
  const sysName = (id) => (sysById[id] || {}).singkat || id;
  const SYS_ICON = { all: "🌐", nabire: "🏙️", topo: "⛰️", enarotali: "🏞️", sugapa: "🌄", lisdes: "💡", lain: "❔" };

  const FEEDER_STYLE = {};
  const buildFeederStyle = () => {
    for (const s of D.sistem) D.penyulang.filter((p) => p.s === s.id).forEach((p, i) => (FEEDER_STYLE[p.nama] = { color: PAL[i % 8], dash: i >= 8 ? "8 6" : null }));
  };
  buildFeederStyle();
  const fstyle = (f) => FEEDER_STYLE[f] || { color: "#64748b", dash: "2 4" };

  const POINT_STYLE = {
    kit: { label: "Pembangkit", color: "#0b2545", on: true },
    lisdes: { label: "Lisdes", color: LIS.warna, on: true },
    gardu: { color: "#f47230", r: 5.5, on: true },
    lbs: { color: "#008a17", r: 5.5, on: true },
    dsw: { color: "#00b894", r: 5.5, on: true },
    co: { color: "#ee7fac", r: 4.5, on: true },
    jointing: { color: "#475569", r: 4.5, on: false },
    tiang: { color: "#64748b", r: 2.2, on: false },
  };
  const ORDER_LAYERS = ["kit", "lisdes", "gardu", "lbs", "dsw", "co", "jointing", "tiang", "jtm"];
  const NO_GEOM = ["mvcable", "stltm", "lvcable"];

  // sub-halaman lisdes: #/lisdes/<slug>
  const lisName = (r) => r.n.replace(/^Lisdes /, "");
  D.aset.lisdes.forEach((r) => (r.k = lisName(r).toLowerCase().replace(/[^a-z0-9]+/g, "-")));
  const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const bulan = (s) => { if (!s) return "-"; const [y, m] = s.split("-"); return `${BULAN[+m - 1] || ""} ${y}`; };
  const yearsSince = (s) => (s ? (Date.now() - new Date(s).getTime()) / (365.25 * 864e5) : 0);

  const trafoByG = groupBy(D.aset.trafo || [], "g");
  const phbByG = groupBy(D.aset.phbtr || [], "g");

  // ---------------------------------------------------------------- state
  let pendingFeeder = ""; // penyulang yang dipilih dari halaman Keseluruhan, diterapkan setelah pindah halaman
  const st = { sys: "all", lis: "", feeder: "", tab: "gardu", tq: "", page: 0, sort: null, qa: "", layerOn: {}, hidden: new Set() };
  ORDER_LAYERS.forEach((k) => (st.layerOn[k] = k === "jtm" ? true : POINT_STYLE[k].on));

  const isLis = () => st.sys === LIS.id;
  const inSys = (r) => st.sys === "all" || r.s === st.sys;
  const inScope = (r) => inSys(r) && (!st.feeder || r.f === st.feeder);
  const kitInScope = (r) => inSys(r) && (!st.feeder || (r.out || []).includes(st.feeder));
  const all = (key) => D.aset[key] || D.garis[key] || [];
  const scoped = (key) => all(key).filter(key === "kit" ? kitInScope : inScope).filter((r) => key !== "lisdes" || !st.lis || r.k === st.lis);
  const curLis = () => D.aset.lisdes.find((r) => r.k === st.lis);
  const feedersInSys = () => D.penyulang.filter((p) => st.sys === "all" || p.s === st.sys);
  const countSys = (id) => {
    let n = 0;
    for (const c of [...Object.values(D.aset), ...Object.values(D.garis)]) n += id === "all" ? c.length : c.filter((r) => r.s === id).length;
    return n;
  };
  const ofSys = (key, id) => all(key).filter((r) => r.s === id);

  // ---------------------------------------------------------------- header & nav
  $("#meta").innerHTML = `Sumber: <b>${esc(D.meta.sumber)}</b><br>Diperbarui ${esc(D.meta.dibuat)}`;
  $("#src").textContent = `${D.meta.sumber} (diperbarui ${D.meta.dibuat})`;
  const PAGES = [
    { id: "all", singkat: "Keseluruhan", nama: "Sistem Kelistrikan UP3 Nabire", grp: "Ringkasan" },
    ...SYS.map((s) => ({ ...s, grp: "Sistem isolated" })),
    { ...LIS, grp: "Listrik desa" },
  ];
  const ROUTE_ALIAS = { deiyai: "enarotali" }; // tautan lama
  function renderNav() {
    let grp = "";
    $("#nav").innerHTML = PAGES.map((p) => {
      const n = p.id === "all" ? countSys("all") : countSys(p.id);
      const head = p.grp !== grp ? `<div class="sidelabel">${esc((grp = p.grp))}</div>` : "";
      const c = p.id === "all" ? "#22d3ee" : sysColor(p.id);
      const link = `${head}<a href="#/${p.id}" data-id="${p.id}" style="--c:${c}"><span class="ic">${SYS_ICON[p.id] || "⚡"}</span><span class="nm">${esc(p.singkat)}</span><span class="cnt ${n ? "" : "zero"}">${n ? nf(n) : "kosong"}</span></a>`;
      if (p.id !== LIS.id) return link;
      const subs = D.aset.lisdes.map((r, i) => `<a class="sub" href="#/${LIS.id}/${r.k}" data-id="${LIS.id}/${r.k}" style="--c:${c};--i:${i}"><span class="nm">${esc(lisName(r))}</span><span class="cnt">${nf(r.kva)} kVA</span></a>`).join("");
      return `${link}<div class="subnav" id="subnav"><div>${subs}</div></div>`;
    }).join("");
  }
  renderNav();

  $("#themeBtn").addEventListener("click", () => {
    const t = isDark() ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem("dij-theme", t); } catch (e) { /* abaikan */ }
    PAL = isDark() ? PAL_DARK : PAL_LIGHT;
    buildFeederStyle();
    syncBaseToTheme();
    renderAll(false);
  });

  // ---------------------------------------------------------------- map
  const map = L.map("map", { preferCanvas: true, zoomControl: true }).setView([-3.6, 135.9], 9);
  const canvas = L.canvas({ padding: 0.5, tolerance: 4 });
  // Peta dasar Esri dipakai sebagai bawaan: tetap tampil saat dibuka langsung dari file (file://).
  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/";
  const bases = {
    "Peta jalan (Esri)": L.tileLayer(ESRI + "World_Street_Map/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Esri, HERE, Garmin, © OpenStreetMap" }),
    "Citra satelit (Esri)": L.tileLayer(ESRI + "World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Esri, Maxar" }),
    "Abu-abu terang (Esri)": L.tileLayer(ESRI + "Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", { maxNativeZoom: 16, maxZoom: 19, attribution: "Esri" }),
    "Gelap (Esri)": L.tileLayer(ESRI + "Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", { maxNativeZoom: 16, maxZoom: 19, attribution: "Esri" }),
  };
  function syncBaseToTheme() {
    const street = bases["Peta jalan (Esri)"], dark = bases["Gelap (Esri)"];
    if (isDark() && map.hasLayer(street)) { map.removeLayer(street); dark.addTo(map); }
    if (!isDark() && map.hasLayer(dark)) { map.removeLayer(dark); street.addTo(map); }
  }
  $("#panelBtn").addEventListener("click", () => $("#mappanel").classList.toggle("closed"));
  if (location.protocol.startsWith("http")) {
    bases["OpenStreetMap"] = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap", referrerPolicy: "strict-origin-when-cross-origin" });
  }
  Object.values(bases).forEach((b) => {
    let err = 0;
    b.on("tileerror", () => { if (++err === 6 && b !== bases["Peta jalan (Esri)"] && map.hasLayer(b)) { map.removeLayer(b); bases["Peta jalan (Esri)"].addTo(map); } });
  });
  bases["Peta jalan (Esri)"].addTo(map);
  syncBaseToTheme();
  L.control.layers(bases, null, { position: "topleft" }).addTo(map);
  L.control.scale({ imperial: false }).addTo(map);

  const groups = {};
  [...ORDER_LAYERS, "ctx"].forEach((k) => (groups[k] = L.layerGroup()));
  const built = {};
  const markerOf = new WeakMap();

  const propTable = (key, r) => {
    const f = D.jenis[key].fields;
    return `<table>${f.map((lab, i) => (r.p[i] ? `<tr><td>${esc(lab)}</td><td>${esc(r.p[i])}</td></tr>` : "")).join("")}</table>`;
  };
  const tagOf = (key, r) => `<span class="tag" style="--c:${sysColor(r.s)}">${esc(D.jenis[key].label)} · ${esc(sysName(r.s))}${r.f ? " · " + esc(short(r.f)) : ""}</span>`;
  function popupPoint(key, r) {
    let h = `<div class="pop"><h4>${esc(r.n)}</h4>${tagOf(key, r)}${propTable(key, r)}`;
    if (key === "gardu") {
      const ts = trafoByG[r.n] || [];
      if (ts.length) h += `<div class="sec">Trafo · ${nf(sum(ts, "kva"))} kVA</div>`;
      ts.forEach((t) => (h += `<div class="sub">${esc(t.n)}</div>${propTable("trafo", t)}`));
      (phbByG[r.n] || []).forEach((t) => (h += `<div class="sec">${esc(t.n)}</div>${propTable("phbtr", t)}`));
    }
    if (key === "kit" && r.out?.length) h += `<div class="sec">Penyulang keluar</div><div>${esc(r.out.map(short).join(", "))}</div>`;
    if (key === "lisdes") h += `<div class="sec">Status</div><div>Sistem isolated · berdiri sendiri, tidak terhubung jaringan JTM</div>`;
    return h + `<div class="muted small" style="margin-top:6px">${r.y}, ${r.x} · <a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${r.y},${r.x}">Google Maps</a></div></div>`;
  }
  function popupLine(key, r) {
    return `<div class="pop"><h4>${esc(r.n)}</h4>${tagOf(key, r)}
      <table><tr><td>Panjang (atribut)</td><td>${nf(r.la, 3)} km</td></tr><tr><td>Panjang rangkaian tiang</td><td>${nf(r.lg, 3)} km</td></tr></table>${propTable(key, r)}</div>`;
  }
  const lineStyle = (r) => (st.sys === "all" ? { color: sysColor(r.s), dash: null } : fstyle(r.f));
  const pulseIcon = (cls, color, size) => L.divIcon({ className: "pm-wrap", iconSize: [size, size], html: `<span class="pm ${cls}" style="--c:${color}"><i></i></span>` });

  function fillGroup(key) {
    const g = groups[key];
    g.clearLayers();
    built[key] = true;
    if (key === "jtm") {
      const w = st.sys === "all" ? 2.5 : 3;
      for (const r of scoped("jtm")) {
        if (r.c.length < 2) continue;
        const s = lineStyle(r);
        const ln = L.polyline(r.c, { renderer: canvas, color: s.color, weight: w, dashArray: s.dash, opacity: 0.9 }).bindPopup(() => popupLine("jtm", r), { maxWidth: 360 });
        ln._f = r.f;
        ln.on("mouseover", () => ln.setStyle({ weight: w + 3 })).on("mouseout", () => ln.setStyle({ weight: w }));
        g.addLayer(ln); markerOf.set(r, ln);
      }
      return;
    }
    for (const r of scoped(key)) {
      if (r.y == null) continue;
      let m;
      if (key === "kit") m = L.marker([r.y, r.x], { icon: pulseIcon("kit", sysColor(r.s), 22), zIndexOffset: 1000 });
      else if (key === "lisdes") m = L.marker([r.y, r.x], { icon: pulseIcon("lis", LIS.warna, 18), zIndexOffset: 900 });
      else {
        const s = POINT_STYLE[key];
        m = L.circleMarker([r.y, r.x], { renderer: canvas, radius: s.r, color: isDark() ? "#0f1b2e" : "#fff", weight: key === "tiang" ? 0.4 : 1.4, fillColor: s.color, fillOpacity: 0.95 });
      }
      m.bindPopup(() => popupPoint(key, r), { maxWidth: 360 });
      if (key !== "tiang") m.bindTooltip(esc(r.n), { direction: "top", offset: [0, -6], permanent: key === "lisdes" && isLis(), className: key === "lisdes" ? "tt-lis" : "" });
      g.addLayer(m); markerOf.set(r, m);
    }
  }

  function buildMap(fit = true) {
    Object.keys(groups).forEach((k) => { groups[k].clearLayers(); built[k] = false; });
    // konteks: di halaman lisdes, seluruh JTM ditampilkan tipis abu-abu
    if (isLis()) {
      for (const r of D.garis.jtm) if (r.c.length > 1) groups.ctx.addLayer(L.polyline(r.c, { renderer: canvas, color: sysColor(r.s), weight: 2, opacity: 0.45, interactive: false }));
      groups.ctx.addTo(map);
    } else map.removeLayer(groups.ctx);
    applyLayerVisibility();

    const b = L.latLngBounds([]);
    const one = st.lis ? curLis() : null;
    if (one && one.y != null) {
      setTimeout(() => map.invalidateSize(), 60);
      if (!fit) return;
      if (reduceMotion) map.setView([one.y, one.x], 14);
      else map.flyTo([one.y, one.x], 14, { duration: 1.4, easeLinearity: 0.2 });
      return;
    }
    if (isLis()) D.aset.lisdes.forEach((r) => { if (r.y != null) b.extend([r.y, r.x]); });
    else {
      scoped("jtm").forEach((r) => r.c.length > 1 && b.extend(r.c));
      [...scoped("kit"), ...scoped("gardu")].forEach((r) => r.y != null && b.extend([r.y, r.x]));
    }
    const closed = $("#mappanel").classList.contains("closed");
    if (fit && b.isValid()) map.fitBounds(b, { paddingTopLeft: [30, 70], paddingBottomRight: [closed ? 30 : 320, 30], maxZoom: 16 });
    setTimeout(() => map.invalidateSize(), 60);
  }
  function applyLayerVisibility() {
    for (const k of ORDER_LAYERS) {
      const g = groups[k];
      if (st.layerOn[k]) { if (!built[k]) fillGroup(k); if (!map.hasLayer(g)) g.addTo(map); } else map.removeLayer(g);
    }
    groups.jtm.eachLayer((l) => l.setStyle({ opacity: st.hidden.has(l._f) ? 0 : 0.9 }));
  }

  function renderLayerPanel() {
    $("#layers").innerHTML = ORDER_LAYERS.map((k) => {
      const n = scoped(k).length;
      if (!n && (k !== "jtm" || isLis())) return "";
      const ps = POINT_STYLE[k];
      const sw = k === "jtm"
        ? `<span class="ln" style="border-image:linear-gradient(90deg,${(st.sys === "all" ? SYS.map((s) => s.warna) : PAL.slice(0, 4)).join(",")}) 1"></span>`
        : `<span class="sw ${k === "kit" ? "sq" : ""}" style="background:${k === "kit" ? "#facc15" : ps.color}"></span>`;
      return `<label class="layer"><input type="checkbox" data-layer="${k}" ${st.layerOn[k] ? "checked" : ""}>${sw}<span>${esc(ps?.label || D.jenis[k].label)}</span><span class="n">${nf(n)}</span></label>`;
    }).join("") + `<p class="note">Tiang mati secara bawaan agar peta ringan. Jalur JTM disusun dari urutan tiang. Kabel TM/TR &amp; STLTM tidak berkoordinat di ${esc(D.meta.sumber)}, jadi hanya tampil di tabel.</p>`;
    $$("#layers input").forEach((i) => i.addEventListener("change", () => { st.layerOn[i.dataset.layer] = i.checked; applyLayerVisibility(); }));

    // legenda: sistem (Keseluruhan), lisdes, atau penyulang
    if (st.sys === "all") {
      $("#legendTitle").innerHTML = `Sistem <span>klik untuk membuka halaman sistem</span>`;
      $("#legend").innerHTML = SYS.map((s) => `<div class="item" data-s="${s.id}"><span class="dot" style="background:${s.warna}"></span><span>${esc(s.singkat)}</span><span class="n">${nf(sum(ofSys("jtm", s.id), "la"), 1)} kms</span></div>`).join("")
        + `<div class="item" data-s="${LIS.id}"><span class="dot" style="background:${LIS.warna}"></span><span>${esc(LIS.singkat)}</span><span class="n">${nf(D.aset.lisdes.length)} lokasi</span></div>`;
      $$("#legend .item").forEach((el) => el.addEventListener("click", () => (location.hash = "#/" + el.dataset.s)));
      return;
    }
    if (isLis()) {
      $("#legendTitle").innerHTML = `Lokasi lisdes <span>klik untuk membuka halaman desa</span>`;
      $("#legend").innerHTML = D.aset.lisdes.map((r) => `<div class="item ${st.lis === r.k ? "on" : st.lis ? "off" : ""}" data-k="${r.k}"><span class="dot" style="background:${LIS.warna}"></span><span>${esc(lisName(r))}</span><span class="n">${nf(r.kva)} kVA</span></div>`).join("");
      $$("#legend .item").forEach((el) => el.addEventListener("click", () => (location.hash = `#/${LIS.id}/${el.dataset.k === st.lis ? "" : el.dataset.k}`.replace(/\/$/, ""))));
      return;
    }
    $("#legendTitle").innerHTML = `Penyulang JTM <span>klik = fokus · Alt+klik = sembunyikan</span>`;
    $("#legend").innerHTML = feedersInSys().map((p) => {
      const s = fstyle(p.nama);
      const km = sum(D.garis.jtm.filter((r) => r.f === p.nama), "la");
      const cls = st.feeder === p.nama ? "on" : st.hidden.has(p.nama) ? "off" : "";
      return `<div class="item ${cls}" data-f="${esc(p.nama)}" title="Klik: fokus · Alt+klik: sembunyikan/tampilkan">
        <svg width="26" height="10"><line x1="1" y1="5" x2="25" y2="5" stroke="${s.color}" stroke-width="3" ${s.dash ? `stroke-dasharray="${s.dash}"` : ""}/></svg>
        <span>${esc(short(p.nama))}</span><span class="n">${nf(km, 1)} kms</span></div>`;
    }).join("") || `<p class="muted small">Tidak ada penyulang.</p>`;
    $$("#legend .item").forEach((el) => el.addEventListener("click", (e) => {
      const f = el.dataset.f;
      if (e.altKey) { st.hidden.has(f) ? st.hidden.delete(f) : st.hidden.add(f); applyLayerVisibility(); renderLayerPanel(); return; }
      setFeeder(st.feeder === f ? "" : f);
    }));
  }

  // ---------------------------------------------------------------- pencarian peta
  const SEARCH_KEYS = ["kit", "lisdes", "gardu", "lbs", "dsw", "co", "tiang"];
  $("#q").addEventListener("input", () => {
    const q = $("#q").value.trim().toUpperCase();
    const ul = $("#qres");
    if (q.length < 2) { ul.hidden = true; return; }
    const res = [];
    outer: for (const k of SEARCH_KEYS) {
      for (const r of scoped(k)) {
        if (r.y == null) continue;
        if (r.n.toUpperCase().includes(q) || (r.p[0] || "").toUpperCase().includes(q)) res.push([k, r]);
        if (res.length >= 25) break outer;
      }
    }
    ul.innerHTML = res.length ? res.map(([k, r], i) => `<li data-i="${i}">${esc(r.n)}<span>${esc(D.jenis[k].label)} · ${esc(sysName(r.s))}${r.f ? " · " + esc(short(r.f)) : ""}</span></li>`).join("") : `<li class="muted">Tidak ditemukan</li>`;
    ul.hidden = false;
    $$("#qres li[data-i]").forEach((li) => li.addEventListener("click", () => { const [k, r] = res[+li.dataset.i]; focusRecord(k, r); ul.hidden = true; }));
  });
  document.addEventListener("click", (e) => { if (!e.target.closest(".search")) $("#qres").hidden = true; });

  function focusRecord(key, r) {
    if (key === "trafo" || key === "phbtr") { const g = D.aset.gardu.find((x) => x.n === r.g); if (g) return focusRecord("gardu", g); }
    if (!ORDER_LAYERS.includes(key)) return;
    if (!st.layerOn[key]) { st.layerOn[key] = true; applyLayerVisibility(); renderLayerPanel(); }
    const m = markerOf.get(r);
    if (!m) return;
    $("#map").scrollIntoView({ behavior: "smooth", block: "center" });
    if (m.getLatLng) map.setView(m.getLatLng(), Math.max(map.getZoom(), key === "lisdes" ? 14 : 17));
    else map.fitBounds(m.getBounds(), { maxZoom: 17 });
    setTimeout(() => m.openPopup(), 350);
  }

  // ---------------------------------------------------------------- KPI
  const ICONS = {
    bolt: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z"/></svg>',
    factory: '<svg viewBox="0 0 24 24"><path d="M3 21V10l6 4V10l6 4V4h4v17H3z"/><path d="M7 17h2M12 17h2"/></svg>',
    wave: '<svg viewBox="0 0 24 24"><path d="M2 8c3 0 3 3 6 3s3-3 6-3 3 3 6 3M5 4v16M19 4v16"/></svg>',
    cable: '<svg viewBox="0 0 24 24"><path d="M4 6h5a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h13"/><circle cx="4" cy="6" r="1.5"/><circle cx="20" cy="18" r="1.5"/></svg>',
    home: '<svg viewBox="0 0 24 24"><path d="M3 11 12 4l9 7v9H3z"/><path d="M12 10l-2 4h4l-2 4"/></svg>',
    trafo: '<svg viewBox="0 0 24 24"><circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/></svg>',
    pole: '<svg viewBox="0 0 24 24"><path d="M12 3v18M6 6h12M8 10h8M9 21h6"/></svg>',
    switch: '<svg viewBox="0 0 24 24"><path d="M3 16h5l9-7M17 16h4"/><circle cx="8" cy="16" r="1.6"/><circle cx="17" cy="16" r="1.6"/></svg>',
    fuse: '<svg viewBox="0 0 24 24"><rect x="7" y="3" width="10" height="18" rx="3"/><path d="M12 3v18M7 8h10M7 16h10"/></svg>',
    plug: '<svg viewBox="0 0 24 24"><path d="M9 2v6M15 2v6M6 8h12v3a6 6 0 0 1-12 0z"/><path d="M12 17v5"/></svg>',
    bulb: '<svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V17h5v-1.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M12 22s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    ruler: '<svg viewBox="0 0 24 24"><path d="M3 17 17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  };

  function kpiDefs() {
    const C = PAL;
    if (isLis() && st.lis) {
      const r = curLis(), L_ = D.aset.lisdes, tot = sum(L_, "kva") || 1;
      const rank = [...L_].sort((a, b) => (b.kva || 0) - (a.kva || 0)).findIndex((x) => x.k === r.k) + 1;
      const age = yearsSince(r.p[3]), maxAge = Math.max(...L_.map((x) => yearsSince(x.p[3]))) || 1;
      return [
        ["Kapasitas trafo", r.kva || 0, 0, "kVA", `${nf(((r.kva || 0) / tot) * 100, 1)}% dari total lisdes`, "bulb", (r.kva || 0) / tot, LIS.warna],
        ["Tegangan layanan", +r.p[2] || 0, 2, "kV", "sisi sekunder trafo", "plug", 1, C[0]],
        ["Beroperasi sejak", +(r.p[3] || "0").slice(0, 4), 0, "", bulan(r.p[3]), "cal", 1, C[2]],
        ["Usia operasi", age, 1, "tahun", age >= 5 ? "perlu jadwal pemeliharaan rutin" : "aset relatif baru", "cal", age / maxAge, C[1]],
        ["Peringkat kapasitas", rank, 0, `dari ${L_.length}`, "di antara lokasi lisdes", "trafo", (L_.length - rank + 1) / L_.length, C[6]],
      ];
    }
    if (isLis()) {
      const L_ = D.aset.lisdes, big = [...L_].sort((a, b) => (b.kva || 0) - (a.kva || 0))[0] || {};
      const yrs = L_.map((r) => r.p[3]).filter(Boolean).sort();
      const tot = sum(L_, "kva");
      return [
        ["Lokasi lisdes", L_.length, 0, "desa", "sistem isolated berdiri sendiri", "pin", 1, LIS.warna],
        ["Kapasitas terpasang", tot, 0, "kVA", `${L_.map((r) => nf(r.kva)).join(" + ")} kVA`, "bulb", 1, C[3]],
        ["Rata-rata per desa", L_.length ? tot / L_.length : 0, 0, "kVA", "kapasitas trafo per lokasi", "trafo", 1, C[0]],
        ["Kapasitas terbesar", big.kva || 0, 0, "kVA", big.n || "", "trafo", tot ? (big.kva || 0) / tot : 0, C[1]],
        ["Terbaru beroperasi", +(yrs.at(-1) || "0").slice(0, 4), 0, "", yrs.length ? `sejak ${yrs[0].slice(0, 4)} (paling awal)` : "", "cal", 1, C[2]],
      ];
    }
    const g = scoped("gardu"), t = scoped("trafo"), jtm = scoped("jtm"), mv = scoped("mvcable"), lv = scoped("lvcable"), kit = scoped("kit");
    const share = (v, key, f) => { const tot = f ? sum(all(key), f) : all(key).length; return tot ? v / tot : 0; };
    const nFeed = st.feeder ? 1 : feedersInSys().length;
    const lbs = scoped("lbs").length + scoped("dsw").length;
    const k = [
      ["Penyulang", nFeed, 0, "", st.feeder ? short(st.feeder) : "penyulang 20 kV", "bolt", nFeed / Math.max(1, D.penyulang.length), C[0]],
      ["Pembangkit", kit.length, 0, "unit", kit.map((r) => r.n.replace(/^(PLTD|PLTMG)\s+/, "")).slice(0, 4).join(" · "), "factory", share(kit.length, "kit"), C[6]],
      ["Panjang JTM", sum(jtm, "la"), 2, "kms", `${nf(jtm.length)} segmen`, "wave", share(sum(jtm, "la"), "jtm", "la"), C[2]],
      ["Tiang TM", scoped("tiang").length, 0, "batang", "", "pole", share(scoped("tiang").length, "tiang"), C[5]],
      ["Gardu distribusi", g.length, 0, "unit", "", "home", share(g.length, "gardu"), C[1]],
      ["Trafo distribusi", t.length, 0, "unit", `${nf(sum(t, "kva"))} kVA terpasang`, "trafo", share(t.length, "trafo"), C[3]],
      ["LBS / Recloser", lbs, 0, "unit", `${nf(scoped("dsw").length)} LBS 3-way`, "switch", lbs / Math.max(1, D.aset.lbs.length + D.aset.dsw.length), C[5]],
      ["CO / DS", scoped("co").length, 0, "unit", "switching manual", "fuse", share(scoped("co").length, "co"), C[4]],
      ["Kabel TM", sum(mv, "la"), 2, "kms", `${nf(mv.length)} ruas SKTM`, "cable", share(sum(mv, "la"), "mvcable", "la"), C[0]],
      ["Kabel TR", sum(lv, "la"), 2, "km", `${nf(lv.length)} ruas · ${nf(scoped("phbtr").length)} PHB-TR`, "plug", share(sum(lv, "la"), "lvcable", "la"), C[6]],
    ];
    if (st.sys === "all") k.push(["Lisdes", D.aset.lisdes.length, 0, "lokasi", `${nf(sum(D.aset.lisdes, "kva"))} kVA · sistem isolated`, "bulb", 1, LIS.warna]);
    return k;
  }
  function renderKpis() {
    $("#kpis").innerHTML = kpiDefs().map(([l, v, d, u, s, ic, p, c], i) => `
      <div class="kpi" style="--c:${c};animation-delay:${i * 40}ms">
        <div class="top"><div class="lab">${l}</div><div class="ico">${ICONS[ic]}</div></div>
        <div class="val"><span data-v="${v}" data-d="${d}" ${ic === "cal" && !d ? 'data-raw="1"' : ""}>0</span><small>${u}</small></div>
        <div class="sub">${esc(s) || "&nbsp;"}</div>
        <div class="bar" title="${nf(p * 100, 0)}% dari total UP3"><i data-w="${Math.min(100, p * 100).toFixed(1)}"></i></div>
      </div>`).join("");
    countUp($("#kpis"));
  }
  // Animasi hitung naik
  function countUp(root) {
    const els = [...root.querySelectorAll("[data-v]")];
    const fmt = (el, e) => { const v = +el.dataset.v; el.textContent = el.dataset.raw ? String(Math.round(v * e)) : nf(v * e, +el.dataset.d); };
    if (reduceMotion) { els.forEach((el) => fmt(el, 1)); root.querySelectorAll(".bar i,[data-w]").forEach((b) => (b.style.width = b.dataset.w + "%")); return; }
    const t0 = performance.now(), dur = 900;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      els.forEach((el) => fmt(el, e));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    requestAnimationFrame(() => requestAnimationFrame(() => root.querySelectorAll("[data-w]").forEach((b) => (b.style.width = b.dataset.w + "%"))));
  }

  // ---------------------------------------------------------------- kartu sistem (Keseluruhan)
  const metrics = (id) => {
    const tr = ofSys("trafo", id);
    return { jtm: sum(ofSys("jtm", id), "la"), tiang: ofSys("tiang", id).length, gardu: ofSys("gardu", id).length, kva: sum(tr, "kva"),
      sw: ofSys("lbs", id).length + ofSys("dsw", id).length + ofSys("co", id).length, feeder: D.penyulang.filter((p) => p.s === id).length };
  };
  function renderSysCards() {
    const totJ = sum(D.garis.jtm, "la") || 1;
    const cards = SYS.map((s, i) => {
      const m = metrics(s.id);
      return `<div class="sys" data-s="${s.id}" role="link" tabindex="0" style="--c:${s.warna};animation-delay:${i * 70}ms">
        <span class="go">→</span>
        <div class="hd"><div class="ic">${SYS_ICON[s.id] || "⚡"}</div><div><h4>${esc(s.nama)}</h4><div class="wil">${esc(s.wilayah || s.kab.join(", "))}</div></div></div>
        <div class="kits">${s.kit.map((k) => `<span>⚡ ${esc(k)}</span>`).join("")}</div>
        <div class="mini">
          <div><b data-v="${m.jtm}" data-d="1">0</b><span>kms JTM</span></div>
          <div><b data-v="${m.gardu}" data-d="0">0</b><span>gardu</span></div>
          <div><b data-v="${m.kva}" data-d="0">0</b><span>kVA</span></div>
          <div><b data-v="${m.feeder}" data-d="0">0</b><span>penyulang</span></div>
        </div>
        <div class="share"><div class="track"><i data-w="${((m.jtm / totJ) * 100).toFixed(1)}"></i></div><span>${nf((m.jtm / totJ) * 100, 1)}% JTM UP3</span></div>
      </div>`;
    });
    const L_ = D.aset.lisdes;
    cards.push(`<div class="sys lis" data-s="${LIS.id}" role="link" tabindex="0" style="--c:${LIS.warna};animation-delay:${SYS.length * 70}ms">
      <span class="go">→</span>
      <div class="hd"><div class="ic">${SYS_ICON.lisdes}</div><div><h4>${esc(LIS.nama)}</h4><div class="wil">sistem isolated · berdiri sendiri</div></div></div>
      <div class="kits">${L_.map((r) => `<a class="kl" href="#/${LIS.id}/${r.k}">💡 ${esc(lisName(r))}</a>`).join("")}</div>
      <div class="mini">
        <div><b data-v="${L_.length}" data-d="0">0</b><span>lokasi</span></div>
        <div><b data-v="${sum(L_, "kva")}" data-d="0">0</b><span>kVA</span></div>
        <div><b data-v="${L_.length ? sum(L_, "kva") / L_.length : 0}" data-d="0">0</b><span>kVA rata²</span></div>
        <div><b data-v="${new Set(L_.map((r) => r.p[5]).filter(Boolean)).size}" data-d="0">0</b><span>kabupaten</span></div>
      </div></div>`);
    $("#sysCard").innerHTML = cards.join("");
    $$("#sysCard .sys").forEach((el) => {
      const go = () => (location.hash = "#/" + el.dataset.s);
      el.addEventListener("click", (e) => { if (!e.target.closest("a.kl")) go(); });
      el.addEventListener("keydown", (e) => e.key === "Enter" && go());
    });
    countUp($("#sysCard"));
  }

  // ---------------------------------------------------------------- kartu lisdes
  function renderLisGrid() {
    const L_ = D.aset.lisdes, maxK = Math.max(1, ...L_.map((r) => r.kva || 0));
    $("#lisGrid").innerHTML = L_.map((r, i) => `
      <div class="lcard" data-k="${r.k}" style="animation-delay:${i * 70}ms" role="link" tabindex="0"><span class="go">→</span>
        <div class="lhd"><div class="bulb"><span></span>💡</div><div><h4>${esc(lisName(r))}</h4><div class="muted small">${esc(r.p[0] || "")} · ${esc(r.p[5] || "")}</div></div>
          <div class="kva"><b>${nf(r.kva)}</b><span>kVA</span></div></div>
        <div class="lrow"><span>Beroperasi</span><b>${bulan(r.p[3])}</b></div>
        <div class="lrow"><span>Tegangan</span><b>${esc(r.p[2] || "-")} kV</b></div>
        <div class="lrow"><span>Unit layanan</span><b>${esc(r.p[6] || "-")}</b></div>
        <div class="dist"><div class="dl"><span>Kapasitas relatif</span><b>${nf(((r.kva || 0) / maxK) * 100, 0)}%</b></div>
          <div class="track"><i style="--c:${LIS.warna}" data-w="${(((r.kva || 0) / maxK) * 100).toFixed(1)}"></i></div>
          <div class="muted small">Sistem isolated · tidak terhubung jaringan JTM</div></div>
      </div>`).join("");
    $$("#lisGrid .lcard").forEach((el) => {
      const go = () => (location.hash = `#/${LIS.id}/${el.dataset.k}`);
      el.addEventListener("click", go);
      el.addEventListener("keydown", (e) => e.key === "Enter" && go());
    });
    countUp($("#lisGrid"));
  }

  // ---------------------------------------------------------------- sub-halaman satu lisdes
  function renderLisDetail() {
    const L_ = D.aset.lisdes, r = curLis(), idx = L_.indexOf(r);
    const maxK = Math.max(1, ...L_.map((x) => x.kva || 0));
    const fields = D.jenis.lisdes.fields;
    const prof = [["ID aset", r.id], ...fields.map((f, i) => [f, r.p[i]]).filter(([, v]) => v), ["Koordinat", r.y != null ? `${r.y}, ${r.x}` : "-"]];
    // linimasa: urut menurut tanggal mulai operasi
    const dated = L_.filter((x) => x.p[3]).sort((a, b) => a.p[3].localeCompare(b.p[3]) || a.n.localeCompare(b.n));
    const prev = L_[(idx - 1 + L_.length) % L_.length], next = L_[(idx + 1) % L_.length];
    $("#lisDetail").innerHTML = `
      <div class="card ld-prof" style="--d:0ms">
        <div class="sectitle"><span class="sicon">📋</span><div><h3>Profil lisdes</h3><p>atribut dari ${esc(D.meta.sumber)}</p></div></div>
        <div class="ld-badge"><span class="dotlive"></span>Sistem isolated · berdiri sendiri</div>
        <table class="kv">${prof.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>
        <div class="ld-actions">
          <button class="btn ghost" id="ldMap" type="button"><svg viewBox="0 0 24 24"><path d="M12 22s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>Lihat di peta</button>
          ${r.y != null ? `<a class="btn ghost" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${r.y},${r.x}"><svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/></svg>Google Maps</a>` : ""}
        </div>
      </div>
      <div class="card ld-cmp" style="--d:80ms">
        <div class="sectitle"><span class="sicon">⚖️</span><div><h3>Dibanding lisdes lain</h3><p>kapasitas trafo terpasang (kVA)</p></div></div>
        <div class="cmpbars">${[...L_].sort((a, b) => (b.kva || 0) - (a.kva || 0)).map((x, i) => `
          <a class="cb ${x.k === r.k ? "on" : ""}" href="#/${LIS.id}/${x.k}" style="--i:${i}">
            <span class="nm">${esc(lisName(x))}</span>
            <span class="tr"><i data-w="${(((x.kva || 0) / maxK) * 100).toFixed(1)}"></i></span>
            <b>${nf(x.kva)}</b></a>`).join("")}</div>
      </div>
      <div class="card ld-time" style="--d:160ms">
        <div class="sectitle"><span class="sicon">🗓️</span><div><h3>Linimasa operasi</h3><p>urutan mulai beroperasi seluruh lisdes</p></div></div>
        <ol class="tl">${dated.map((x, i) => `
          <li style="--i:${i}"><a class="tl-row ${x.k === r.k ? "on" : ""}" href="#/${LIS.id}/${x.k}">
            <span class="tl-dot"></span>
            <span class="tl-yr">${bulan(x.p[3])}</span>
            <span class="tl-nm">${esc(lisName(x))}</span>
            <span class="tl-kv">${nf(x.kva)} kVA</span></a></li>`).join("")}
        </ol>
        <p class="muted small tl-note">${esc(lisName(r))} adalah lisdes ke-${dated.indexOf(r) + 1} dari ${dated.length} yang beroperasi.</p>
      </div>
      <nav class="ld-nav">
        <a href="#/${LIS.id}/${prev.k}" class="pn"><span>‹ Sebelumnya</span><b>${esc(lisName(prev))}</b></a>
        <a href="#/${LIS.id}" class="pn mid"><span>Semua lisdes</span><b>Ringkasan</b></a>
        <a href="#/${LIS.id}/${next.k}" class="pn nx"><span>Berikutnya ›</span><b>${esc(lisName(next))}</b></a>
      </nav>`;
    $("#ldMap").addEventListener("click", () => focusRecord("lisdes", r));
    countUp($("#lisDetail"));
  }

  // ---------------------------------------------------------------- grafik
  const charts = {};
  Chart.defaults.font.family = '"Plus Jakarta Sans", system-ui, sans-serif';
  function barChart(id, labels, data, { horizontal = true, unit = "", decimals = 0, colors = null } = {}) {
    charts[id]?.destroy();
    Chart.defaults.color = cssVar("--text2");
    const series = cssVar("--series"), series2 = cssVar("--series2");
    const valAxis = { grid: { color: cssVar("--grid") }, border: { display: false }, ticks: { callback: (v) => nf(v, 0) }, beginAtZero: true };
    const catAxis = { grid: { display: false }, border: { color: cssVar("--axis") }, ticks: { autoSkip: false, font: { weight: 600 } } };
    const grad = (ctx) => {
      if (colors) return colors[ctx.dataIndex];
      const a = ctx.chart.chartArea;
      if (!a) return series;
      const g = horizontal ? ctx.chart.ctx.createLinearGradient(a.left, 0, a.right, 0) : ctx.chart.ctx.createLinearGradient(0, a.bottom, 0, a.top);
      g.addColorStop(0, series2); g.addColorStop(1, series);
      return g;
    };
    charts[id] = new Chart(document.getElementById(id), {
      type: "bar",
      data: { labels, datasets: [{ data, backgroundColor: grad, hoverBackgroundColor: colors || series, borderRadius: 6, borderSkipped: "start", maxBarThickness: 22, categoryPercentage: 0.85 }] },
      options: {
        indexAxis: horizontal ? "y" : "x", maintainAspectRatio: false,
        animation: reduceMotion ? false : { duration: 800, easing: "easeOutQuart" },
        plugins: { legend: { display: false }, tooltip: { backgroundColor: "#0b2545", padding: 10, cornerRadius: 10, titleFont: { weight: 700 }, displayColors: false, callbacks: { label: (c) => `${nf(c.raw, decimals)} ${unit}` } } },
        scales: horizontal ? { x: valAxis, y: catAxis } : { y: valAxis, x: catAxis },
      },
    });
  }
  function renderCharts() {
    const fs = feedersInSys().filter((p) => !st.feeder || p.nama === st.feeder);
    const jtm = groupBy(scoped("jtm"), "f"), tr = groupBy(scoped("trafo"), "f");
    const colorBy = (p) => (st.sys === "all" ? sysColor(p.s) : null);
    const hbar = (id, box, rows, unit, d) => {
      $(box).style.height = Math.max(240, rows.length * 24 + 40) + "px";
      barChart(id, rows.map((r) => r[0]), rows.map((r) => r[1]), { unit, decimals: d, colors: st.sys === "all" ? rows.map((r) => r[2]) : null });
    };
    hbar("cJtm", "#boxJtm", fs.map((p) => [short(p.nama), +sum(jtm[p.nama] || [], "la").toFixed(2), colorBy(p)]).sort((a, b) => b[1] - a[1]), "kms", 2);
    hbar("cKvaF", "#boxKvaF", fs.map((p) => [short(p.nama), sum(tr[p.nama] || [], "kva"), colorBy(p)]).filter((r) => r[1] > 0).sort((a, b) => b[1] - a[1]), "kVA", 0);
    $("#jtmNote").textContent = st.sys === "all" ? "kms, warna = sistem" : "kms, dari atribut PANJANG_HANTARAN";

    renderSwChart(fs);

    const kv = {};
    scoped("trafo").forEach((r) => { const k = r.kva != null ? nf(r.kva) : "?"; kv[k] = (kv[k] || 0) + 1; });
    const ks = Object.keys(kv).sort((a, b) => (parseFloat(a.replace(/\./g, "")) || 0) - (parseFloat(b.replace(/\./g, "")) || 0));
    barChart("cKva", ks.map((k) => k + " kVA"), ks.map((k) => kv[k]), { horizontal: false, unit: "trafo" });
  }

  // Peralatan switching & proteksi per penyulang (batang bertumpuk)
  function renderSwChart(fs) {
    const kinds = [["lbs", "LBS / Recloser", cssVar("--series")], ["dsw", "LBS 3-way", PAL[6]], ["co", "CO / DS", PAL[4]]];
    const by = Object.fromEntries(kinds.map(([k]) => [k, groupBy(scoped(k), "f")]));
    const rows = fs.map((p) => [short(p.nama), ...kinds.map(([k]) => (by[k][p.nama] || []).length)])
      .filter((r) => r[1] + r[2] + r[3] > 0).sort((a, b) => b[1] + b[2] + b[3] - (a[1] + a[2] + a[3]));
    $("#boxSw").style.height = Math.max(240, rows.length * 24 + 70) + "px";
    $("#swNote").textContent = `unit per penyulang · total ${nf(sum(rows, (r) => r[1] + r[2] + r[3]))} unit`;
    charts.cSw?.destroy();
    Chart.defaults.color = cssVar("--text2");
    charts.cSw = new Chart(document.getElementById("cSw"), {
      type: "bar",
      data: { labels: rows.map((r) => r[0]), datasets: kinds.map(([, lab, c], i) => ({ label: lab, data: rows.map((r) => r[i + 1]), backgroundColor: c, borderRadius: 4, borderSkipped: false, maxBarThickness: 22, categoryPercentage: 0.85 })) },
      options: {
        indexAxis: "y", maintainAspectRatio: false,
        animation: reduceMotion ? false : { duration: 800, easing: "easeOutQuart" },
        plugins: { legend: { position: "top", align: "end", labels: { boxWidth: 10, boxHeight: 10, useBorderRadius: true, borderRadius: 3, font: { weight: 600 } } },
          tooltip: { backgroundColor: "#0b2545", padding: 10, cornerRadius: 10, titleFont: { weight: 700 }, callbacks: { label: (c) => ` ${c.dataset.label}: ${nf(c.raw)} unit` } } },
        scales: { x: { stacked: true, grid: { color: cssVar("--grid") }, border: { display: false }, ticks: { precision: 0 }, beginAtZero: true },
          y: { stacked: true, grid: { display: false }, border: { color: cssVar("--axis") }, ticks: { autoSkip: false, font: { weight: 600 } } } },
      },
    });
  }

  // ---------------------------------------------------------------- tabel ringkasan penyulang
  function feederRows() {
    const fs = feedersInSys().filter((p) => !st.feeder || p.nama === st.feeder);
    const by = (key) => groupBy(all(key).filter(inSys), "f");
    const j = by("jtm"), mv = by("mvcable"), g = by("gardu"), t = by("trafo"), ti = by("tiang"), l = by("lbs"), ds = by("dsw"), c = by("co");
    return fs.map((p) => {
      const f = p.nama;
      return [short(f), sysName(p.s), p.sumber.join(", ") || "-", +sum(j[f] || [], "la").toFixed(3), +sum(j[f] || [], "lg").toFixed(3),
        +sum(mv[f] || [], "la").toFixed(3), (g[f] || []).length, (t[f] || []).length, sum(t[f] || [], "kva"),
        (ti[f] || []).length, (l[f] || []).length + (ds[f] || []).length, (c[f] || []).length, f, p.s];
    });
  }
  const FEEDER_COLS = ["Penyulang", "Sistem", "Sumber (pembangkit)", "JTM atribut (kms)", "JTM rangkaian tiang (km)", "Kabel TM (kms)", "Gardu", "Trafo", "kVA", "Tiang", "LBS", "CO/DS"];
  function renderFeederTable() {
    const rows = feederRows();
    const dec = [null, null, null, 2, 2, 2, 0, 0, 0, 0, 0, 0];
    const tot = FEEDER_COLS.map((_, i) => (dec[i] == null ? "" : sum(rows, (r) => r[i] || 0)));
    tot[0] = "Total";
    const sw = (r) => { const s = st.sys === "all" ? { color: sysColor(r[13]) } : fstyle(r[12]); return `<svg width="18" height="8"><line x1="1" y1="4" x2="17" y2="4" stroke="${s.color}" stroke-width="3" ${s.dash ? 'stroke-dasharray="4 3"' : ""}/></svg> `; };
    $("#tFeeder").innerHTML = `<thead><tr>${FEEDER_COLS.map((c, i) => `<th class="${dec[i] != null ? "num" : ""}">${c}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((r) => `<tr class="click" data-f="${esc(r[12])}">${r.slice(0, 12).map((v, i) => `<td class="${dec[i] != null ? "num" : ""}">${dec[i] != null ? nf(v, dec[i]) : i === 1 ? `<span class="pill" style="--c:${sysColor(r[13])}">${esc(v)}</span>` : `${i === 0 ? sw(r) : ""}${esc(v)}`}</td>`).join("")}</tr>`).join("")}</tbody>
      <tfoot><tr>${tot.map((v, i) => `<td class="${dec[i] != null ? "num" : ""}">${typeof v === "number" ? nf(v, dec[i]) : esc(v)}</td>`).join("")}</tr></tfoot>`;
    $$("#tFeeder tbody tr").forEach((tr) => tr.addEventListener("click", () => {
      const p = D.penyulang.find((x) => x.nama === tr.dataset.f);
      if (st.sys === "all" && p) { pendingFeeder = p.nama; location.hash = "#/" + p.s; } else setFeeder(tr.dataset.f);
    }));
  }

  // ---------------------------------------------------------------- tabel data aset
  const ASET_TABS = ["gardu", "trafo", "phbtr", "jtm", "mvcable", "lbs", "dsw", "co", "tiang", "kit", "stltm", "lvcable", "jointing", "lisdes"];
  const tabsForPage = () => (isLis() ? ["lisdes"] : ASET_TABS.filter((k) => k !== "lisdes" || st.sys === "all"));
  function asetColumns(key) {
    const j = D.jenis[key];
    const cols = [["Nama", (r) => r.n]];
    if (key !== "kit" && key !== "lisdes") cols.push(["Penyulang", (r) => short(r.f)]);
    if (st.sys === "all") cols.push(["Sistem", (r) => sysName(r.s)]);
    if (j.geom === "line") { cols.push(["Panjang atribut (km)", (r) => r.la, 3]); if (key === "jtm") cols.push(["Panjang rangkaian tiang (km)", (r) => r.lg, 3]); }
    else cols.push(["ID aset", (r) => r.id]);
    j.fields.forEach((f, i) => cols.push([f, (r) => r.p[i]]));
    if (j.geom !== "line") cols.push(["Lat", (r) => r.y], ["Lon", (r) => r.x]);
    return cols;
  }
  function asetRows() {
    const q = st.tq.trim().toUpperCase();
    let rows = scoped(st.tab);
    if (q) rows = rows.filter((r) => [r.n, r.id, r.f, r.g, ...r.p].join(" ").toUpperCase().includes(q));
    if (st.sort) {
      const [ci, dir] = st.sort, get = asetColumns(st.tab)[ci][1];
      rows = [...rows].sort((a, b) => { const x = get(a), y = get(b); return (typeof x === "number" && typeof y === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? ""), "id", { numeric: true })) * dir; });
    }
    return rows;
  }
  function renderAsetTabs() {
    const tabs = tabsForPage();
    if (!tabs.includes(st.tab)) st.tab = tabs[0];
    $("#atabs").innerHTML = tabs.map((k) => {
      const n = scoped(k).length;
      return `<button data-k="${k}" class="${st.tab === k ? "on" : ""} ${n ? "" : "nil"}">${esc(D.jenis[k].label)} <span>${nf(n)}</span>${NO_GEOM.includes(k) ? `<em title="tanpa koordinat">tabel</em>` : ""}</button>`;
    }).join("");
    $$("#atabs button").forEach((b) => b.addEventListener("click", () => { st.tab = b.dataset.k; st.page = 0; st.sort = null; renderAsetTabs(); renderAsetTable(); }));
  }
  const PAGE = 50;
  function renderAsetTable() {
    const cols = asetColumns(st.tab), rows = asetRows();
    const pages = Math.max(1, Math.ceil(rows.length / PAGE));
    st.page = Math.min(st.page, pages - 1);
    const slice = rows.slice(st.page * PAGE, st.page * PAGE + PAGE);
    const isNum = (c) => c[2] != null || c[0] === "Lat" || c[0] === "Lon";
    $("#tAset").innerHTML = `<thead><tr>${cols.map((c, i) => `<th data-i="${i}" class="${isNum(c) ? "num" : ""}">${esc(c[0])}${st.sort && st.sort[0] === i ? (st.sort[1] > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead>
      <tbody>${slice.map((r, i) => `<tr class="click" data-i="${i}">${cols.map((c) => { const v = c[1](r); return `<td class="${isNum(c) ? "num" : ""}">${c[2] != null ? (v == null ? "–" : nf(v, c[2])) : esc(v ?? "")}</td>`; }).join("")}</tr>`).join("") || `<tr><td colspan="${cols.length}" class="muted">Tidak ada data.</td></tr>`}</tbody>`;
    $$("#tAset th").forEach((th) => th.addEventListener("click", () => { const i = +th.dataset.i; st.sort = st.sort && st.sort[0] === i ? [i, -st.sort[1]] : [i, 1]; renderAsetTable(); }));
    $$("#tAset tbody tr[data-i]").forEach((tr) => tr.addEventListener("click", () => focusRecord(st.tab, slice[+tr.dataset.i])));
    $("#pager").innerHTML = `<span>${nf(rows.length)} baris · hal ${st.page + 1}/${pages}</span><button id="pp" ${st.page ? "" : "disabled"}>‹ Sebelumnya</button><button id="pn" ${st.page < pages - 1 ? "" : "disabled"}>Berikutnya ›</button>`;
    $("#pp").onclick = () => { st.page--; renderAsetTable(); };
    $("#pn").onclick = () => { st.page++; renderAsetTable(); };
  }
  $("#tq").addEventListener("input", () => { st.tq = $("#tq").value; st.page = 0; renderAsetTable(); });

  // ---------------------------------------------------------------- kualitas data
  const qaScoped = () => D.qa.filter((q) => (st.sys === "all" || q[4] === st.sys) && (!st.feeder || q[5] === st.feeder));
  function renderQa() {
    const rowsAll = qaScoped();
    $("#qaCard").hidden = isLis() && !rowsAll.length;
    const cats = groupBy(rowsAll.map((q) => ({ k: q[0] })), "k");
    if (st.qa && !cats[st.qa]) st.qa = "";
    $("#qachips").innerHTML = `<button data-k="" class="${st.qa ? "" : "on"}">Semua <b>${nf(rowsAll.length)}</b></button>` +
      Object.entries(cats).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => `<button data-k="${esc(k)}" class="${st.qa === k ? "on" : ""}">${esc(k)} <b>${nf(v.length)}</b></button>`).join("");
    $$("#qachips button").forEach((b) => b.addEventListener("click", () => { st.qa = b.dataset.k; renderQa(); }));
    const rows = rowsAll.filter((q) => !st.qa || q[0] === st.qa);
    $("#tQa").innerHTML = `<thead><tr>${D.qa_kolom.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.slice(0, 1000).map((q) => `<tr>${q.map((v, i) => `<td>${i === 4 ? `<span class="pill" style="--c:${sysColor(v)}">${esc(sysName(v))}</span>` : esc(i === 5 ? short(v) : v)}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="6" class="muted">Tidak ada temuan. 🎉</td></tr>`}</tbody>`;
  }

  // ---------------------------------------------------------------- ekspor CSV (pemisah ; untuk Excel Indonesia)
  function downloadCsv(name, header, rows) {
    const cell = (v) => { const s = v == null ? "" : typeof v === "number" ? String(v).replace(".", ",") : String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const csv = "﻿" + [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n");
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })), download: name });
    a.click(); URL.revokeObjectURL(a.href);
  }
  $$("[data-export]").forEach((b) => b.addEventListener("click", () => {
    const tag = `${st.sys}${st.feeder ? "_" + short(st.feeder).replace(/\W+/g, "_") : ""}`;
    if (b.dataset.export === "feeder") downloadCsv(`ringkasan_penyulang_${tag}.csv`, FEEDER_COLS, feederRows().map((r) => r.slice(0, 12)));
    if (b.dataset.export === "aset") { const cols = asetColumns(st.tab); downloadCsv(`aset_${st.tab}_${tag}.csv`, cols.map((c) => c[0]), asetRows().map((r) => cols.map((c) => c[1](r)))); }
    if (b.dataset.export === "qa") downloadCsv(`kualitas_data_${tag}.csv`, D.qa_kolom, qaScoped().filter((q) => !st.qa || q[0] === st.qa));
  }));

  // ---------------------------------------------------------------- animasi muncul saat di-scroll
  const io = "IntersectionObserver" in window && !reduceMotion
    ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -40px 0px", threshold: 0.05 })
    : null;
  $$(".reveal").forEach((el) => (io ? io.observe(el) : el.classList.add("in")));

  // ---------------------------------------------------------------- routing & render
  function setFeeder(f) { st.feeder = f; $("#fFeeder").value = f; st.page = 0; renderAll(); }
  $("#fFeeder").addEventListener("change", () => setFeeder($("#fFeeder").value));

  function renderEmpty(page) {
    $("#empty").innerHTML = `
      <svg class="art" viewBox="0 0 160 110" aria-hidden="true">
        <ellipse cx="80" cy="100" rx="62" ry="6" fill="var(--surface2)"/>
        <g stroke="var(--text3)" stroke-width="3" stroke-linecap="round" fill="none">
          <path d="M40 98V24M28 32h24M32 42h16"/><path d="M120 98V24M108 32h24M112 42h16"/>
          <path d="M28 32Q80 58 108 32" stroke-dasharray="5 6"/>
        </g>
        <circle cx="80" cy="44" r="13" fill="#facc15"/><path d="M82 35l-7 10h5l-2 8 7-10h-5z" fill="#0b2545"/>
      </svg>
      <h3>Data ${esc(page.nama)} belum tersedia</h3>
      <p>Belum ada aset di <b>${esc(D.meta.sumber)}</b> yang terpetakan ke sistem ini. Periksa daftar <code>penyulang</code> dan <code>pembangkit</code> sistem <b>${esc(page.id)}</b> di <code>tools/config_sistem.json</code>, lalu jalankan <code>python tools/build_data.py</code>.</p>`;
  }

  function renderHero(page) {
    $("#pageTitle").textContent = page.nama;
    const hero = $("#hero");
    hero.style.setProperty("--sys", page.id === "all" ? "#22d3ee" : sysColor(page.id));
    const fs = feedersInSys();
    let eyebrow, sub, chips = [];
    if (page.id === "all") {
      eyebrow = "⚡ Ringkasan seluruh sistem";
      sub = `${SYS.length} sistem isolated · ${D.penyulang.length} penyulang 20 kV · ${D.aset.lisdes.length} lokasi lisdes · ${nf(countSys("all"))} aset tercatat`;
      chips = SYS.map((s) => `<a class="chip" href="#/${s.id}" style="--c:${s.warna}"><i></i>${esc(s.singkat)}</a>`).concat(`<a class="chip" href="#/${LIS.id}" style="--c:${LIS.warna}"><i></i>${esc(LIS.singkat)}</a>`);
    } else if (page.id === LIS.id && st.lis) {
      const r = curLis();
      $("#pageTitle").textContent = r.n;
      eyebrow = "💡 Listrik desa › " + lisName(r);
      sub = `${r.p[0] || ""}${r.p[5] ? " · " + r.p[5] : ""} — sistem isolated skala desa yang dilayani satu trafo berdiri sendiri.`;
      chips = [`⚡ ${nf(r.kva)} kVA`, `🔌 ${r.p[2] || "-"} kV`, `🗓️ sejak ${bulan(r.p[3])}`, r.p[6] ? `🏢 ${r.p[6]}` : ""].filter(Boolean)
        .map((c, i) => `<span class="chip ${i ? "ghost" : ""}" style="--c:${LIS.warna}">${i ? "" : "<i></i>"}${esc(c)}</span>`);
    } else if (page.id === LIS.id) {
      eyebrow = "💡 Listrik desa";
      sub = "Sistem isolated skala desa: setiap lokasi dilayani trafo yang berdiri sendiri, tidak terhubung ke jaringan JTM sistem mana pun.";
      chips = D.aset.lisdes.map((r) => `<a class="chip" href="#/${LIS.id}/${r.k}" style="--c:${LIS.warna}"><i></i>${esc(lisName(r))} · ${nf(r.kva)} kVA</a>`);
    } else {
      eyebrow = st.feeder ? `⚡ Fokus penyulang ${short(st.feeder)}` : "⚡ Sistem isolated";
      sub = `${page.wilayah || ""}${fs.length ? ` · ${fs.length} penyulang: ${fs.map((p) => short(p.nama)).join(" · ")}` : ""}`;
      chips = (page.kit || []).map((k) => `<span class="chip" style="--c:${sysColor(page.id)}"><i></i>⚡ ${esc(k)}</span>`).concat((page.kab || []).map((k) => `<span class="chip ghost">📍 ${esc(k)}</span>`));
    }
    $("#pageEyebrow").textContent = eyebrow;
    $("#pageSub").textContent = sub;
    $("#heroChips").innerHTML = chips.join("");
    $("#pickWrap").hidden = page.id === LIS.id;
  }

  function renderAll(fit = true) {
    const page = PAGES.find((p) => p.id === st.sys) || PAGES[0];
    renderHero(page);
    const navId = st.lis ? `${st.sys}/${st.lis}` : st.sys;
    $$("#nav a").forEach((a) => { a.classList.toggle("on", a.dataset.id === navId); a.classList.toggle("within", !!st.lis && a.dataset.id === st.sys); });
    $("#subnav")?.classList.toggle("open", isLis());
    // bagian yang tampil per halaman
    $$("[data-page]").forEach((el) => {
      const t = el.dataset.page;
      el.hidden = t === "all" ? st.sys !== "all" : t === "lisdes" ? !isLis() || !!st.lis : t === "lisone" ? !st.lis : t === "grid" ? isLis() : false;
    });
    const empty = countSys(st.sys) === 0;
    $("#empty").hidden = !empty; $("#content").hidden = empty;
    $("#fFeeder").disabled = empty;
    if (empty) { renderEmpty(page); return; }
    $("#mapSub").textContent = st.sys === "all" ? "warna garis = sistem · klik aset untuk detail" : isLis() ? (st.lis ? "lokasi trafo lisdes · klik penanda untuk detail" : "lokasi lisdes · garis tipis = JTM sistem sebagai konteks") : "garis JTM berwarna per penyulang · klik aset untuk detail";
    renderKpis();
    if (st.sys === "all") renderSysCards();
    if (isLis()) st.lis ? renderLisDetail() : renderLisGrid();
    else { renderCharts(); renderFeederTable(); }
    renderLayerPanel(); renderAsetTabs(); renderAsetTable(); renderQa();
    buildMap(fit);
  }

  // transisi halaman: garis progres tipis di atas + konten masuk perlahan
  function pageTransition() {
    if (reduceMotion) return;
    for (const el of [$("#routebar"), $(".hero-in"), $("#content")]) { el.classList.remove("pg"); void el.offsetWidth; el.classList.add("pg"); }
  }

  function route() {
    const m = location.hash.match(/^#\/([\w-]+)(?:\/([\w-]+))?/) || [];
    let id = m[1] || "all";
    id = ROUTE_ALIAS[id] || id;
    st.sys = PAGES.some((p) => p.id === id) ? id : "all";
    st.lis = isLis() && D.aset.lisdes.some((r) => r.k === m[2]) ? m[2] : "";
    pageTransition();
    st.hidden.clear(); st.page = 0; st.sort = null; st.qa = ""; st.tq = ""; $("#tq").value = "";
    if (isLis()) st.tab = "lisdes"; else if (st.tab === "lisdes" && st.sys !== "all") st.tab = "gardu";
    $("#fFeeder").innerHTML = `<option value="">Semua penyulang</option>` + feedersInSys().map((p) => `<option value="${esc(p.nama)}">${esc(short(p.nama))}${st.sys === "all" ? " — " + esc(sysName(p.s)) : ""}</option>`).join("");
    st.feeder = feedersInSys().some((p) => p.nama === pendingFeeder) ? pendingFeeder : "";
    pendingFeeder = "";
    $("#fFeeder").value = st.feeder;
    renderAll();
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }
  window.addEventListener("hashchange", route);
  route();
})();
