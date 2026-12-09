export function declaredAmount(value, validation) {
  if (validation === 'not_provided' || value == null) return null;
  return value;
}

export function groupRepairLines(lines = []) {
  return {
    parts: lines.filter((line) => line.role === 'part'),
    labor: lines.filter((line) => line.role === 'labor'),
  };
}

export function galleryMove(ids, currentId, step) {
  const index = ids.indexOf(currentId);
  if (index < 0) return ids[0] ?? null;
  const next = index + step;
  if (next < 0 || next >= ids.length) return currentId;
  return ids[next];
}

export function sumDeclared(lines = [], amountKey, validationKey) {
  const amounts = lines
    .map((line) => declaredAmount(line?.[amountKey], line?.[validationKey]))
    .filter((amount) => amount != null);
  if (amounts.length === 0) return null;
  return amounts.reduce((sum, amount) => sum + amount, 0);
}

export function listAmount(item, tab) {
  const value = tab === 'visual' ? item?.quotedTotalMxn : item?.quotedMxn;
  return Number.isInteger(value) ? value : null;
}

const GENERIC_ZONE = new Set([
  'pintura', 'mano de obra', 'hojalateria', 'reparacion', 'montaje', 'servicio',
  'general', 'varios', 'refaccion', 'labor', 'trabajo', 'global', 'piezas',
]);

