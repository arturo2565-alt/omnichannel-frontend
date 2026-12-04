import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INTAKE_PHOTO_BYTES,
  INTAKE_PHOTO_LIMIT,
  INTAKE_PHOTO_TOTAL_BYTES,
  describeIncoming,
  filesFromClipboardData,
  pasteDecision,
  photoCountLabel,
  planPhotoAdditions,
  removePhoto,
} from './intakePhotos.js';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 9]);
const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 2]);

function image(bytes, name, type) {
  return new File([bytes], name, { type });
}

test('pegar texto de la cotización no toma fotografías', () => {
  const photo = image(png, 'a.png', 'image/png');
  assert.equal(pasteDecision({ inTextField: true, hasText: true, images: [photo] }).takeImages, false);
  assert.equal(pasteDecision({ inTextField: true, hasText: false, images: [] }).takeImages, false);
  assert.equal(pasteDecision({ inTextField: false, hasText: true, images: [] }).takeImages, false);
});

test('pegar una imagen y luego otra conserva el orden', async () => {
  const first = await describeIncoming(image(png, 'una.png', 'image/png'));
  const second = await describeIncoming(image(jpeg, 'dos.jpg', 'image/jpeg'));
  const once = planPhotoAdditions([], [first]);
  const twice = planPhotoAdditions(once.accepted, [second]);
  const all = [...once.accepted, ...twice.accepted];
  assert.deepEqual(all.map((item) => item.label), ['una.png', 'dos.jpg']);
  assert.equal(twice.notices.length, 0);
  assert.equal(photoCountLabel(2), '2 imágenes');
});

test('el portapapeles y el selector usan el mismo conjunto', async () => {
  const pasted = await describeIncoming(image(png, 'pega.png', 'image/png'));
  const picked = await describeIncoming(image(jpeg, 'elige.jpg', 'image/jpeg'));
  const combined = planPhotoAdditions([pasted], [picked]);
  assert.deepEqual(combined.accepted.map((item) => item.file), [picked.file]);
  const data = {
    files: [],
    items: [{ kind: 'file', getAsFile: () => pasted.file }],
  };
  assert.equal(filesFromClipboardData(data)[0], pasted.file);
  assert.equal(filesFromClipboardData({ files: [picked.file], items: [{ kind: 'file', getAsFile: () => pasted.file }] })[0], picked.file);
});

test('eliminar una imagen deja el resto en su orden', async () => {
  const first = await describeIncoming(image(png, 'una.png', 'image/png'));
  const second = await describeIncoming(image(jpeg, 'dos.jpg', 'image/jpeg'));
  const items = [
    { id: 'a', ...first },
    { id: 'b', ...second },
  ];
  const next = removePhoto(items, 'a');
  assert.equal(next.removed.id, 'a');
  assert.deepEqual(next.items.map((item) => item.id), ['b']);
});

test('una imagen repetida se señala y no se agrega', async () => {
  const original = await describeIncoming(image(png, 'original.png', 'image/png'));
  const copy = await describeIncoming(image(png, 'copia.png', 'image/png'));
  assert.equal(original.digest, copy.digest);
  const plan = planPhotoAdditions([original], [copy]);
  assert.equal(plan.accepted.length, 0);
  assert.match(plan.notices[0], /duplicada/);
});

test('un archivo inválido o demasiado grande no borra las imágenes válidas', async () => {
  const valid = await describeIncoming(image(png, 'vale.png', 'image/png'));
  const bad = await describeIncoming(image(gif, 'anim.gif', 'image/gif'));
  const rejected = await describeIncoming(new File([new Uint8Array(INTAKE_PHOTO_BYTES + 1)], 'peso.png', { type: 'image/png' }));
  const plan = planPhotoAdditions([valid], [bad, rejected]);
  assert.equal(plan.accepted.length, 0);
  assert.match(plan.notices[0], /no es JPEG, PNG ni WebP/);
  assert.match(plan.notices[1], /supera 5 MB/);
});

test('el cupo y el tamaño total dejan intactas las imágenes ya aceptadas', () => {
  const kept = Array.from({ length: INTAKE_PHOTO_LIMIT }, (_item, index) => ({
    size: 32,
    digest: `hash-${index}`,
    formatOk: true,
    label: `foto-${index}.png`,
  }));
  const overflow = planPhotoAdditions(kept, [{
    size: 32,
    digest: 'nueva',
    formatOk: true,
    label: 'extra.png',
  }]);
  assert.equal(overflow.accepted.length, 0);
  assert.match(overflow.notices[0], /30 fotografías/);
  const heavy = planPhotoAdditions([{ size: INTAKE_PHOTO_TOTAL_BYTES - 10, digest: 'a', formatOk: true, label: 'base.png' }], [{
    size: 20,
    digest: 'b',
    formatOk: true,
    label: 'extra.png',
  }]);
  assert.equal(heavy.accepted.length, 0);
  assert.match(heavy.notices[0], /no cabe/);
});

test('pegar dentro del campo de texto sigue disponible cuando también hay una imagen', () => {
  assert.equal(pasteDecision({
    inTextField: true,
    hasText: true,
    images: [image(png, 'a.png', 'image/png')],
  }).takeImages, false);
  assert.equal(pasteDecision({
    inTextField: false,
    hasText: false,
    images: [image(png, 'a.png', 'image/png')],
  }).takeImages, true);
});
