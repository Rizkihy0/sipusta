# SiPusta

Aplikasi web peminjaman perpustakaan (Tugas Komputasi Awan dan Terdistribusi, Kelompok Papoy, IF-12-03).

- **Frontend**: HTML + CSS + JavaScript (tanpa framework), folder `frontend/`
- **Backend**: REST API Flask, folder `backend/`
- **Komunikasi**: HTTP + JSON. Frontend memanggil backend lewat `window.API_BASE` di `frontend/config.js`
- **Data**: tanpa database. Semua data berupa dict/JSON di memori backend, kembali ke data awal saat server restart

## Entitas
Book, Member, Loan (masing-masing CRUD) + User untuk login/register.

## Menjalankan di komputer sendiri
```bash
# Terminal 1 - backend (port 5000)
cd backend
pip install -r requirements.txt
python app.py

# Terminal 2 - frontend (port 8000)
cd frontend
python -m http.server 8000
```
Buka http://localhost:8000. Akun demo: `petugas / petugas123` dan `anggota / anggota123`.

## Endpoint utama
| Method | Path | Keterangan |
|---|---|---|
| POST | /api/auth/register, /api/auth/login | registrasi, login (mengembalikan token) |
| GET/POST | /api/books | daftar + cari (`?q=`), tambah (petugas) |
| PUT/DELETE | /api/books/{id} | ubah, hapus (petugas) |
| GET/POST | /api/members | daftar, tambah (petugas) |
| PUT/DELETE | /api/members/{id} | ubah, hapus (petugas) |
| GET/POST | /api/loans | daftar, pinjam buku (stok berkurang) |
| PUT/DELETE | /api/loans/{id} | ubah jatuh tempo, hapus |
| POST | /api/loans/{id}/return | kembalikan buku (stok bertambah, hitung denda) |
| GET | /api/reports/overdue | laporan keterlambatan |
| GET | /api/dashboard | ringkasan angka |

## Deploy ke EC2 (Ubuntu 24.04)
```bash
git clone <url-repo> && cd <repo>
sudo bash deploy/deploy.sh
bash deploy/server_info.sh   # cek kondisi server
```
Buka port 22 dan 80 di Security Group. Nginx menyajikan frontend dan meneruskan `/api` ke Flask (port 5000, tidak dibuka ke publik).

## Aturan bisnis
Lama pinjam standar 7 hari, denda Rp1.000 per hari keterlambatan. Pendaftaran publik selalu menjadi role `anggota`.
