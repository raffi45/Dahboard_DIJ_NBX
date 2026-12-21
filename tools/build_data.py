"""
build_data.py — Konversi data induk jaringan (ekspor GIS/Maximo UP3 Nabire) -> dashboard/data/data.js

Cara pakai (dari folder proyek):
    python tools/build_data.py
    python tools/build_data.py "path/ke/file.xlsx"

Butuh: openpyxl (pip install openpyxl). File .xls lama juga bisa dibaca bila xlrd terpasang.
Hasil: dashboard/data/data.js  (window.DIJ = {...}): bisa dibuka langsung (file://) maupun di-hosting statis.

Catatan sumber:
- Jalur JTM & JTR dibaca dari kolom VERTEX: daftar nama titik (tiang/gardu) dipisah ';' dari ujung awal
  ke ujung akhir; tiap nama dicocokkan ke DESCRIPTION titik yang berkoordinat.
- Bila VERTEX JTM kosong, jalur disusun dari tiang ber-KODE_HANTARAN segmen itu, urut SOURCESTARTMEASURE.
- Kabel TM/TR dan STLTM tidak punya koordinat, jadi hanya tampil di tabel.
- Pemetaan sistem & lisdes diatur di tools/config_sistem.json.
"""
import json, math, sys, datetime, collections, re, functools
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "tools" / "config_sistem.json").read_text(encoding="utf-8"))
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / CFG.get("sumber", "data_sumber/DIJ_UP3_Nabire.xlsx")
OUT = ROOT / "dashboard" / "data" / "data.js"

LAT_RANGE, LON_RANGE = (-10.0, 0.5), (129.0, 141.5)  # batas wajar wilayah Papua
DATE_2000 = datetime.date(2000, 1, 1)  # tanggal bawaan/placeholder di Maximo

