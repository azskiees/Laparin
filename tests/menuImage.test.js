const test = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../src/app');
const { detectImageType } = require('../src/domain/image');

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')]);
const HTML = Buffer.from('<html><script>alert(1)</script></html>');

async function withServer(deps, fn) {
  const server = createApp(deps).listen(0);
  try { await fn(`http://127.0.0.1:${server.address().port}`); }
  finally { server.close(); }
}

// DB palsu: menu #5 milik tenant #2, sudah punya foto lama
function fakeDb(existing = { id: 5, tenant_id: 2, image_url: 'https://x.blob.core.windows.net/menu-images/lama.jpg' }) {
  const calls = [];
  return {
    calls,
    async query(sql, params) {
      calls.push({ sql, params });
      if (sql.startsWith('SELECT id, tenant_id, image_url FROM menus')) return [existing ? [existing] : []];
      if (sql.startsWith('UPDATE menus SET image_url')) return [{ affectedRows: 1 }];
      return [[]];
    },
  };
}

function fakeStorage() {
  const uploaded = [];
  const removed = [];
  return {
    uploaded, removed,
    async upload(name, buf, type) {
      uploaded.push({ name, size: buf.length, type });
      return `https://x.blob.core.windows.net/menu-images/${name}`;
    },
    async removeByUrl(url) { removed.push(url); return true; },
  };
}

function form(buf, filename = 'foto.jpg', type = 'image/jpeg') {
  const fd = new FormData();
  if (buf) fd.append('image', new Blob([buf], { type }), filename);
  return fd;
}

test('deteksi jenis foto dari isi file', () => {
  assert.strictEqual(detectImageType(JPEG).mime, 'image/jpeg');
  assert.strictEqual(detectImageType(PNG).mime, 'image/png');
  assert.strictEqual(detectImageType(WEBP).mime, 'image/webp');
  assert.strictEqual(detectImageType(HTML), null);
});

test('upload foto menu -> tersimpan di Blob dan URL disimpan ke database', async () => {
  const db = fakeDb();
  const storage = fakeStorage();
  await withServer({ db, storage }, async (base) => {
    const res = await fetch(`${base}/menus/5/image`, { method: 'POST', body: form(JPEG) });
    assert.strictEqual(res.status, 201);
    const body = await res.json();
    assert.match(body.image_url, /^https:\/\/x\.blob\.core\.windows\.net\/menu-images\/tenant-2\/menu-5-[0-9a-f-]+\.jpg$/);
    assert.strictEqual(storage.uploaded[0].type, 'image/jpeg');
    const update = db.calls.find((c) => c.sql.startsWith('UPDATE menus SET image_url'));
    assert.deepStrictEqual(update.params, [body.image_url, 5]);
    await new Promise((r) => setImmediate(r));
    assert.deepStrictEqual(storage.removed, ['https://x.blob.core.windows.net/menu-images/lama.jpg']);
  });
});

test('file bukan gambar (walau bernama .jpg) ditolak 415', async () => {
  const storage = fakeStorage();
  await withServer({ db: fakeDb(), storage }, async (base) => {
    const res = await fetch(`${base}/menus/5/image`, { method: 'POST', body: form(HTML, 'jahat.jpg') });
    assert.strictEqual(res.status, 415);
    assert.strictEqual(storage.uploaded.length, 0);
  });
});

test('tanpa file -> 422', async () => {
  await withServer({ db: fakeDb(), storage: fakeStorage() }, async (base) => {
    const res = await fetch(`${base}/menus/5/image`, { method: 'POST', body: form(null) });
    assert.strictEqual(res.status, 422);
  });
});

test('foto lebih dari 2 MB -> 413', async () => {
  const big = Buffer.concat([JPEG, Buffer.alloc(2 * 1024 * 1024)]);
  await withServer({ db: fakeDb(), storage: fakeStorage() }, async (base) => {
    const res = await fetch(`${base}/menus/5/image`, { method: 'POST', body: form(big) });
    assert.strictEqual(res.status, 413);
  });
});

test('menu tidak ada -> 404 dan tidak ada yang diunggah', async () => {
  const storage = fakeStorage();
  await withServer({ db: fakeDb(null), storage }, async (base) => {
    const res = await fetch(`${base}/menus/99/image`, { method: 'POST', body: form(PNG, 'a.png', 'image/png') });
    assert.strictEqual(res.status, 404);
    assert.strictEqual(storage.uploaded.length, 0);
  });
});

test('Blob belum dikonfigurasi -> 503', async () => {
  await withServer({ db: fakeDb() }, async (base) => {
    const res = await fetch(`${base}/menus/5/image`, { method: 'POST', body: form(JPEG) });
    assert.strictEqual(res.status, 503);
  });
});
