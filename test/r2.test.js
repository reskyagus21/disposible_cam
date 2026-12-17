const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const { sign } = require('../lib/r2');

// AWS SigV4 test suite, "get-vanilla"
test('SigV4 matches the AWS get-vanilla vector', () => {
  const { auth } = sign({
    method: 'GET', path: '/', hash: crypto.createHash('sha256').update('').digest('hex'),
    headers: { Host: 'example.amazonaws.com', 'X-Amz-Date': '20150830T123600Z' },
    id: 'AKIDEXAMPLE', secret: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
    amz: '20150830T123600Z', region: 'us-east-1', service: 'service',
  });
  assert.strictEqual(auth, 'AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31');
});
