import { SCHOOL_INFO, stripUnsafeControls } from './reference-data';
import type { CompressedPhotoMeta, StoredFileMeta } from './types';

const ALLOWED_FORM_EXTENSIONS = new Set(['pdf', 'png', 'jpg', 'jpeg']);

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Ensures any rendered preview data URL is strictly a raster base64 image
 * (blocks SVG, HTML, or javascript: schemes).
 */
export function isSafeImageDataUrl(url: string | undefined | null): url is string {
  if (!url) return false;
  return /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(url);
}

/**
 * Sanitizes an uploaded filename to strip paths, control characters, and bidi overrides,
 * while preserving readable Unicode letters (including Amharic filenames).
 */
function sanitizeFileName(rawName: string): string {
  const base = rawName.split(/[/\\]/).pop() ?? 'file';
  const cleaned = stripUnsafeControls(base).trim().slice(0, 120);
  return cleaned || 'file';
}

export type DetectedFileKind =
  | 'pdf'
  | 'png'
  | 'jpeg'
  | 'webp'
  | 'gif'
  | 'bmp'
  | 'tiff'
  | 'avif'
  | 'heic'
  | 'unknown';

/**
 * Inspects the real leading bytes (magic numbers) of a file rather than trusting
 * its filename extension or browser-reported MIME type alone.
 */
export async function detectFileKindByContent(file: File): Promise<DetectedFileKind> {
  const headerBuffer = await file.slice(0, 12).arrayBuffer();
  const bytes = new Uint8Array(headerBuffer);
  if (bytes.length < 3) return 'unknown';

  // PDF: %PDF- (25 50 44 46 2D)
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'pdf';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'png';
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }

  // GIF: GIF87a or GIF89a
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return 'gif';
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp';
  }

  // BMP: "BM" signature.
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return 'bmp';

  // TIFF and BigTIFF, little-endian or big-endian.
  if (
    bytes.length >= 4 &&
    ((bytes[0] === 0x49 && bytes[1] === 0x49 && (bytes[2] === 0x2a || bytes[2] === 0x2b) && bytes[3] === 0x00) ||
      (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && (bytes[3] === 0x2a || bytes[3] === 0x2b)))
  ) {
    return 'tiff';
  }

  // AVIF and HEIF/HEIC are ISO-BMFF containers identified by their ftyp brand.
  if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(...bytes.slice(8, 12)).toLowerCase();
    if (brand === 'avif' || brand === 'avis') return 'avif';
    if (['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand)) return 'heic';
  }

  return 'unknown';
}

export async function validateFormUploadFile(
  file: File
): Promise<{ error: string | null; detectedKind: DetectedFileKind }> {
  if (file.size <= 0) {
    return {
      error: 'እባክዎ ባዶ ያልሆነ ፋይል ይምረጡ / The selected file is empty.',
      detectedKind: 'unknown',
    };
  }
  if (file.size > SCHOOL_INFO.maxFormFileSizeBytes) {
    return {
      error: 'የፋይሉ መጠን ከ1 MB መብለጥ የለበትም / File size must not exceed 1 MB.',
      detectedKind: 'unknown',
    };
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!ALLOWED_FORM_EXTENSIONS.has(ext)) {
    return {
      error: 'PDF፣ PNG ወይም JPEG ፋይል ብቻ ይፈቀዳል / Only PDF, PNG, and JPEG files are allowed.',
      detectedKind: 'unknown',
    };
  }

  const detectedKind = await detectFileKindByContent(file);
  if (detectedKind !== 'pdf' && detectedKind !== 'png' && detectedKind !== 'jpeg') {
    return {
      error:
        'የፋይሉ ውስጣዊ ይዘት ትክክለኛ PDF፣ PNG ወይም JPEG አይደለም / File content does not match a valid PDF, PNG, or JPEG file.',
      detectedKind: 'unknown',
    };
  }

  const extMatchesKind =
    (detectedKind === 'pdf' && ext === 'pdf') ||
    (detectedKind === 'png' && ext === 'png') ||
    (detectedKind === 'jpeg' && (ext === 'jpg' || ext === 'jpeg'));

  if (!extMatchesKind) {
    return {
      error:
        'የፋይሉ ስም ቅጥያ እና ውስጣዊ ይዘት አይመሳሰሉም / File extension does not match the actual file content.',
      detectedKind: 'unknown',
    };
  }

  return { error: null, detectedKind };
}

