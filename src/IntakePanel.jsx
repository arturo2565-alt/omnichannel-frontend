import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { prepareCalibrationIntake, registerCalibrationIntake } from './calibrationApi.js';
import { INTAKE_CHANNEL, colorSourceLabel, intakeResultLabel } from './intakeView.js';

const fieldClass = 'mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-sky-300 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100';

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
  const [files, setFiles] = useState([]);
  const [photoUrls, setPhotoUrls] = useState([]);
  const [preview, setPreview] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [lines, setLines] = useState([]);
  const [total, setTotal] = useState('');
  const [reviewed, setReviewed] = useState(null);
  const prepare = useMutation({
    mutationFn: async () => {
      const photos = await Promise.all(files.map(readPhoto));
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
      setPreview(next);
      setLines(next.lines ?? []);
      setTotal(next.totalMxn == null ? '' : String(next.totalMxn));
      setReviewed(corrections);
      setDirty(false);
    },
  });
  const register = useMutation({
    mutationFn: async () => {
      const photos = await Promise.all(files.map(readPhoto));
      return registerCalibrationIntake({
        text,
        photos,
        ...(reviewed ? { corrections: reviewed } : {}),
        reviewToken: preview.reviewToken,
        intakeReviewed: true,
      });
    },
    onSuccess: async (next) => {
      setPreview(next);
      if (next.recordId) {
        await client.invalidateQueries({
          predicate: (query) => Array.isArray(query.queryKey) && query.queryKey.includes('calibration'),
        });
        onRecorded?.(next.recordId);
      }
    },
  });
  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPhotoUrls(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);
  const result = preview ? intakeResultLabel(preview.disposition) : '';
  const canRegister = preview?.disposition === 'listo_para_revisar' && !dirty && !register.isPending;
  const busy = prepare.isPending || register.isPending;

  return (
    <section className="mt-4 min-w-0 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900" aria-labelledby="nuevo-expediente" aria-busy={busy}>
      <h2 id="nuevo-expediente" className="text-base font-semibold">Nuevo expediente</h2>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Pega la cotización de WhatsApp y adjunta las fotografías. No hace falta armar un archivo.</p>
      <label className="mt-3 block text-xs font-medium text-gray-500" htmlFor="intake-text">
        Cotización
        <textarea
          id="intake-text"
          value={text}
          onChange={(event) => { setText(event.target.value); setPreview(null); setReviewed(null); }}
          rows={8}
          className={fieldClass}
          placeholder="Pega aquí el texto de la cotización"
        />
      </label>
      <label className="mt-3 block text-xs font-medium text-gray-500" htmlFor="intake-photos">
        Fotografías
        <input
          id="intake-photos"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className="mt-1 block w-full text-sm"
          onChange={(event) => {
            setFiles([...event.target.files].slice(0, 30));
            setPreview(null);
            setReviewed(null);
          }}
        />
      </label>
      {photoUrls.length > 0 ? (
        <ul className="mt-3 flex gap-2 overflow-x-auto" aria-label="Vista previa de fotografías">
          {photoUrls.map((url, index) => (
            <li key={url} className="shrink-0">
              <img src={url} alt={`Fotografía ${index + 1}`} className="h-16 w-16 rounded-lg object-cover" />
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded-lg bg-sky-700 px-3 py-2 text-sm font-medium text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-50"
          disabled={!text.trim() || prepare.isPending}
          onClick={() => prepare.mutate()}
        >
          {prepare.isPending ? 'Preparando expediente…' : 'Preparar expediente'}
        </button>
        <button
          type="button"
          className="rounded-lg border border-sky-700 px-3 py-2 text-sm font-medium text-sky-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-50 dark:text-sky-200"
          disabled={!canRegister}
          onClick={() => register.mutate()}
        >
          {register.isPending ? 'Registrando expediente…' : 'Revisar y registrar'}
        </button>
      </div>
      <p className="mt-3 min-h-5 text-sm" aria-live="polite">
        {prepare.isPending ? 'Preparando expediente…' : register.isPending ? 'Registrando expediente…' : prepare.isError || register.isError ? 'No se pudo completar. Puedes volver a intentarlo.' : result}
        {preview?.recordId ? ` · ${preview.recordId}` : ''}
        {preview?.privacyWithheld > 0 ? ' · Evidencia pendiente' : ''}
      </p>
      {preview ? (
        <div className="mt-3 min-w-0 border-t border-gray-100 pt-3 dark:border-gray-800">
          <p className="text-sm font-medium">{INTAKE_CHANNEL[preview.channel] ?? 'Expediente'}</p>
          <p className="mt-1 break-words text-sm text-gray-600 dark:text-gray-300">
            {[preview.vehicle?.make, preview.vehicle?.model, preview.vehicle?.year, preview.vehicle?.variant].filter(Boolean).join(' ') || 'Vehículo incompleto'}
          </p>
          {preview.colors?.exterior ? (
            <p className="mt-1 text-sm">Color exterior: {preview.colors.exterior} · {colorSourceLabel(preview.colors.exteriorSource)}</p>
          ) : null}
          {preview.colors?.requested ? <p className="mt-1 text-sm">Color solicitado: {preview.colors.requested}</p> : null}
          <h3 className="mt-3 text-sm font-medium">Resumen financiero</h3>
          <ul className="mt-2 divide-y divide-gray-100 dark:divide-gray-800">
            {lines.map((line, index) => (
              <li key={`${line.part}-${index}`} className="grid gap-2 py-2 sm:grid-cols-[minmax(0,1fr)_7rem]">
                <span className="break-words text-sm">
                  {line.part}
                  {line.treatment ? ` · ${line.treatment}` : ''}
                  {line.severity ? ` · ${line.severity}` : ''}
                  {line.severitySource === 'visual_inference' ? ' · Propuesta IA' : ''}
                </span>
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
              </li>
            ))}
          </ul>
          <label className="mt-2 block max-w-xs text-xs text-gray-500">
            Total
            <input
              inputMode="numeric"
              value={total}
              className={fieldClass}
              onChange={(event) => { setTotal(event.target.value); setDirty(true); }}
            />
          </label>
          {dirty ? <p className="mt-2 text-xs text-gray-500">Vuelve a preparar el expediente antes de registrarlo.</p> : null}
          <p className="mt-2 text-xs text-gray-500">Para cambiar pieza, tratamiento, color o severidad, corrige el texto y vuelve a preparar. La revisión anterior deja de servir.</p>
          {preview.suggestion?.year ? <p className="mt-2 text-xs text-gray-500">El modelo sugiere el año {preview.suggestion.year}. No queda registrado hasta que lo corrijas.</p> : null}
        </div>
      ) : null}
    </section>
  );
}
