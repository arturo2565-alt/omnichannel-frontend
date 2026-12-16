const MONEY = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });

const PROVENANCE = { synthetic: 'Sintética', human: 'Humana' };
const ARCHIVE = {
  archived_private: 'Archivado en privado',
  photos_pending: 'Fotografías pendientes',
  incomplete: 'Incompleto',
  not_required: 'Sin fotografías requeridas',
};
const PHOTO = { pending: 'Pendiente', verified: 'Verificada', failed: 'Fallida' };
const OUTBOX = { pending: 'Pendiente', retrying: 'En reintento', exported: 'Exportada', absent: 'Sin exportación' };

export function presentV2Money(value) {
  return value == null ? 'No proporcionado' : MONEY.format(value);
}

export function presentV2Lab(summary, file, photos, outbox) {
  if (!summary || summary.available === false) {
    return {
      title: 'Calibration V2 · Laboratorio',
      available: false,
      notice: 'El esquema V2 no está en esta base. El Centro V1 sigue igual.',
    };
  }
  return {
    title: 'Calibration V2 · Laboratorio',
    available: true,
    notice: 'Lectura directa de PostgreSQL. No entra en los contadores humanos ni en el Price Engine.',
    heritage: summary.heritage?.documents ?? 0,
    syntheticCases: summary.cases?.synthetic ?? 0,
    humanCases: summary.cases?.human ?? 0,
    duplicates: summary.duplicateSubjects ?? 0,
    file: file?.available ? {
      subjectId: file.subjectId,
      provenance: PROVENANCE[file.provenance] ?? 'No determinada',
      identity: [file.make, file.model, file.year].filter((item) => item != null && item !== '').join(' ') || 'No proporcionado',
      declared: presentV2Money(file.declaredTotalMxn),
      declaredStored: file.declaredTotalMxn ?? null,
      calculatedStored: file.calculatedTotalMxn ?? null,
      breakdown: (file.lines ?? []).length > 0 ? 'Con partidas' : 'Sin partidas',
      calculated: (file.lines ?? []).length > 0 ? presentV2Money(file.calculatedTotalMxn) : null,
      archive: ARCHIVE[file.archiveStatus] ?? 'No determinado',
      lines: (file.lines ?? []).map((line) => ({
        id: line.lineId,
        part: line.part,
        evidence: line.evidence || 'No proporcionado',
        amount: presentV2Money(line.priceMxn),
      })),
      photos: (photos?.photos ?? []).map((photo) => ({
        id: photo.photoId,
        status: PHOTO[photo.storageStatus] ?? 'No determinado',
      })),
      photoNotice: (photos?.photos ?? []).length === 0 ? 'Sin fotografías' : null,
      outbox: OUTBOX[outbox?.status] ?? 'No determinado',
    } : null,
  };
}
