/** Límites ya vigentes: 30 imágenes, 5 MB cada una y el cuerpo JSON de 50 MB. */
export const INTAKE_PHOTO_LIMIT = 30;
export const INTAKE_PHOTO_BYTES = 5 * 1024 * 1024;
const JSON_BODY_BYTES = 50 * 1024 * 1024;
const JSON_RESERVE_BYTES = 256 * 1024;
export const INTAKE_PHOTO_TOTAL_BYTES = Math.floor(((JSON_BODY_BYTES - JSON_RESERVE_BYTES) * 3) / 4);

const ACCEPT = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function photoCountLabel(count) {
  return count === 1 ? '1 imagen' : `${count} imágenes`;
}

export function pasteDecision({ inTextField, hasText, images }) {
  if (inTextField && hasText) return { takeImages: false };
  return { takeImages: images.length > 0 };
}

export function filesFromClipboardData(data) {
  if (!data) return [];
  const direct = data.files ? Array.from(data.files) : [];
  if (direct.length) return direct;
  const items = data.items ? Array.from(data.items) : [];
  const files = [];
  for (const item of items) {
    if (item.kind !== 'file' || typeof item.getAsFile !== 'function') continue;
    const file = item.getAsFile();
    if (file) files.push(file);
  }
  return files;
}

export function sniffImage(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (
    bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
  ) return 'image/png';
  if (
    bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return 'image/webp';
  return null;
}

export async function describeIncoming(file) {
  const label = file.name?.trim() || 'La imagen';
  if (file.size > INTAKE_PHOTO_BYTES) return { file, label, size: file.size, formatOk: false, reason: 'tamano', digest: '' };
  if (file.size < 8) return { file, label, size: file.size, formatOk: false, reason: 'formato', digest: '' };
  let bytes;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return { file, label, size: file.size, formatOk: false, reason: 'lectura', digest: '' };
  }
  const sniffed = sniffImage(bytes);
  const declared = String(file.type || '').toLowerCase() === 'image/jpg' ? 'image/jpeg' : String(file.type || '').toLowerCase();
  const format = sniffed || (ACCEPT.has(declared) ? declared : null);
  if (!format || (sniffed && declared && declared !== 'application/octet-stream' && ACCEPT.has(declared) && sniffed !== declared)) {
    return { file, label, size: file.size, formatOk: false, reason: 'formato', digest: '' };
  }
  if (!sniffed) return { file, label, size: file.size, formatOk: false, reason: 'formato', digest: '' };
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const digest = [...new Uint8Array(hash)].map((part) => part.toString(16).padStart(2, '0')).join('');
  return { file, label, size: file.size, formatOk: true, reason: '', digest };
}

export function planPhotoAdditions(current, incoming) {
  const accepted = [];
  const notices = [];
  let total = current.reduce((sum, item) => sum + item.size, 0);
  const digests = new Set(current.map((item) => item.digest).filter(Boolean));
  let count = current.length;
  for (const candidate of incoming) {
    if (!candidate.formatOk) {
      notices.push(noticeFor(candidate));
      continue;
    }
    if (candidate.digest && digests.has(candidate.digest)) {
      notices.push(noticeFor({ ...candidate, reason: 'duplicada' }));
      continue;
    }
    if (count >= INTAKE_PHOTO_LIMIT) {
      notices.push(noticeFor({ ...candidate, reason: 'cantidad' }));
      break;
    }
    if (total + candidate.size > INTAKE_PHOTO_TOTAL_BYTES) {
      notices.push(noticeFor({ ...candidate, reason: 'total' }));
      continue;
    }
    accepted.push(candidate);
    count += 1;
    total += candidate.size;
    if (candidate.digest) digests.add(candidate.digest);
  }
  return { accepted, notices };
}

export function removePhoto(items, id) {
  const removed = items.find((item) => item.id === id) ?? null;
  return { removed, items: items.filter((item) => item.id !== id) };
}

function noticeFor(candidate) {
  const name = candidate.label || 'La imagen';
  if (candidate.reason === 'tamano') return `${name} supera 5 MB. Las demás se conservan.`;
  if (candidate.reason === 'total') return `${name} no cabe: el conjunto superaría el tamaño del expediente.`;
  if (candidate.reason === 'cantidad') return 'Solo caben 30 fotografías. Las demás se conservan.';
  if (candidate.reason === 'duplicada') return `${name} está duplicada y no se volvió a agregar.`;
  if (candidate.reason === 'lectura') return `${name} no se pudo leer. Las demás se conservan.`;
  return `${name} no es JPEG, PNG ni WebP. Las demás se conservan.`;
}
