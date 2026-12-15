/* Dashboard Data Induk Jaringan — PLN UP3 Nabire
   Data: window.DIJ (dashboard/data/data.js, dihasilkan oleh tools/build_data.py) */
(() => {
  "use strict";
  const D = window.DIJ;
  if (!D) { document.body.innerHTML = "<p style='padding:24px'>data/data.js tidak ditemukan. Jalankan <code>python tools/build_data.py</code>.</p>"; return; }

  // ---------------------------------------------------------------- util
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = (v, d = 0) => (v ?? 0).toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
  const short = (f) => (f || "").replace(/^FEEDER\s+/i, "").replace(/\s+NABIRE$/i, "");
  const sum = (a, k) => a.reduce((t, r) => t + (typeof k === "function" ? k(r) : r[k] || 0), 0);
  const groupBy = (a, k) => a.reduce((m, r) => ((m[r[k] || ""] ||= []).push(r), m), {});

  // Palet kategorikal tervalidasi (urutan tetap), varian terang & gelap. Penyulang ke-9 dst. = warna sama + garis putus-putus.
  const PAL_LIGHT = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
  const PAL_DARK = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];
  const isDark = () => document.documentElement.dataset.theme === "dark";
  let PAL = isDark() ? PAL_DARK : PAL_LIGHT;
  const FEEDER_STYLE = {};
  const buildFeederStyle = () => D.penyulang.forEach((p, i) => (FEEDER_STYLE[p.nama] = { color: PAL[i % 8], dash: i >= 8 ? "8 6" : null }));
  buildFeederStyle();
  const fstyle = (f) => FEEDER_STYLE[f] || { color: "#64748b", dash: "2 4" };
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  const POINT_STYLE = {
    kit: { color: "#0b2545", r: 10, on: true },
    gh: { color: "#6a4ce2", r: 8, on: true },
    gardu: { color: "#f47230", r: 6, on: true },
    lbs: { color: "#008a17", r: 6, on: true },
    dsw: { color: "#00b894", r: 6, on: true },
    co: { color: "#ee7fac", r: 5, on: true },
    jointing: { color: "#475569", r: 5, on: false },
    tiang: { color: "#64748b", r: 2.5, on: false },
  };
  const LINE_STYLE = {
    jtm: { label: "JTM per penyulang", on: true },
    mvcable: { color: "#0b2545", w: 4, dash: "6 4", on: true },
    stltm: { color: "#6a4ce2", w: 3, on: true },
    lvcable: { color: "#94a3b8", w: 2, on: false },
  };
  const ORDER_LAYERS = ["kit", "gh", "gardu", "lbs", "dsw", "co", "jointing", "tiang", "jtm", "mvcable", "stltm", "lvcable"];

  const trafoByG = groupBy(D.aset.trafo || [], "g");
  const phbByG = groupBy(D.aset.phbtr || [], "g");
  const kvaMapped = (D.aset.trafo || []).some((t) => t.kva != null);

  // ---------------------------------------------------------------- state
  const st = { sys: "all", feeder: "", tab: "gardu", tq: "", page: 0, sort: null, qa: "", layerOn: {}, hidden: new Set() };
  ORDER_LAYERS.forEach((k) => (st.layerOn[k] = (POINT_STYLE[k] || LINE_STYLE[k]).on));

  const inSys = (r) => st.sys === "all" || r.s === st.sys;
  const inScope = (r) => inSys(r) && (!st.feeder || r.f === st.feeder);
  const kitInScope = (r) => {
    if (!inSys(r)) return false;
    if (!st.feeder) return true;
    const p = D.penyulang.find((x) => x.nama === st.feeder);
    return p ? p.sumber.includes(r.n) : false;
  };
  const scoped = (key) => {
    const arr = D.aset[key] || D.garis[key] || [];
    return arr.filter(key === "kit" ? kitInScope : inScope);
  };
  const feedersInSys = () => D.penyulang.filter((p) => st.sys === "all" || p.s === st.sys);
  const sysName = (id) => (D.sistem.find((s) => s.id === id) || {}).singkat || id;
  const countSys = (id) => {
    let n = 0;
    for (const c of [...Object.values(D.aset), ...Object.values(D.garis)]) n += c.filter((r) => id === "all" || r.s === id).length;
    return n;
  };

  // ---------------------------------------------------------------- header & nav
  $("#meta").innerHTML = `Sumber: <b>${esc(D.meta.sumber)}</b><br>Diperbarui ${esc(D.meta.dibuat)}`;
  $("#src").textContent = `${D.meta.sumber} (diperbarui ${D.meta.dibuat})`;
  const SYS_ICON = { all: "🌐", nabire: "🏙️", topo: "⛰️", deiyai: "🏞️", sugapa: "🌄", lain: "❔" };
  const PAGES = [{ id: "all", singkat: "Keseluruhan", nama: "Sistem Keseluruhan" }, ...D.sistem];
  $("#nav").innerHTML = PAGES.map((p) => {
    const n = countSys(p.id);
    return `<a href="#/${p.id}" data-id="${p.id}"><span class="ic">${SYS_ICON[p.id] || "⚡"}</span>${esc(p.singkat)}<span class="cnt ${n ? "" : "zero"}">${n ? nf(n) : "kosong"}</span></a>`;
  }).join("");

  // tema terang/gelap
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
  const map = L.map("map", { preferCanvas: true, zoomControl: true }).setView([-3.37, 135.5], 11);
  const canvas = L.canvas({ padding: 0.5, tolerance: 4 });
  // Peta dasar Esri dipakai sebagai bawaan: tetap tampil saat dibuka langsung dari file (file://).
  // OSM menolak permintaan tanpa Referer, sehingga hanya berfungsi bila dashboard sudah di-hosting.
  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/";
  const bases = {
    "Peta jalan (Esri)": L.tileLayer(ESRI + "World_Street_Map/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Esri, HERE, Garmin, © OpenStreetMap" }),
    "Citra satelit (Esri)": L.tileLayer(ESRI + "World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Esri, Maxar" }),
    "Abu-abu terang (Esri)": L.tileLayer(ESRI + "Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", { maxNativeZoom: 16, maxZoom: 19, attribution: "Esri" }),
    "Gelap (Esri)": L.tileLayer(ESRI + "Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", { maxNativeZoom: 16, maxZoom: 19, attribution: "Esri" }),
  };
  // Saat tema berganti, peta jalan <-> peta gelap ikut berganti (satelit dibiarkan)
  function syncBaseToTheme() {
    const street = bases["Peta jalan (Esri)"], dark = bases["Gelap (Esri)"];
    if (isDark() && map.hasLayer(street)) { map.removeLayer(street); dark.addTo(map); }
    if (!isDark() && map.hasLayer(dark)) { map.removeLayer(dark); street.addTo(map); }
  }
  $("#panelBtn").addEventListener("click", () => $("#mappanel").classList.toggle("closed"));
  if (location.protocol.startsWith("http")) {
    bases["OpenStreetMap"] = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap", referrerPolicy: "strict-origin-when-cross-origin" });
  }
  // Bila sebuah peta dasar terus gagal dimuat, pindah otomatis ke peta jalan Esri
  Object.values(bases).forEach((b) => {
    let err = 0;
    b.on("tileerror", () => { if (++err === 6 && b !== bases["Peta jalan (Esri)"] && map.hasLayer(b)) { map.removeLayer(b); bases["Peta jalan (Esri)"].addTo(map); } });
  });
  bases["Peta jalan (Esri)"].addTo(map);
  syncBaseToTheme();
  L.control.layers(bases, null, { position: "topleft" }).addTo(map);
  L.control.scale({ imperial: false }).addTo(map);

  const groups = {};
  ORDER_LAYERS.forEach((k) => (groups[k] = L.layerGroup()));
  const markerOf = new WeakMap();

  const propTable = (key, r) => {
    const f = D.jenis[key].fields;
    return `<table>${f.map((lab, i) => (r.p[i] ? `<tr><td>${esc(lab)}</td><td>${esc(r.p[i])}</td></tr>` : "")).join("")}</table>`;
  };
  function popupPoint(key, r) {
    let h = `<div class="pop"><h4>${esc(r.n)}</h4><span class="tag">${esc(D.jenis[key].label)}${r.f ? " · " + esc(short(r.f)) : ""}</span>${propTable(key, r)}`;
    if (key === "gardu") {
      (trafoByG[r.n] || []).forEach((t) => (h += `<div class="sec">${esc(t.n)}</div>${propTable("trafo", t)}`));
      (phbByG[r.n] || []).forEach((t) => (h += `<div class="sec">${esc(t.n)}</div>${propTable("phbtr", t)}`));
    }
    if (key === "kit") {
      const fs = D.penyulang.filter((p) => p.sumber.includes(r.n)).map((p) => short(p.nama));
      if (fs.length) h += `<div class="sec">Penyulang keluar</div><div>${esc(fs.join(", "))}</div>`;
    }
    return h + `<div class="muted small" style="margin-top:6px">${r.y}, ${r.x} · <a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${r.y},${r.x}">Google Maps</a></div></div>`;
  }
  function popupLine(key, r) {
    return `<div class="pop"><h4>${esc(r.n)}</h4><span class="tag">${esc(D.jenis[key].label)}${r.f ? " · " + esc(short(r.f)) : ""}</span>
      <table><tr><td>Panjang (atribut)</td><td>${nf(r.la, 3)} km</td></tr><tr><td>Panjang (geometri)</td><td>${nf(r.lg, 3)} km</td></tr></table>${propTable(key, r)}</div>`;
  }

  function buildMap(fit = true) {
    Object.values(groups).forEach((g) => g.clearLayers());
    const bounds = L.latLngBounds([]);
    for (const key of ["jtm", "mvcable", "stltm", "lvcable"]) {
      for (const r of scoped(key)) {
        if (r.c.length < 2) continue;
        const s = key === "jtm" ? { ...fstyle(r.f), w: 3 } : key === "mvcable" && isDark() ? { ...LINE_STYLE[key], color: "#e8eef7" } : LINE_STYLE[key];
        const ln = L.polyline(r.c, { renderer: canvas, color: s.color, weight: s.w, dashArray: s.dash, opacity: 0.9 })
          .bindPopup(() => popupLine(key, r), { maxWidth: 360 });
        ln._f = r.f;
        if (key === "jtm") ln.on("mouseover", () => ln.setStyle({ weight: 6 })).on("mouseout", () => ln.setStyle({ weight: 3 }));
        groups[key].addLayer(ln);
        markerOf.set(r, ln);
        if (key !== "lvcable") bounds.extend(ln.getBounds());
      }
    }
    for (const key of ["tiang", "jointing", "co", "dsw", "lbs", "gardu", "gh", "kit"]) {
      const s = POINT_STYLE[key];
      for (const r of scoped(key)) {
        if (r.y == null) continue;
        const fill = key === "kit" && isDark() ? "#facc15" : s.color;
        const m = L.circleMarker([r.y, r.x], { renderer: canvas, radius: s.r, color: isDark() ? "#0f1b2e" : "#fff", weight: key === "tiang" ? 0.5 : 1.5, fillColor: fill, fillOpacity: 0.95 })
          .bindPopup(() => popupPoint(key, r), { maxWidth: 360 });
        if (key !== "tiang") m.bindTooltip(esc(r.n), { direction: "top", offset: [0, -4] });
        groups[key].addLayer(m);
        markerOf.set(r, m);
        if (key !== "tiang") bounds.extend(m.getLatLng());
      }
    }
    applyLayerVisibility();
    // padding kanan memberi ruang untuk panel lapisan yang melayang di atas peta
    if (fit && bounds.isValid()) map.fitBounds(bounds, { paddingTopLeft: [20, 60], paddingBottomRight: [$("#mappanel").classList.contains("closed") ? 20 : 310, 20] });
    setTimeout(() => map.invalidateSize(), 50);
  }
  function applyLayerVisibility() {
    for (const k of ORDER_LAYERS) {
      const g = groups[k];
      if (st.layerOn[k]) { if (!map.hasLayer(g)) g.addTo(map); } else map.removeLayer(g);
    }
    groups.jtm.eachLayer((l) => l.setStyle({ opacity: st.hidden.has(l._f) ? 0 : 0.9 }));
  }

  function renderLayerPanel() {
    $("#layers").innerHTML = ORDER_LAYERS.map((k) => {
      const n = scoped(k).length;
      const ps = POINT_STYLE[k], ls = LINE_STYLE[k];
      const sw = ps ? `<span class="sw" style="background:${k === "kit" && isDark() ? "#facc15" : ps.color}"></span>`
        : k === "jtm" ? `<span class="ln" style="border-image:linear-gradient(90deg,${PAL.slice(0, 4).join(",")}) 1"></span>`
          : `<span class="ln" style="border-top-color:${k === "mvcable" && isDark() ? "#e8eef7" : ls.color};border-top-style:${ls.dash ? "dashed" : "solid"}"></span>`;
      return `<label class="layer"><input type="checkbox" data-layer="${k}" ${st.layerOn[k] ? "checked" : ""}>${sw}<span>${esc(ls?.label || D.jenis[k].label)}</span><span class="n">${nf(n)}</span></label>`;
    }).join("") + `<p class="note">Tiang & kabel TR mati secara bawaan agar peta ringan — centang untuk menampilkan.</p>`;
    $("#layers").querySelectorAll("input").forEach((i) => i.addEventListener("change", () => { st.layerOn[i.dataset.layer] = i.checked; applyLayerVisibility(); }));

    const fs = feedersInSys();
    $("#legend").innerHTML = fs.map((p) => {
      const s = fstyle(p.nama);
      const km = sum(D.garis.jtm.filter((r) => r.f === p.nama), "la");
      const cls = st.feeder === p.nama ? "on" : st.hidden.has(p.nama) ? "off" : "";
      return `<div class="item ${cls}" data-f="${esc(p.nama)}" title="Klik: fokus · Alt+klik: sembunyikan/tampilkan">
        <svg width="26" height="10"><line x1="1" y1="5" x2="25" y2="5" stroke="${s.color}" stroke-width="3" ${s.dash ? `stroke-dasharray="${s.dash}"` : ""}/></svg>
        <span>${esc(short(p.nama))}</span><span class="n">${nf(km, 1)} kms</span></div>`;
    }).join("") || `<p class="muted small">Tidak ada penyulang.</p>`;
    $("#legend").querySelectorAll(".item").forEach((el) => el.addEventListener("click", (e) => {
      const f = el.dataset.f;
      if (e.altKey) { st.hidden.has(f) ? st.hidden.delete(f) : st.hidden.add(f); applyLayerVisibility(); renderLayerPanel(); return; }
      setFeeder(st.feeder === f ? "" : f);
    }));
  }

  // ---------------------------------------------------------------- pencarian peta
  const SEARCH_KEYS = ["kit", "gh", "gardu", "lbs", "dsw", "co", "tiang"];
  $("#q").addEventListener("input", () => {
    const q = $("#q").value.trim().toUpperCase();
    const ul = $("#qres");
    if (q.length < 2) { ul.hidden = true; return; }
    const res = [];
    for (const k of SEARCH_KEYS) {
      for (const r of scoped(k)) {
        if (r.y == null) continue;
        if (r.n.toUpperCase().includes(q) || (r.p[0] || "").toUpperCase().includes(q)) res.push([k, r]);
        if (res.length >= 25) break;
      }
      if (res.length >= 25) break;
    }
    ul.innerHTML = res.length ? res.map(([k, r], i) => `<li data-i="${i}">${esc(r.n)}<span>${esc(D.jenis[k].label)} · ${esc(short(r.f))}</span></li>`).join("") : `<li class="muted">Tidak ditemukan</li>`;
    ul.hidden = false;
    ul.querySelectorAll("li[data-i]").forEach((li) => li.addEventListener("click", () => { const [k, r] = res[+li.dataset.i]; focusRecord(k, r); ul.hidden = true; }));
  });
  document.addEventListener("click", (e) => { if (!e.target.closest(".search")) $("#qres").hidden = true; });

  function focusRecord(key, r) {
    if (key === "trafo" || key === "phbtr") { const g = D.aset.gardu.find((x) => x.n === r.g); if (g) return focusRecord("gardu", g); }
    const m = markerOf.get(r);
    if (!m) return;
    if (!st.layerOn[key]) { st.layerOn[key] = true; applyLayerVisibility(); renderLayerPanel(); }
    $("#map").scrollIntoView({ behavior: "smooth", block: "center" });
    if (m.getLatLng) map.setView(m.getLatLng(), Math.max(map.getZoom(), 17));
    else map.fitBounds(m.getBounds(), { maxZoom: 17 });
    setTimeout(() => m.openPopup(), 300);
  }

  // ---------------------------------------------------------------- KPI
  function renderKpis() {
    const g = scoped("gardu"), t = scoped("trafo"), jtm = scoped("jtm"), mv = scoped("mvcable"), lv = scoped("lvcable"), kit = scoped("kit");
    const kva = sum(t, (r) => r.kva || 0);
    const kitKw = sum(kit, (r) => parseFloat(r.p[0]) || 0);
    // Bar tipis = porsi terhadap total seluruh sistem (konteks skala)
    const allOf = (key) => (D.aset[key] || D.garis[key] || []);
    const share = (v, key, f) => { const tot = f ? sum(allOf(key), f) : allOf(key).length; return tot ? v / tot : 0; };
    const nFeed = st.feeder ? 1 : feedersInSys().length;
    const k = [
      ["Penyulang", nFeed, 0, "", st.feeder ? short(st.feeder) : "penyulang 20 kV", "bolt", nFeed / Math.max(1, D.penyulang.length)],
      ["Pembangkit (KIT)", kit.length, 0, "unit", `${nf(kitKw / 1000, 1)} MW terpasang`, "factory", share(kit.length, "kit")],
      ["Panjang JTM", sum(jtm, "la"), 2, "kms", `${nf(jtm.length)} segmen · geometri ${nf(sum(jtm, "lg"), 1)} km`, "wave", share(sum(jtm, "la"), "jtm", "la")],
      ["Kabel TM", sum(mv, "la"), 2, "kms", `${nf(mv.length)} ruas SKTM`, "cable", share(sum(mv, "la"), "mvcable", "la")],
      ["Gardu distribusi", g.length, 0, "unit", `${nf(scoped("gh").length)} gardu hubung`, "home", share(g.length, "gardu")],
      ["Trafo distribusi", t.length, 0, "unit", kvaMapped ? `${nf(kva)} kVA terpasang` : "kVA: isi tools/domain_maximo.json", "trafo", share(t.length, "trafo")],
      ["Tiang TM", scoped("tiang").length, 0, "batang", "", "pole", share(scoped("tiang").length, "tiang")],
      ["LBS / Recloser", scoped("lbs").length + scoped("dsw").length, 0, "unit", `${nf(scoped("dsw").length)} LBS 3-way`, "switch", (scoped("lbs").length + scoped("dsw").length) / Math.max(1, D.aset.lbs.length + D.aset.dsw.length)],
      ["CO / FCO", scoped("co").length, 0, "unit", "switching manual", "fuse", share(scoped("co").length, "co")],
      ["Kabel TR", sum(lv, "la"), 2, "km", `${nf(lv.length)} ruas · ${nf(scoped("phbtr").length)} PHB-TR`, "plug", share(sum(lv, "la"), "lvcable", "la")],
    ];
    const C = isDark() ? PAL_DARK : PAL_LIGHT;
    const colors = [C[0], C[6], C[2], C[0], C[1], C[3], C[2], C[5], C[4], C[6]];
    $("#kpis").innerHTML = k.map(([l, v, d, u, s, ic, p], i) => `
      <div class="kpi" style="--c:${colors[i]};animation-delay:${i * 40}ms">
        <div class="top"><div class="lab">${l}</div><div class="ico">${ICONS[ic]}</div></div>
        <div class="val"><span data-v="${v}" data-d="${d}">0</span><small>${u}</small></div>
        <div class="sub">${esc(s) || "&nbsp;"}</div>
        <div class="bar" title="${nf(p * 100, 0)}% dari total seluruh sistem"><i data-w="${Math.min(100, p * 100).toFixed(1)}"></i></div>
      </div>`).join("");
    countUp();
  }
  // Animasi hitung naik untuk angka KPI
  function countUp() {
    const els = [...document.querySelectorAll("#kpis [data-v]")];
    const t0 = performance.now(), dur = 900;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      els.forEach((el) => (el.textContent = nf(+el.dataset.v * e, +el.dataset.d)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    requestAnimationFrame(() => document.querySelectorAll("#kpis .bar i").forEach((b) => (b.style.width = b.dataset.w + "%")));
  }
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
  };

  // ---------------------------------------------------------------- grafik
  const charts = {};
  Chart.defaults.font.family = '"Plus Jakarta Sans", system-ui, sans-serif';
  function barChart(id, labels, data, { horizontal = true, unit = "", decimals = 0 } = {}) {
    charts[id]?.destroy();
    Chart.defaults.color = cssVar("--text2");
    const series = cssVar("--series"), series2 = cssVar("--series2");
    const valAxis = { grid: { color: cssVar("--grid") }, border: { display: false }, ticks: { callback: (v) => nf(v, 0) }, beginAtZero: true };
    const catAxis = { grid: { display: false }, border: { color: cssVar("--axis") }, ticks: { autoSkip: false, font: { weight: 600 } } };
    // Isi batang bergradasi satu warna (tetap satu seri, satu hue)
    const grad = (ctx) => {
      const a = ctx.chart.chartArea;
      if (!a) return series;
      const g = horizontal ? ctx.chart.ctx.createLinearGradient(a.left, 0, a.right, 0) : ctx.chart.ctx.createLinearGradient(0, a.bottom, 0, a.top);
      g.addColorStop(0, series2); g.addColorStop(1, series);
      return g;
    };
    charts[id] = new Chart(document.getElementById(id), {
      type: "bar",
      data: { labels, datasets: [{ data, backgroundColor: grad, hoverBackgroundColor: series, borderRadius: 6, borderSkipped: "start", maxBarThickness: 22, categoryPercentage: 0.85 }] },
      options: {
        indexAxis: horizontal ? "y" : "x", maintainAspectRatio: false,
        animation: { duration: 700, easing: "easeOutQuart" },
        plugins: { legend: { display: false }, tooltip: { backgroundColor: "#0b2545", padding: 10, cornerRadius: 10, titleFont: { weight: 700 }, displayColors: false, callbacks: { label: (c) => `${nf(c.raw, decimals)} ${unit}` } } },
        scales: horizontal ? { x: valAxis, y: catAxis } : { y: valAxis, x: catAxis },
      },
    });
  }
  function renderCharts() {
    const fs = feedersInSys().map((p) => p.nama).filter((f) => !st.feeder || f === st.feeder);
    const jtm = groupBy(scoped("jtm"), "f"), gd = groupBy(scoped("gardu"), "f");
    const rowsJ = fs.map((f) => [short(f), sum(jtm[f] || [], "la")]).sort((a, b) => b[1] - a[1]);
    barChart("cJtm", rowsJ.map((r) => r[0]), rowsJ.map((r) => +r[1].toFixed(2)), { unit: "kms", decimals: 2 });
    const rowsG = fs.map((f) => [short(f), (gd[f] || []).length]).sort((a, b) => b[1] - a[1]);
    barChart("cGardu", rowsG.map((r) => r[0]), rowsG.map((r) => r[1]), { unit: "gardu" });

    const th = {};
    scoped("gardu").forEach((r) => { const y = r.p[2] || "?"; th[y] = (th[y] || 0) + 1; });
    const ys = Object.keys(th).sort();
    barChart("cTahun", ys, ys.map((y) => th[y]), { horizontal: false, unit: "gardu" });
    const n2000 = th["2000"] || 0;
    $("#thNote").textContent = n2000 ? `unit per tahun (TH_BUAT) · ${nf(n2000)} gardu bertahun 2000 kemungkinan nilai bawaan (placeholder), perlu verifikasi` : "unit per tahun (TH_BUAT)";

    const kv = {};
    scoped("trafo").forEach((r) => { const k = r.kva != null ? r.kva + " kVA" : r.p[0] || "?"; kv[k] = (kv[k] || 0) + 1; });
    const ks = Object.keys(kv).sort((a, b) => (parseFloat(a.replace(/\D+/g, "")) || 0) - (parseFloat(b.replace(/\D+/g, "")) || 0));
    barChart("cKva", ks, ks.map((k) => kv[k]), { horizontal: false, unit: "trafo" });
    $("#kvaNote").textContent = kvaMapped ? "unit per kapasitas" : "unit per KODE domain Maximo KAPASITAS_TRAFO — isi arti kode di tools/domain_maximo.json agar tampil dalam kVA";
  }

  // ---------------------------------------------------------------- tabel ringkasan
  function feederRows() {
    const fs = feedersInSys().filter((p) => !st.feeder || p.nama === st.feeder);
    const by = (key) => groupBy((D.aset[key] || D.garis[key]).filter(inSys), "f");
    const j = by("jtm"), mv = by("mvcable"), g = by("gardu"), t = by("trafo"), ti = by("tiang"), l = by("lbs"), ds = by("dsw"), c = by("co");
    return fs.map((p) => {
      const f = p.nama;
      return [short(f), sysName(p.s), p.sumber.join(", ") || "-", +sum(j[f] || [], "la").toFixed(3), +sum(j[f] || [], "lg").toFixed(3),
        +sum(mv[f] || [], "la").toFixed(3), (g[f] || []).length, (t[f] || []).length, kvaMapped ? sum(t[f] || [], (r) => r.kva || 0) : null,
        (ti[f] || []).length, (l[f] || []).length + (ds[f] || []).length, (c[f] || []).length, f];
    });
  }
  const FEEDER_COLS = ["Penyulang", "Sistem", "Sumber (KIT)", "JTM atribut (kms)", "JTM geometri (km)", "Kabel TM (kms)", "Gardu", "Trafo", "kVA", "Tiang", "LBS", "CO/FCO"];
  function renderFeederTable() {
    const rows = feederRows();
    const dec = [null, null, null, 2, 2, 2, 0, 0, 0, 0, 0, 0];
    const tot = FEEDER_COLS.map((_, i) => (dec[i] == null ? "" : sum(rows, (r) => r[i] || 0)));
    tot[0] = "Total";
    $("#tFeeder").innerHTML = `<thead><tr>${FEEDER_COLS.map((c, i) => `<th class="${dec[i] != null ? "num" : ""}">${c}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((r) => `<tr class="click" data-f="${esc(r[12])}">${r.slice(0, 12).map((v, i) => `<td class="${dec[i] != null ? "num" : ""}">${dec[i] != null ? (v == null ? "–" : nf(v, dec[i])) : `${i === 0 ? `<svg width="18" height="8"><line x1="1" y1="4" x2="17" y2="4" stroke="${fstyle(r[12]).color}" stroke-width="3" ${fstyle(r[12]).dash ? 'stroke-dasharray="4 3"' : ""}/></svg> ` : ""}${esc(v)}`}</td>`).join("")}</tr>`).join("")}</tbody>
      <tfoot><tr>${tot.map((v, i) => `<td class="${dec[i] != null ? "num" : ""}">${typeof v === "number" ? (kvaMapped || i !== 8 ? nf(v, dec[i]) : "–") : esc(v)}</td>`).join("")}</tr></tfoot>`;
    $("#tFeeder").querySelectorAll("tbody tr").forEach((tr) => tr.addEventListener("click", () => setFeeder(tr.dataset.f)));
  }
  function renderSysTable() {
    const show = st.sys === "all";
    $("#sysCard").hidden = !show;
    if (!show) return;
    $("#sysCard").innerHTML = D.sistem.map((s) => {
      const f = (k) => (D.aset[k] || D.garis[k]).filter((r) => r.s === s.id);
      const n = countSys(s.id);
      const nP = D.penyulang.filter((p) => p.s === s.id).length;
      return `<div class="sys ${n ? "" : "empty-sys"}" data-s="${s.id}" role="link" tabindex="0">
        <span class="go">→</span>
        <div class="hd"><div class="ic">${SYS_ICON[s.id] || "⚡"}</div><div><h4>${esc(s.nama)}</h4>
          <div class="st ${n ? "ok" : "no"}">${n ? `● Data tersedia · ${nP} penyulang` : "○ Belum ada data"}</div></div></div>
        <div class="mini">
          <div><b>${nf(sum(f("jtm"), "la"), 1)}</b><span>kms JTM</span></div>
          <div><b>${nf(f("gardu").length)}</b><span>Gardu</span></div>
          <div><b>${nf(f("lbs").length + f("dsw").length)}</b><span>LBS</span></div>
        </div></div>`;
    }).join("");
    $("#sysCard").querySelectorAll(".sys").forEach((el) => {
      const go = () => (location.hash = "#/" + el.dataset.s);
      el.addEventListener("click", go);
      el.addEventListener("keydown", (e) => e.key === "Enter" && go());
    });
  }

  // ---------------------------------------------------------------- tabel data aset
  const ASET_TABS = ["gardu", "trafo", "phbtr", "jtm", "mvcable", "lbs", "dsw", "co", "tiang", "kit", "gh", "stltm", "lvcable", "jointing"];
  function asetColumns(key) {
    const j = D.jenis[key];
    const cols = [["Nama", (r) => r.n], ["Penyulang", (r) => short(r.f)]];
    if (st.sys === "all") cols.push(["Sistem", (r) => sysName(r.s)]);
    if (j.geom === "line") cols.push(["Panjang atribut (km)", (r) => r.la, 3], ["Panjang geometri (km)", (r) => r.lg, 3]);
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
    $("#atabs").innerHTML = ASET_TABS.map((k) => `<button data-k="${k}" class="${st.tab === k ? "on" : ""}">${esc(D.jenis[k].label)} <span class="muted">${nf(scoped(k).length)}</span></button>`).join("");
    $("#atabs").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { st.tab = b.dataset.k; st.page = 0; st.sort = null; renderAsetTabs(); renderAsetTable(); }));
  }
  const PAGE = 50;
  function renderAsetTable() {
    const cols = asetColumns(st.tab), rows = asetRows();
    const pages = Math.max(1, Math.ceil(rows.length / PAGE));
    st.page = Math.min(st.page, pages - 1);
    const slice = rows.slice(st.page * PAGE, st.page * PAGE + PAGE);
    const isNum = (c) => c[2] != null || c[0] === "Lat" || c[0] === "Lon";
    $("#tAset").innerHTML = `<thead><tr>${cols.map((c, i) => `<th data-i="${i}" class="${isNum(c) ? "num" : ""}">${esc(c[0])}${st.sort && st.sort[0] === i ? (st.sort[1] > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead>
      <tbody>${slice.map((r, i) => `<tr class="click" data-i="${i}">${cols.map((c) => { const v = c[1](r); return `<td class="${isNum(c) ? "num" : ""}">${c[2] != null ? nf(v, c[2]) : esc(v ?? "")}</td>`; }).join("")}</tr>`).join("") || `<tr><td colspan="${cols.length}" class="muted">Tidak ada data.</td></tr>`}</tbody>`;
    $("#tAset").querySelectorAll("th").forEach((th) => th.addEventListener("click", () => { const i = +th.dataset.i; st.sort = st.sort && st.sort[0] === i ? [i, -st.sort[1]] : [i, 1]; renderAsetTable(); }));
    $("#tAset").querySelectorAll("tbody tr[data-i]").forEach((tr) => tr.addEventListener("click", () => focusRecord(st.tab, slice[+tr.dataset.i])));
    $("#pager").innerHTML = `<span>${nf(rows.length)} baris · hal ${st.page + 1}/${pages}</span><button id="pp" ${st.page ? "" : "disabled"}>‹ Sebelumnya</button><button id="pn" ${st.page < pages - 1 ? "" : "disabled"}>Berikutnya ›</button>`;
    $("#pp").onclick = () => { st.page--; renderAsetTable(); };
    $("#pn").onclick = () => { st.page++; renderAsetTable(); };
  }
  $("#tq").addEventListener("input", () => { st.tq = $("#tq").value; st.page = 0; renderAsetTable(); });

  // ---------------------------------------------------------------- kualitas data
  const qaScoped = () => D.qa.filter((q) => (st.sys === "all" || q[4] === st.sys) && (!st.feeder || q[5] === st.feeder));
  function renderQa() {
    const all = qaScoped();
    const cats = groupBy(all.map((q) => ({ k: q[0] })), "k");
    if (st.qa && !cats[st.qa]) st.qa = "";
    $("#qachips").innerHTML = `<button data-k="" class="${st.qa ? "" : "on"}">Semua <b>${nf(all.length)}</b></button>` +
      Object.entries(cats).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => `<button data-k="${esc(k)}" class="${st.qa === k ? "on" : ""}">${esc(k)} <b>${nf(v.length)}</b></button>`).join("");
    $("#qachips").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { st.qa = b.dataset.k; renderQa(); }));
    const rows = all.filter((q) => !st.qa || q[0] === st.qa);
    $("#tQa").innerHTML = `<thead><tr>${D.qa_kolom.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.slice(0, 1000).map((q) => `<tr>${q.map((v, i) => `<td>${esc(i === 4 ? sysName(v) : i === 5 ? short(v) : v)}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="6" class="muted">Tidak ada temuan.</td></tr>`}</tbody>`;
  }

  // ---------------------------------------------------------------- ekspor CSV (pemisah ; untuk Excel Indonesia)
  function downloadCsv(name, header, rows) {
    const cell = (v) => { const s = v == null ? "" : typeof v === "number" ? String(v).replace(".", ",") : String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const csv = "﻿" + [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n");
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })), download: name });
    a.click(); URL.revokeObjectURL(a.href);
  }
  document.querySelectorAll("[data-export]").forEach((b) => b.addEventListener("click", () => {
    const tag = `${st.sys}${st.feeder ? "_" + short(st.feeder).replace(/\W+/g, "_") : ""}`;
    if (b.dataset.export === "feeder") downloadCsv(`ringkasan_penyulang_${tag}.csv`, FEEDER_COLS, feederRows().map((r) => r.slice(0, 12)));
    if (b.dataset.export === "aset") { const cols = asetColumns(st.tab); downloadCsv(`aset_${st.tab}_${tag}.csv`, cols.map((c) => c[0]), asetRows().map((r) => cols.map((c) => c[1](r)))); }
    if (b.dataset.export === "qa") downloadCsv(`kualitas_data_${tag}.csv`, D.qa_kolom, qaScoped().filter((q) => !st.qa || q[0] === st.qa));
  }));

  // ---------------------------------------------------------------- routing & render
  function setFeeder(f) { st.feeder = f; $("#fFeeder").value = f; st.page = 0; renderAll(); }
  $("#fFeeder").addEventListener("change", () => setFeeder($("#fFeeder").value));

  function renderEmpty(page) {
    $("#empty").innerHTML = `
      <svg class="art" viewBox="0 0 160 110" aria-hidden="true">
        <ellipse cx="80" cy="100" rx="62" ry="6" fill="var(--surface2)"/>
        <g stroke="var(--text3)" stroke-width="3" stroke-linecap="round" fill="none">
          <path d="M40 98V24M28 32h24M32 42h16"/><path d="M120 98V24M108 32h24M112 42h16"/>
          <path d="M28 32Q80 58 108 32" stroke-dasharray="5 6"/><path d="M52 32Q80 50 132 32" stroke-dasharray="5 6" opacity=".5"/>
        </g>
        <circle cx="80" cy="44" r="13" fill="#facc15"/><path d="M82 35l-7 10h5l-2 8 7-10h-5z" fill="#0b2545"/>
      </svg>
      <h3>Data ${esc(page.nama)} belum tersedia</h3>
      <p>File <b>${esc(D.meta.sumber)}</b> saat ini hanya memuat aset yang terpetakan ke sistem lain. Halaman ini otomatis terisi setelah data sistem ini ditambahkan.</p>
      <ol>
        <li>Tambahkan baris aset sistem ini ke sheet-sheet <code>NBR FC …</code> dan <code>NBR VTX …</code> (format kolom sama).</li>
        <li>Buka <code>tools/config_sistem.json</code>, isi <code>penyulang</code> dan/atau <code>owner_aset</code> (kode ULP) untuk sistem <b>${esc(page.id)}</b>.</li>
        <li>Jalankan <code>python tools/build_data.py</code>, lalu unggah ulang folder <code>dashboard/</code>.</li>
      </ol>`;
  }

  function renderAll(fit = true) {
    const page = PAGES.find((p) => p.id === st.sys) || PAGES[0];
    $("#pageTitle").textContent = page.nama;
    $("#pageEyebrow").textContent = st.feeder ? `⚡ Fokus penyulang ${short(st.feeder)}` : st.sys === "all" ? "⚡ Dashboard sistem kelistrikan" : "⚡ Dashboard sistem";
    const fs = feedersInSys();
    $("#pageSub").textContent = st.sys === "all"
      ? `Gabungan seluruh sistem UP3 Nabire · ${fs.length} penyulang · ${nf(countSys("all"))} aset terpetakan`
      : `${fs.length} penyulang${fs.length ? ": " + fs.map((p) => short(p.nama)).join(" · ") : ""}`;
    document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("on", a.dataset.id === st.sys));
    const empty = countSys(st.sys) === 0;
    $("#empty").hidden = !empty; $("#content").hidden = empty;
    $("#fFeeder").disabled = empty;
    if (empty) { renderEmpty(page); return; }
    renderKpis(); renderLayerPanel(); renderCharts(); renderSysTable(); renderFeederTable(); renderAsetTabs(); renderAsetTable(); renderQa();
    buildMap(fit);
  }

  function route() {
    const id = (location.hash.match(/^#\/([\w-]+)/) || [])[1] || "all";
    st.sys = PAGES.some((p) => p.id === id) ? id : "all";
    st.feeder = ""; st.hidden.clear(); st.page = 0; st.sort = null; st.qa = "";
    $("#fFeeder").innerHTML = `<option value="">Semua penyulang</option>` + feedersInSys().map((p) => `<option value="${esc(p.nama)}">${esc(short(p.nama))}</option>`).join("");
    renderAll();
  }
  window.addEventListener("hashchange", route);
  route();
})();
