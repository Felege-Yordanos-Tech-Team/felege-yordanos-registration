export type MemberUploadDocumentKind = 'photo' | 'form';
export type MemberUploadExtension = 'jpg' | 'pdf';

export interface MemberUploadNames {
  displayFileName: string;
  storageFileName: string;
}

export function createMemberUploadNames(
  fullName: string,
  kind: MemberUploadDocumentKind,
  extension: MemberUploadExtension,
  storageObjectId: string,
): MemberUploadNames {
  const label = kind === 'photo' ? 'Photo' : 'Files';
  const suffix = ` ${label}.${extension}`;
  const safeName = fullName
    .normalize('NFKC')
    .replace(/[\p{Cc}\p{Cf}\/\\<>:"|?*]/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^\.+|\.+$/g, '')
    .trim();
  const displayName = Array.from(safeName).slice(0, Math.max(1, 120 - suffix.length)).join('').trim() || 'Member';
  const displayFileName = `${displayName}${suffix}`;

  return {
    displayFileName,
    storageFileName: `${displayName} ${label} ${storageObjectId}.${extension}`,
  };
}
