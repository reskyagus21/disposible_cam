const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const isImage = require('../lib/sniff');

test('real images pass, disguised files fail', () => {
  const png = fs.readFileSync(require('path').join(__dirname, '../public/favicon.png'));
  assert.ok(isImage(png, 'image/png'));
  assert.ok(isImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Array(20).fill(0)]), 'image/jpeg'));
  assert.ok(isImage(Buffer.from('RIFF\0\0\0\0WEBPVP8 ....'), 'image/webp'));
  assert.ok(isImage(Buffer.from('GIF89a..........'), 'image/gif'));
  assert.ok(!isImage(Buffer.from('<html><script>alert(1)</script>'), 'image/jpeg'));
  assert.ok(!isImage(png, 'image/jpeg'));
  assert.ok(!isImage(png, 'text/html'));
});
