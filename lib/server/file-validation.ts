import sharp from 'sharp';

export type UploadKind = 'photo' | 'form';
export type DetectedUploadKind = 'pdf' | 'png' | 'jpeg' | 'unknown';

const MAX_INPUT_BYTES = 10 * 1024 * 1024;
const MAX_FORM_INPUT_BYTES = 1024 * 1024;
const MAX_PHOTO_BYTES = 300 * 1024;
const MAX_FORM_IMAGE_BYTES = 1024 * 1024;

export function detectUploadKind(bytes: Uint8Array): DetectedUploadKind {
  if (bytes.length >= 5 && String.fromCharCode(...bytes.slice(0, 5)) === '%PDF-') return 'pdf';
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return 'png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  return 'unknown';
}

function ensureInputSize(sizeBytes: number): void {
  if (!Number.isInteger(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_INPUT_BYTES) {
    throw new Error('Upload must be between 1 byte and 10 MB before processing.');
  }
}

export function validateUploadMetadata(kind: UploadKind, sizeBytes: number, fileName: string): void {
  ensureInputSize(kind === 'form' ? Math.min(sizeBytes, MAX_FORM_INPUT_BYTES + 1) : sizeBytes);
  if (kind === 'form' && sizeBytes > MAX_FORM_INPUT_BYTES) {
    throw new Error('Membership forms (PDF or image) must not exceed 1 MB. Please choose a smaller file.');
  }
  const ext = fileName.split('.').pop()?.toLowerCase();
  if (kind === 'photo' && !['jpg', 'jpeg', 'png'].includes(ext ?? '')) {
    throw new Error('Photos must use a JPG, JPEG, or PNG extension.');
  }
  if (kind === 'form' && !['pdf', 'jpg', 'jpeg', 'png'].includes(ext ?? '')) {
    throw new Error('Forms must use PDF, JPG, JPEG, or PNG.');
  }
}

export async function processUpload(kind: UploadKind, input: Buffer): Promise<{
  buffer: Buffer;
  mimeType: string;
  extension: 'jpg' | 'pdf';
  width: number | null;
  height: number | null;
  originalSizeBytes: number;
}> {
  ensureInputSize(input.byteLength);
  const detected = detectUploadKind(new Uint8Array(input));
  const originalSizeBytes = input.byteLength;

  if (kind === 'form' && input.byteLength > MAX_FORM_INPUT_BYTES) {
    throw new Error('Membership forms (PDF or image) must not exceed 1 MB. Please choose a smaller file.');
  }

  if (kind === 'form' && detected === 'pdf') {
    return { buffer: input, mimeType: 'application/pdf', extension: 'pdf', width: null, height: null, originalSizeBytes };
  }
  if (!['png', 'jpeg'].includes(detected)) throw new Error('The file bytes do not match an allowed image or PDF.');

  const maxBytes = kind === 'photo' ? MAX_PHOTO_BYTES : MAX_FORM_IMAGE_BYTES;
  const maxDimension = kind === 'photo' ? 640 : 2400;
  const qualities = kind === 'photo' ? [82, 74, 66, 58, 50] : [88, 82, 76, 70, 64];
  let lastBuffer: Buffer | null = null;
  let metadata = await sharp(input, { failOn: 'error' }).metadata();

  for (const quality of qualities) {
    const output = await sharp(input, { failOn: 'error' })
      .rotate()
      .resize({ width: maxDimension, height: maxDimension, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality, mozjpeg: true })
      .toBuffer();
    lastBuffer = output;
    metadata = await sharp(output).metadata();
    if (output.byteLength <= maxBytes) {
      return {
        buffer: output,
        mimeType: 'image/jpeg',
        extension: 'jpg',
        width: metadata.width ?? null,
        height: metadata.height ?? null,
        originalSizeBytes,
      };
    }
  }

  throw new Error(
    `${kind === 'photo' ? 'Photo' : 'Form image'} could not be compressed to the required final size without further quality loss (${lastBuffer?.byteLength ?? 0} bytes).`,
  );
}

