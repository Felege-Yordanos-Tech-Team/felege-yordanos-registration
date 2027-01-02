import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemberUploadNames } from '../lib/server/member-file-name.ts';

const uploadId = 'd3a745f2-ffef-4d59-b53f-49c6cbd54c9c';
const amharicName = String.fromCodePoint(0x1206, 0x1233, 0x12d5, 0x1293);

test('member photo uses the full name and Photo label with a unique storage suffix', () => {
  assert.deepEqual(
    createMemberUploadNames('Hosaina Yirgalem Mekonnen', 'photo', 'jpg', uploadId),
    {
      displayFileName: 'Hosaina Yirgalem Mekonnen Photo.jpg',
      storageFileName: `Hosaina Yirgalem Mekonnen Photo ${uploadId}.jpg`,
    },
  );
});

test('member form uses the full name and Files label', () => {
  assert.deepEqual(
    createMemberUploadNames('Hosaina Yirgalem Mekonnen', 'form', 'pdf', uploadId),
    {
      displayFileName: 'Hosaina Yirgalem Mekonnen Files.pdf',
      storageFileName: `Hosaina Yirgalem Mekonnen Files ${uploadId}.pdf`,
    },
  );
});

test('concurrent attempts with the same upload id use different object keys', () => {
  const retryId = '0482c963-a774-4b89-bb68-41bd19a21b5d';
  const original = createMemberUploadNames('Hosaina Yirgalem Mekonnen', 'photo', 'jpg', uploadId);
  const retry = createMemberUploadNames('Hosaina Yirgalem Mekonnen', 'photo', 'jpg', retryId);
  assert.equal(original.displayFileName, retry.displayFileName);
  assert.notEqual(original.storageFileName, retry.storageFileName);
});

test('member names are sanitized, Unicode is retained, and display names fit the database limit', () => {
  const result = createMemberUploadNames(`${amharicName.repeat(30)}/\u202E`, 'photo', 'jpg', uploadId);
  assert.ok(result.displayFileName.startsWith(amharicName));
  assert.ok(Array.from(result.displayFileName).length <= 120);
  assert.equal(result.displayFileName.includes('/'), false);
  assert.equal(result.storageFileName.includes('\u202E'), false);
});

test('truncation does not split supplementary Unicode characters', () => {
  const emoji = String.fromCodePoint(0x1f600);
  const result = createMemberUploadNames(emoji.repeat(150), 'form', 'pdf', uploadId);
  assert.equal(result.displayFileName, `${emoji.repeat(110)} Files.pdf`);
  assert.ok(Array.from(result.displayFileName).length <= 120);
});
