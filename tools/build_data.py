"""
build_data.py — Konversi DATA INDUK JARINGAN.xlsx -> dashboard/data/data.js

Cara pakai (dari folder proyek):
    python tools/build_data.py
    python tools/build_data.py "path/ke/DATA INDUK JARINGAN.xlsx"

Hanya butuh: openpyxl  (pip install openpyxl)
Hasil: dashboard/data/data.js  (window.DIJ = {...}) — bisa dibuka langsung (file://) maupun di-hosting statis.
"""
import json, math, sys, datetime, collections
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
XLSX = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "DATA INDUK JARINGAN.xlsx"
OUT = ROOT / "dashboard" / "data" / "data.js"
CFG = json.loads((ROOT / "tools" / "config_sistem.json").read_text(encoding="utf-8"))
DOMAIN = json.loads((ROOT / "tools" / "domain_maximo.json").read_text(encoding="utf-8"))

# Batas wajar koordinat wilayah Papua (untuk validasi, bukan pemetaan sistem)
LAT_RANGE, LON_RANGE = (-10.0, 0.5), (129.0, 141.5)

# ---------------------------------------------------------------- definisi jenis aset
# fields: (kolom excel, label tampilan, kolom domain untuk decode atau None)
POINTS = {
    "kit": dict(sheet="NBR FC KIT 20 kV", label="Pembangkit (KIT 20 kV)", name="DESCRIPTION", id="LOCATION",
                fields=[("KAPASITAS", "Kapasitas (kW)", None), ("TH_BUAT", "Tahun", None),
                        ("FORMATTEDADDRESS", "Alamat", None)]),
    "gardu": dict(sheet="NBR FC GARDU DISTRIBUSI", label="Gardu Distribusi", name="DESCRIPTION", id="LOCATION",
                  fields=[("NAMA_OPERASI", "Nama operasi", None), ("TYPE_GARDU_DISTRIBUSI", "Tipe gardu", "TYPE_GARDU_DISTRIBUSI"),
                          ("TH_BUAT", "Tahun", None), ("FORMATTEDADDRESS", "Alamat", None), ("NO_SLO", "No. SLO", None),
                          ("PARENT_LOCATION", "Parent", None)]),
    "gh": dict(sheet="NBR FC GARDU HUBUNG", label="Gardu Hubung", name="DESCRIPTION", id="LOCATION",
               fields=[("NAMA_OPERASI", "Nama operasi", None), ("TH_BUAT", "Tahun", None),
                       ("FORMATTEDADDRESS", "Alamat", None)]),
    "lbs": dict(sheet="NBR FC SWITCHING MOTORIZED", label="Switching Motorized (LBS/Recloser)", name="DESCRIPTION", id="ASSETNUM",
                fields=[("NAMA_OPERASI", "Nama operasi", None), ("TYPE_SWITCH_MOTORIZED", "Tipe", None),
                        ("MANUFACTURER", "Pabrikan", None), ("PARENT", "Tiang", None), ("KODE_HANTARAN", "Section", None),
                        ("TH_BUAT", "Tahun", None)]),
    "co": dict(sheet="NBR FC SWITCHING MANUAL", label="Switching Manual (CO/FCO/DS)", name="DESCRIPTION", id="ASSETNUM",
               fields=[("NAMA_OPERASI", "Nama operasi", None), ("MANUFACTURER", "Pabrikan", None),
                       ("PARENT", "Tiang", None), ("KODE_HANTARAN", "Section", None), ("TH_BUAT", "Tahun", None)]),
    "dsw": dict(sheet="NBR FC DOUBLE SWITCHING", label="Double Switching (LBS 3-way)", name="DESCRIPTION", id="ASSETNUM",
                fields=[("NAMA_OPERASI", "Nama operasi", None), ("TYPE", "Tipe", None), ("MANUFACTURER", "Pabrikan", None),
                        ("PARENT", "Tiang", None), ("TH_BUAT", "Tahun", None)]),
    "jointing": dict(sheet="NBR FC JOINTING", label="Jointing", name="DESCRIPTION", id="ASSETNUM",
                     fields=[("MERK", "Merk", None), ("PARENT", "Segmen", None), ("FORMATTEDADDRESS", "Alamat", None)]),
    "tiang": dict(sheet="NBR FC TIANG", label="Tiang TM", name="DESCRIPTION", id="TUJDNUMBER",
                  fields=[("UKURAN_TIANG", "Ukuran", None), ("JENIS_TIANG", "Jenis", "JENIS_TIANG"),
                          ("KODE_KONSTRUKSI_1", "Konstruksi", None), ("STREETADDRESS", "Alamat", None),
                          ("PARENT", "Segmen", None)]),
}
# Aset yang menempel di gardu (tidak dibuat layer peta sendiri, ditampilkan di popup gardu & tabel)
CHILDREN = {
    "trafo": dict(sheet="NBR FC TRAFO DISTRIBUSI", label="Trafo Distribusi", name="DESCRIPTION", id="ASSETNUM", parent="LOCATION",
                  fields=[("KAPASITAS_TRAFO", "Kapasitas", "KAPASITAS_TRAFO"), ("MERK_TRAFO", "Merk", "MERK_TRAFO"),
                          ("SERIALNUM", "No. seri", None), ("TH_BUAT", "Tahun", None), ("FASA", "Fasa", "FASA")]),
    "phbtr": dict(sheet="NBR FC PHBTR", label="PHB-TR", name="DESCRIPTION", id="ASSETNUM", parent="LOCATION",
                  fields=[("JUMLAH_JURUSAN", "Jml jurusan", None), ("JUR_AKTIF", "Jurusan aktif", None),
                          ("TH_BUAT", "Tahun", None)]),
}
LINES = {
    "jtm": dict(sheet="NBR FC JTM", vtx="NBR VTX JTM", label="JTM (SUTM)", name="DESCRIPTION", len="PANJANG_HANTARAN",
                fields=[("UKURAN_PENGHANTAR_TM", "Ukuran penghantar", "UKURAN_PENGHANTAR_TM"), ("JENIS_JTM", "Jenis", "JENIS_JTM"),
                        ("CONNECT_FROM", "Dari", None), ("CONNECT_TO", "Ke", None), ("PARENT", "Parent", None),
                        ("MANUFACTURER", "Pabrikan", None)]),
    "mvcable": dict(sheet="NBR FC MV CABLE", vtx="NBR VTX MV CABLE", label="Kabel TM (MV Cable/SKTM)", name="DESCRIPTION", len="PANJANG_HANTARAN",
                    fields=[("JENIS_MVCABLE", "Jenis", "JENIS_MVCABLE"), ("CONNECT_FROM", "Dari", None), ("CONNECT_TO", "Ke", None),
                            ("MANUFACTURER", "Pabrikan", None)]),
    "stltm": dict(sheet="NBR FC STLTM", vtx="NBR VTX STLTM", label="STLTM (SR TM pelanggan)", name="DESCRIPTION", len="PANJANG_HANTARAN",
                  fields=[("CONNECT_FROM", "Dari", None), ("CONNECT_TO", "Ke (pelanggan)", None), ("PARENT", "Tiang", None)]),
    "lvcable": dict(sheet="NBR FC LV CABLE", vtx="NBR VTX LV CABLE", label="Kabel TR (LV Cable)", name="DESCRIPTION", len="PANJANG_HANTARAN",
                    fields=[("LOCATION", "Gardu", None), ("CONNECT_FROM", "Dari", None), ("CONNECT_TO", "Ke", None)]),
}


