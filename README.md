# Dashboard Data Induk Jaringan — PLN UP3 Nabire

Dashboard web statis: **HTML + Leaflet (peta) + Chart.js (grafik)**. Data dikonversi dari workbook data induk jaringan (`data_sumber/DIJ_UP3_Nabire.xlsx`, gabungan ekspor GIS + Maximo) oleh skrip Python.
Tidak perlu server, database, atau proses build JavaScript, sehingga bisa di-hosting gratis.

## Struktur folder

```
DASHBOARD DIJ/
├─ data_sumber/
│  └─ DIJ_UP3_Nabire.xlsx       ← sumber data utama (JANGAN ikut diunggah)
├─ update_data.bat              ← klik 2x untuk memperbarui data dashboard
├─ tools/
│  ├─ build_data.py             ← konversi workbook → dashboard/data/data.js
│  └─ config_sistem.json        ← sistem: penyulang, pembangkit, warna; penanda lisdes; alias salah ketik
└─ dashboard/                   ← FOLDER INI SAJA yang di-deploy
   ├─ index.html
   ├─ assets/app.js, style.css
   └─ data/data.js
```

## Halaman

| Rute | Isi |
|---|---|
| `#/all` Keseluruhan | KPI UP3, kartu 4 sistem + lisdes, peta (warna = sistem) |
| `#/nabire` `#/topo` `#/enarotali` `#/sugapa` | Sistem isolated: KPI, peta (warna = penyulang), grafik (JTM, JTR, kapasitas & pembebanan trafo, switching), ringkasan penyulang |
| `#/lisdes` | 5 lokasi Listrik Desa: sistem isolated berdiri sendiri — kapasitas, tahun operasi, unit layanan |

Setiap halaman juga memuat tabel aset (cari, urutkan, unduh CSV, klik baris untuk melihat lokasi di peta) dan daftar temuan kualitas data.

## Memperbarui data

1. Timpa `data_sumber/DIJ_UP3_Nabire.xlsx` dengan versi terbaru (nama file, sheet, dan kolom tetap sama).
   Nama/lokasi file lain bisa diatur di `"sumber"` pada `tools/config_sistem.json`.
2. Klik dua kali `update_data.bat`, atau jalankan `python tools/build_data.py` (butuh `pip install openpyxl`).
3. Buka `dashboard/index.html` untuk memeriksa hasilnya, lalu unggah ulang folder `dashboard/`.

Catatan:
- **Penyulang baru**: tambahkan nama penyulang ke sistemnya di `tools/config_sistem.json`. Penyulang yang belum terdaftar
  otomatis dipetakan ke sistem pembangkit sumbernya (sheet `MVCELL_GI_KIT`).
- **Jalur JTM** disusun dari tiang TM (`KODE_HANTARAN` + `SOURCESTARTMEASURE`).
- **Jalur JTR** digambar dari kolom `VERTEX` sheet JTR (nama tiang TR / gardu di kedua ujung segmen).
  Tiang TM dan tiang TR sama-sama di sheet `TIANG`, dibedakan lewat `SUBCLASS`.
- **Pembebanan trafo** dibaca dari `PEMBEBANANTRAFO` (%) dan `BEBAN_MEDIAN_KVA`.
- Kabel TM/TR (LV Cable) dan STLTM tidak punya koordinat, jadi hanya tampil di tabel.
- **Lisdes**: trafo yang `DESCRIPTION`-nya memuat `DUMMY LISDES` ditampilkan di halaman Lisdes, tidak ikut total trafo sistem.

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
