import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { prepareCalibrationIntake, registerCalibrationIntake } from './calibrationApi.js';
import { INTAKE_CHANNEL, colorSourceLabel, intakeClearsForm, intakePhotoUrls, intakeResultLabel, intakeShowsPriorReceipt, intakeStatusLines, sendIntakePhotos } from './intakeView.js';
import { PAINT_BASE_OPTIONS, PAINT_SYSTEM_OPTIONS, breakdownLabel, groupWorkZones, paintBodyworkLabel, paintScopeLabel, priceBasisLabel, replacementConditionLabel, severityLevelLabel, viabilityLabel, workLabel, zoneIntervention } from './calibrationView.js';
import {
  describeIncoming,
  filesFromClipboardData,
  pasteDecision,
  photoCountLabel,
  planPhotoAdditions,
  removePhoto,
} from './intakePhotos.js';

const fieldClass = 'mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-sky-300 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100';

function suggestedVehicleLabel(suggestion) {
  if (!suggestion) return '';
  return [suggestion.make, suggestion.model, suggestion.year].filter((item) => item != null && item !== '').join(' ');
}

function vehicleFieldLabel(field) {
  if (field === 'make') return 'Marca';
  if (field === 'model') return 'Modelo';
  return 'Año';
}

function readPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result ?? '');
      resolve({ dataBase64: value.slice(value.indexOf(',') + 1) });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function IntakePanel({ onRecorded }) {
  const client = useQueryClient();
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState({ items: [], notice: '' });
  const [dragOver, setDragOver] = useState(false);
  const attachmentsRef = useRef(attachments);
  attachmentsRef.current = attachments;
  const [preview, setPreview] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [dirty, setDirty] = useState(false);
  const quoteRef = useRef(null);
  const registerLock = useRef(false);
  const intakeSession = useRef(null);
  const encodedRef = useRef(new Map());
  const [lines, setLines] = useState([]);
  const [total, setTotal] = useState('');
  const [reviewed, setReviewed] = useState(null);
  const [internalRegistered, setInternalRegistered] = useState(false);
  const [baseColor, setBaseColor] = useState('');
  const [paintSystem, setPaintSystem] = useState('');
  const prepare = useMutation({
    mutationFn: async () => {
      const photos = await Promise.all(attachments.items.map((item) => readPhoto(item.file)));
      attachments.items.forEach((item, index) => {
        if (item.digest && photos[index]?.dataBase64) encodedRef.current.set(item.digest, photos[index].dataBase64);
      });
      const corrections = dirty && preview ? {
        lines: lines.map((line) => ({
          part: line.part,
          treatment: line.treatment,
          severity: line.severity || null,
          priceMxn: Number(line.priceMxn),
        })),
        totalMxn: Number(total) || null,
      } : undefined;
      const next = await prepareCalibrationIntake({ text, photos, ...(corrections ? { corrections } : {}) });
      return { next, corrections: corrections ?? null };
    },
    onSuccess: ({ next, corrections }) => {
      intakeSession.current = next.intakeSession ?? null;
      setPreview(next);
      setReceipt(null);
      setLines(next.lines ?? []);
      setTotal(next.totalMxn == null ? '' : String(next.totalMxn));
      setReviewed(corrections);
      setInternalRegistered((next.internalDamage ?? []).length > 0);
      setBaseColor(next.colors?.baseColor ?? '');
      setPaintSystem(next.colors?.paintSystem ?? '');
      setDirty(false);
    },
  });
  const applyVehicle = useMutation({
    mutationFn: async () => {
      if (dirty || prepare.isPending || register.isPending) throw new Error('stale');
      const photos = await Promise.all(attachments.items.map((item) => readPhoto(item.file)));
      const proof = preview?.semantic?.vehicleSuggestion?.proof;
      const reviewToken = preview?.reviewToken;
      const session = intakeSession.current;
      if (!proof || !reviewToken || !session) throw new Error('stale');
      const confirmation = { applySuggestedVehicle: true, vehicleSuggestionReviewToken: reviewToken, vehicleSuggestionProof: proof, intakeSession: session };
      const next = await prepareCalibrationIntake({
        text,
        photos,
        ...(reviewed ? { corrections: reviewed } : {}),
        ...confirmation,
        reviewToken,
      });
      return next;
    },
    onSuccess: (next) => {
      intakeSession.current = next.intakeSession ?? null;
      setPreview(next);
      setReceipt(null);
      setLines(next.lines ?? []);
      setTotal(next.totalMxn == null ? '' : String(next.totalMxn));
      setDirty(false);
    },
  });
  const register = useMutation({
    mutationFn: async () => {
      const items = attachmentsRef.current.items;
      const vehicle = preview?.vehicle;
      const identity = vehicle && [vehicle.make, vehicle.model, vehicle.year, vehicle.variant].some((item) => item != null && item !== '')
        ? { make: vehicle.make ?? null, model: vehicle.model ?? null, year: vehicle.year ?? null, variant: vehicle.variant ?? null }
        : null;
      const corrections = {
        ...(reviewed ?? {}),
        ...(identity ? { vehicle: { ...(reviewed?.vehicle ?? {}), ...identity } } : {}),
      };
      const send = (photos) => registerCalibrationIntake({
        text,
        photos,
        ...(reviewed || identity ? { corrections } : {}),
        reviewToken: preview.reviewToken,
        intakeReviewed: true,
        internalDamage: { reviewed: true, registered: internalRegistered },
        ...(baseColor ? { paintClass: { reviewed: true, baseColor, paintSystem: paintSystem || null } } : {}),
      });
      return sendIntakePhotos({
        send,
        items,
        encoded: encodedRef.current,
        readFiles: () => Promise.all(items.map((item) => readPhoto(item.file))),
      });
    },
    onSuccess: (next) => {
      const refreshCentro = () => {
        if (!next.recordId) return;
        void client.invalidateQueries({
          predicate: (query) => Array.isArray(query.queryKey) && query.queryKey.includes('calibration'),
        });
      };
      if (!intakeClearsForm(next)) {
        setPreview(next);
        refreshCentro();
        return;
      }
      intakePhotoUrls(attachmentsRef.current.items).forEach((url) => URL.revokeObjectURL(url));
      setAttachments({ items: [], notice: '' });
      setText('');
      setPreview(null);
      setLines([]);
      setTotal('');
      setReviewed(null);
      setInternalRegistered(false);
      setBaseColor('');
      setPaintSystem('');
      setDirty(false);
      setReceipt(next);
      queueMicrotask(() => quoteRef.current?.focus());
      refreshCentro();
    },
  });
  useEffect(() => () => {
    attachmentsRef.current.items.forEach((item) => URL.revokeObjectURL(item.url));
  }, []);
  async function addIncoming(list, origin) {
    const described = [];
    for (const file of list) described.push(await describeIncoming(file));
    let accepted = 0;
    setAttachments((current) => {
      const plan = planPhotoAdditions(current.items, described);
      accepted = plan.accepted.length;
      const added = plan.accepted.map((candidate) => ({
        id: crypto.randomUUID(),
        file: candidate.file,
        origin,
        digest: candidate.digest,
        size: candidate.size,
        url: URL.createObjectURL(candidate.file),
      }));
      return {
        items: [...current.items, ...added],
        notice: plan.notices.join(' '),
      };
    });
    if (accepted > 0) {
      setPreview(null);
      setReviewed(null);
    }
  }
  function onPaste(event) {
    const images = filesFromClipboardData(event.clipboardData);
    const decision = pasteDecision({
      inTextField: Boolean(event.target.closest?.('textarea, input:not([type="file"])')),
      hasText: Boolean(event.clipboardData?.getData('text/plain')),
      images,
    });
    if (!decision.takeImages) return;
    event.preventDefault();
    addIncoming(images, 'clipboard');
  }
  function onDrop(event) {
    event.preventDefault();
    setDragOver(false);
    addIncoming([...event.dataTransfer.files], 'file');
  }
  function removeItem(id) {
    setAttachments((current) => {
      const next = removePhoto(current.items, id);
      if (next.removed?.url) URL.revokeObjectURL(next.removed.url);
      return { items: next.items, notice: '' };
    });
    setPreview(null);
    setReviewed(null);
  }
  const result = preview ? intakeResultLabel(preview.disposition) : '';
  const canRegister = preview?.disposition === 'listo_para_revisar' && !dirty && !register.isPending && !prepare.isPending && !applyVehicle.isPending;
  function submitRegister() {
    if (registerLock.current || !canRegister) return;
    registerLock.current = true;
    register.mutate(undefined, { onSettled: () => { registerLock.current = false; } });
  }
  const busy = prepare.isPending || register.isPending || applyVehicle.isPending;
  const priceField = (line, index) => (
    <label className="text-xs text-gray-500">
      Precio
      <input
        inputMode="numeric"
        value={line.priceMxn}
        aria-label={`Precio de ${line.part}`}
        className={fieldClass}
        onChange={(event) => {
          const next = lines.map((item, itemIndex) => itemIndex === index ? { ...item, priceMxn: event.target.value } : item);
          setLines(next);
          setDirty(true);
        }}
      />
    </label>
  );

  return (
    <section className="mt-4 min-w-0 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900" aria-labelledby="nuevo-expediente" aria-busy={busy} onPaste={onPaste}>
      <h2 id="nuevo-expediente" className="text-base font-semibold">Nuevo expediente</h2>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Pega la cotización de WhatsApp y adjunta las fotografías. No hace falta armar un archivo.</p>
      <label className="mt-3 block text-xs font-medium text-gray-500" htmlFor="intake-text">
        Cotización
        <textarea
          id="intake-text"
          ref={quoteRef}
          value={text}
          onChange={(event) => { setText(event.target.value); setPreview(null); setReceipt(null); setReviewed(null); setInternalRegistered(false); setBaseColor(''); setPaintSystem(''); }}
          rows={8}
          className={fieldClass}
          placeholder="Pega aquí el texto de la cotización"
        />
      </label>
      <div
        className={`mt-3 rounded-2xl border border-dashed p-3 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${dragOver ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/30' : 'border-gray-300 dark:border-gray-700'}`}
        tabIndex={0}
        aria-label="Zona para pegar fotografías"
        onDragOver={(event) => {
          if (![...event.dataTransfer.types].includes('Files')) return;
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget)) return;
          setDragOver(false);
        }}
        onDrop={onDrop}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-xs font-medium text-gray-500" id="intake-photos-label">Fotografías</p>
          <p className="text-xs text-gray-500">{photoCountLabel(attachments.items.length)}</p>
        </div>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">Pega imágenes con ⌘ + V, arrástralas aquí o selecciona archivos.</p>
        <label className="mt-2 inline-flex cursor-pointer rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-800 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-sky-500 dark:border-gray-600 dark:text-gray-100" htmlFor="intake-photos">
          Seleccionar archivos
          <input
            id="intake-photos"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="sr-only"
            onChange={(event) => {
              const picked = [...event.target.files];
              event.target.value = '';
              addIncoming(picked, 'file');
            }}
          />
        </label>
        <p className="mt-2 min-h-5 text-sm" role="status">{attachments.notice}</p>
        {attachments.items.length > 0 ? (
          <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6" aria-label="Vista previa de fotografías">
            {attachments.items.map((item, index) => (
              <li key={item.id} className="min-w-0">
                <img src={item.url} alt={`Fotografía ${index + 1}`} className="h-20 w-full rounded-lg object-cover" />
                <p className="mt-1 truncate text-[11px] text-gray-500">{item.origin === 'clipboard' ? 'Portapapeles' : 'Archivo'}</p>
                <button
                  type="button"
                  className="mt-1 text-xs font-medium text-sky-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 dark:text-sky-200"
                  aria-label={`Quitar fotografía ${index + 1}`}
                  onClick={() => removeItem(item.id)}
                >
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded-lg bg-sky-700 px-3 py-2 text-sm font-medium text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-50"
          disabled={!text.trim() || busy}
          onClick={() => prepare.mutate()}
        >
          {prepare.isPending ? 'Preparando expediente…' : 'Preparar expediente'}
        </button>
        <button
          type="button"
          className="rounded-lg border border-sky-700 px-3 py-2 text-sm font-medium text-sky-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-50 dark:text-sky-200"
          disabled={!canRegister}
          onClick={submitRegister}
        >
          {register.isPending ? 'Registrando expediente…' : 'Revisar y registrar'}
        </button>
      </div>
      {intakeShowsPriorReceipt(preview) && receipt?.recordId ? (
        <div className="mt-3 break-words rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-100" role="status">
          <p>{intakeStatusLines(receipt).join(' · ')}</p>
          <button
            type="button"
            className="mt-2 text-sm font-medium text-sky-800 underline decoration-sky-700 underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 dark:text-sky-200"
            onClick={() => onRecorded?.(receipt.recordId)}
          >
            Abrir {receipt.recordId}
          </button>
        </div>
      ) : null}
      <p className="mt-3 min-h-5 break-words text-sm" aria-live="polite">
        {prepare.isPending ? 'Preparando expediente…' : register.isPending ? 'Registrando expediente…' : applyVehicle.isPending ? 'Aplicando vehículo…' : prepare.isError || register.isError || applyVehicle.isError ? 'No se pudo completar. Puedes volver a intentarlo.' : result}
        {preview?.recordId ? ` · ${preview.recordId}` : ''}
        {preview?.privacyWithheld > 0 ? ' · Evidencia pendiente' : ''}
      </p>
      {preview ? (
        <div className="mt-3 min-w-0 border-t border-gray-100 pt-3 dark:border-gray-800">
          <p className="text-sm font-medium">{INTAKE_CHANNEL[preview.channel] ?? 'Expediente'}</p>
          <p className="mt-1 break-words text-sm text-gray-600 dark:text-gray-300">
            {[preview.vehicle?.make, preview.vehicle?.model, preview.vehicle?.variant, preview.vehicle?.year].filter(Boolean).join(' ') || 'Vehículo incompleto'}
          </p>
          {preview.colors?.exterior ? (
            <p className="mt-1 text-sm">Color exterior: {preview.colors.exterior} · {colorSourceLabel(preview.colors.exteriorSource)}</p>
          ) : null}
          <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Color base">
            {PAINT_BASE_OPTIONS.map((tone) => (
              <button key={tone.id} type="button" aria-pressed={baseColor === tone.id} onClick={() => setBaseColor(tone.id)} className={`rounded-full border px-2 py-1 text-xs ${baseColor === tone.id ? 'border-sky-500' : 'border-gray-300 dark:border-gray-700'}`}>
                {tone.label}
              </button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Sistema de pintura">
            <button type="button" aria-pressed={paintSystem === ''} onClick={() => setPaintSystem('')} className={`rounded-full border px-2 py-1 text-xs ${paintSystem === '' ? 'border-sky-500' : 'border-gray-300 dark:border-gray-700'}`}>No especificado</button>
            {PAINT_SYSTEM_OPTIONS.map((system) => (
              <button key={system.id} type="button" aria-pressed={paintSystem === system.id} onClick={() => setPaintSystem(system.id)} className={`rounded-full border px-2 py-1 text-xs ${paintSystem === system.id ? 'border-sky-500' : 'border-gray-300 dark:border-gray-700'}`}>
                {system.label}
              </button>
            ))}
          </div>
          {preview.colors?.requested ? <p className="mt-1 text-sm">Color solicitado: {preview.colors.requested}</p> : null}
          {preview.channel === 'cq' ? (
            <>
              <p className="mt-1 text-sm">Cobertura: {paintScopeLabel(preview.paintScope)}</p>
              {paintBodyworkLabel(preview.paintScope) ? <p className="mt-1 text-sm">Hojalatería: {paintBodyworkLabel(preview.paintScope)}</p> : null}
            </>
          ) : null}
          {preview.notes?.length ? (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900 dark:text-amber-100">
              {preview.notes.map((note) => <li key={note}>{note}</li>)}
            </ul>
          ) : null}
          {preview.semantic?.inferences?.map((item) => (
            <p key={item.value} className="mt-2 text-sm">Inferencia no confirmada: {item.value}. No es una marca declarada.</p>
          ))}
          {preview.semantic?.ambiguities?.length ? (
            <div className="mt-2">
              <p className="text-sm font-medium">Datos pendientes de revisión</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-gray-600 dark:text-gray-300">
                {preview.semantic.ambiguities.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          ) : null}
          {preview.semantic?.mode === 'evaluate' ? (
            <p className="mt-2 text-sm text-gray-500">
              Interpretación asistida por IA. No entra al expediente.
              {[preview.semantic.assisted?.make, preview.semantic.assisted?.model, preview.semantic.assisted?.year].filter(Boolean).join(' ')
                ? ` Vehículo asistido: ${[preview.semantic.assisted.make, preview.semantic.assisted.model, preview.semantic.assisted.year].filter(Boolean).join(' ')}.`
                : ''}
              {preview.semantic.comparison ? ` Interpretación tradicional de respaldo: ${preview.semantic.comparison.deterministicLines} partidas. La asistida identifica ${preview.semantic.comparison.semanticLines}.` : ''}
            </p>
          ) : null}
          {suggestedVehicleLabel(preview.semantic?.vehicleSuggestion) ? (
            <div className="mt-2">
              <p className="text-sm">Vehículo sugerido: {suggestedVehicleLabel(preview.semantic.vehicleSuggestion)}</p>
              <button
                type="button"
                className="mt-2 rounded-lg border border-sky-700 px-3 py-2 text-sm font-medium text-sky-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-50 dark:text-sky-200"
                disabled={dirty || busy}
                onClick={() => applyVehicle.mutate()}
              >
                Aplicar vehículo sugerido
              </button>
            </div>
          ) : null}
          {preview.semantic?.vehicleSuggestion?.contradictions?.map((item) => (
            <p key={item.field} className="mt-2 text-sm text-amber-900 dark:text-amber-100">
              {vehicleFieldLabel(item.field)} del borrador: {item.draft}. La lectura cita {item.proposed}. No se reemplazó.
            </p>
          ))}
          {preview.semantic?.mode === 'primary' && preview.semantic.applied === false ? (
            <p className="mt-2 text-sm text-gray-500">La interpretación no reemplazó la extracción. {preview.semantic.notes[0]}</p>
          ) : null}
          {preview.semantic?.mode === 'recovered' ? (
            <p className="mt-2 text-sm text-gray-500">Interpretación tradicional de respaldo. {preview.semantic.notes[0]}</p>
          ) : null}
          {preview.semantic?.assisted?.makeSource === 'catalog_inference' ? (
            <p className="mt-2 text-sm text-gray-500">La marca inferida no se presenta como declaración humana.</p>
          ) : null}
          {preview.conditions?.length ? (
            <ul className="mt-2 space-y-1 text-sm text-gray-600 dark:text-gray-300">
              {preview.conditions.map((item) => <li key={item}>{item}</li>)}
            </ul>
          ) : null}
          <div className="mt-3 rounded-xl border border-gray-200 p-3 dark:border-gray-800">
            <label className="flex items-start gap-2 text-sm text-gray-800 dark:text-gray-100" htmlFor="internal-damage">
              <input
                id="internal-damage"
                type="checkbox"
                className="mt-1"
                checked={internalRegistered}
                onChange={(event) => setInternalRegistered(event.target.checked)}
              />
              <span>Posibles daños internos</span>
            </label>
            <p className="mt-1 text-xs text-gray-500">
              {internalRegistered ? 'Advertencia. No es un daño confirmado.' : 'No especificado'}
            </p>
            {(preview.internalDamage ?? []).length > 0 ? (
              <ul className="mt-2 space-y-1 text-xs text-gray-600 dark:text-gray-300">
                {preview.internalDamage.map((item) => (
                  <li key={`${item.scope}-${item.part ?? 'vehiculo'}`}>
                    Declaración humana · {item.scope === 'part' && item.part ? item.part : 'Vehículo'}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <h3 className="mt-3 text-sm font-medium">Resumen financiero</h3>
          <ul className="mt-2 divide-y divide-gray-100 dark:divide-gray-800">
            {groupWorkZones(lines).flatMap((zone) => {
              const intervention = zoneIntervention(zone.lines);
              if (intervention) {
                return [(
                  <li key={zone.id} className="py-2">
                    <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                      <span className="break-words text-sm font-medium">{zone.name}</span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums">{zone.subtotal == null ? '' : zone.subtotal.toLocaleString('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 })}</span>
                    </div>
                    <p className="mt-1 text-sm">Daño original: {intervention.originalDamage}</p>
                    <p className="text-sm">Viabilidad: {intervention.viability}</p>
                    <p className="text-sm">Tratamiento: {intervention.treatment}</p>
                    <p className="text-xs text-gray-500">Dos conceptos de una sola intervención.</p>
                    <ul className="mt-2 space-y-2">
                      {zone.lines.map((line) => {
                        const index = lines.indexOf(line);
                        return (
                          <li key={`${line.part}-${index}`} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_7rem]">
                            <span className="break-words text-sm">
                              {breakdownLabel(line)}
                              {replacementConditionLabel(line) ? ` · ${replacementConditionLabel(line)}` : ''}
                              {priceBasisLabel(line) ? ` · ${priceBasisLabel(line)}` : ''}
                              {line.commercialMarkupIncluded === true ? ' · Incluye el incremento comercial. No es el costo de compra.' : ''}
                            </span>
                            {priceField(line, index)}
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                )];
              }
              return zone.lines.map((line) => {
                const index = lines.indexOf(line);
                return (
                  <li key={`${line.part}-${index}`} className="grid gap-2 py-2 sm:grid-cols-[minmax(0,1fr)_7rem]">
                    <span className="break-words text-sm">
                      {line.part}
                      {line.partNormalization === 'pending' ? ' · Normalización pendiente' : ''}
                      {line.scope ? ` · ${line.scope}` : ''}
                      {` · ${workLabel(line)}`}
                      {line.severity ? ` · ${severityLevelLabel(line.severity)}` : ' · Desconocido'}
                      {line.zoneViability && line.zoneViability !== 'unknown' ? ` · Viabilidad: ${viabilityLabel(line.zoneViability)}` : ''}
                      {line.severitySource === 'visual_inference' ? ' · Propuesta IA' : ''}
                    </span>
                    {priceField(line, index)}
                  </li>
                );
              });
            })}
          </ul>
          <label className="mt-2 block max-w-xs text-xs text-gray-500">
            Total
            <input
              inputMode="numeric"
              value={total}
              className={fieldClass}
              onChange={(event) => { setTotal(event.target.value); setDirty(true); }}
            />
            {preview.totalSource === 'calculated_from_lines' ? <span className="mt-1 block">Calculado de las partidas. No es un total declarado por AutoFix.</span> : null}
          </label>
          {dirty ? <p className="mt-2 text-xs text-gray-500">Vuelve a preparar el expediente antes de registrarlo.</p> : null}
          <p className="mt-2 text-xs text-gray-500">Para cambiar pieza, tratamiento, color o severidad, corrige el texto y vuelve a preparar. La revisión anterior deja de servir.</p>
          {preview.suggestion?.year ? <p className="mt-2 text-xs text-gray-500">El modelo sugiere el año {preview.suggestion.year}. No queda registrado hasta que lo corrijas.</p> : null}
        </div>
      ) : null}
    </section>
  );
}
