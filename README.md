# PHYTON

Aplikasi web game **PHYTON** (Arcade Snake Game) berbasis browser yang dibangun menggunakan **HTML5, CSS3, Vanilla JavaScript, Canvas 2D API, Web Audio API, dan LocalStorage** tanpa backend maupun framework eksternal.

## Spesifikasi Utama

* **Arena Permainan**: Kanvas 2D beresolusi tajam (dukungan HiDPI) dengan area bermain yang lega dan responsif mengikuti ukuran layar. Navbar / HUD skor bagian atas dirancang ramping dan ringkas agar tidak mengganggu kenyamanan bermain.
* **Inisialisasi Ular**: Panjang awal ular **6 petak** *(sebelumnya 3 petak, dapat disesuaikan langsung pada `script.js`)* dengan visual segmen membulat bergradasi, mata mengikuti arah gerak, dan pergerakan halus berbasis grid.
* **Mode Bermain & 50 Level per Mode**:
  * **Rendah**: Kurva target skor dan kepadatan tembok halangan ramah pemula (Level 1–50).
  * **Sedang**: Tingkat tantangan menengah dengan pola halangan lebih variatif (Level 1–50).
  * **Sulit**: Kurva target skor tinggi dan kepadatan rintangan paling menantang (Level 1–50).
  * Setiap level memiliki **tema background berbeda** dan **pola tembok halangan (obstacle)** yang berubah secara dinamis serta aman dari posisi spawn awal ular.
* **Mekanisme Permainan**:
  * Kendali 4 arah menggunakan **Arrow Keys** atau **WASD** (berbalik 180 derajat secara instan dalam 1 tick dicegah).
  * Tepi layar bersifat **wrap-around** (ular menembus batas layar dan muncul kembali di sisi berlawanan dalam keadaan tetap hidup).
  * **Game Over** terjadi saat kepala ular menabrak tubuhnya sendiri **atau** menabrak tembok halangan.
  * **Makanan Biasa**: Menambah **+35 poin** dan memperpanjang ular. Hanya 1 makanan aktif pada satu waktu; segera muncul kembali setelah dimakan, dan otomatis berpindah ke petak kosong acak jika tidak dimakan selama **5 detik** (dilengkapi indikator countdown visual).
  * **Makanan Emas**: Menambah **+70 poin** dan muncul otomatis setiap **45 detik** sekali di petak kosong acak dengan efek kilau khusus dan indikator hitung mundur di HUD.
  * Mencapai target skor suatu level memicu transisi **LEVEL UP!** untuk lanjut ke level berikutnya hingga menamatkan Level 50.

## Fitur Tambahan

1. **Sistem Username & Keluar**:
   * Saat pertama kali membuka game (belum ada username di `localStorage`), pengguna diminta mengisi kolom **Username** sebagai nama pemain.
   * Tombol **Keluar** menghapus username dari `localStorage`, menghentikan audio, mencoba menutup tab (`window.close()` dengan fallback), dan memastikan pengguna diminta memasukkan username lagi saat membuka ulang website.
2. **Pause, Resume & Akses Setting di Tengah Game**:
   * Permainan dapat dijeda dan dilanjutkan kapan saja tanpa kehilangan progres.
   * Menu **Setting** dapat dibuka langsung dari layar **Pause** sehingga pemain dapat mengubah suara, tema, atau kecepatan ular tanpa harus keluar dari gameplay maupun menunggu Game Over.
3. **Pengaturan Lengkap (Web Audio API & LocalStorage)**:
   * Seluruh efek suara (makan biasa, makan emas, naik level, Game Over, klik tombol) dan backsound (BGM) disintesis langsung menggunakan **Web Audio API** tanpa file audio eksternal.
   * Slider volume terpisah (0–100%) untuk **SFX Mati**, **Backsound (BGM)**, dan **SFX Makan**.
   * Toggle tema **Mode Gelap (Dark Mode)** dan **Mode Siang (Light Mode)**.
   * Pengaturan **Kecepatan Ular** dengan pilihan skala **1–5**.
   * Seluruh preferensi disimpan otomatis di `localStorage`.
4. **Papan Peringkat Lokal & Statistik Sesi**:
   * Menyimpan riwayat skor tertinggi secara permanen di `localStorage` lengkap dengan peringkat (medali untuk Top 3), Username, Mode, Level tertinggi yang dicapai, Skor Akhir, dan tanggal bermain.
   * Dilengkapi filter tab berdasarkan mode (**Semua**, **Rendah**, **Sedang**, **Sulit**) serta tombol reset data dengan konfirmasi.
5. **Efek Visual & Responsivitas Mobile**:
   * Dilengkapi animasi denyut/kilau makanan, efek partikel saat makan, teks skor melayang (`+35` / `+70`), *screen shake* saat Game Over, serta kontrol sentuh (**D-Pad / swipe**) untuk layar HP dan tablet.

## Struktur Direktori

```text
Snake_Games/
|-- index.html      # Struktur halaman, menu, modal, HUD, dan elemen Canvas
|-- style.css       # Styling modern, tema Gelap/Siang, animasi, dan layout responsif
|-- script.js       # Logika game, audio, 50 level/mode, leaderboard, dan kontrol
`-- README.md       # Dokumentasi proyek
```

## Bahasa Pemrograman

Berdasarkan metadata repositori GitHub:

| Bahasa | Persentase |
| :--- | ---: |
| JavaScript | 64.0% |
| CSS | 22.7% |
| HTML | 13.3% |

## Kontrol Keyboard & Sentuh

* **Arrow Keys / W A S D**: Menggerakkan ular (Atas, Kiri, Bawah, Kanan).
* **P / Space**: Pause atau Resume permainan.
* **D-Pad / Swipe** *(layar sentuh)*: Menggerakkan ular di perangkat mobile/tablet.

## Cara Menjalankan

1. Clone atau unduh repositori ini:
   ```bash
   git clone [https://github.com/JastinSimorangkir-77/Snake_Games.git](https://github.com/JastinSimorangkir-77/Snake_Games.git)
   ```
2. Buka berkas `index.html` langsung melalui browser modern (Chrome, Edge, atau Firefox), atau jalankan menggunakan ekstensi *Live Server* / server statis lokal pada folder `Snake_Games/`.
3. Masukkan **Username** pada layar awal.
4. Pilih menu **Play**, lalu pilih mode (**Rendah**, **Sedang**, atau **Sulit**) untuk mulai bermain.
5. Gunakan menu **Setting** untuk menyesuaikan volume suara, tema gelap/siang, dan kecepatan ular (1–5), atau **Papan Peringkat** untuk melihat rekor skor lokal.

## Kontributor

* **JastinSimorangkir-77**
