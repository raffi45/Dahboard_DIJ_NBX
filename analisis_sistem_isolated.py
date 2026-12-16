"""
Analisis sistem kelistrikan terisolasi dari data GIS UP3 Nabire (datagis2.xls)
Metode: klaster spasial tiang TM + pembangkit (radius 400 m), lalu alokasi gardu/trafo
ke sistem terdekat. Hasil: rekap per sistem, per penyulang, dan daftar Lisdes (trafo dummy).

Cara pakai (di VS Code / terminal):
    pip install pandas xlrd scipy openpyxl
    python analisis_sistem_isolated.py datagis2.xls
Output: rekap_sistem_isolated.xlsx
"""
import sys
import numpy as np
import pandas as pd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

SRC = sys.argv[1] if len(sys.argv) > 1 else "datagis2.xls"
RADIUS_M = 400  # gawang terpanjang terdeteksi 333 m

x = pd.ExcelFile(SRC)
tiang = x.parse("TIANG")
gi = x.parse("GARDU_INDUK")
gd = x.parse("GARDU_DISTRIBUSI")
tr = x.parse("TRAFO_DISTRIBUSI")
jtm = x.parse("JTM")
mvc = x.parse("MVCABLE")

# --- 1. Gabungkan tiang TM + pembangkit sebagai titik ---
pts = pd.concat(
    [
        tiang[["description", "penyulang", "city", "latitudey", "longitudex"]],
        gi[["description", "city", "latitudey", "longitudex"]].assign(penyulang="PEMBANGKIT"),
    ],
    ignore_index=True,
)
lat0 = pts.latitudey.mean()


def proj(df):
    """Proyeksi sederhana derajat -> meter."""
    return np.c_[
        (df.longitudex - 135) * 111320 * np.cos(np.radians(lat0)),
        df.latitudey * 110574,
    ]


X = proj(pts)
pairs = cKDTree(X).query_pairs(RADIUS_M, output_type="ndarray")
n = len(X)
_, lab = connected_components(
    coo_matrix((np.ones(len(pairs)), (pairs[:, 0], pairs[:, 1])), shape=(n, n)), directed=False
)
pts["klaster"] = lab

# --- 2. Beri nama sistem berdasarkan pembangkit di dalam klaster ---
nama = {}
for c, g in pts.groupby("klaster"):
    kit = g[g.penyulang == "PEMBANGKIT"].description.tolist()
    if "PLTD KOTA" in kit:
        nama[c] = "SISTEM NABIRE"
    elif "PLTD TOPO" in kit:
        nama[c] = "SISTEM TOPO"
    elif "PLTD DEIYAI" in kit:
        nama[c] = "SISTEM ENAROTALI (DEIYAI-DOGIYAI-PANIAI)"
    elif "PLTD SUGAPA" in kit:
        nama[c] = "SISTEM SUGAPA"
    else:
        nama[c] = f"KLASTER TANPA PEMBANGKIT #{c} ({len(g)} tiang)"
pts["sistem"] = pts.klaster.map(nama)

# --- 3. Alokasi gardu & trafo ke sistem terdekat ---
tree = cKDTree(X)
for df in (gd, tr):
    d, i = tree.query(proj(df))
    df["sistem"] = pts.sistem.values[i]
    df["jarak_ke_tiang_m"] = d.round(0)
tr["kva"] = pd.to_numeric(tr.kapasitas_trafo, errors="coerce")
is_dummy = tr.description.str.contains("DUMMY", na=False)
lisdes = tr[is_dummy].copy()
tr_grid = tr[~is_dummy]

# --- 4. Penyulang -> sistem (mayoritas tiang) ---
f2s = pts[pts.penyulang != "PEMBANGKIT"].groupby("penyulang").sistem.agg(lambda s: s.mode()[0])
jtm["sistem"] = jtm.penyulang.map(f2s)
mvc["sistem"] = mvc.penyulang.map(f2s)
poles = pts[pts.penyulang != "PEMBANGKIT"]

# --- 5. Rekap per sistem ---
rows = []
for s in sorted(poles.sistem.unique()):
    p = poles[poles.sistem == s]
    rows.append(
        {
            "Sistem": s,
            "Pembangkit": ", ".join(pts[(pts.sistem == s) & (pts.penyulang == "PEMBANGKIT")].description),
            "Kabupaten": ", ".join(sorted(p.city.dropna().unique())),
            "Jumlah Penyulang": p.penyulang.nunique(),
            "Penyulang": ", ".join(sorted(p.penyulang.unique())),
            "Tiang TM": len(p),
            "JTM (kms)": round(jtm[jtm.sistem == s].panjang_hantaran.sum() + mvc[mvc.sistem == s].panjang_hantaran.sum(), 2),
            "Gardu": int((gd.sistem == s).sum()),
            "Trafo": int((tr_grid.sistem == s).sum()),
            "kVA Terpasang": int(tr_grid[tr_grid.sistem == s].kva.sum()),
        }
    )
rekap_sistem = pd.DataFrame(rows)

# --- 6. Rekap per penyulang ---
per_feeder = poles.groupby(["sistem", "penyulang"]).size().rename("Tiang TM").reset_index()
per_feeder["JTM (kms)"] = per_feeder.penyulang.map(jtm.groupby("penyulang").panjang_hantaran.sum()).round(2)
per_feeder["Gardu"] = per_feeder.penyulang.map(gd.groupby("penyulang").size())
per_feeder["kVA"] = per_feeder.penyulang.map(tr_grid.groupby("penyulang").kva.sum())

# --- 7. Lisdes: jarak ke sistem terdekat ---
lis_rows = []
for _, r in lisdes.iterrows():
    p = proj(pd.DataFrame([r]))
    jarak = {s: cKDTree(X[pts.sistem == s]).query(p)[0][0] / 1000 for s in rekap_sistem.Sistem}
    s_near = min(jarak, key=jarak.get)
    lis_rows.append(
        {
            "Lokasi": r.description.replace("DUMMY LISDES ", "Lisdes "),
            "Alamat": r.get("formattedaddress"),
            "Kode GIS": r.location,
            "Kapasitas (kVA)": r.kapasitas_trafo,
            "Tegangan (kV)": r.voltage_level,
            "Lat": round(r.latitudey, 5),
            "Lon": round(r.longitudex, 5),
            "Beroperasi": r.installdate,
            "Sistem Terdekat": s_near,
            "Jarak (km)": round(jarak[s_near], 1),
        }
    )
rekap_lisdes = pd.DataFrame(lis_rows)

# --- 8. Simpan ---
out = "rekap_sistem_isolated.xlsx"
with pd.ExcelWriter(out) as w:
    rekap_sistem.to_excel(w, "Rekap Sistem", index=False)
    per_feeder.to_excel(w, "Per Penyulang", index=False)
    rekap_lisdes.to_excel(w, "Lisdes", index=False)
    gd.to_excel(w, "Gardu per Sistem", index=False)
    tr.to_excel(w, "Trafo per Sistem", index=False)

pd.set_option("display.width", 250)
print(rekap_sistem.drop(columns="Penyulang").to_string(index=False))
print()
print(rekap_lisdes.to_string(index=False))
print(f"\nTersimpan: {out}")
