# SIMPADIS — Bagian Jianbang

Aplikasi web responsif untuk pencatatan dan pengelolaan lembar disposisi Bagian Pengkajian dan Pengembangan. Tampilan formulir mengadaptasi kolom pada foto lembar disposisi yang diberikan.

## Fitur

- Tampilan ringkasan: total, baru, diproses, dan selesai.
- Input data surat: nomor agenda, pengirim, nomor/tanggal surat, tanggal dan jam terima.
- Tujuan penerusan, perihal, pilihan pejabat/staf, dan arahan disposisi.
- Catatan Kabagjianbang, catatan Kasijianbang Dik/Lat, serta penyelesaian.
- Pencarian, filter status, ubah, hapus, dan ekspor CSV.
- Cetak lembar disposisi A4.
- Tampilan menyesuaikan layar HP dan PC.
- Mode pratinjau lokal untuk mencoba tampilan sebelum menghubungkan database.
- Mode online bersama menggunakan Supabase Auth + PostgreSQL dengan Row Level Security.

## A. Mode pratinjau

1. Buka `index.html` di browser atau unggah file proyek ke hosting.
2. Jika `config.js` masih kosong, aplikasi berjalan dalam Mode Pratinjau.
3. Data pada mode ini hanya berada di local storage browser/perangkat tersebut. Data tidak tersinkron ke perangkat lain.

## B. Menyiapkan database online gratis di Supabase

1. Buat akun dan proyek di [Supabase](https://supabase.com/). Pilih region yang dekat dengan pengguna, misalnya Singapore bila tersedia.
2. Buka **SQL Editor**, lalu jalankan seluruh isi file `supabase.sql`.
3. Buka **Project Settings → API** (atau bagian API Keys pada dashboard versi terbaru), salin **Project URL** dan **anon/publishable key**.
4. Buka `config.js`, lalu isi:

   ```js
   window.APP_CONFIG = {
     supabaseUrl: "https://PROJECT-ID.supabase.co",
     supabaseAnonKey: "ANON_ATAU_PUBLISHABLE_KEY"
   };
   ```

5. Jangan pernah menggunakan `service_role` key di browser atau mengunggahnya ke GitHub.
6. Di Supabase, buka **Authentication → Settings** dan nonaktifkan pendaftaran pengguna baru (sign-ups), agar orang luar tidak dapat membuat akun sendiri. Setelah itu buka **Authentication → Users** dan buat akun untuk personel yang memang diberi akses. Aplikasi ini tidak menyediakan pendaftaran publik.
7. Setelah konfigurasi terisi, aplikasi akan meminta email dan kata sandi. Pengguna yang berhasil login dapat melihat dan mengelola data bersama.

**Hak akses bawaan:** semua akun yang berhasil login dapat membaca, menambah, mengubah, dan menghapus semua disposisi. Buat akun hanya untuk personel yang berwenang. Bila diperlukan pembatasan hak akses per jabatan/unit, kebijakan RLS perlu disesuaikan sebelum dipakai operasional.

## C. Menerbitkan aplikasi melalui GitHub Pages

1. Buat repository baru di GitHub, misalnya `simpadis-bagjianbang`.
2. Untuk akun GitHub Free, siapkan repository **Public** agar bisa menggunakan GitHub Pages.
3. Unggah semua isi folder proyek ini ke root repository. Pastikan `index.html`, `styles.css`, `app.js`, dan `config.js` berada sejajar di root.
4. Buka **Settings → Pages**.
5. Pada **Build and deployment**, pilih **Deploy from a branch**.
6. Pilih branch `main` dan folder `/(root)`, lalu tekan **Save**.
7. Tunggu proses deployment selesai. GitHub akan menampilkan alamat seperti `https://USERNAME.github.io/simpadis-bagjianbang/`.
8. Bagikan alamat tersebut kepada personel yang diberi akses. Masing-masing login memakai akun yang telah dibuat administrator Supabase.

## Catatan keamanan dan penggunaan

- GitHub Pages menerbitkan situs secara publik. Source code dan konfigurasi URL/anon key dapat terlihat publik. Keamanan data harus ditegakkan di Supabase melalui Auth dan RLS.
- Jangan memasukkan informasi yang diklasifikasikan, rahasia, atau data kedinasan yang dilarang disimpan pada layanan cloud pihak ketiga. Pastikan penggunaan GitHub/Supabase mendapat persetujuan sesuai kebijakan satuan.
- Supabase Free memiliki batas kuota dan proyek dapat dijeda bila tidak aktif dalam periode tertentu. Free tier bukan jaminan layanan operasional dengan SLA atau backup otomatis.
- File CSV dapat digunakan untuk ekspor arsip berkala. Simpan hasil ekspor pada media penyimpanan kedinasan yang disetujui.
- Aplikasi ini merupakan prototipe awal. Lakukan uji coba dengan data contoh, cek kebijakan keamanan, dan validasi format administrasi sebelum digunakan untuk surat kedinasan sebenarnya.
