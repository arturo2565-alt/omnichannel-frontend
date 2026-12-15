export const INTAKE_RESULT = {
  listo_para_revisar: 'Listo para revisar',
  registrado: 'Registrado',
  ya_existe: 'Ya existe',
  requiere_correccion: 'Requiere corrección',
  evidencia_pendiente: 'Evidencia pendiente',
  enriquecimiento_pendiente: 'Enriquecimiento pendiente',
  error_recuperable: 'Error recuperable',
};

export const INTAKE_CHANNEL = {
  af: 'Expediente con fotografías',
  rq: 'Reparación textual',
  cq: 'Pintura integral',
};

export function intakeResultLabel(code) {
  return INTAKE_RESULT[code] ?? 'Requiere corrección';
}

export function selectedDetailTab(id, tab) {
  if (/^CQ-\d{6}$/.test(id)) return 'commercial';
  if (/^AF-\d{6}$/.test(id)) return 'visual';
  if (/^RQ-\d{6}$/.test(id)) return 'repair';
  return tab === 'paint' ? 'commercial' : 'repair';
}

export function colorSourceLabel(source) {
  if (source === 'human_declaration') return 'Declarado por AutoFix';
  if (source === 'visual_inference') return 'Propuesta IA';
  return '';
}

export function intakeCauseLabel(cause) {
  if (cause === 'severidad_permiso') return 'No hay permiso para confirmar la severidad.';
  if (cause === 'severidad_sesion') return 'La sesión no autoriza la confirmación de la severidad.';
  if (cause === 'severidad_conflicto') return 'La severidad declarada no coincide con la anotación guardada.';
  if (cause === 'severidad_almacenamiento') return 'No se pudo guardar la confirmación de la severidad.';
  if (cause === 'color_pendiente') return 'El color declarado no se pudo escribir.';
  return '';
}

export function intakeStatusLines(preview) {
  if (!preview) return [];
  const lines = [intakeResultLabel(preview.disposition)];
  if (preview.photoArchive === 'archivado') lines.push('Fotografías archivadas');
  else if (preview.photoArchive === 'pendiente') lines.push('Fotografías pendientes');
  else if (preview.photoArchive === 'sin_fotografias') lines.push('Sin fotografías');
  if (preview.severityApproval === 'validado') lines.push('Severidad humana verificada');
  else if (preview.severityApproval === 'propuesto') lines.push('Severidad humana pendiente');
  if (preview.colorRecord === 'registrado') lines.push('Color registrado');
  else if (preview.colorRecord === 'pendiente') lines.push('Color pendiente de escritura');
  const cause = preview.pendingNote || intakeCauseLabel(preview.cause);
  if (cause) lines.push(cause);
  return lines;
}

export function intakeKeepsDraft(preview) {
  if (!preview?.recordId) return true;
  return preview.disposition === 'error_recuperable'
    || preview.disposition === 'evidencia_pendiente'
    || preview.disposition === 'requiere_correccion';
}

export function intakeClearsForm(preview) {
  return Boolean(preview?.recordId)
    && !intakeKeepsDraft(preview)
    && (preview.disposition === 'registrado' || preview.disposition === 'ya_existe' || preview.disposition === 'enriquecimiento_pendiente');
}

export function intakeShowsPriorReceipt(preview) {
  return !preview;
}

export function intakePhotoUrls(items) {
  return (items ?? []).map((item) => item?.url).filter(Boolean);
}

export function shouldResendIntakePhotos(error) {
  return error?.status === 400 && error?.code === 'INTAKE_PHOTO_CACHE_MISS';
}

export async function sendIntakePhotos({ send, items, encoded, readFiles }) {
  const reusable = items.length > 0 && items.every((item) => /^[a-f0-9]{64}$/.test(item.digest));
  if (!reusable) return send(await readFiles());
  try {
    return await send(items.map((item) => ({ sha256: item.digest })));
  } catch (error) {
    if (!shouldResendIntakePhotos(error)) throw error;
    const ready = items.every((item) => encoded.has(item.digest));
    const photos = ready
      ? items.map((item) => ({ dataBase64: encoded.get(item.digest) }))
      : await readFiles();
    return send(photos);
  }
}
