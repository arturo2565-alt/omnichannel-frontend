import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiFetchOrigin } from './apiClient.js';
import { citedCorrection, presentV2Ingest } from './calibrationV2Ingest.js';

function fileBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result ?? '');
      resolve(value.slice(value.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function uploadSyntheticPhotos(subjectId, files) {
  const results = [];
  for (let index = 0; index < files.length; index += 1) {
    const photoId = `IMG-${String(index + 1).padStart(6, '0')}`;
    const contentBase64 = await fileBase64(files[index]);
    const res = await apiFetchOrigin('/api/calibration/v2/ingest/photos', {
      method: 'POST',
      body: JSON.stringify({ subjectId, photoId, contentBase64 }),
    });
    if (!res.ok) {
      results.push({ photoId, storageStatus: 'failed', archiveStatus: 'incomplete' });
      continue;
    }
    results.push(await res.json());
  }
  return results;
}

export function CalibrationV2Ingest({ scopeKey, onRegistered }) {
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState([]);
  const [subjectId, setSubjectId] = useState('');
  const [draft, setDraft] = useState(null);
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const view = presentV2Ingest(draft);

  async function prepare(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    setConfirmed(false);
    try {
      const res = await apiFetchOrigin('/api/calibration/v2/ingest/prepare', {
        method: 'POST',
        body: JSON.stringify({ text, photoCount: photos.length }),
      });
      if (!res.ok) throw new Error(await res.text());
      const body = await res.json();
      setDraft(body);
      const source = body?.modelInput || text;
      const proposal = (body?.preparation?.proposals ?? []).find((item) => item.field === 'vehicle.make' && item.authority === 'model_proposal');
      const modelProposal = (body?.preparation?.proposals ?? []).find((item) => item.field === 'vehicle.model' && item.authority === 'model_proposal');
      const yearProposal = (body?.preparation?.proposals ?? []).find((item) => item.field === 'vehicle.year' && item.authority === 'model_proposal');
      setMake(citedCorrection(source, proposal?.value) || body?.preparation?.make || '');
      setModel(citedCorrection(source, modelProposal?.value) || body?.preparation?.model || '');
      setYear(yearProposal?.value && citedCorrection(source, String(yearProposal.value)) ? String(yearProposal.value) : (body?.preparation?.year ?? ''));
    } catch {
      setDraft(null);
      setMessage('No se pudo preparar el expediente.');
    } finally {
      setBusy(false);
    }
  }

  async function register() {
    setBusy(true);
    setMessage('');
    try {
      const corrections = {};
      if (make.trim()) corrections.make = make.trim();
      if (model.trim()) corrections.model = model.trim();
      if (year !== '') corrections.year = Number(year);
      const res = await apiFetchOrigin('/api/calibration/v2/ingest/register', {
        method: 'POST',
        body: JSON.stringify({
          subjectId,
          text,
          photoCount: photos.length,
          reviewToken: view.reviewToken,
          corrections,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      const saved = await res.json();
      const photoResults = await uploadSyntheticPhotos(saved.subjectId, photos);
      await queryClient.invalidateQueries({ queryKey: ['calibration-v2', scopeKey] });
      onRegistered?.(saved.subjectId);
      const failed = photoResults.filter((item) => item.storageStatus !== 'verified');
      const archived = photoResults.length > 0 && photoResults.every((item) => item.archiveStatus === 'archived_private');
      setMessage(photoResults.length === 0
        ? `Expediente sintético ${saved.subjectId} registrado.`
        : archived
          ? `Expediente sintético ${saved.subjectId} registrado con ${photoResults.length} fotografía(s) verificada(s).`
          : `Expediente sintético ${saved.subjectId} registrado. ${failed.length} fotografía(s) siguen sin verificación. La cantidad de archivos no acredita el almacenamiento.`);
      setConfirmed(false);
    } catch {
      setMessage('El expediente quedó pendiente. No se registró.');
    } finally {
      setBusy(false);
    }
  }

  const identityReady = ['AF', 'RQ', 'CQ'].includes(subjectId.slice(0, 2))
    && /^[A-Z]{2}-\d{6}$/.test(subjectId)
    && Number(subjectId.slice(3)) >= 800000;

  return (
    <form className="mt-4 rounded-xl bg-white p-3 text-sm dark:bg-gray-900" onSubmit={prepare} aria-label="Ingestor sintético V2">
      <h3 className="font-semibold">Ingestor sintético</h3>
      <p className="mt-1 text-gray-600 dark:text-gray-300">Pega la cotización. Las fotografías no se envían al modelo. Contarlas no acredita su almacenamiento. El registro humano sigue cerrado.</p>
      <label className="mt-3 block">
        <span className="text-xs font-medium">Cotización</span>
        <textarea
          className="mt-1 w-full rounded-xl border border-gray-200 p-2 dark:border-gray-700 dark:bg-gray-950"
          rows={6}
          value={text}
          onChange={(event) => { setText(event.target.value); setDraft(null); setConfirmed(false); }}
        />
      </label>
      <label className="mt-3 block">
        <span className="text-xs font-medium">Fotografías</span>
        <input
          className="mt-1 block w-full text-xs"
          type="file"
          accept="image/*"
          multiple
          onChange={(event) => { setPhotos([...event.target.files]); setDraft(null); setConfirmed(false); }}
        />
      </label>
      {photos.length > 0 ? <p className="mt-1 text-xs">{photos.length} fotografía(s) en este navegador. No salen hacia el modelo.</p> : null}
      <button type="submit" className="mt-3 rounded-xl bg-sky-800 px-3 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={busy || text.trim().length === 0}>
        Preparar expediente
      </button>
      {draft ? (
        <div className="mt-3 space-y-2">
          <p>{view.notice}</p>
          <p>Categoría {view.channel?.toUpperCase()} · modelo {view.model}{view.modelMs != null ? ` · ${view.modelMs} ms` : ''}</p>
          <p>Declarado {view.declared == null ? 'No proporcionado' : `$${view.declared.toLocaleString('es-MX')}`}</p>
          <p>{view.calculated == null ? 'Sin desglose. El calculado no se presenta como costo.' : `Calculado $${view.calculated.toLocaleString('es-MX')}`}</p>
          <ul className="space-y-1">
            {view.lines.map((item) => <li key={item.lineId}>{item.part} · ${item.priceMxn.toLocaleString('es-MX')} · {item.evidence}</li>)}
            {view.joints.map((item) => <li key={item.jointId}>Conjunto {item.parts.join(' y ')} · ${item.priceMxn.toLocaleString('es-MX')} · {item.evidence}</li>)}
          </ul>
          {view.gaps.length > 0 ? <ul className="space-y-1">{view.gaps.map((gap) => <li key={gap}>{gap}</li>)}</ul> : null}
          <div className="grid gap-2 sm:grid-cols-3">
            <label>Marca<input className="mt-1 w-full rounded-lg border border-gray-200 p-2 dark:border-gray-700 dark:bg-gray-950" value={make} onChange={(event) => setMake(event.target.value)} /></label>
            <label>Modelo<input className="mt-1 w-full rounded-lg border border-gray-200 p-2 dark:border-gray-700 dark:bg-gray-950" value={model} onChange={(event) => setModel(event.target.value)} /></label>
            <label>Año<input className="mt-1 w-full rounded-lg border border-gray-200 p-2 dark:border-gray-700 dark:bg-gray-950" value={year} onChange={(event) => setYear(event.target.value)} /></label>
          </div>
          <label className="block">
            <span className="text-xs font-medium">Identidad sintética</span>
            <input
              className="mt-1 w-full rounded-lg border border-gray-200 p-2 uppercase dark:border-gray-700 dark:bg-gray-950"
              value={subjectId}
              placeholder="RQ-800101"
              onChange={(event) => setSubjectId(event.target.value.toUpperCase())}
            />
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
            Confirmé la revisión de este expediente sintético
          </label>
          <button
            type="button"
            className="rounded-xl border border-sky-800 px-3 py-2 font-medium text-sky-900 disabled:opacity-50 dark:text-sky-100"
            disabled={busy || !view.ready || !confirmed || !identityReady}
            onClick={register}
          >
            Registrar expediente sintético
          </button>
        </div>
      ) : null}
      {message ? <p className="mt-2">{message}</p> : null}
    </form>
  );
}
