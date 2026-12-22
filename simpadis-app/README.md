# SIMPADIS — Bagian Jianbang

Aplikasi web responsif untuk pencatatan dan pengelolaan lembar disposisi Bagian Pengkajian dan Pengembangan. Tampilan formulir mengadaptasi lembar disposisi pada foto yang diberikan.

## Fitur

- Ringkasan jumlah disposisi: baru, diproses, dan selesai.
- Input surat masuk dan penerusan disposisi.
- Pilihan pejabat/staf dan arahan disposisi.
- Catatan Kabagjianbang, Kasijianbang Dik/Lat, dan penyelesaian.
- Pencarian, filter status, ubah, hapus, ekspor CSV, dan cetak A4.
- Tampilan responsif untuk PC dan HP.
- Pendaftaran akun mandiri dengan status menunggu persetujuan admin.
- Login email/kata sandi dan database bersama melalui Supabase.

## 1. Menyiapkan Supabase (database dan akun)

1. Buat akun dan proyek di [Supabase](https://supabase.com/). Pilih region terdekat yang tersedia, misalnya Singapore.
2. Di dashboard Supabase, buka **SQL Editor → New query**. Salin seluruh isi file `supabase.sql`, lalu tekan **Run**. Skrip membuat tabel profil, tabel disposisi, dan aturan akses.
3. Buka **Project Settings → API** (atau bagian API Keys pada dashboard), salin **Project URL** dan **publishable/anon key**.
4. Buka file `config.js`, lalu isi dua nilai tersebut:

   ```js
   window.APP_CONFIG = {
     supabaseUrl: "https://PROJECT-ID.supabase.co",
     supabaseAnonKey: "PUBLISHABLE_ATAU_ANON_KEY"
   };
   ```

5. **Jangan pernah** menaruh `service_role` key atau secret key di `config.js`, GitHub, maupun browser.
6. Buka **Authentication → Providers → Email** dan pastikan pendaftaran email diaktifkan. Aktifkan konfirmasi email agar alamat email pengguna diverifikasi.
7. Setelah alamat GitHub Pages tersedia, buka **Authentication → URL Configuration**. Isi **Site URL** dengan alamat aplikasi dan tambahkan alamat yang sama pada **Redirect URLs**.

### Membuat administrator pertama

1. Setelah aplikasi online dan konfigurasi Supabase aktif, buka aplikasi lalu pilih **Daftar di sini**. Daftarkan akun email milik personel yang ditunjuk sebagai administrator pertama.
2. Lakukan verifikasi email bila diminta, kemudian tunggu sampai profil dibuat.
3. Di Supabase, buka **Table Editor → profiles**. Cari baris dengan email administrator pertama tersebut.
4. Ubah kolom `status` menjadi `approved` dan kolom `role` menjadi `admin`, lalu simpan.
5. Kembali ke aplikasi dan login. Akun administrator sekarang dapat menggunakan SIMPADIS.

### Menyetujui pendaftaran pengguna berikutnya

1. Personel membuka aplikasi dan memilih **Daftar di sini**, lalu mengisi nama, email, dan kata sandi.
2. Jika konfirmasi email aktif, personel harus membuka tautan verifikasi dari email terlebih dahulu.
3. Administrator membuka **Supabase → Table Editor → profiles**, memeriksa identitas/otorisasi pendaftar, lalu mengubah `status` dari `pending` menjadi `approved`. Untuk menolak, ubah menjadi `rejected`.
4. Setelah disetujui, pengguna bisa login memakai email dan kata sandi yang didaftarkan.

**Penting:** pendaftar baru otomatis berstatus `pending`. Mereka tidak dapat membaca, menambah, mengubah, atau menghapus disposisi sebelum status disetujui. Saat ini semua akun berstatus `approved` mempunyai hak CRUD yang sama terhadap seluruh data disposisi; pembatasan berdasarkan jabatan/unit belum diterapkan.

## 2. Menerbitkan aplikasi melalui GitHub Pages dan mendapatkan link

1. Login ke [GitHub](https://github.com/) atau buat akun.
2. Klik **New repository**. Beri nama, misalnya `simpadis-bagjianbang`. Untuk akun GitHub Free, pilih **Public** agar dapat menggunakan GitHub Pages.
3. Unggah **seluruh isi folder proyek** ke root repository. Pastikan `index.html`, `styles.css`, `app.js`, `config.js`, dan `supabase.sql` berada di tingkat paling atas, bukan di dalam subfolder tambahan.
4. Buka repository → **Settings → Pages**.
5. Pada **Build and deployment**, pilih **Deploy from a branch**. Pilih branch `main` dan folder `/(root)`, lalu tekan **Save**.
6. Tunggu deployment selesai. GitHub akan menampilkan alamat dengan pola `https://USERNAME.github.io/simpadis-bagjianbang/`. Ganti `USERNAME` dengan username GitHub Anda.
7. Salin alamat tersebut dan bagikan melalui WhatsApp/email kepada personel yang perlu mengakses. Semua orang bisa membuka halaman login/pendaftaran, tetapi hanya akun yang disetujui yang bisa membuka data disposisi.
8. Masukkan alamat yang sama pada Supabase **Authentication → URL Configuration** seperti dijelaskan di atas.

Panduan resmi: [GitHub Pages — publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) dan [Supabase — password-based authentication](https://supabase.com/docs/guides/auth/passwords).

## 3. Mode pratinjau lokal

Jika `config.js` belum diisi, aplikasi berjalan dalam mode pratinjau. Data hanya berada di local storage browser/perangkat tersebut dan tidak tersinkron ke perangkat lain. Mode ini untuk uji tampilan, bukan untuk penggunaan bersama.

## Catatan keamanan dan kedinasan

- GitHub Pages menerbitkan situs secara publik. Source code dan konfigurasi frontend dapat dilihat publik. Data disposisi dilindungi oleh login dan Row Level Security pada Supabase, bukan dengan menyembunyikan alamat situs.
- Tautan aplikasi boleh dibagikan, tetapi jangan membagikan kata sandi akun. Setujui hanya personel yang memang berwenang.
- Jangan memasukkan informasi yang diklasifikasikan, rahasia, atau data kedinasan yang dilarang disimpan pada layanan cloud pihak ketiga. Pastikan penggunaan GitHub/Supabase mendapat persetujuan sesuai kebijakan satuan.
- Paket Supabase Free dapat menjeda proyek yang aktivitas databasenya terlalu rendah selama sekitar satu minggu. Periksa batas layanan/kuota terbaru sebelum mengandalkannya untuk operasional.
- Aplikasi ini adalah prototipe awal. Uji dengan data contoh, lakukan backup/ekspor berkala, dan validasi alur serta hak akses sebelum digunakan untuk surat kedinasan sebenarnya.
