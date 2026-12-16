import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchCalibrationDocument } from './calibrationApi.js';
import { presentV2Lab } from './calibrationV2Lab.js';
import { CalibrationV2Ingest } from './CalibrationV2Ingest.jsx';

export function CalibrationV2Lab({ enabled, scopeKey }) {
  const [cursor, setCursor] = useState('');
  const [selected, setSelected] = useState('CQ-800050');
  const summary = useQuery({
    queryKey: ['calibration-v2', scopeKey, 'summary'],
    enabled,
    queryFn: () => fetchCalibrationDocument('/api/calibration/v2/summary'),
  });
  const list = useQuery({
    queryKey: ['calibration-v2', scopeKey, 'cases', cursor],
    enabled: enabled && summary.data?.status === 'ok' && summary.data.data?.available === true,
    queryFn: () => fetchCalibrationDocument(`/api/calibration/v2/cases?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`),
  });
  const detail = useQuery({
    queryKey: ['calibration-v2', scopeKey, 'case', selected],
    enabled: enabled && Boolean(selected) && summary.data?.data?.available === true,
    queryFn: () => fetchCalibrationDocument(`/api/calibration/v2/cases/${encodeURIComponent(selected)}`),
  });
  const photos = useQuery({
    queryKey: ['calibration-v2', scopeKey, 'photos', selected],
    enabled: detail.data?.status === 'ok',
    queryFn: () => fetchCalibrationDocument(`/api/calibration/v2/cases/${encodeURIComponent(selected)}/photos`),
  });
  const outbox = useQuery({
    queryKey: ['calibration-v2', scopeKey, 'outbox', selected],
    enabled: detail.data?.status === 'ok',
    queryFn: () => fetchCalibrationDocument(`/api/calibration/v2/cases/${encodeURIComponent(selected)}/outbox`),
  });
  if (!enabled) return null;
  if (summary.isError) {
    return (
      <section className="mt-5 rounded-2xl border border-sky-200 bg-sky-50/60 p-4 dark:border-sky-900 dark:bg-sky-950/30" aria-label="Calibration V2 · Laboratorio">
        <h2 className="text-sm font-semibold">Calibration V2 · Laboratorio</h2>
        <p className="mt-1 text-sm">La lectura V2 no está disponible para esta sesión. El Centro V1 sigue igual.</p>
      </section>
    );
  }
  const view = presentV2Lab(summary.data?.data, detail.data?.data, photos.data?.data, outbox.data?.data);
  const items = list.data?.data?.items ?? [];
  return (
    <section className="mt-5 rounded-2xl border border-sky-200 bg-sky-50/60 p-4 dark:border-sky-900 dark:bg-sky-950/30" aria-label="Calibration V2 · Laboratorio">
      <h2 className="text-sm font-semibold text-sky-950 dark:text-sky-100">{view.title}</h2>
      <p className="mt-1 text-sm text-sky-900/80 dark:text-sky-100/80">{view.notice}</p>
      {view.available ? (
        <>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <Metric label="Heritage" value={view.heritage} />
            <Metric label="Sintéticos V2" value={view.syntheticCases} />
            <Metric label="Humanos V2" value={view.humanCases} />
            <Metric label="Duplicados" value={view.duplicates} />
          </dl>
          <CalibrationV2Ingest
            scopeKey={scopeKey}
            onRegistered={(subjectId) => { setSelected(subjectId); setCursor(''); }}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {items.map((item) => (
              <button
                key={item.subjectId}
                type="button"
                className="rounded-xl border border-sky-200 bg-white px-3 py-2 text-left text-sm dark:border-sky-900 dark:bg-gray-900"
                onClick={() => setSelected(item.subjectId)}
              >
                <span className="font-semibold">{item.subjectId}</span>
                <span className="mt-0.5 block text-xs text-gray-500">{item.provenance === 'synthetic' ? 'Sintética' : item.provenance}</span>
              </button>
            ))}
          </div>
          {list.data?.data?.nextCursor ? (
            <button type="button" className="mt-2 text-sm font-medium text-sky-800 dark:text-sky-200" onClick={() => setCursor(list.data.data.nextCursor)}>
              Más registros
            </button>
          ) : null}
          {view.file ? (
            <article className="mt-4 rounded-xl bg-white p-3 text-sm dark:bg-gray-900">
              <h3 className="font-semibold">{view.file.subjectId}</h3>
              <p>Procedencia {view.file.provenance}</p>
              <p>Identidad {view.file.identity}</p>
              <p>Precio declarado {view.file.declared}</p>
              <p>Desglose: {view.file.breakdown === 'Sin partidas' ? 'sin partidas' : 'con partidas'}</p>
              {view.file.calculated != null ? (
                <p>Calculado {view.file.calculated}</p>
              ) : (
                <p>Sin desglose. El calculado del registro no se presenta como costo.</p>
              )}
              <p>Archivo {view.file.archive}</p>
              <p>Exportación {view.file.outbox}</p>
              {view.file.photoNotice ? <p>{view.file.photoNotice}</p> : null}
              <ul className="mt-2 space-y-1">
                {view.file.photos.map((photo) => <li key={photo.id}>{photo.id} · {photo.status}</li>)}
                {view.file.lines.map((line) => <li key={line.id}>{line.part} · {line.amount} · {line.evidence}</li>)}
              </ul>
            </article>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function Metric({ label, value }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wide text-sky-800/70 dark:text-sky-200/70">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
