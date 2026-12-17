// One-off: copy every photo from Vercel Blob to R2 (same names). Run with both sets of env vars:
//   BLOB_READ_WRITE_TOKEN=... R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... R2_BUCKET=... node scripts/blob-to-r2.js
const { list: blobList } = require('@vercel/blob');
const r2 = require('../lib/r2');

(async () => {
  const have = new Set(await r2.list('photos/'));
  let cursor, copied = 0, skipped = 0;
  do {
    const r = await blobList({ prefix: 'photos/', limit: 1000, cursor });
    for (const b of r.blobs) {
      if (have.has(b.pathname)) { skipped++; continue; }
      const res = await fetch(b.url);
      if (!res.ok) throw new Error(`download ${b.pathname}: ${res.status}`);
      await r2.put(b.pathname, Buffer.from(await res.arrayBuffer()), res.headers.get('content-type') || 'image/jpeg');
      copied++;
      console.log('copied', b.pathname);
    }
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  console.log(`done: ${copied} copied, ${skipped} already in R2`);
})().catch(e => { console.error(e.message); process.exit(1); });