export function normalizeZoneName(value) {
  return String(value ?? '')
    .trim()
    .toLocaleLowerCase('es-MX')
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

export function zoneIdentity(line) {
  const name = normalizeZoneName(line?.part);
  if (!name || name.length > 80 || GENERIC_ZONE.has(name)) return null;
  return name;
}

function typedInteger(value) {
  if (Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^\d+$/.test(value)) {
    const parsed = Number(value);
    if (Number.isInteger(parsed)) return parsed;
  }
  return null;
}

export function lineAmount(line) {
  const typed = typedInteger(line?.priceMxn);
  if (typed != null) return typed;
  return declaredAmount(line?.quotedMxn, line?.quotedValidation);
}

const TREATMENT_LABELS = {
  repair_paint: 'Reparar y pintar',
  paint: 'Pintar',
  replace_paint: 'Sustituir y pintar',
  replace: 'Sustituir',
  mount: 'Montaje',
  other: 'Otro',
  uncertain: 'Incierto',
};

const LABOR_LABELS = {
  mount_and_paint: 'Montaje y pintura',
  mount: 'Montaje',
  paint: 'Pintura',
  repair: 'Reparación',
};

export function workLabel(line) {
  if (line?.role === 'labor') return LABOR_LABELS[line.labor] ?? line.labor ?? 'Mano de obra';
  if (line?.role === 'part') return 'Refacción';
  if (line?.treatment) return TREATMENT_LABELS[line.treatment] ?? line.treatment;
  return 'Partida';
}

const CONFIRMED_PART_COST = new Set(['supplier_confirmed', 'purchase_cost', 'confirmed']);

function partProvenance(line) {
  return typeof line?.partProvenance === 'string' ? line.partProvenance : null;
}

export function amountLabel(line) {
  if (line?.role === 'part') {
    return CONFIRMED_PART_COST.has(partProvenance(line))
      ? 'Costo de refacción'
      : 'Refacción · procedencia no registrada';
  }
  if (line?.role == null && line?.treatment === 'replace') {
    return CONFIRMED_PART_COST.has(partProvenance(line))
      ? 'Costo de refacción'
      : 'Costo de refacción estimado';
  }
  return workLabel(line);
}

const SEVERITY_LEVEL_NAMES = {
  leve: 'Leve',
  medio_leve: 'Medio-leve',
  medio: 'Medio',
  medio_fuerte: 'Medio-fuerte',
  fuerte: 'Fuerte',
};

export const SEVERITY_OPERATIONAL_LEVELS = [
  ['leve', 'Leve'],
  ['medio', 'Medio'],
  ['fuerte', 'Fuerte'],
];

const OPERATIONAL_NAMES = {
  leve: 'Leve',
  medio: 'Medio',
  fuerte: 'Fuerte',
};

const PROVENANCE_LABELS = {
  human_declaration: 'Declaración humana',
  authenticated_owner: 'Validación del propietario',
  visual_inference: 'Inferencia visual',
  insufficient_evidence: 'Evidencia insuficiente',
};

export function operationalSeverityLevel(level) {
  if (level === 'leve' || level === 'medio_leve') return 'leve';
  if (level === 'medio') return 'medio';
  if (level === 'medio_fuerte' || level === 'fuerte') return 'fuerte';
  return null;
}

function severityNormalization(level) {
  const operational = operationalSeverityLevel(level);
  if (!operational || operational === level) return null;
  return OPERATIONAL_NAMES[operational];
}

function presentSeverity(annotation, state) {
  const source = annotation.effectiveSeverityV2 ?? annotation.normalizedLevel ?? annotation.level;
  const operational = operationalSeverityLevel(source);
  const level = operational ? OPERATIONAL_NAMES[operational] : 'Desconocido';
  if (severityNormalization(annotation.level)) return { level, state: null };
  return { level, state };
}

export function severityPresentation(annotation) {
  if (!annotation) return { level: 'Sin clasificación', state: null };
  if (annotation.status === 'validated' && annotation.provenance === 'authenticated_owner') {
    return presentSeverity(annotation, 'Validado');
  }
  if (annotation.status === 'validated' && annotation.authorization === 'authorized_intake' && annotation.provenance === 'human_declaration') {
    return presentSeverity(annotation, 'Verificado en origen');
  }
  if (annotation.status === 'unknown' && annotation.provenance === 'insufficient_evidence') {
    return { level: 'Desconocido', state: null };
  }
  if (annotation.status === 'proposed' && annotation.provenance === 'human_declaration' && annotation.inferenceMethod == null) {
    return presentSeverity(annotation, 'Pendiente de validación');
  }
  if (annotation.status === 'proposed' && annotation.provenance === 'visual_inference' && annotation.inferenceMethod === 'visual_assessment') {
    return presentSeverity(annotation, 'Propuesta IA');
  }
  return { level: 'Sin clasificación', state: null };
}

export function internalDamagePresentation(note) {
  const registered = note?.state === 'registered' && note?.warning === true && Array.isArray(note.items) && note.items.length > 0;
  if (!registered) {
    return { label: 'No especificado', warning: false, note: null, items: [] };
  }
  return {
    label: 'Posibles daños internos',
    warning: true,
    note: 'Advertencia. No es un daño confirmado.',
    items: note.items.map((item) => ({
      scope: item.scope,
      part: item.part ?? null,
      label: item.scope === 'part' && item.part ? item.part : 'Vehículo',
    })),
  };
}

export function severityLevelLabel(level) {
  const operational = operationalSeverityLevel(level);
  return operational ? OPERATIONAL_NAMES[operational] : 'Desconocido';
}

function declaredSeverityLabel(level) {
  return SEVERITY_LEVEL_NAMES[level] ?? 'Desconocido';
}

function historyState(item) {
  if (item.status === 'validated' && item.provenance === 'authenticated_owner') return 'Validado';
  if (item.status === 'validated' && item.authorization === 'authorized_intake' && item.provenance === 'human_declaration') return 'Verificado en origen';
  if (item.status === 'proposed' && item.provenance === 'human_declaration' && item.inferenceMethod == null) return 'Pendiente de validación';
  if (item.status === 'proposed' && item.provenance === 'visual_inference' && item.inferenceMethod === 'visual_assessment') return 'Propuesta IA';
  return null;
}

const VIABILITY_LABELS = {
  repairable: 'Reparable',
  non_repairable: 'Irrecuperable',
  uncertain: 'Viabilidad incierta',
  unknown: 'No evaluada',
};

export function viabilityLabel(value) {
  return VIABILITY_LABELS[value] ?? 'No evaluada';
}

export function priceBasisLabel(line) {
  if (line?.priceBasis === 'customer_estimate') return 'Precio estimado al cliente';
  if (line?.priceBasis === 'acquisition_cost') return 'Costo real de adquisición';
  if (line?.priceBasis === 'supplier_confirmed') return 'Precio confirmado de proveedor';
  if (line?.priceBasis === 'contracted') return 'Precio contratado';
  return null;
}

export function replacementConditionLabel(line) {
  return line?.replacementCondition === 'new_undamaged' ? 'Nueva y sin daño' : null;
}

export function breakdownLabel(line) {
  if (isReplacementLine(line)) {
    if (line?.replacementKind === 'generic_high_quality') return 'Refacción genérica de alta calidad';
    if (line?.replacementKind === 'oem') return 'Refacción original';
    if (line?.replacementKind === 'used_reconditioned') return 'Refacción usada o reacondicionada';
    return 'Refacción';
  }
  if (line?.treatment === 'mount_and_paint' || line?.labor === 'mount_and_paint') return 'Montaje y pintura';
  if (line?.treatment === 'mount' || line?.labor === 'mount') return 'Montaje';
  return workLabel(line);
}

function isReplacementLine(line) {
  return line?.charge === 'replacement_part'
    || Boolean(line?.replacementKind)
    || line?.replacementCondition === 'new_undamaged'
    || line?.priceBasis === 'customer_estimate'
    || line?.priceBasis === 'acquisition_cost'
    || line?.priceBasis === 'supplier_confirmed'
    || line?.priceBasis === 'contracted';
}

export function zoneIntervention(lines = []) {
  if (!lines.some(isReplacementLine)) return null;
  const severity = lines.find((line) => line?.zoneOriginalSeverity)?.zoneOriginalSeverity ?? null;
  const viability = lines.find((line) => line?.zoneViability)?.zoneViability ?? 'unknown';
  const treatment = lines.find((line) => line?.zoneAuthorizedTreatment)?.zoneAuthorizedTreatment ?? 'replace';
  return {
    originalDamage: severity ? severityLevelLabel(severity) : 'No evaluada',
    viability: viabilityLabel(viability),
    treatment: treatment === 'replace' ? 'Sustitución' : 'No evaluada',
  };
}

export function applyIntervention(lines = [], intervention) {
  if (!intervention) return lines ?? [];
  return (lines ?? []).map((line) => {
    const part = (intervention.parts ?? []).find((item) => item.lineId === line.lineId);
    const zone = (intervention.zones ?? []).find((item) => normalizeZoneName(item.part) === normalizeZoneName(line.part));
    if (!part && !zone) return line;
    return {
      ...line,
      charge: part ? 'replacement_part' : line.charge,
      replacementKind: part?.kind && part.kind !== 'unknown' ? part.kind : null,
      replacementCondition: part?.condition === 'new_undamaged' ? 'new_undamaged' : null,
      priceBasis: part?.priceBasis ?? 'unknown',
      commercialMarkupIncluded: part?.commercialMarkupIncluded === true ? true : null,
      zoneViability: zone?.viability ?? 'unknown',
      zoneOriginalSeverity: zone?.originalSeverity ?? null,
      zoneAuthorizedTreatment: zone?.authorizedTreatment ?? null,
    };
  });
}

const COLOR_PROVENANCE = new Set(['human_declaration', 'visual_inference', 'unknown', 'authenticated_owner']);

export function colorPresentation(annotation) {
  if (!annotation || typeof annotation !== 'object') return null;
  if (annotation.contractVersion != null && annotation.contractVersion !== 'color-v1') return null;
  const exterior = typeof annotation.exteriorColor === 'string' ? annotation.exteriorColor.trim() : '';
  const requested = typeof annotation.requestedColor === 'string' ? annotation.requestedColor.trim() : '';
  const original = typeof annotation.originalColor === 'string' ? annotation.originalColor.trim() : '';
  const provenance = COLOR_PROVENANCE.has(annotation.exteriorProvenance) ? annotation.exteriorProvenance : null;
  const requestedProvenance = COLOR_PROVENANCE.has(annotation.requestedProvenance) ? annotation.requestedProvenance : null;
  const originalLabel = original ? colorLabel(original) : null;
  if (annotation.status === 'validated' && provenance !== 'authenticated_owner') return null;
  if ((annotation.status === 'proposed' || annotation.status === 'unknown') && provenance === 'authenticated_owner') return null;
  if (annotation.status === 'unknown' || (!exterior && !requested && !original)) {
    return {
      mode: 'unknown',
      label: 'Color no determinado',
      current: null,
      requested: null,
      original: null,
      provenance: null,
      showProvenance: false,
      state: 'Desconocido',
    };
  }
  if (requested) {
    const shown = !exterior
      ? (requestedProvenance ?? 'unknown')
      : requestedProvenance && requestedProvenance !== provenance
        ? `${provenance ?? 'unknown'} → ${requestedProvenance}`
        : (provenance ?? requestedProvenance);
    return {
      mode: 'change',
      label: null,
      current: exterior ? colorLabel(exterior) : null,
      requested: colorLabel(requested),
      original: originalLabel,
      provenance: shown,
      showProvenance: true,
      state: colorState(annotation, requestedProvenance ?? provenance),
    };
  }
  if (!exterior && originalLabel) {
    return {
      mode: 'original',
      label: null,
      current: null,
      requested: null,
      original: originalLabel,
      provenance: 'human_declaration',
      showProvenance: true,
      state: 'Declarado por AutoFix',
    };
  }
  if (!provenance || !exterior) return null;
  return {
    mode: 'single',
    label: colorLabel(exterior),
    current: colorLabel(exterior),
    requested: null,
    original: originalLabel,
    provenance,
    showProvenance: true,
    state: colorState(annotation, provenance),
  };
}

function colorState(annotation, provenance) {
  if (annotation.status === 'validated' && provenance === 'authenticated_owner') return 'Validado';
  if (provenance === 'visual_inference' && annotation.inferenceMethod === 'body_pixel_sample') return 'Propuesta IA';
  if (provenance === 'visual_inference') return 'Propuesta IA';
  if (provenance === 'human_declaration' && annotation.status === 'proposed') return 'Declarado por AutoFix';
  if (annotation.status === 'unknown' || provenance === 'unknown') return 'Desconocido';
  return null;
}

export function vehicleColorSuffix() {
  return '';
}

const COLOR_SWATCHES = {
  blanco: '#f4f4f5',
  negro: '#18181b',
  rojo: '#dc2626',
  azul: '#2563eb',
  gris: '#6b7280',
  plata: '#cbd5e1',
  plateado: '#cbd5e1',
  verde: '#16a34a',
  amarillo: '#eab308',
  naranja: '#ea580c',
  cafe: '#92400e',
  beige: '#d6c6a8',
  dorado: '#ca8a04',
  vino: '#7f1d1d',
  guinda: '#9f1239',
  grafito: '#374151',
  marfil: '#f5f0e6',
  cobre: '#b87333',
  bronce: '#a97142',
  tinto: '#6b2138',
  arena: '#d4b483',
  crema: '#f3e5c0',
  hueso: '#e7e1d1',
};

export const PAINT_BASE_OPTIONS = [
  { id: 'WHITE', label: 'Blanco', hex: '#f4f4f5' },
  { id: 'BLACK', label: 'Negro', hex: '#18181b' },
  { id: 'GRAY_SILVER', label: 'Gris/Plata', hex: '#cbd5e1' },
  { id: 'RED', label: 'Rojo', hex: '#dc2626' },
  { id: 'BLUE', label: 'Azul', hex: '#2563eb' },
  { id: 'GREEN_YELLOW', label: 'Verde/Amarillo', hex: '#65a30d' },
  { id: 'OTHER', label: 'Otro', hex: '#a1a1aa' },
];

export const PAINT_SYSTEM_OPTIONS = [
  { id: 'STANDARD', label: 'Bicapa / Estándar', pill: 'Bicapa / Estándar · +0%', rate: 0 },
  { id: 'PEARL_TRICOAT', label: 'Perlado / Tricapa', pill: 'Perlado / Tricapa · +20%', rate: 0.2 },
  { id: 'SPECIAL_MATTE', label: 'Mate / Especial', pill: 'Mate / Especial · +25%', rate: 0.25 },
];

const PAINT_BASE_WORDS = {
  WHITE: ['blanco', 'marfil', 'hueso', 'crema'],
  BLACK: ['negro'],
  GRAY_SILVER: ['gris', 'plata', 'plateado', 'grafito'],
  RED: ['rojo', 'guinda', 'vino', 'tinto'],
  BLUE: ['azul'],
  GREEN_YELLOW: ['verde', 'amarillo'],
  OTHER: ['naranja', 'cafe', 'beige', 'dorado', 'cobre', 'bronce', 'arena'],
};

export function paintClassPresentation(annotation) {
  const literal = typeof annotation?.literalColor === 'string' && annotation.literalColor.trim()
    ? annotation.literalColor.trim()
    : (typeof annotation?.exteriorColor === 'string' ? annotation.exteriorColor.trim() : '');
  const base = PAINT_BASE_OPTIONS.some((item) => item.id === annotation?.baseColor)
    ? annotation.baseColor
    : baseFromLiteral(literal);
  const system = PAINT_SYSTEM_OPTIONS.some((item) => item.id === annotation?.paintSystem)
    ? annotation.paintSystem
    : systemFromFinish(annotation?.finish);
  const option = PAINT_BASE_OPTIONS.find((item) => item.id === base);
  const systemOption = PAINT_SYSTEM_OPTIONS.find((item) => item.id === system);
  const literalLabel = literal ? literal.charAt(0).toLocaleUpperCase('es-MX') + literal.slice(1) : '';
  return {
    baseColor: base,
    baseLabel: literalLabel || option?.label || 'Color no determinado',
    swatch: option?.hex ?? colorSwatch(literal),
    paintSystem: system,
    systemLabel: systemOption?.pill ?? 'Acabado no especificado',
    showRate: Boolean(systemOption),
  };
}

export function simulatePaintSurcharge(lines, paintSystem) {
  const rows = Array.isArray(lines) ? lines : [];
  const separated = rows.filter(isSeparatedPaintLine);
  const combined = rows.some(isCombinedPaintLine);
  if (!PAINT_SYSTEM_OPTIONS.some((item) => item.id === paintSystem)) {
    return { status: 'unspecified', adjustmentMxn: null, message: null, replacesQuote: false };
  }
  if (separated.length === 0 && combined) {
    return {
      status: 'not_separable',
      adjustmentMxn: null,
      message: 'Recargo no calculable sin desglose de pintura',
      replacesQuote: false,
    };
  }
  const amounts = separated.map(authorizedPaintAmount);
  if (separated.length === 0 || amounts.some((amount) => amount == null)) {
    return { status: 'not_applicable', adjustmentMxn: null, message: null, replacesQuote: false };
  }
  const baseMxn = amounts.reduce((sum, amount) => sum + amount, 0);
  const rate = PAINT_SYSTEM_OPTIONS.find((item) => item.id === paintSystem).rate;
  const adjustedMxn = Math.round(baseMxn * (1 + rate));
  return {
    status: 'simulated',
    baseMxn,
    adjustedMxn,
    adjustmentMxn: adjustedMxn - baseMxn,
    rate,
    message: 'Simulación comercial propuesta. No modifica la cotización.',
    replacesQuote: false,
  };
}

function baseFromLiteral(literal) {
  const tokens = String(literal ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-MX').split(/[^a-z0-9]+/).filter(Boolean);
  for (const [base, words] of Object.entries(PAINT_BASE_WORDS)) {
    if (tokens.some((token) => words.includes(token))) return base;
  }
  return null;
}

function systemFromFinish(finish) {
  const token = String(finish ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-MX');
  if (!token) return null;
  if (token === 'mate' || token === 'satinado') return 'SPECIAL_MATTE';
  if (token === 'tricapa') return 'PEARL_TRICOAT';
  if (['metalico', 'metalizado', 'solido', 'brillante', 'bicapa'].includes(token)) return 'STANDARD';
  return null;
}

function isSeparatedPaintLine(line) {
  if (line?.charge === 'replacement_part' || line?.role === 'part') return false;
  if (line?.labor === 'mount_and_paint' || line?.treatment === 'mount_and_paint') return false;
  return line?.treatment === 'paint' || line?.labor === 'paint';
}

function isCombinedPaintLine(line) {
  return line?.treatment === 'repair_paint' || line?.treatment === 'replace_paint' || line?.treatment === 'mount_and_paint' || line?.labor === 'mount_and_paint';
}

function authorizedPaintAmount(line) {
  const validation = line?.quotedValidation ?? line?.validation;
  const amount = line?.quotedMxn ?? line?.priceMxn;
  if (validation !== 'human_confirmed' || !Number.isInteger(amount) || amount < 1) return null;
  return amount;
}

export function colorSwatch(label) {
  const key = String(label ?? '').trim().toLocaleLowerCase('es-MX');
  return COLOR_SWATCHES[key] ?? null;
}

function readableProvenance(provenance) {
  if (provenance === 'visual_inference') return 'Propuesta IA';
  if (provenance === 'human_declaration') return 'Declarado por AutoFix';
  if (provenance === 'authenticated_owner') return 'Validado';
  return null;
}

function colorChip(role, label, note) {
  return {
    role,
    label,
    swatch: colorSwatch(label),
    note,
  };
}

export function colorDisplay(annotation) {
  const view = colorPresentation(annotation);
  if (!view) return null;
  if (view.mode === 'unknown') {
    return { mode: 'unknown', text: 'Color no determinado', swatch: null, note: null };
  }
  if (view.mode === 'change') {
    return {
      mode: 'change',
      current: view.current ? colorChip('Color actual', view.current, readableProvenance(annotation?.exteriorProvenance)) : null,
      requested: view.requested ? colorChip('Color solicitado', view.requested, readableProvenance(annotation?.requestedProvenance)) : null,
      original: view.original ? colorChip('Color original', view.original, null) : null,
    };
  }
  if (view.mode === 'original') {
    return {
      mode: 'original',
      text: view.original,
      swatch: colorSwatch(view.original),
      note: 'Color original · Declarado por AutoFix',
    };
  }
  const note = view.provenance === 'visual_inference'
    ? 'Propuesta IA'
    : view.provenance === 'authenticated_owner'
      ? 'Color exterior · Validado'
      : view.provenance === 'human_declaration'
        ? 'Color exterior · Declarado por AutoFix'
        : null;
  if (!view.label || !note) {
    return { mode: 'unknown', text: 'Color no determinado', swatch: null, note: null };
  }
  return {
    mode: 'single',
    text: view.label,
    swatch: colorSwatch(view.label),
    note,
  };
}

export function vehicleIdentityLabel(record) {
  if (!record || typeof record !== 'object') return '';
  const make = identityText(record.presentation?.make) || identityText(record.make);
  const model = identityText(record.model);
  const variant = identityText(record.variant);
  const year = identityYear(record.year);
  const parts = [make, model, variant, year].filter(Boolean);
  if (parts.length > 0) return parts.join(' ');
  return identityText(record.presentation?.label);
}

function identityText(value) {
  if (typeof value !== 'string') return '';
  return value.trim();
}

function identityYear(value) {
  const text = typeof value === 'number' ? String(value) : identityText(value);
  if (!/^(?:19|20)\d{2}$/.test(text)) return '';
  return text;
}

export function severityVerified(annotation) {
  if (!annotation || annotation.status !== 'validated') return false;
  if (annotation.provenance === 'authenticated_owner') return true;
  return annotation.authorization === 'authorized_intake' && annotation.provenance === 'human_declaration';
}

export function severityEditorOpen({ annotation, compact = false, subjectId = '', lineCount = 0, editing = false } = {}) {
  if (compact || !subjectId || lineCount < 1) return false;
  if (!severityVerified(annotation)) return true;
  return Boolean(editing);
}

function colorLabel(value) {
  return `${value.charAt(0).toLocaleUpperCase('es-MX')}${value.slice(1)}`;
}

export function declaredSeverityReview(lines = []) {
  const review = [];
  for (const zone of groupWorkZones(lines)) {
    const notes = zone.lines.map((line) => line?.severityAnnotation).filter(Boolean);
    if (notes.length !== zone.lines.length || notes.length === 0) continue;
    const signatures = new Set(notes.map((note) => [
      note.annotationId ?? '',
      note.lineId ?? '',
      note.level ?? '',
      note.status ?? '',
      note.provenance ?? '',
      note.inferenceMethod ?? '',
    ].join('\0')));
    const note = notes[0];
    if (signatures.size !== 1) continue;
    if (note.status !== 'proposed' || note.provenance !== 'human_declaration' || note.inferenceMethod != null) continue;
    if (!note.level || !note.annotationId || !note.lineId) continue;
    review.push({
      zoneId: zone.id,
      name: zone.name,
      level: note.level,
      annotationId: note.annotationId,
      lineId: note.lineId,
      provenance: 'human_declaration',
    });
  }
  return review;
}

export function retryDeclarations(review = [], conflicts = []) {
  const pending = new Set((conflicts ?? []).map((item) => item?.lineId).filter(Boolean));
  return (review ?? []).filter((item) => pending.has(item.lineId));
}

export function severityChangeRequested(annotation, level) {
  if (!level) return false;
  if (severityVerified(annotation) && annotation.level === level) return false;
  return true;
}

export function confirmTargets(lineIds, pendingIds) {
  const ids = [...new Set((lineIds ?? []).filter(Boolean))];
  const pending = [...new Set((pendingIds ?? []).filter((id) => ids.includes(id)))];
  return pending.length > 0 ? pending : ids;
}

export function severityHistoryRows(entries = []) {
  const seen = new Set();
  const rows = [];
  for (const item of entries) {
    if (!item) continue;
    const key = item.annotationId
      ? `${item.lineId ?? ''}:${item.annotationId}`
      : [item.lineId, item.level, item.status, item.provenance].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    const when = typeof item.recordedAt === 'string' && item.recordedAt.trim() ? item.recordedAt.trim() : null;
    const unknown = item.level == null && item.status === 'unknown';
    rows.push({
      key,
      lineId: item.lineId ?? null,
      level: unknown ? 'Desconocido' : declaredSeverityLabel(item.level),
      scaleVersion: item.scaleVersion ?? null,
      provenanceLabel: PROVENANCE_LABELS[item.provenance] ?? null,
      normalization: severityNormalization(item.level),
      state: historyState(item),
      when,
    });
  }
  return rows;
}

export function severityVisibleHistory(annotation) {
  const prior = severityHistoryRows(annotation?.history);
  const keepCurrent = annotation?.scaleVersion === 'severity-v1'
    || annotation?.level === 'medio_leve'
    || annotation?.level === 'medio_fuerte';
  if (!keepCurrent) return prior;
  return [...severityHistoryRows([annotation]), ...prior];
}

export async function confirmZoneLines(lineIds, confirm) {
  const recorded = [];
  const pending = [];
  for (const lineId of [...new Set((lineIds ?? []).filter(Boolean))]) {
    try {
      await confirm(lineId);
      recorded.push(lineId);
    } catch {
      pending.push(lineId);
    }
  }
  return {
    recorded,
    pending,
    complete: pending.length === 0 && recorded.length > 0,
  };
}

export function lineCharge(line) {
  if (line?.role === 'part') return 'part';
  if (line?.role === 'labor') {
    return line.labor === 'repair' || line.labor === 'paint' || line.labor === 'mount_and_paint' || line.labor === 'mount' ? 'labor' : null;
  }
  if (line?.role != null) return null;
  if (line?.charge === 'replacement_part' || line?.treatment === 'replace') return 'part';
  if (line?.treatment === 'mount_and_paint' || line?.treatment === 'mount' || line?.treatment === 'paint' || line?.treatment === 'repair') return 'labor';
  return null;
}

function chargeSignature(line) {
  if (line?.role === 'part' || line?.role === 'labor') return `${line.role}:${line.labor ?? ''}`;
  return `treatment:${line?.treatment ?? ''}`;
}

function severitySignature(annotation) {
  if (!annotation) return null;
  return [
    annotation.level ?? '',
    annotation.status ?? '',
    annotation.provenance ?? '',
    annotation.inferenceMethod ?? '',
  ].join('\0');
}

function severityCompatible(lines) {
  const signatures = lines
    .map((line) => severitySignature(line?.severityAnnotation))
    .filter((value) => value != null);
  return new Set(signatures).size <= 1;
}

function zoneCard(identity, items, separate) {
  const ordered = [...items].sort((left, right) => left.index - right.index);
  const lines = ordered.map((item) => item.line);
  const amounts = lines.map(lineAmount);
  const complete = amounts.every((amount) => amount != null);
  const anchor = lines[0];
  return {
    id: separate ? `line:${anchor?.lineId ?? ordered[0].index}` : `zone:${identity}`,
    name: anchor?.part ?? '',
    identity: separate ? null : identity,
    grouped: !separate,
    lines,
    subtotal: complete ? amounts.reduce((sum, amount) => sum + amount, 0) : null,
    order: ordered[0].index,
  };
}

export function groupWorkZones(lines = []) {
  const buckets = new Map();
  const loose = [];
  lines.forEach((line, index) => {
    const identity = zoneIdentity(line);
    if (!identity) {
      loose.push({ line, index });
      return;
    }
    if (!buckets.has(identity)) buckets.set(identity, []);
    buckets.get(identity).push({ line, index });
  });
  const cards = [];
  for (const [identity, items] of buckets) {
    const signatures = items.map(({ line }) => chargeSignature(line));
    const charges = items.map(({ line }) => lineCharge(line));
    const unique = new Set(signatures).size === signatures.length;
    const classified = charges.every((charge) => charge != null);
    if (items.length > 1 && unique && classified && severityCompatible(items.map(({ line }) => line))) {
      cards.push(zoneCard(identity, items, false));
    } else {
      items.forEach((item) => loose.push(item));
    }
  }
  loose.forEach((item) => cards.push(zoneCard(null, [item], true)));
  cards.sort((left, right) => left.order - right.order);
  return cards.map(({ order, ...card }) => card);
}

function sumCharge(lines, charge) {
  const selected = lines.filter((line) => lineCharge(line) === charge);
  if (selected.some((line) => lineAmount(line) == null)) return { sum: null, count: selected.length };
  return {
    sum: selected.reduce((total, line) => total + lineAmount(line), 0),
    count: selected.length,
  };
}

export function economicSummary(lines = [], documentTotal) {
  const total = Number.isInteger(documentTotal) ? documentTotal : null;
  const parts = sumCharge(lines, 'part');
  const labor = sumCharge(lines, 'labor');
  const unclassified = lines.filter((line) => lineCharge(line) == null).length;
  const amounts = lines.map(lineAmount);
  const complete = amounts.every((amount) => amount != null);
  const zoneSum = complete ? amounts.reduce((sum, amount) => sum + amount, 0) : null;
  return {
    parts: parts.sum,
    partsCount: parts.count,
    labor: labor.sum,
    laborCount: labor.count,
    unclassified,
    documentTotal: total,
    zoneSum,
    reconciles: total != null && complete && zoneSum === total,
  };
}

function unclassifiedAmount(lines) {
  const amounts = lines.filter((line) => lineCharge(line) == null).map(lineAmount);
  if (amounts.length === 0 || amounts.some((amount) => amount == null)) return null;
  return amounts.reduce((sum, amount) => sum + amount, 0);
}

export function financialPresentation(lines = [], documentTotal) {
  const summary = economicSummary(lines, documentTotal);
  const single = lines.length === 1 ? lines[0] : null;
  const combined = Boolean(
    single
    && single.role == null
    && single.treatment === 'repair_paint'
    && lineCharge(single) == null
    && lineAmount(single) != null,
  );
  const mode = combined ? 'combined' : summary.unclassified > 0 ? 'partial' : 'classified';
  return {
    ...summary,
    mode,
    unclassifiedAmount: summary.unclassified > 0 ? unclassifiedAmount(lines) : null,
    showParts: mode === 'classified' || (mode === 'partial' && summary.partsCount > 0),
    showLabor: mode === 'classified' || (mode === 'partial' && summary.laborCount > 0),
    showUnclassified: mode === 'partial',
  };
}

export function presentedAmountLabel(line, mode) {
  if (mode === 'combined' && line?.role == null && line?.treatment === 'repair_paint') {
    return 'Reparación y pintura';
  }
  return amountLabel(line);
}

const SYSTEM_DISCREPANCY = 'Posible discrepancia visual: la fotografía parece mostrar el lado contrario de la pieza declarada. Procedencia: visual_inference. No es un hecho confirmado.';
const SYSTEM_VISUAL = 'Advertencia visual no aplicada: la inferencia no sustituye la severidad declarada. Procedencia: visual_inference.';
const SYSTEM_CLARIFICATION = 'La severidad escrita no es un nivel explícito de severity-v1 y queda sin clasificación.';
const SYSTEM_CLARIFICATION_V2 = 'La severidad escrita no es un nivel explícito de severity-v2 y queda sin clasificación.';
const HUMAN_QUOTE = /^la cotizacion (?:declara|describe)\b/;
const HUMAN_OPERATOR = /^autofix indica\b/;
const PHOTO_SOURCE = /\b(?:las fotografias muestran|la fotografia muestra)\b/;
const VISUAL_SOURCE = /\bse observa\b/;
const UNDECLARED = /\bno (?:fue declarado|fueron declarados)\b/;
const NOT_IN_IMAGE = /\bno (?:aparece|se observa) en (?:las imagenes|la imagen)\b/;

function foldText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('es-MX')
    .replace(/\s+/g, ' ')
    .trim();
}

function sideOfName(value) {
  const found = new Set(foldText(value).match(/\b(?:derecha|izquierda)\b/gu) ?? []);
  if (found.size !== 1) return null;
  return [...found][0];
}

function oppositeName(part, side) {
  const other = side === 'derecha' ? 'izquierda' : 'derecha';
  return foldText(part).replace(new RegExp(`\\b${side}\\b`, 'u'), other);
}

function questionsCorrespondence(folded, lines) {
  if (!PHOTO_SOURCE.test(folded)) return false;
  return (lines ?? []).some((line) => {
    const part = typeof line?.part === 'string' ? line.part : '';
    const side = sideOfName(part);
    const declared = foldText(part);
    if (!side || !declared) return false;
    const declaredMissing = NOT_IN_IMAGE.test(folded) && folded.includes(declared);
    const namesOpposite = folded.includes(oppositeName(part, side));
    return declaredMissing || namesOpposite;
  });
}

function classifyObservation(text, lines) {
  const folded = foldText(text);
  if (folded === foldText(SYSTEM_DISCREPANCY)) {
    return {
      kind: 'review',
      correspondence: true,
      note: 'Posible discrepancia · Pendiente de revisión · No es un hecho confirmado',
    };
  }
  if (folded === foldText(SYSTEM_VISUAL)) {
    return { kind: 'visual', correspondence: false, note: 'No es un hecho confirmado' };
  }
  if (folded === foldText(SYSTEM_CLARIFICATION) || folded === foldText(SYSTEM_CLARIFICATION_V2)) {
    return { kind: 'review', correspondence: false, note: 'Dato incompleto · Procedencia no determinada' };
  }
  const human = HUMAN_QUOTE.test(folded) || HUMAN_OPERATOR.test(folded);
  const visual = PHOTO_SOURCE.test(folded) || VISUAL_SOURCE.test(folded);
  if (questionsCorrespondence(folded, lines)) {
    return {
      kind: 'review',
      correspondence: true,
      note: 'Posible discrepancia · Pendiente de revisión · No es un hecho confirmado',
    };
  }
  if (UNDECLARED.test(folded)) {
    return { kind: 'review', correspondence: false, note: 'Dato incompleto · Pendiente de revisión' };
  }
  if (human && visual) {
    return { kind: 'review', correspondence: false, note: 'Atribuciones mezcladas · Procedencia no determinada' };
  }
  if (human) {
    return {
      kind: 'human',
      correspondence: false,
      note: HUMAN_OPERATOR.test(folded) ? 'Atribuida a AutoFix' : 'Atribuida a la cotización',
    };
  }
  if (visual) {
    return { kind: 'visual', correspondence: false, note: 'No es un hecho confirmado' };
  }
  return { kind: 'unknown', correspondence: false, note: 'Procedencia no determinada' };
}

export function groupObservations(observations = [], lines = []) {
  const groups = { human: [], visual: [], review: [], unknown: [] };
  const seen = new Set();
  for (const item of observations ?? []) {
    if (typeof item !== 'string') continue;
    const text = item.trim();
    const key = foldText(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const reading = classifyObservation(text, lines);
    groups[reading.kind].push({
      text,
      note: reading.note,
      correspondence: reading.correspondence,
    });
  }
  return groups;
}

export function correspondencePending(observations = [], lines = []) {
  return groupObservations(observations, lines).review.some((item) => item.correspondence);
}

export function paintScopeLabel(scope) {
  if (scope?.category === 'exterior_repaint') return 'Repintado exterior';
  if (scope?.category === 'exterior_with_interiors') return 'Repintado exterior con interiores';
  if (scope?.category === 'color_change_full') return 'Cambio de color — exterior e interiores';
  if (scope?.mode === 'color_change' && scope?.coverage === 'exterior') return 'Cambio de color — solo exterior';
  return 'Alcance por determinar';
}

export function paintScopeClassified(scope) {
  return paintScopeLabel(scope) !== 'Alcance por determinar';
}

export function paintBodyworkLabel(scope) {
  if (scope?.bodyworkIntensity === 'light') return 'Ligera';
  if (scope?.bodyworkIntensity === 'moderate') return 'Media';
  if (scope?.bodyworkIntensity === 'major') return 'Mayor';
  if (scope?.bodywork === 'included') return 'Intensidad desconocida';
  return null;
}
