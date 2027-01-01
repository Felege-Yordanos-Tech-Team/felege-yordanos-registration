import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const globalForStorage = globalThis as unknown as { neonStorage?: S3Client };

function storageClient(): S3Client {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3;
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error('Neon Object Storage credentials are not configured.');
  }
  if (!globalForStorage.neonStorage) {
    globalForStorage.neonStorage = new S3Client({
      endpoint,
      region: process.env.AWS_REGION ?? 'us-east-2',
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
    });
  }
  return globalForStorage.neonStorage;
}

export const STORAGE_BUCKETS = {
  photo: 'member-photos',
  form: 'member-forms',
} as const;

export async function createUploadUrl(bucket: string, key: string, contentType: string, contentLength: number): Promise<string> {
  return getSignedUrl(storageClient(), new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType, ContentLength: contentLength }), { expiresIn: 600 });
}

export async function createDownloadUrl(bucket: string, key: string): Promise<string> {
  return getSignedUrl(storageClient(), new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: 300 });
}

export async function downloadObject(bucket: string, key: string): Promise<Buffer> {
  const response = await storageClient().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!response.Body) throw new Error('Object Storage returned an empty object.');
  return Buffer.from(await response.Body.transformToByteArray());
}

export async function uploadObject(bucket: string, key: string, body: Buffer, contentType: string): Promise<void> {
  await storageClient().send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType, ContentLength: body.byteLength }));
}

export async function deleteObject(bucket: string, key: string): Promise<void> {
  await storageClient().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}
