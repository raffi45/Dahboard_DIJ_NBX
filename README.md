# Dashboard Data Induk Jaringan — PLN UP3 Nabire

Dashboard web statis: **HTML + Leaflet (peta) + Chart.js (grafik)**. Data dikonversi dari workbook data induk jaringan (`data_sumber/DIJ_UP3_Nabire.xlsx`, gabungan ekspor GIS + Maximo) oleh skrip Python.
Tidak perlu server, database, atau proses build JavaScript, sehingga bisa di-hosting gratis.

## Struktur folder

```
DASHBOARD DIJ/
├─ data_sumber/
│  └─ DIJ_UP3_Nabire.xlsx       ← sumber data utama, format = template di bawah (JANGAN ikut diunggah)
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
| `#/all` Keseluruhan | KPI UP3, kartu 4 sistem, kartu 5 lisdes (masing-masing terpisah), peta (warna = sistem) |
| `#/nabire` `#/topo` `#/enarotali` `#/sugapa` | Sistem isolated: KPI, peta (warna = penyulang), grafik (JTM, JTR, kapasitas & pembebanan trafo, switching), ringkasan penyulang |
| `#/lisdes-akudiomi` `#/lisdes-masipawa` `#/lisdes-morakama` `#/lisdes-napan` `#/lisdes-siriwo` | Satu halaman per lisdes. Tiap lisdes adalah **sistem isolated tersendiri**: hanya lokasi trafonya yang ditampilkan, tanpa garis/jarak ke jaringan sistem lain dan tanpa digabung dengan lisdes lain |

Setiap halaman juga memuat tabel aset (cari, urutkan, unduh CSV, klik baris untuk melihat lokasi di peta) dan daftar temuan kualitas data.

## Memperbarui data

### Langkah
1. Siapkan workbook baru dengan **nama sheet dan nama kolom yang sama** seperti template di bawah
   (cara termudah: ekspor ulang dari GIS/Maximo dengan format yang sama, atau salin `DIJ_UP3_Nabire.xlsx` lalu ganti isinya).
2. Simpan sebagai `data_sumber/DIJ_UP3_Nabire.xlsx` (timpa file lama). Nama/lokasi lain bisa diatur di `"sumber"` pada `tools/config_sistem.json`.
3. Klik dua kali `update_data.bat`, atau jalankan `python tools/build_data.py` (butuh `pip install openpyxl`).
   Konsol menampilkan rekap per sistem dan jumlah temuan kualitas data. Cocokkan angkanya dengan data sebelumnya.
4. Buka `dashboard/index.html` untuk memeriksa hasilnya, lalu unggah ulang folder `dashboard/` ke hosting.
   Setelah deploy, muat ulang browser dengan **Ctrl+F5** agar `data.js` dan `app.js` lama dari cache tidak terpakai.

### Template data (sheet dan kolom yang dibaca)
Nama kolom tidak peka huruf besar/kecil. Baris pertama = judul kolom. Kolom lain di luar daftar ini boleh ada dan akan diabaikan.

| Sheet | Kolom wajib | Kolom yang ditampilkan |
|---|---|---|
| `GARDU_INDUK` (pembangkit) | `DESCRIPTION`, `LOCATION`, `LATITUDEY`, `LONGITUDEX` | `CITY`, `FORMATTEDADDRESS`, `ASSETCLASSHI`, `OWNER_ASET`, `TH_BUAT` |
| `MVCELL_GI_KIT` | `DESCRIPTION` (`MV CELL KIT 20KV nn <PEMBANGKIT>`), `PENYULANG` | untuk menentukan pembangkit sumber tiap penyulang |
| `GARDU_DISTRIBUSI` | `DESCRIPTION`, `LOCATION`, `PENYULANG`, `LATITUDEY`, `LONGITUDEX`, `INSTALLDATE` | `NAMA_OPERASI`, `TYPE_GARDU_DISTRIBUSI`, `TH_BUAT`, `FORMATTEDADDRESS`, `CITY`, `NO_SLO` |
| `GARDU_HUBUNG` | sama dengan gardu distribusi | `NAMA_OPERASI`, `TYPE_GH`, `TH_BUAT`, `FORMATTEDADDRESS`, `CITY` |
| `TRAFO_DISTRIBUSI` | `DESCRIPTION`, `ASSETNUM`, `LOCATION` (= `DESCRIPTION` gardu), `KAPASITAS_TRAFO` | `BEBAN_MEDIAN_KVA`, `PEMBEBANANTRAFO` (%), `MERK_TRAFO`, `SERIALNUM`, `TH_BUAT`, `VECTOR_GRUP`, `VOLTAGE_LEVEL_SECONDARY` |
| `PHBTR` | `DESCRIPTION`, `ASSETNUM`, `LOCATION` (= gardu) | `JENIS_PHBTR`, `JUMLAH_JURUSAN`, `JUR_AKTIF`, `TH_BUAT` |
| `SWITCHING_MOTORIZED`, `DOUBLE_SWITCHING`, `SWITCHING_MANUAL`, `JOINTING` | `DESCRIPTION`, `ASSETNUM`, `PENYULANG`, `LATITUDEY`, `LONGITUDEX` | nama operasi, tipe, merk, `PARENT` (tiang), `KODE_HANTARAN`, `TH_BUAT` |
| `TIANG` (tiang TM **dan** TR) | `DESCRIPTION` (nama unik, dipakai di `VERTEX`), `SUBCLASS` (`TIANG TM` / `TIANG TR`), `PENYULANG`, `LATITUDEY`, `LONGITUDEX`, `ASSETNUM`, `TUJDNUMBER` | TM: `UKURAN_TIANG`, `JENIS_TIANG`, `KODE_KONSTRUKSI_1`, `CITY`, `KODE_HANTARAN`, `SOURCESTARTMEASURE` · TR: `LOCATION_GARDU`, `STREETADDRESS`, `EARTHING` |
| `JTM` | `DESCRIPTION`, `PENYULANG`, `PANJANG_HANTARAN` (km), `VERTEX` | `JENIS_JTM`, `UKURAN_PENGHANTAR_TM`, `SIRKUIT`, `CONNECT_FROM`, `CONNECT_TO`, `TH_BUAT` |
| `JTR` | `DESCRIPTION`, `PENYULANG` atau `LOCATION_GARDU`, `PANJANG_HANTARAN` (km), `VERTEX` | `TYPE_JTR`, `UKURAN_PENGHANTAR_TR`, `FASA`, `CONNECT_FROM`, `CONNECT_TO` |
| `MVCABLE`, `STLTM`, `LVCABLE` | `DESCRIPTION`, `PENYULANG` (LVCABLE: `LOCATION` = gardu), `PANJANG_HANTARAN` | tanpa koordinat, hanya tampil di tabel |