# ---------------------------------------------------------------- definisi jenis aset
# fields: (kolom, label tampilan). "where": saring baris sheet (mis. TIANG berisi tiang TM & TR).
is_tr = lambda r: clean(r.get("subclass")).upper() == "TIANG TR"
POINTS = {
    "kit": dict(sheet="GARDU_INDUK", label="Pembangkit", id="location",
                fields=[("city", "Kabupaten"), ("formattedaddress", "Alamat"), ("assetclasshi", "Kelas"),
                        ("owner_aset", "ULP"), ("th_buat", "Tahun")]),
    "gardu": dict(sheet="GARDU_DISTRIBUSI", label="Gardu Distribusi", id="location",
                  fields=[("nama_operasi", "Nama operasi"), ("type_gardu_distribusi", "Tipe gardu"), ("th_buat", "Tahun"),
                          ("formattedaddress", "Alamat"), ("city", "Kabupaten"), ("no_slo", "No. SLO")]),
    "gh": dict(sheet="GARDU_HUBUNG", label="Gardu Hubung", id="location",
               fields=[("nama_operasi", "Nama operasi"), ("type_gh", "Tipe"), ("th_buat", "Tahun"),
                       ("formattedaddress", "Alamat"), ("city", "Kabupaten")]),
    "lbs": dict(sheet="SWITCHING_MOTORIZED", label="LBS / Recloser", id="assetnum",
                fields=[("nama_operasi", "Nama operasi"), ("type_switch_motorized", "Tipe"), ("merk_switching", "Merk"),
                        ("parent", "Tiang"), ("kode_hantaran", "Segmen"), ("th_buat", "Tahun")]),
    "dsw": dict(sheet="DOUBLE_SWITCHING", label="LBS 3-way", id="assetnum",
                fields=[("nama_operasi", "Nama operasi"), ("type", "Tipe"), ("merk_double_switching", "Merk"),
                        ("parent", "Tiang"), ("th_buat", "Tahun")]),
    "co": dict(sheet="SWITCHING_MANUAL", label="CO / DS / LBS manual", id="assetnum",
               fields=[("subclass", "Jenis"), ("nama_operasi", "Nama operasi"), ("manufacturer", "Pabrikan"),
                       ("parent", "Tiang"), ("kode_hantaran", "Segmen"), ("th_buat", "Tahun")]),
    "jointing": dict(sheet="JOINTING", label="Jointing", id="assetnum",
                     fields=[("type_jointing", "Tipe"), ("merk", "Merk"), ("parent", "Segmen"), ("formattedaddress", "Alamat")]),
    "tiang": dict(sheet="TIANG", label="Tiang TM", id="tujdnumber", where=lambda r: not is_tr(r),
                  fields=[("ukuran_tiang", "Ukuran"), ("jenis_tiang", "Jenis"), ("kode_konstruksi_1", "Konstruksi"),
                          ("city", "Kabupaten"), ("kode_hantaran", "Segmen")]),
    "tiangtr": dict(sheet="TIANG", label="Tiang TR", id="assetnum", where=is_tr,
                    fields=[("jenis_tiang", "Jenis"), ("location_gardu", "Gardu"), ("streetaddress", "Kelurahan / jalan"),
                            ("formattedaddress", "Distrik"), ("earthing", "Pembumian"), ("kode_hantaran", "Segmen")]),
}
TIANG_KEYS = ("tiang", "tiangtr")
CHILDREN = {
    "trafo": dict(sheet="TRAFO_DISTRIBUSI", label="Trafo Distribusi", id="assetnum",
                  fields=[("kapasitas_trafo", "Kapasitas (kVA)"), ("beban_median_kva", "Beban median (kVA)"),
                          ("pembebanantrafo", "Pembebanan (%)"), ("merk_trafo", "Merk"), ("serialnum", "No. seri"),
                          ("th_buat", "Tahun"), ("vector_grup", "Vektor grup"), ("voltage_level_secondary", "Tegangan sekunder (kV)")]),
    "phbtr": dict(sheet="PHBTR", label="PHB-TR", id="assetnum",
                  fields=[("jenis_phbtr", "Jenis"), ("jumlah_jurusan", "Jml jurusan"), ("jur_aktif", "Jurusan aktif"), ("th_buat", "Tahun")]),
}
LINES = {
    "jtm": dict(sheet="JTM", label="JTM (SUTM)",
                fields=[("jenis_jtm", "Jenis penghantar"), ("ukuran_penghantar_tm", "Ukuran (mm²)"), ("sirkuit", "Sirkuit"),
                        ("connect_from", "Dari"), ("connect_to", "Ke"), ("th_buat", "Tahun")]),
    "jtr": dict(sheet="JTR", label="JTR (SUTR)",
                fields=[("type_jtr", "Jenis penghantar"), ("ukuran_penghantar_tr", "Ukuran (mm²)"), ("fasa", "Fasa"),
                        ("location_gardu", "Gardu"), ("connect_from", "Dari"), ("connect_to", "Ke")]),
    "mvcable": dict(sheet="MVCABLE", label="Kabel TM (SKTM)",
                    fields=[("jenis_mvcable", "Jenis"), ("ukuran_penghantar_tm", "Ukuran (mm²)"),
                            ("connect_from", "Dari"), ("connect_to", "Ke")]),
    "stltm": dict(sheet="STLTM", label="STLTM (pelanggan TM)",
                  fields=[("connect_from", "Dari"), ("connect_to", "Ke (pelanggan)"), ("parent", "Tiang")]),
    "lvcable": dict(sheet="LVCABLE", label="Kabel TR (LV Cable)",
                    fields=[("location", "Gardu"), ("ukuran_penghantar_lv", "Ukuran (mm²)"),
                            ("connect_from", "Dari"), ("connect_to", "Ke")]),
}


# ---------------------------------------------------------------- pembaca workbook (.xlsx / .xls)
class Workbook:
    def __init__(self, path):
        self.xls = path.suffix.lower() == ".xls"
        if self.xls:
            import xlrd
            self.book = xlrd.open_workbook(str(path), on_demand=True)
            self.names = self.book.sheet_names()
        else:
            import openpyxl
            self.book = openpyxl.load_workbook(str(path), read_only=True, data_only=True)
            self.names = self.book.sheetnames

    def rows(self, name):
        if self.xls:
            import xlrd
            sh = self.book.sheet_by_name(name)
            it = ([xlrd.xldate_as_datetime(v, self.book.datemode) if c.ctype == xlrd.XL_CELL_DATE else v
                   for c, v in zip(sh.row(i), sh.row_values(i))] for i in range(sh.nrows))
        else:
            it = self.book[name].iter_rows(values_only=True)
        return it


BOOK = None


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


def is_default_date(v):
    return isinstance(v, datetime.datetime) and v.date() == DATE_2000


@functools.lru_cache(maxsize=None)
def read_sheet(name):
    if name not in BOOK.names:
        print(f"  ! sheet '{name}' tidak ada, dilewati")
        return ()
    it = BOOK.rows(name)
    head = [clean(h).lower() for h in next(it, [])]
    return tuple(dict(zip(head, vals)) for vals in it if any(v not in (None, "") for v in vals))


