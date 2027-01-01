export type RegistrationUploadKind = 'photo' | 'form';

interface UploadUrlResponse {
  bucket: string;
  path: string;
  uploadId: string;
  signedUrl: string;
  contentType: string;
}

export interface FinalizedUpload {
  id: string;
  storage_path: string;
  size_bytes: number;
  detected_mime_type: string;
}

async function responseError(response: Response, fallback: string): Promise<Error> {
  try {
    const body = (await response.json()) as { error?: string };
    if (body.error) return new Error(body.error);
  } catch {
    // Use the stable fallback when the response is not JSON.
  }
  return new Error(fallback);
}

export async function uploadRegistrationFile(
  file: File,
  kind: RegistrationUploadKind,
  memberId: string,
): Promise<FinalizedUpload> {
  const uploadUrlResponse = await fetch('/api/storage/upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, memberId, fileName: file.name, sizeBytes: file.size }),
  });
  if (!uploadUrlResponse.ok) {
    throw await responseError(uploadUrlResponse, 'Could not prepare the file upload.');
  }

  const upload = (await uploadUrlResponse.json()) as UploadUrlResponse;
  const putResponse = await fetch(upload.signedUrl, {
    method: 'PUT',
    headers: { 'Content-Type': upload.contentType },
    body: file,
  });
  if (!putResponse.ok) {
    throw new Error('The file could not be uploaded to storage. Please try again.');
  }

  const finalizeResponse = await fetch('/api/storage/finalize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      bucket: upload.bucket,
      stagingPath: upload.path,
      kind,
      memberId,
      originalFileName: file.name,
      uploadId: upload.uploadId,
    }),
  });
  if (!finalizeResponse.ok) {
    throw await responseError(finalizeResponse, 'The uploaded file could not be finalized.');
  }
  const finalized = (await finalizeResponse.json()) as { file?: FinalizedUpload };
  if (!finalized.file?.id || !finalized.file.storage_path) {
    throw new Error('The uploaded file response was invalid.');
  }
  return finalized.file;
}
