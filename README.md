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
