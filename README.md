# Laparin - Pemesanan Makanan Food Court (K04)

**Stack:** Node.js 20 + Express, MySQL 8, Docker, Jenkins
**Anggota:** (isi nama + peran)

## Fitur
- CRUD tenant & menu (harga, stok harian)
- Keranjang & checkout (total dihitung di server)
- Status order: PENDING -> DIPROSES -> SIAP -> SELESAI, atau PENDING -> DIBATALKAN
- Daftar order per tenant (`?status=`), `GET /health`

## Endpoint
| Method | Path | Keterangan |
|---|---|---|
| GET | /health | status app + database |
| GET/POST | /tenants | daftar / buat tenant |
| GET/PUT/DELETE | /tenants/:id | detail / ubah / hapus |
| GET/POST | /tenants/:id/menus | daftar / tambah menu |
| PUT/DELETE | /menus/:id | ubah / hapus menu |
| POST | /carts | buat keranjang `{tenant_id}` |
| GET | /carts/:id | isi keranjang + total |
| POST | /carts/:id/items | `{menu_id, qty}` |
| POST | /carts/:id/checkout | `{customer_name}` -> order |
| GET | /orders/:id | detail order |
| PATCH | /orders/:id/status | `{status}` |
| GET | /tenants/:id/orders | order per tenant |

## Menjalankan lokal
```bash
cp .env.example .env     # isi nilainya
npm install && npm test  # 15 test otomatis
```
Setelah image ada di Docker Hub:
```bash
docker compose up -d db
docker compose run --rm app node src/migrate.js
docker compose run --rm app node src/seed.js
docker compose up -d
curl localhost:8000/health
```

## Menjalankan pipeline di Jenkins lokal (http://localhost:8080)
1. Jalankan Jenkins (sudah berisi docker CLI + compose, memakai Docker milik host):
   ```bash
   docker compose -f jenkins/compose.yaml up -d --build
   docker compose -f jenkins/compose.yaml exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword
   ```
   Buka http://localhost:8080, masukkan password di atas, pilih *Install suggested plugins*.
2. *Manage Jenkins -> Credentials -> (global) -> Add Credentials*:
   - `dockerhub-credentials` : *Username with password* (username + access token Docker Hub)
   - `laparin-env-staging` : *Secret file* (salinan `.env.example` yang sudah diisi)
   - `laparin-env-production` : *Secret file*
3. *New Item -> Pipeline* -> *Pipeline script from SCM* -> Git, URL repo ini, branch yang berisi Jenkinsfile, Script Path `Jenkinsfile`.
4. Klik *Build Now* sekali (build pertama mendaftarkan parameter), lalu *Build with Parameters* -> pilih `staging` / `production`.
5. Cek: http://localhost:8001/health (staging) atau http://localhost:8000/health (production).

## Tantangan Azure K04: Foto Menu di Azure Blob Storage
Tenant mengunggah foto menu dari tab **Kelola Menu**. Foto disimpan di container Blob
`menu-images` (akses baca publik per blob) dan ditampilkan di halaman menu lewat URL Blob.
Database hanya menyimpan URL-nya (`menus.image_url`, migrasi `002_menu_image.sql`).

**Kenapa Blob:** file di `wwwroot` App Service tertimpa setiap deploy GitHub Actions, dan file di
container VM hilang tanpa volume. Dengan Blob, foto terpisah dari server aplikasi dan bisa dipakai
bersama oleh jalur IaaS maupun PaaS.

Endpoint: `POST /menus/:id/image` (multipart, field `image`; JPG/PNG/WebP, maks 2 MB).
Jenis file dicek dari isi file, bukan dari nama, agar container publik hanya berisi gambar.

### Setup di Azure Portal
1. Storage account `stk04laparin` di `rg-k04-laparin` (Standard, LRS, tag `kelompok=K04`, `matakuliah=komputasi-awan`).
2. *Settings -> Configuration -> Allow Blob anonymous access: Enabled*.
3. *Containers -> + Container* `menu-images`, *Anonymous access level*: **Blob** (bukan Container).
4. Web App `web-k04-laparin` -> *Environment variables*:
   - `AZURE_STORAGE_CONNECTION_STRING` = connection string dari *Access keys*
   - `AZURE_STORAGE_CONTAINER` = `menu-images`
5. Jalankan migrasi ke Flexible Server (`npm run migrate`) agar kolom `image_url` ada.
6. Untuk VM: isi dua variabel yang sama di file env VM (tidak di-commit), lalu `docker compose up -d`.

Tanpa `AZURE_STORAGE_CONNECTION_STRING`, aplikasi tetap jalan dan upload foto membalas 503.
