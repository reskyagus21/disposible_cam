// Minimal Cloudflare R2 client (S3 API, SigV4) on built-in crypto + fetch
const crypto = require('crypto');

const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const hmac = (k, s) => crypto.createHmac('sha256', k).update(s).digest();
const enc = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());

// AWS Signature V4; returns the Authorization header. Signs every header given.
function sign({ method, path, query = {}, headers, hash, id, secret, amz, region = 'auto', service = 's3' }) {
  const qs = Object.keys(query).sort().map(k => `${enc(k)}=${enc(query[k])}`).join('&');
  const names = Object.keys(headers).map(n => n.toLowerCase()).sort();
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v).trim()]));
  const canon = [method, path, qs, names.map(n => `${n}:${lower[n]}\n`).join(''), names.join(';'), hash].join('\n');
  const scope = `${amz.slice(0, 8)}/${region}/${service}/aws4_request`;
  const key = [region, service, 'aws4_request'].reduce(hmac, hmac('AWS4' + secret, amz.slice(0, 8)));
  const sig = crypto.createHmac('sha256', key).update(['AWS4-HMAC-SHA256', amz, scope, sha(canon)].join('\n')).digest('hex');
  return { qs, auth: `AWS4-HMAC-SHA256 Credential=${id}/${scope}, SignedHeaders=${names.join(';')}, Signature=${sig}` };
}

async function r2(method, key = '', { query = {}, body = '', headers = {} } = {}) {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID: id, R2_SECRET_ACCESS_KEY: secret, R2_BUCKET } = process.env;
  if (!R2_ACCOUNT_ID || !id || !secret || !R2_BUCKET) throw new Error('R2 is not configured');
  const host = `${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const path = `/${R2_BUCKET}/` + key.split('/').map(enc).join('/');
  const amz = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const hash = sha(body);
  const h = { host, 'x-amz-date': amz, 'x-amz-content-sha256': hash, ...headers };
  const { qs, auth } = sign({ method, path, query, headers: h, hash, id, secret, amz });
  delete h.host;   // fetch sets it
  const r = await fetch(`https://${host}${path}${qs ? '?' + qs : ''}`, { method, headers: { ...h, authorization: auth }, body: body.length ? body : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`R2 ${method} ${r.status}: ${text.slice(0, 200)}`);
  return text;
}

const unxml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

async function list(prefix) {
  const keys = [];
  let token;
  do {
    const xml = await r2('GET', '', { query: { 'list-type': '2', prefix, ...(token && { 'continuation-token': token }) } });
    keys.push(...[...xml.matchAll(/<Key>([^<]*)<\/Key>/g)].map(m => unxml(m[1])));
    token = /<IsTruncated>true<\/IsTruncated>/.test(xml) && unxml((xml.match(/<NextContinuationToken>([^<]*)</) || [])[1] || '');
  } while (token);
  return keys;
}

const put = (key, body, type) => r2('PUT', key, { body, headers: { 'content-type': type, 'cache-control': 'public, max-age=31536000, immutable' } });
const del = key => r2('DELETE', key);   // R2 returns 204 even when the key is missing

module.exports = { list, put, del, sign };
