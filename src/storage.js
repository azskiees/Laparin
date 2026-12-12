// Penyimpanan foto menu di Azure Blob Storage (tantangan Azure K04).
// Konfigurasi dari environment variable, bukan dari file di repository:
//   AZURE_STORAGE_CONNECTION_STRING  connection string storage account (rahasia)
//   AZURE_STORAGE_CONTAINER          nama container, default "menu-images"
// Bila connection string kosong, fitur upload dimatikan (endpoint membalas 503)
// sehingga test dan development lokal tetap berjalan tanpa Azure.

function createBlobStorage({
  connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING,
  containerName = process.env.AZURE_STORAGE_CONTAINER || 'menu-images',
} = {}) {
  if (!connectionString) return null;

  const { BlobServiceClient } = require('@azure/storage-blob');
  const container = BlobServiceClient
    .fromConnectionString(connectionString)
    .getContainerClient(containerName);
  const prefix = container.url.replace(/\/+$/, '') + '/';

  return {
    containerName,

    // Mengunggah foto dan mengembalikan URL publik blob-nya.
    async upload(blobName, buffer, contentType) {
      const blob = container.getBlockBlobClient(blobName);
      await blob.uploadData(buffer, {
        blobHTTPHeaders: {
          blobContentType: contentType, // agar browser menampilkan, bukan mengunduh
          blobCacheControl: 'public, max-age=86400',
        },
      });
      return blob.url;
    },

    // Menghapus foto lama berdasarkan URL; URL dari container lain diabaikan.
    async removeByUrl(url) {
      if (!url || !url.startsWith(prefix)) return false;
      const blobName = decodeURIComponent(url.slice(prefix.length).split('?')[0]);
      const r = await container.deleteBlob(blobName, { deleteSnapshots: 'include' }).catch((e) => {
        if (e.statusCode === 404) return null;
        throw e;
      });
      return Boolean(r);
    },
  };
}

module.exports = { createBlobStorage };