export async function readFormFileMeta(
  file: File,
  memberId: string,
  detectedKind: 'pdf' | 'png' | 'jpeg'
): Promise<StoredFileMeta> {
  const ext = detectedKind === 'jpeg' ? 'jpg' : detectedKind;
  const safeMemberId = memberId.replace(/[^a-zA-Z0-9-]/g, '');
  const storagePath = `members/${safeMemberId}/form.${ext}`;
  const mimeType =
    detectedKind === 'pdf'
      ? 'application/pdf'
      : detectedKind === 'png'
        ? 'image/png'
        : 'image/jpeg';

  // Store small raster previews for mock mode only; never store arbitrary data URLs.
  let previewDataUrl: string | undefined;
  if (file.size <= 350 * 1024 && (detectedKind === 'png' || detectedKind === 'jpeg')) {
    const candidate = await new Promise<string | undefined>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
      reader.onerror = () => resolve(undefined);
      reader.readAsDataURL(file);
    });
    if (isSafeImageDataUrl(candidate)) {
      previewDataUrl = candidate;
    }
  }

  return {
    fileName: sanitizeFileName(file.name),
    mimeType,
    sizeBytes: file.size,
    storagePath,
    previewDataUrl,
  };
}

/**
 * Validates photo by magic bytes (blocks SVG/HTML disguised as images) and compresses
 * client-side via Canvas to stay lightweight on slow mobile connections.
 */
export async function compressPhotoFile(
  file: File,
  memberId: string,
  maxDimension = 640,
  quality = 0.76
): Promise<CompressedPhotoMeta> {
  if (file.size <= 0) {
    throw new Error('እባክዎ ባዶ ያልሆነ ፎቶ ይምረጡ / The selected photo file is empty.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error(
      'የፎቶው መጠን ከ15 MB መብለጥ የለበትም / Photo must be smaller than 15 MB before compression.'
    );
  }

  const detectedKind = await detectFileKindByContent(file);
  if (
    detectedKind !== 'jpeg' &&
    detectedKind !== 'png' &&
    detectedKind !== 'webp' &&
    detectedKind !== 'gif' &&
    detectedKind !== 'bmp' &&
    detectedKind !== 'tiff' &&
    detectedKind !== 'avif' &&
    detectedKind !== 'heic'
  ) {
    throw new Error(
      'እባክዎ ትክክለኛ የምስል ፋይል ይምረጡ / Choose a valid raster image. SVG and non-image files are not allowed.'
    );
  }

  const objectUrl = URL.createObjectURL(file);
  let img!: HTMLImageElement;
  try {
    img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error('This image format could not be opened by your browser. Try saving it as JPG or PNG.'));
      el.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  let { width, height } = img;
  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('የምስል ማመቂያ መሣሪያ አልተገኘም / Canvas context unavailable.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
  const base64Length = compressedDataUrl.split(',')[1]?.length ?? 0;
  const estimatedBytes = Math.round((base64Length * 3) / 4);
  const safeMemberId = memberId.replace(/[^a-zA-Z0-9-]/g, '');

  return {
    fileName: sanitizeFileName(file.name.replace(/\.[^.]+$/, '.jpg')),
    mimeType: 'image/jpeg',
    sizeBytes: estimatedBytes,
    originalSizeBytes: file.size,
    width,
    height,
    storagePath: `members/${safeMemberId}/photo.jpg`,
    previewDataUrl: compressedDataUrl,
  };
}
