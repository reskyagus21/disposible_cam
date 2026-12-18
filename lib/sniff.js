// True when the file's first bytes match the image type the browser claimed
const SIG = {
  'image/jpeg': b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/gif': b => b.subarray(0, 4).toString('latin1') === 'GIF8',
  'image/webp': b => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
};
module.exports = (buf, type) => !!SIG[type] && buf.length > 12 && SIG[type](buf);
