# Dashboard Data Induk Jaringan — PLN UP3 Nabire

Dashboard web statis: **HTML + Leaflet (peta) + Chart.js (grafik)**. Data dikonversi dari Excel oleh skrip Python.
Tidak perlu server, database, atau proses build JavaScript, sehingga bisa di-hosting gratis.

## Struktur folder

```
DASHBOARD DIJ/
├─ DATA INDUK JARINGAN.xlsx     ← sumber data (JANGAN ikut diunggah)
├─ update_data.bat              ← klik 2x untuk memperbarui data dashboard
├─ tools/
│  ├─ build_data.py             ← konversi Excel → dashboard/data/data.js
│  ├─ config_sistem.json        ← pemetaan penyulang/ULP → sistem
│  └─ domain_maximo.json        ← arti kode domain Maximo (kapasitas trafo, ukuran penghantar, dll.)
└─ dashboard/                   ← FOLDER INI SAJA yang di-deploy
   ├─ index.html
   ├─ assets/app.js, style.css
   └─ data/data.js
```

## Halaman

`#/all` Keseluruhan · `#/nabire` Nabire Kota · `#/topo` Topo · `#/deiyai` Deiyai/Enarotali · `#/sugapa` Sugapa/Intan Jaya

Setiap halaman berisi:
- KPI aset
- peta: titik aset, garis JTM berwarna per penyulang, kabel TM/TR, STLTM
- grafik
- ringkasan per penyulang
- tabel aset per jenis (cari, urutkan, unduh CSV, klik baris → lokasi di peta)
- daftar temuan kualitas data

## Memperbarui data

1. Ganti/perbarui `DATA INDUK JARINGAN.xlsx` (nama sheet dan kolom tetap sama).
2. Klik dua kali `update_data.bat`, atau jalankan `python tools/build_data.py`.
3. Buka `dashboard/index.html` untuk memeriksa hasilnya, lalu unggah ulang folder `dashboard/`.

**Menambah sistem Topo / Deiyai / Sugapa:** tambahkan data asetnya ke Excel, lalu isi nama penyulang
dan/atau kode `OWNER_ASET` (ULP) sistem tersebut di `tools/config_sistem.json`, kemudian jalankan ulang langkah 2.

**Kapasitas trafo (kVA):** kolom `KAPASITAS_TRAFO` berisi kode domain Maximo (6, 7, 8, …).
Isi arti setiap kode di `tools/domain_maximo.json` (contoh `"8": "100"`). Setelah itu total kVA dan grafik
kapasitas akan tampil dalam kVA. Kolom berkode lainnya juga bisa diisi di file yang sama.

## Deploy gratis

> ⚠️ Data ini memuat koordinat aset jaringan PLN. **Jangan dipublikasikan terbuka.** Pilih opsi dengan pembatasan akses.

### Opsi A (disarankan): Cloudflare Pages + Cloudflare Access, gratis untuk maksimal 50 pengguna
1. Buat akun di dash.cloudflare.com → **Workers & Pages** → **Create** → **Pages** → **Upload assets**.
2. Beri nama proyek (mis. `dij-nabire`), lalu seret **folder `dashboard/`** → Deploy. Situs aktif di `https://dij-nabire.pages.dev`.
3. Batasi akses: **Zero Trust** → **Access** → **Applications** → **Add** → *Self-hosted*, domain `dij-nabire.pages.dev`.
   Policy: *Allow* → *Emails ending in* `@pln.co.id` (atau daftar email tertentu). Pengguna login memakai kode OTP yang dikirim ke email.
4. Untuk update: masuk ke proyek → **Create new deployment** → unggah ulang folder `dashboard/`.

### Opsi B: Netlify Drop
Buka app.netlify.com/drop, lalu seret folder `dashboard/`. Opsi ini cepat, tetapi proteksi password memerlukan paket berbayar,
sehingga situsnya terbuka bagi siapa saja yang mengetahui alamatnya.

### Opsi C: GitHub Pages
Gratis hanya untuk repositori **publik**, sehingga file data ikut terbuka di GitHub. **Tidak disarankan** untuk data aset.

### Opsi D: Lokal / intranet
Salin folder `dashboard/` ke shared folder kantor, lalu buka `index.html` di browser. Cara ini tetap berfungsi tanpa hosting.