def valid_xy(la, lo):
    return la is not None and lo is not None and LAT_RANGE[0] <= la <= LAT_RANGE[1] and LON_RANGE[0] <= lo <= LON_RANGE[1]


def hav_km(a, b):
    R = 6371.0088
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


def natkey(s):
    return [int(t) if t.isdigit() else t for t in re.split(r"(\d+)", s)]


# ---------------------------------------------------------------- pemetaan sistem
ALIAS = {k.upper(): v.upper() for k, v in CFG.get("alias_penyulang", {}).items()}
FEEDER2SYS, KIT2SYS = {}, {}
for s in CFG["sistem"]:
    for p in s.get("penyulang", []):
        FEEDER2SYS[p.strip().upper()] = s["id"]
    for k in s.get("pembangkit", []):
        KIT2SYS[k.strip().upper()] = s["id"]
LIS = CFG.get("lisdes", {"id": "lisdes", "nama": "Listrik Desa", "singkat": "Lisdes", "penanda": "DUMMY LISDES"})


def main():
    global BOOK
    print(f"Membaca {SRC.name} ...")
    BOOK = Workbook(SRC)
    qa = []
    out = {"aset": {}, "garis": {}, "jenis": {}}

    def qa_add(kat, jenis, nama, ket, s="lain", f=""):
        qa.append([kat, jenis, nama, ket, s, f])

    def feeder(r, label, nama):
        f = clean(r.get("penyulang")).upper()
        if f in ALIAS:
            qa_add("Nama penyulang salah ketik", label, nama, f"'{f}' dibaca sebagai '{ALIAS[f]}'", FEEDER2SYS.get(ALIAS[f], "lain"), ALIAS[f])
            f = ALIAS[f]
        return f

    # ---- pembangkit sumber tiap penyulang (MV cell KIT)
    feeder_src = collections.defaultdict(set)
    for c in read_sheet("MVCELL_GI_KIT"):
        f = clean(c.get("penyulang")).upper()
        f = ALIAS.get(f, f)
        if not f or f.startswith("FEEDER COUPLING"):
            continue
        kit = re.sub(r"^MV CELL KIT 20KV \d+\s+", "", clean(c.get("description")).upper())
        feeder_src[f].add(kit)

    def sistem_of(f):
        if f in FEEDER2SYS:
            return FEEDER2SYS[f]
        for k in feeder_src.get(f, ()):
            if k in KIT2SYS:
                return KIT2SYS[k]
        for k, s in KIT2SYS.items():  # mis. 'FEEDER COUPLING TO ENGINE PLTD KOTA'
            if k in f:
                return s
        return "lain"

    def rec_props(d, r):
        return [clean(r.get(c)) for c, _ in d["fields"]]

    # ---- titik
    gardu_info = {}
    node_xy = {}  # nama tiang / gardu -> (lat, lon), untuk merangkai JTR
    for key, d in POINTS.items():
        recs = []
        for r in read_sheet(d["sheet"]):
            if d.get("where") and not d["where"](r):
                continue
            nm = clean(r.get("description"))
            if key == "kit":
                f, s = "", KIT2SYS.get(nm.upper(), "lain")
            else:
                f = feeder(r, d["label"], nm)
                if not f and key == "tiangtr":
                    g = gardu_info.get(clean(r.get("location_gardu")))
                    f = g["f"] if g else ""
                s = sistem_of(f)
            la, lo = num(r.get("latitudey")), num(r.get("longitudex"))
            ok = valid_xy(la, lo)
            if not ok:
                qa_add("Koordinat kosong/di luar wilayah", d["label"], nm, f"{clean(r.get('latitudey'))}, {clean(r.get('longitudex'))}", s, f)
            if key not in TIANG_KEYS and key != "kit":
                if is_default_date(r.get("installdate")):
                    qa_add("Tanggal pasang bawaan 2000-01-01", d["label"], nm, "kemungkinan placeholder, perlu verifikasi", s, f)
                if clean(r.get("assetnum") or r.get("tujdnumber")) in ("ASET BARU", ""):
                    qa_add("Nomor aset belum terbit (ASET BARU)", d["label"], nm, "ASSETNUM/TUJDNUMBER kosong", s, f)
                if not f:
                    qa_add("Penyulang kosong", d["label"], nm, "", s, f)
            rec = {"n": nm, "id": clean(r.get(d["id"])), "f": f, "s": s,
                   "y": round(la, 6) if ok else None, "x": round(lo, 6) if ok else None, "p": rec_props(d, r)}
            if key in TIANG_KEYS:
                rec["seg"] = clean(r.get("kode_hantaran"))
                rec["m"] = num(r.get("sourcestartmeasure")) or 0.0
                rec["an"] = clean(r.get("assetnum"))
            recs.append(rec)
            if ok:
                node_xy[nm] = (la, lo)
            if key == "gardu":
                gardu_info[nm] = rec
        out["aset"][key] = recs
        out["jenis"][key] = {"label": d["label"], "geom": "point", "fields": [fd[1] for fd in d["fields"]]}
        print(f"  {d['label']:<34} {len(recs):>6}")

    # pembangkit: penyulang keluar
    for k in out["aset"]["kit"]:
        k["out"] = sorted(f for f, ks in feeder_src.items() if k["n"].upper() in ks)

    # ---- trafo & phbtr (lisdes dipisah)
    lisdes = []
    for key, d in CHILDREN.items():
        recs = []
        for r in read_sheet(d["sheet"]):
            nm = clean(r.get("description"))
            if key == "trafo" and LIS["penanda"] in nm.upper():
                lisdes.append(r)
                continue
            par = clean(r.get("location"))
            g = gardu_info.get(par)
            f = feeder(r, d["label"], nm) or (g["f"] if g else "")
            s = sistem_of(f)
            la, lo = num(r.get("latitudey")), num(r.get("longitudex"))
            ok = valid_xy(la, lo)
            if not ok and g:
                la, lo, ok = g["y"], g["x"], g["y"] is not None
            if not g:
                qa_add("Tidak terhubung ke gardu", d["label"], nm, f"LOCATION '{par}' tidak ditemukan", s, f)
            if is_default_date(r.get("installdate")):
                qa_add("Tanggal pasang bawaan 2000-01-01", d["label"], nm, "kemungkinan placeholder, perlu verifikasi", s, f)
            rec = {"n": nm, "id": clean(r.get(d["id"])), "g": par, "f": f, "s": s,
                   "y": round(la, 6) if ok else None, "x": round(lo, 6) if ok else None, "p": rec_props(d, r)}
            if key == "trafo":
                rec["kva"] = num(r.get("kapasitas_trafo"))
                rec["bbn"] = num(r.get("pembebanantrafo"))
                if rec["kva"] is None:
                    qa_add("Kapasitas trafo kosong", d["label"], nm, "", s, f)
            recs.append(rec)
        out["aset"][key] = recs
        out["jenis"][key] = {"label": d["label"], "geom": "child", "fields": [fd[1] for fd in d["fields"]]}
        print(f"  {d['label']:<34} {len(recs):>6}")
    for g in sorted(set(gardu_info) - {t["g"] for t in out["aset"]["trafo"]}):
        qa_add("Gardu tanpa data trafo", "Gardu Distribusi", g, "", gardu_info[g]["s"], gardu_info[g]["f"])

    # ---- garis: JTM disusun dari tiang, JTR dari VERTEX
    geo_src = {"jtm": collections.Counter(), "jtr": collections.Counter()}
    by_seg = collections.defaultdict(list)
    for t in out["aset"]["tiang"]:
        if t["y"] is not None:
            by_seg[t["seg"]].append(t)
    for key, d in LINES.items():
        recs = []
        for r in read_sheet(d["sheet"]):
            nm = clean(r.get("description"))
            f = feeder(r, d["label"], nm)
            if not f and key in ("lvcable", "jtr"):
                par = clean(r.get("location_gardu") or r.get("location"))
                g = gardu_info.get(par)
                f = g["f"] if g else ""
                if not g:
                    qa_add("Tidak terhubung ke gardu", d["label"], nm, f"LOCATION '{par}' tidak ditemukan", "lain", "")
            s = sistem_of(f)
            la = num(r.get("panjang_hantaran")) or 0.0
            pts, src = [], ""
            vtx = [v.strip() for v in clean(r.get("vertex")).split(";") if v.strip()]
            if key in ("jtm", "jtr") and vtx:
                # VERTEX = urutan nama titik (tiang/gardu) dari ujung awal ke ujung akhir segmen.
                # Titik pertama JTM = tiang percabangan milik segmen induk, sehingga segmen tersambung.
                hilang = [v for v in vtx if v not in node_xy]
                for v in vtx:
                    if v in node_xy:
                        p = (round(node_xy[v][0], 6), round(node_xy[v][1], 6))
                        if not pts or pts[-1] != p:
                            pts.append(p)
                src = "vertex"
                if hilang:
                    qa_add(f"{'JTM' if key == 'jtm' else 'JTR'}: titik VERTEX tidak ditemukan", d["label"], nm,
                           f"{len(hilang)} titik tanpa koordinat: {', '.join(hilang[:5])}{' …' if len(hilang) > 5 else ''}", s, f)
            if key == "jtm" and len(pts) < 2:
                # cadangan bila VERTEX kosong: rangkai tiang ber-KODE_HANTARAN segmen ini, urut SOURCESTARTMEASURE
                pts = []
                ps = sorted(by_seg.get(nm, []), key=lambda t: (t["m"], natkey(t["n"])))
                for t in ps:
                    p = (round(t["y"], 5), round(t["x"], 5))
                    if not pts or pts[-1] != p:
                        pts.append(p)
                src = "kode_hantaran"
                # ruas kabel tanah yang tercatat di sheet JTM memang tidak bertiang
                if len(pts) < 2 and not nm.upper().startswith("MV CABLE"):
                    qa_add("JTM tanpa rangkaian tiang", d["label"], nm, f"VERTEX kosong · {len(ps)} tiang ber-KODE_HANTARAN segmen ini", s, f)
            if key == "jtr" and len(pts) < 2:
                qa_add("JTR tanpa koordinat ujung", d["label"], nm, "VERTEX kosong atau titik tidak ditemukan", s, f)
            if key in ("jtm", "jtr"):
                geo_src[key][src or "-"] += 1
            lg = sum(hav_km(pts[i], pts[i + 1]) for i in range(len(pts) - 1)) if len(pts) > 1 else 0.0
            if key == "jtm" and la > 0.1 and lg > 0.1 and abs(la - lg) / max(la, lg) > 0.35:
                qa_add("Panjang atribut beda >35% dari rangkaian tiang", d["label"], nm,
                       f"atribut {la:.3f} km vs rangkaian tiang {lg:.3f} km", s, f)
            rec = {"n": nm, "f": f, "s": s, "la": round(la, 4), "lg": round(lg, 4), "c": [list(p) for p in pts], "p": rec_props(d, r)}
            if key == "jtr":
                rec["g"] = clean(r.get("location_gardu") or r.get("location"))
            recs.append(rec)
        out["garis"][key] = recs
        out["jenis"][key] = {"label": d["label"], "geom": "line", "fields": [fd[1] for fd in d["fields"]]}
        drawn = sum(1 for r in recs if len(r["c"]) > 1)
        print(f"  {d['label']:<34} {len(recs):>6}" + (f"  (tergambar di peta: {drawn}; sumber geometri: {dict(geo_src[key])})" if key in ("jtm", "jtr") else ""))

    # ringkas: tiang belum bernomor aset, per penyulang (satu baris per penyulang)
    for key in TIANG_KEYS:
        lab = POINTS[key]["label"]
        nob = collections.Counter((t["s"], t["f"]) for t in out["aset"][key] if t["an"] in ("ASET BARU", ""))
        for (s, f), n in sorted(nob.items()):
            qa_add("Nomor aset tiang belum terbit", lab, f"{n} tiang", "ASSETNUM = ASET BARU", s, f)
        for t in out["aset"][key]:  # buang kolom bantu agar data.js ringkas
            t.pop("m"); t.pop("an"); t.pop("seg")
            t["y"] = round(t["y"], 5) if t["y"] is not None else None
            t["x"] = round(t["x"], 5) if t["x"] is not None else None

    # ---- Lisdes: sistem isolated berdiri sendiri (tidak dihubungkan ke jaringan JTM)
    lis_recs = []
    for r in lisdes:
        la, lo = num(r.get("latitudey")), num(r.get("longitudex"))
        ok = valid_xy(la, lo)
        nm = clean(r.get("description")).upper().replace(LIS["penanda"], "").strip().title()
        lis_recs.append({
            "n": f"Lisdes {nm}", "id": clean(r.get("location")), "f": "", "s": LIS["id"],
            "y": round(la, 6) if ok else None, "x": round(lo, 6) if ok else None,
            "kva": num(r.get("kapasitas_trafo")),
            "p": [clean(r.get("formattedaddress")), clean(r.get("kapasitas_trafo")), clean(r.get("voltage_level")),
                  clean(r.get("installdate")), clean(r.get("merk_trafo")), clean(r.get("city")), clean(r.get("owner_aset"))],
        })
    lis_recs.sort(key=lambda r: r["n"])
    out["aset"]["lisdes"] = lis_recs
    out["jenis"]["lisdes"] = {"label": "Lisdes", "geom": "point",
                              "fields": ["Alamat", "Kapasitas (kVA)", "Tegangan (kV)", "Beroperasi", "Merk trafo", "Kabupaten", "ULP"]}
    print(f"  {'Lisdes (trafo dummy)':<34} {len(lis_recs):>6}")

    # ---- penyulang
    fset = {}
    for coll in list(out["aset"].values()) + list(out["garis"].values()):
        for r in coll:
            if r.get("f"):
                fset.setdefault(r["f"], r["s"])
    for f in feeder_src:
        fset.setdefault(f, sistem_of(f))
    # penyulang coupling = penghubung bus di dalam pembangkit, bukan penyulang distribusi
    penyulang = [{"nama": f, "s": s, "sumber": sorted(feeder_src.get(f, []))} for f, s in sorted(fset.items())
                 if not f.startswith("FEEDER COUPLING")]

    # ---- sistem (+ kabupaten dari tiang TM)
    kab = collections.defaultdict(collections.Counter)
    for t in out["aset"]["tiang"]:
        if t["p"][3]:
            kab[t["s"]][t["p"][3]] += 1
    sistem = []
    for s in CFG["sistem"]:
        sistem.append({"id": s["id"], "nama": s["nama"], "singkat": s["singkat"], "wilayah": s.get("wilayah", ""),
                       "warna": s.get("warna", "#64748b"), "kab": [k for k, _ in kab[s["id"]].most_common()],
                       "kit": [k["n"] for k in out["aset"]["kit"] if k["s"] == s["id"]]})
    used = {r["s"] for c in list(out["aset"].values()) + list(out["garis"].values()) for r in c}
    if "lain" in used:
        sistem.append({"id": "lain", "nama": "Belum terpetakan ke sistem", "singkat": "Belum terpetakan", "wilayah": "",
                       "warna": "#64748b", "kab": [], "kit": []})

    out.update({
        "meta": {"dibuat": datetime.datetime.now().strftime("%d-%m-%Y %H:%M"), "sumber": SRC.name},
        "sistem": sistem,
        "lisdes": {"id": LIS["id"], "nama": LIS["nama"], "singkat": LIS.get("singkat", "Lisdes"), "warna": LIS.get("warna", "#e09a00")},
        "penyulang": penyulang,
        "qa_kolom": ["Kategori", "Jenis aset", "Nama aset", "Keterangan", "Sistem", "Penyulang"], "qa": qa,
    })
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("window.DIJ=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";", encoding="utf-8")

    # ---- ringkasan konsol
    print("\nRekap per sistem:")
    print(f"  {'Sistem':<20}{'Penyulang':>10}{'JTM kms':>10}{'JTR kms':>10}{'Gardu':>8}{'Trafo':>8}{'kVA':>9}{'Tiang TM':>10}{'Tiang TR':>10}")
    for s in sistem:
        f = lambda k: [r for r in (out["aset"].get(k) or out["garis"].get(k) or []) if r["s"] == s["id"]]
        print(f"  {s['singkat']:<20}{sum(1 for p in penyulang if p['s'] == s['id']):>10}{sum(r['la'] for r in f('jtm')):>10.2f}"
              f"{sum(r['la'] for r in f('jtr')):>10.2f}{len(f('gardu')):>8}{len(f('trafo')):>8}{sum(r['kva'] or 0 for r in f('trafo')):>9.0f}"
              f"{len(f('tiang')):>10}{len(f('tiangtr')):>10}")
    tb = [t["bbn"] for t in out["aset"]["trafo"] if t["bbn"] is not None]
    print(f"\nPembebanan trafo: {len(tb)} berdata · >80%: {sum(1 for v in tb if v > 80)} · >100%: {sum(1 for v in tb if v > 100)}")
    print("\nLisdes:")
    for r in lis_recs:
        print(f"  {r['n']:<22} {r['kva'] or 0:>5.0f} kVA  beroperasi {r['p'][3] or '-'}")
    print(f"\nPenyulang: {len(penyulang)} | Temuan kualitas data: {len(qa)}")
    for k, v in collections.Counter(q[0] for q in qa).most_common():
        print(f"   - {k}: {v}")
    print(f"Selesai -> {OUT.relative_to(ROOT)}  ({OUT.stat().st_size/1024:.0f} KB)")


if __name__ == "__main__":
    main()
