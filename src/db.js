const mysql = require('mysql2/promise');

// Azure Database for MySQL Flexible Server mewajibkan koneksi TLS
// (require_secure_transport=ON). Di App Service isi DB_SSL=true lewat
// Environment variables: koneksi dienkripsi dan sertifikat server diverifikasi
// dengan CA bawaan Node. Di VM (Docker Compose, MySQL lokal) biarkan kosong.
function sslOption() {
  return process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined;
}

function createPool() {
  return mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'laparin',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'laparin',
    ssl: sslOption(),
    waitForConnections: true,
    connectionLimit: 10,
    multipleStatements: true,
  });
}

module.exports = { createPool };