def clean(v):
    if v is None:
        return ""
    if isinstance(v, datetime.datetime):
        return v.strftime("%Y-%m-%d")
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    s = str(v).strip()
    return "" if s in ("None", "NULL", "null") else s


def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def decode(field, raw):
    raw = clean(raw)
    if not field or raw == "":
        return raw
    m = DOMAIN.get(field, {})
    lab = m.get(raw)
    return str(lab) if lab not in (None, "") else (f"Kode {raw}")


def read_sheet(wb, name):
    if name not in wb.sheetnames:
        print(f"  ! sheet '{name}' tidak ada — dilewati")
        return []
    it = wb[name].iter_rows(values_only=True)
    head = [clean(h) for h in next(it)]
    rows = []
    for r in it:
        if not any(v not in (None, "") for v in r):
            continue
        d = {}
        for h, v in zip(head, r):
            if h and (h not in d or d[h] in ("", None)):  # kolom ganda (mis. PENYULANG) -> ambil yang terisi
                d[h] = v
        rows.append(d)
    return rows


def valid_xy(la, lo):
    return la is not None and lo is not None and LAT_RANGE[0] <= la <= LAT_RANGE[1] and LON_RANGE[0] <= lo <= LON_RANGE[1]


def hav_km(a, b):
    R = 6371.0088
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


# ---------------------------------------------------------------- pemetaan sistem
FEEDER2SYS, OWNER2SYS = {}, {}
for s in CFG["sistem"]:
    for p in s.get("penyulang", []):
        FEEDER2SYS[p.strip().upper()] = s["id"]
    for o in s.get("owner_aset", []):
        OWNER2SYS[o.strip().upper()] = s["id"]


