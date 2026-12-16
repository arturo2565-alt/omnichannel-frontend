const GAPS = {
  total_distinto: 'El total declarado no coincide con las partidas.',
  importe_duplicado: 'Hay dos importes distintos para la misma partida.',
  importe_omitido: 'Falta un importe que sí está en el texto.',
  precio_conjunto: 'Hay un precio conjunto incompleto.',
  lectura_sin_respaldo: 'Una lectura no está respaldada por el texto.',
  cita_ausente: 'Una partida no conserva su cita.',
  precio_no_entero: 'Hay un importe que no es un entero.',
  canal_ambiguo: 'La categoría no quedó clara.',
  partida_no_leida: 'Hay una partida sin lectura.',
  extraccion_incompleta: 'La extracción quedó incompleta.',
};

export function presentV2Ingest(draft) {
  const preparation = draft?.preparation;
  if (!preparation) {
    return { ready: false, notice: 'Pega la cotización para preparar el expediente.', lines: [], joints: [], gaps: [], proposals: [] };
  }
  const hasBreakdown = (preparation.lines ?? []).length > 0 || (preparation.joints ?? []).length > 0;
  return {
    ready: draft.registerable === true,
    notice: draft.registerable
      ? 'Listo para revisión. Todavía no se ha registrado.'
      : 'Queda pendiente. No se registra hasta corregir el texto.',
    model: draft.modelStatus ?? 'absent',
    modelMs: Number.isFinite(draft.modelMs) ? draft.modelMs : null,
    channel: preparation.channel,
    declared: preparation.declaredTotalMxn ?? null,
    calculated: hasBreakdown ? preparation.calculatedTotalMxn : null,
    lines: preparation.lines ?? [],
    joints: preparation.joints ?? [],
    gaps: (preparation.gaps ?? []).map((code) => GAPS[code] ?? code),
    proposals: (preparation.proposals ?? []).filter((item) => item.authority === 'model_proposal'),
    reviewToken: preparation.reviewToken,
    make: preparation.make ?? '',
    modelName: preparation.model ?? '',
    year: preparation.year ?? '',
  };
}

export function citedCorrection(text, value) {
  const phrase = String(value ?? '').trim();
  if (phrase.length < 2 || phrase.length > 40) return '';
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?=$|[^\\p{L}\\p{N}])`, 'iu').test(text) ? phrase : '';
}