Aturan pengisian yang penting:
- **Lisdes**: trafo yang `DESCRIPTION`-nya memuat `DUMMY LISDES` (mis. `DUMMY LISDES NAPAN`) otomatis menjadi halaman lisdes tersendiri dan
  tidak ikut total trafo sistem. Lisdes baru cukup ditambahkan sebagai baris trafo dengan penanda itu.
- **Penyulang baru**: tambahkan namanya ke sistemnya di `tools/config_sistem.json`. Penyulang yang belum terdaftar otomatis
  dipetakan ke sistem pembangkit sumbernya (sheet `MVCELL_GI_KIT`). Salah ketik nama penyulang bisa dipetakan lewat `alias_penyulang`.
- Koordinat dalam derajat desimal (WGS84), mis. `-3.36` dan `135.49`. Koordinat kosong atau di luar wilayah Papua dicatat sebagai temuan.
- Tanggal pasang `2000-01-01` dianggap nilai bawaan Maximo dan dicatat sebagai temuan kualitas data.

## Cara sistem membaca garis JTM dan JTR (VERTEX)

GIS/Maximo tidak menyimpan koordinat garis. Yang tersimpan adalah kolom `VERTEX`, yaitu **daftar nama titik yang dilewati segmen,
dipisah titik koma, berurutan dari ujung awal ke ujung akhir**:

```
JTM  SEGMEN-II PERCABANGAN BANDARA
     VERTEX = TIANG TM ANGSN 095;TIANG TM ANGSN 097;TIANG TM ANGSN 098
JTR  SEGMENT 01 LV 01 TR 01 GD NBR002
     VERTEX = GD DIST GDNBR002;TIANG TR NBR002 01 001
```

`tools/build_data.py` lalu:
1. Membuat kamus **nama titik → koordinat** dari semua aset bertitik (`DESCRIPTION` + `LATITUDEY`/`LONGITUDEX` di sheet
   `TIANG`, `GARDU_DISTRIBUSI`, `GARDU_HUBUNG`, `GARDU_INDUK`, dan sheet switching).
2. Memecah `VERTEX` per `;`, mencari koordinat tiap nama, dan menghubungkannya berurutan menjadi satu garis.
   Nama harus **persis sama** dengan `DESCRIPTION` titiknya (termasuk spasi).
3. Bila ada nama yang tidak ditemukan, titik itu dilewati dan dicatat di temuan *"titik VERTEX tidak ditemukan"*.
4. Cadangan untuk JTM yang `VERTEX`-nya kosong: tiang dengan `KODE_HANTARAN` = `DESCRIPTION` segmen dirangkai
   menurut `SOURCESTARTMEASURE`.

Panjang yang ditampilkan adalah `PANJANG_HANTARAN` (atribut). Panjang hasil rangkaian titik dipakai sebagai pembanding:
selisih lebih dari 35% dicatat sebagai temuan.

## Kenapa ada segmen yang tidak tersambung

Satu penyulang dipecah menjadi banyak segmen (induk, percabangan, antar-peralatan switching). Segmen tampak putus bila
titik sambungannya tidak ikut digambar:

- **Tiang sambungan milik segmen induk.** Tiang percabangan (mis. `TIANG TM ANGSN 095`) ber-`KODE_HANTARAN` segmen induk.
  Bila garis hanya dirangkai dari tiang ber-`KODE_HANTARAN` segmen itu sendiri (cara lama), cabang dimulai dari tiang
  pertamanya sendiri sehingga ada celah satu gawang. **Sudah diatasi**: `VERTEX` selalu diawali tiang sambungan
  (= `CONNECT_FROM`), sehingga kini 304 dari 305 segmen JTM bertemu segmen lain di ujungnya.
- **`VERTEX` kosong**: segmen memakai cara cadangan dan bisa terputus seperti di atas. Isi `VERTEX` di GIS.
- **Nama di `VERTEX` tidak cocok** dengan `DESCRIPTION` tiang (salah ketik, spasi ganda, tiang belum diinput, atau tiang tanpa
  koordinat): titik dilewati sehingga garis memendek atau melompat. Perbaiki sesuai daftar temuan di dashboard.
- **Ruas tanpa tiang**: kabel tanah (SKTM/`MV CABLE`), kabel dari pembangkit ke tiang pertama, dan kabel naik ke gardu tidak
  berkoordinat, sehingga ada jarak kecil antara pembangkit/gardu dan garis JTM.
- **JTR** dicatat per gawang (dua titik per segmen). Segmen menyambung di tiang yang sama; celah berarti tiang TR atau
  gardu di ujungnya tidak berkoordinat atau namanya berbeda.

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