def sistem_of(feeder, owner):
    f = (feeder or "").upper()
    if f in FEEDER2SYS:
        return FEEDER2SYS[f]
    o = (owner or "").upper()
    return OWNER2SYS.get(o, "lain")


def main():
    print(f"Membaca {XLSX.name} ...")
    wb = openpyxl.load_workbook(XLSX, read_only=True, data_only=True)
    qa = []  # temuan kualitas data
    out = {"aset": {}, "garis": {}, "jenis": {}}

    def qa_add(kat, jenis, nama, ket, s="lain", f=""):
        qa.append([kat, jenis, nama, ket, s, f])

    # ---- titik
    gardu_info = {}
    for key, d in POINTS.items():
        rows = read_sheet(wb, d["sheet"])
        recs = []
        for r in rows:
            nm = clean(r.get(d["name"]))
            f = clean(r.get("PENYULANG"))
            s = sistem_of(f, clean(r.get("OWNER_ASET")))
            la, lo = num(r.get("LATITUDEY")), num(r.get("LONGITUDEX"))
            ok = valid_xy(la, lo)
            if not ok:
                qa_add("Koordinat kosong/di luar wilayah", d["label"], nm, f"{clean(r.get('LATITUDEY'))}, {clean(r.get('LONGITUDEX'))}", s, f)
            th = clean(r.get("TH_BUAT"))
            if key != "tiang" and th == "2000" and clean(r.get("INSTALLDATE")).startswith("2000-01-01"):
                qa_add("Tahun default 2000-01-01", d["label"], nm, "Tanggal pasang kemungkinan placeholder", s, f)
            if key != "tiang" and clean(r.get("ASSETNUM") or r.get("TUJDNUMBER")) in ("ASET BARU", ""):
                qa_add("Nomor aset belum terbit (ASET BARU)", d["label"], nm, "ASSETNUM/TUJDNUMBER kosong", s, f)
            if key not in ("kit", "jointing") and not f:
                qa_add("Penyulang kosong", d["label"], nm, "", s, f)
            rec = {"n": nm, "id": clean(r.get(d["id"])), "f": f, "s": s,
                   "y": round(la, 6) if ok else None, "x": round(lo, 6) if ok else None,
                   "p": [decode(fd[2], r.get(fd[0])) for fd in d["fields"]]}
            recs.append(rec)
            if key == "gardu":
                gardu_info[nm] = rec
        out["aset"][key] = recs
        out["jenis"][key] = {"label": d["label"], "geom": "point", "fields": [fd[1] for fd in d["fields"]]}
        print(f"  {d['label']:<40} {len(recs):>6}")

    # pembangkit: sistem by owner, penyulang = keluaran MV cell
    cells = read_sheet(wb, "NBR FC MV CELL GI KIT")
    kit_feeders = collections.defaultdict(set)
    for c in cells:
        if clean(c.get("PENYULANG")).startswith("FEEDER COUPLING"):
            continue
        kit_feeders[clean(c.get("LOCATION"))].add(clean(c.get("PENYULANG")))
    feeder_src = collections.defaultdict(list)
    for k, fs in kit_feeders.items():
        for f in fs:
            feeder_src[f].append(k)

    # ---- anak gardu (trafo, phbtr)
    for key, d in CHILDREN.items():
        rows = read_sheet(wb, d["sheet"])
        recs = []
        for r in rows:
            par = clean(r.get(d["parent"]))
            g = gardu_info.get(par)
            f = clean(r.get("PENYULANG")) or (g["f"] if g else "")
            s = sistem_of(f, clean(r.get("OWNER_ASET")))
            la, lo = num(r.get("LATITUDEY")), num(r.get("LONGITUDEX"))
            ok = valid_xy(la, lo)
            if not ok and g:
                la, lo, ok = g["y"], g["x"], g["y"] is not None
            if not g:
                qa_add("Tidak terhubung ke gardu", d["label"], clean(r.get(d["name"])), f"LOCATION '{par}' tidak ditemukan", s, f)
            rec = {"n": clean(r.get(d["name"])), "id": clean(r.get(d["id"])), "g": par, "f": f, "s": s,
                   "y": round(la, 6) if ok else None, "x": round(lo, 6) if ok else None,
                   "p": [decode(fd[2], r.get(fd[0])) for fd in d["fields"]]}
            if key == "trafo":
                kv = DOMAIN.get("KAPASITAS_TRAFO", {}).get(clean(r.get("KAPASITAS_TRAFO")))
                rec["kva"] = num(kv)
            recs.append(rec)
        out["aset"][key] = recs
        out["jenis"][key] = {"label": d["label"], "geom": "child", "fields": [fd[1] for fd in d["fields"]]}
        print(f"  {d['label']:<40} {len(recs):>6}")
    gardu_no_trafo = {g for g in gardu_info} - {t["g"] for t in out["aset"]["trafo"]}
    for g in sorted(gardu_no_trafo):
        qa_add("Gardu tanpa data trafo", "Gardu Distribusi", g, "", gardu_info[g]["s"], gardu_info[g]["f"])

    # ---- garis
    for key, d in LINES.items():
        rows = read_sheet(wb, d["sheet"])
        vtx = collections.defaultdict(list)
        for v in read_sheet(wb, d["vtx"]):
            la, lo = num(v.get("LAT")), num(v.get("LON"))
            if valid_xy(la, lo):
                vtx[clean(v.get("LINE_UID"))].append((num(v.get("SEQ")) or 0, round(la, 6), round(lo, 6)))
        recs = []
        for r in rows:
            nm = clean(r.get(d["name"]))
            f = clean(r.get("PENYULANG"))
            if not f and key == "lvcable":
                g = gardu_info.get(clean(r.get("LOCATION")))
                f = g["f"] if g else ""
            s = sistem_of(f, clean(r.get("OWNER_ASET")))
            pts = [(p[1], p[2]) for p in sorted(vtx.get(nm, []))]
            lg = sum(hav_km(pts[i], pts[i + 1]) for i in range(len(pts) - 1)) if len(pts) > 1 else 0.0
            la = num(r.get(d["len"])) or 0.0
            if len(pts) < 2:
                qa_add("Garis tanpa geometri (vertex)", d["label"], nm, "Tidak ada/kurang vertex di sheet VTX", s, f)
            elif key in ("jtm", "mvcable") and la > 0 and lg > 0.05 and abs(la - lg) / max(la, lg) > 0.25:
                qa_add("Panjang atribut beda >25% dari geometri", d["label"], nm,
                       f"atribut {la:.3f} km vs geometri {lg:.3f} km", s, f)
            recs.append({"n": nm, "f": f, "s": s, "la": round(la, 4), "lg": round(lg, 4),
                         "c": [[p[0], p[1]] for p in pts],
                         "p": [decode(fd[2], r.get(fd[0])) for fd in d["fields"]]})
        out["garis"][key] = recs
        out["jenis"][key] = {"label": d["label"], "geom": "line", "fields": [fd[1] for fd in d["fields"]]}
        print(f"  {d['label']:<40} {len(recs):>6}  (vertex: {sum(len(v) for v in vtx.values())})")

    # ---- penyulang
    fset = collections.OrderedDict()
    for coll in list(out["aset"].values()) + list(out["garis"].values()):
        for r in coll:
            if r.get("f") and not r["f"].startswith("FEEDER COUPLING"):
                fset.setdefault(r["f"], r["s"])
    for f in feeder_src:
        fset.setdefault(f, "lain")
    penyulang = [{"nama": f, "s": s, "sumber": sorted(feeder_src.get(f, []))} for f, s in sorted(fset.items())]

    used = {r["s"] for c in list(out["aset"].values()) + list(out["garis"].values()) for r in c}
    sistem = [{"id": s["id"], "nama": s["nama"], "singkat": s["singkat"]} for s in CFG["sistem"]]
    if "lain" in used:
        sistem.append({"id": "lain", "nama": "Belum terpetakan ke sistem", "singkat": "Belum terpetakan"})

    out.update({
        "meta": {"dibuat": datetime.datetime.now().strftime("%d-%m-%Y %H:%M"), "sumber": XLSX.name,
                 "domain_terisi": any(v for k, m in DOMAIN.items() if isinstance(m, dict) for v in m.values())},
        "sistem": sistem, "penyulang": penyulang,
        "qa_kolom": ["Kategori", "Jenis aset", "Nama aset", "Keterangan", "Sistem", "Penyulang"], "qa": qa,
    })
    OUT.parent.mkdir(parents=True, exist_ok=True)
    js = "window.DIJ=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";"
    OUT.write_text(js, encoding="utf-8")
    print(f"\nPenyulang: {len(penyulang)} | Temuan kualitas data: {len(qa)}")
    for k, v in collections.Counter(q[0] for q in qa).most_common():
        print(f"   - {k}: {v}")
    print(f"Selesai -> {OUT.relative_to(ROOT)}  ({OUT.stat().st_size/1024:.0f} KB)")


if __name__ == "__main__":
    main()
