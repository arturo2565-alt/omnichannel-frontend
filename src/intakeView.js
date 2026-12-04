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
