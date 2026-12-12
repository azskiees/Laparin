const { createApp } = require('./app');
const { createPool } = require('./db');
const { createBlobStorage } = require('./storage');

const port = Number(process.env.PORT || 3000);
const storage = createBlobStorage();
if (!storage) console.warn('AZURE_STORAGE_CONNECTION_STRING kosong: upload foto menu dinonaktifkan');

createApp({ db: createPool(), storage })
  .listen(port, '0.0.0.0', () => console.log(`Laparin berjalan di :${port}`));
