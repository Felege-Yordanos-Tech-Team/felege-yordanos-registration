import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const configured = ['AWS_ENDPOINT_URL_S3', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION'].every((name) => process.env[name]);

test('private Neon Object Storage upload and short-lived signed read', async (t) => {
  if (!configured) {
    t.skip('Neon Object Storage credentials are not configured.');
    return;
  }
  const client = new S3Client({
    endpoint: process.env.AWS_ENDPOINT_URL_S3,
    region: process.env.AWS_REGION,
    forcePathStyle: true,
    credentials: { accessKeyId: process.env.AWS_ACCESS_KEY_ID, secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY },
  });
  const key = `test-runs/${crypto.randomUUID()}.txt`;
  const body = Buffer.from('fake upload test');
  try {
    await client.send(new PutObjectCommand({ Bucket: 'member-forms', Key: key, Body: body, ContentType: 'text/plain' }));
    const url = await getSignedUrl(client, new GetObjectCommand({ Bucket: 'member-forms', Key: key }), { expiresIn: 300 });
    const response = await fetch(url);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), body.toString());
  } finally {
    await client.send(new DeleteObjectCommand({ Bucket: 'member-forms', Key: key })).catch(() => undefined);
  }
});
