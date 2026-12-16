import { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleAlert, Library, RefreshCw } from 'lucide-react';
import {
  calibrationDetailPath,
  calibrationEvidencePath,
  calibrationListPath,
  cancelEvidencePreview,
  confirmCalibrationSeverity,
  confirmDeclaredSeverities,
  confirmVehicleColor,
  correctPaintScope,
  confirmEvidenceArchive,
  confirmInternalDamage,
  fetchCalibrationDocument,
  holdEvidenceOrigin,
  holdEvidencePreview,
  loadCalibrationEvidencePhoto,
  loadCalibrationPhoto,
  loadEvidencePreview,
} from './calibrationApi.js';
import {
  confirmTargets,
  confirmZoneLines,
  correspondencePending,
  declaredAmount,
  declaredSeverityReview,
  financialPresentation,
  galleryMove,
  groupObservations,
  applyIntervention,
  breakdownLabel,
  groupWorkZones,
  lineAmount,
  listAmount,
  presentedAmountLabel,
  priceBasisLabel,
  viabilityLabel,
  replacementConditionLabel,
  zoneIntervention,
  retryDeclarations,
  severityChangeRequested,
  SEVERITY_OPERATIONAL_LEVELS,
  severityLevelLabel,
  severityVisibleHistory,
  severityPresentation,
  severityEditorOpen,
  severityVerified,
  colorDisplay,
  paintClassPresentation,
  simulatePaintSurcharge,
  PAINT_BASE_OPTIONS,
  PAINT_SYSTEM_OPTIONS,
  internalDamagePresentation,
  paintBodyworkLabel,
  paintScopeClassified,
  paintScopeLabel,
  vehicleIdentityLabel,
  sumDeclared,
} from './calibrationView.js';
import { CalibrationV2Lab } from './CalibrationV2Lab.jsx';
import { OmnichannelLeftRail } from './OmnichannelLeftRail.jsx';
import { IntakePanel } from './IntakePanel.jsx';
import { selectedDetailTab } from './intakeView.js';
import { ThemeToggle } from './ThemeToggle.jsx';
import { useAuth } from './AuthContext.jsx';
import { useSessionCacheStatus } from './sessionCacheStatus.js';
import {
  CALIBRATION_SLOW_DELAY_MS,
  CALIBRATION_SYNC_DELAY_MS,
  calibrationRefreshIndicator,
  hasSessionScope,
  isAuthRejection,
  isSessionObjectUrl,
  retainPhotoUrl,
  sessionScope,
  workshopKey,
} from './sessionQuery.js';

const SERVICES = {
  exterior_bath: 'Baño exterior',
  bath_with_bodywork: 'Baño con hojalatería',
  color_change: 'Cambio de color',
};
const PAINT_CATEGORIES = [
  ['', 'Todos'],
  ['exterior_repaint', 'Repintado exterior'],
  ['exterior_with_interiors', 'Repintado exterior con interiores'],
  ['color_change_full', 'Cambio de color — exterior e interiores'],
];
const SEVERITY_LEVELS = SEVERITY_OPERATIONAL_LEVELS;

function historyText(row) {
  const declared = row.level && row.level !== 'Desconocido' ? `Declarada: ${row.level}` : row.level;
  return [
    row.lineId,
    declared,
    row.scaleVersion,
    row.provenanceLabel,
    row.state,
    row.normalization ? `Normalización: ${row.normalization}. No es una nueva validación.` : '',
    row.when,
  ].filter(Boolean).join(' · ');
}

const ARCHIVE = {
  archived_private: 'Archivado en privado',
  pending_private_archive: 'Archivo pendiente',
  not_provided: 'Sin fotografías',
};
const EVIDENCE = {
  photographs: 'Con fotografías',
  text: 'Solo texto',
  pending: 'Archivo pendiente',
  not_provided: 'Sin fotografías',
};
const LINKED_EVIDENCE = {
  verified: 'Fotografía archivada',
  privacy_pending: 'Evidencia pendiente de privacidad',
  link_pending: 'Evidencia pendiente de vinculación',
};
const EVIDENCE_FILTERS = [
  ['', 'Todos'],
  ['photographs', 'Con fotografías'],
  ['text', 'Solo texto'],
  ['pending', 'Archivo pendiente'],
];
const WORK = {
  bodywork: 'Hojalatería',
  disassembly: 'Desarmado',
  interior_frames: 'Marcos interiores',
};
const money = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  maximumFractionDigits: 0,
});

function colorName(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function price(value, validation) {
  if (validation === 'not_provided' || value == null) return 'No proporcionado';
  return money.format(value);
}

export default function CalibrationPage() {
  const { user, taller } = useAuth();
  const { rejected } = useSessionCacheStatus();
  const scope = sessionScope(user, taller);
  const enabled = hasSessionScope(scope) && !rejected;
  const [tab, setTab] = useState('repairs');
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [evidence, setEvidence] = useState('');
  const [paintCategory, setPaintCategory] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const trimmedQuery = query.trim();
  const detailTab = selectedDetailTab(selectedId, tab);
  const summaryQuery = useQuery({
    queryKey: workshopKey(scope, 'calibration', 'summary'),
    enabled,
    staleTime: 20_000,
    queryFn: () => fetchCalibrationDocument('/api/calibration/summary'),
  });
  const repairList = useInfiniteQuery({
    queryKey: workshopKey(scope, 'calibration', 'repair-work', trimmedQuery, evidence),
    enabled: enabled && tab === 'repairs',
    staleTime: 20_000,
    initialPageParam: '',
    queryFn: ({ pageParam }) => fetchCalibrationDocument(calibrationListPath('repair-work', {
      q: trimmedQuery,
      evidence,
      cursor: pageParam,
    })),
    getNextPageParam: (last) => (last?.status === 'ok' ? last.data?.nextCursor || undefined : undefined),
  });
  const paintList = useQuery({
    queryKey: workshopKey(scope, 'calibration', 'opportunities', trimmedQuery, paintCategory),
    enabled: enabled && tab === 'paint',
    staleTime: 20_000,
    queryFn: () => fetchCalibrationDocument(calibrationListPath('opportunities', {
      q: trimmedQuery,
      paintCategory,
    })),
  });
  const detailQuery = useQuery({
    queryKey: workshopKey(scope, 'calibration', 'detail', detailTab, selectedId),
    enabled: enabled && Boolean(selectedId),
    staleTime: 20_000,
    queryFn: () => fetchCalibrationDocument(calibrationDetailPath(detailTab, selectedId)),
  });
  const listQuery = tab === 'paint' ? paintList : repairList;
  const authRejected = rejected
    || isAuthRejection(summaryQuery.error)
    || isAuthRejection(listQuery.error)
    || isAuthRejection(detailQuery.error);
  const summary = authRejected ? null : summaryQuery.data;
  const list = authRejected ? null : (tab === 'paint' ? paintList.data : repairPages(repairList.data));
  const detail = authRejected || !selectedId ? null : detailQuery.data;
  const listFetching = tab === 'paint'
    ? paintList.isFetching
    : repairList.isFetching && !repairList.isFetchingNextPage;
  const refreshing = (summary?.status === 'ok' && summaryQuery.isFetching)
    || (list?.status === 'ok' && listFetching)
    || (detail?.status === 'ok' && detailQuery.isFetching);
  const refreshFailed = (summary?.status === 'ok' && summaryQuery.isError)
    || (list?.status === 'ok' && listQuery.isError)
    || (detail?.status === 'ok' && detailQuery.isError);
  const elapsedMs = useCalibrationElapsed(refreshing);
  const refreshMode = calibrationRefreshIndicator({
    hasData: summary?.status === 'ok' || list?.status === 'ok' || detail?.status === 'ok',
    isFetching: refreshing,
    isError: refreshFailed,
    authRejected,
    elapsedMs,
  });
  const clearSelection = () => setSelectedId('');

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50 pb-16 text-gray-900 dark:bg-gray-950 dark:text-gray-100 lg:pb-0">
      <OmnichannelLeftRail />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="shrink-0 border-b border-gray-100 bg-white px-4 py-4 dark:border-gray-800 dark:bg-gray-900 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 hidden h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200 sm:inline-flex">
                <Library className="h-5 w-5" strokeWidth={2} aria-hidden />
              </span>
              <div className="min-w-0 overflow-hidden">
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-bold">Centro de Calibración</h1>
                  <CalibrationRefreshMark mode={refreshMode} />
                </div>
                <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
                  Consulta privada de reparaciones y pintura integral.
                </p>
              </div>
            </div>
            <div className="lg:hidden">
              <ThemeToggle placement="header" />
            </div>
          </div>
        </header>
        <main className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-5 sm:px-6">
          <StatusNotice
            status={authRejected ? 'forbidden' : summary?.status}
            pending={!summary && (summaryQuery.isPending || !enabled)}
            failed={!summary && summaryQuery.isError && !authRejected}
          />
          {!authRejected && summary?.status !== 'missing' ? (
            <>
              {summary?.status === 'ok' ? (
                <CalibrationStats data={summary.data} />
              ) : null}
              <CalibrationV2Lab enabled={summary?.status === 'ok'} scopeKey={scope} />
              <div className="mt-5 flex min-w-0 flex-col gap-3 lg:flex-row lg:items-end">
                <div className="flex max-w-full flex-wrap gap-1 rounded-2xl bg-gray-100 p-1 dark:bg-gray-800" role="tablist" aria-label="Tipo de registro">
                  <TabButton active={tab === 'repairs'} onClick={() => { setTab('repairs'); clearSelection(); }}>Reparaciones</TabButton>
                  <TabButton active={tab === 'paint'} onClick={() => { setTab('paint'); clearSelection(); }}>Pintura integral</TabButton>
                </div>
                <button
                  type="button"
                  className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
                  aria-expanded={intakeOpen}
                  onClick={() => setIntakeOpen((open) => !open)}
                >
                  Nuevo expediente
                </button>
                <label className="min-w-0 flex-1 text-xs font-medium text-gray-500 dark:text-gray-400">
                  Buscar
                  <input
                    value={query}
                    onChange={(event) => { setQuery(event.target.value); clearSelection(); }}
                    placeholder="Identificador, marca o modelo"
                    className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-sky-300 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
                  />
                </label>
                {tab === 'repairs' ? (
                  <Filter label="Evidencia" value={evidence} onChange={(value) => { setEvidence(value); clearSelection(); }} options={EVIDENCE_FILTERS} />
                ) : (
                  <Filter label="Alcance" value={paintCategory} onChange={(value) => { setPaintCategory(value); clearSelection(); }} options={PAINT_CATEGORIES} />
                )}
              </div>
              {intakeOpen ? <IntakePanel onRecorded={setSelectedId} /> : null}
              <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(16rem,0.9fr)_minmax(0,1.2fr)]">
                <section className="min-w-0 rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
                  <ListState
                    state={list}
                    pending={!list && (listQuery.isLoading || listQuery.isPending)}
                    failed={!list && listQuery.isError && !authRejected}
                    tab={tab}
                    onSelect={setSelectedId}
                    selectedId={selectedId}
                    hasMore={tab === 'repairs' && repairList.hasNextPage}
                    loadingMore={repairList.isFetchingNextPage}
                    onMore={() => { repairList.fetchNextPage(); }}
                  />
                </section>
                <section className="min-w-0 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                  <Detail
                    state={detail}
                    pending={Boolean(selectedId) && detailQuery.isPending}
                    failed={Boolean(selectedId) && !detail && detailQuery.isError && !authRejected}
                    tab={detailTab}
                  />
                </section>
              </div>
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
}

function useCalibrationElapsed(active) {
  const [previousActive, setPreviousActive] = useState(active);
  const [elapsedMs, setElapsedMs] = useState(0);
  if (active !== previousActive) {
    setPreviousActive(active);
    setElapsedMs(0);
  }
  useEffect(() => {
    if (!active) return undefined;
    const started = Date.now();
    const timers = [CALIBRATION_SYNC_DELAY_MS, CALIBRATION_SLOW_DELAY_MS].map((delay) => (
      setTimeout(() => setElapsedMs(Math.max(delay, Date.now() - started)), delay)
    ));
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [active]);
  return active ? elapsedMs : 0;
}

function CalibrationRefreshMark({ mode }) {
  const label = {
    syncing: 'Actualizando',
    slow: 'La actualización está tardando',
    stale: 'Puede estar desactualizada',
  }[mode] ?? '';
  const warning = mode === 'slow' || mode === 'stale';
  return (
    <span className="relative inline-flex h-4 w-4 shrink-0 items-center justify-center" aria-live="polite">
      {mode === 'syncing' || mode === 'slow' ? (
        <RefreshCw
          className={`h-3.5 w-3.5 animate-spin ${warning ? 'text-amber-700 dark:text-amber-300' : 'text-gray-400'}`}
          aria-hidden
        />
      ) : null}
      {mode === 'stale' ? (
        <CircleAlert className="h-3.5 w-3.5 text-amber-700 dark:text-amber-300" aria-hidden />
      ) : null}
      <span className="sr-only">{label}</span>
      {warning ? (
        <span className="pointer-events-none absolute left-5 top-1/2 hidden -translate-y-1/2 whitespace-nowrap text-xs font-medium text-amber-700 sm:block dark:text-amber-300" aria-hidden>
          {label}
        </span>
      ) : null}
    </span>
  );
}

function StatusNotice({ status, pending, failed }) {
  if (status === 'forbidden') {
    return <Notice>Tu usuario no tiene autorización para consultar la calibración.</Notice>;
  }
  if (pending) return <p className="mb-3 text-sm text-gray-500">Cargando la consulta…</p>;
  if (status === 'missing') {
    return <Notice>La consulta todavía no está conectada en este entorno.</Notice>;
  }
  if (failed) return <Notice>No se pudo consultar la calibración.</Notice>;
  return null;
}

function Notice({ children }) {
  return (
    <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
      {children}
    </p>
  );
}

export function CalibrationStats({ data }) {
  const repairs = data?.repairs ?? {};
  const paint = data?.paint ?? {};
  return (
    <section className="grid min-w-0 grid-cols-1 gap-3 min-[390px]:grid-cols-2 lg:grid-cols-4">
      <Stat
        label="Reparaciones"
        value={repairs.recordCount}
        hint={`${repairs.caseCount ?? 0} expedientes · ${repairs.opportunityCount ?? 0} oportunidades`}
        truncated={repairs.truncated}
      />
      <Stat
        label="Pintura integral"
        value={paint.opportunityCount}
        hint={`${paint.quoteCount ?? 0} cotizaciones`}
        truncated={paint.truncated}
      />
      <Stat
        label="Evidencia archivada"
        value={data?.evidence?.photoCount}
        hint="fotografías verificadas"
        truncated={data?.evidence?.truncated}
      />
      <Stat
        label="Pendientes"
        value={data?.pending?.caseCount}
        hint="expedientes"
        truncated={data?.pending?.truncated}
      />
    </section>
  );
}

function Stat({ label, value, hint, truncated = false }) {
  return (
    <article className="min-w-0 rounded-2xl border border-gray-200 bg-white px-3 py-3 dark:border-gray-800 dark:bg-gray-900">
      <p className="truncate text-[11px] font-medium uppercase tracking-wide text-gray-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value ?? 0}</p>
      <p className="mt-1 text-[11px] leading-snug text-gray-500 dark:text-gray-400">
        {hint}{truncated ? ' · recorrido parcial' : ''}
      </p>
    </article>
  );
}

function TabButton({ active, onClick, children }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium ${active ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-white' : 'text-gray-500'}`}
    >
      {children}
    </button>
  );
}

function Filter({ label, value, onChange, options }) {
  return (
    <label className="text-xs font-medium text-gray-500 dark:text-gray-400">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 block rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
      >
        {options.map(([option, text]) => <option key={option || 'all'} value={option}>{text}</option>)}
      </select>
    </label>
  );
}

function ListState({ state, pending, failed, tab, onSelect, selectedId, hasMore = false, loadingMore = false, onMore }) {
  if (failed || (state && state.status !== 'ok')) {
    return <p className="p-4 text-sm text-gray-500">No se pudo cargar el listado.</p>;
  }
  if (pending || !state) return <p className="p-4 text-sm text-gray-500">Buscando registros…</p>;
  const items = state.data?.items ?? [];
  const truncated = Boolean(state.data?.truncated);
  if (items.length === 0) {
    return (
      <p className="p-4 text-sm text-gray-500">
        {truncated
          ? 'Ningún registro del recorrido coincide. El archivo continúa fuera de esta consulta.'
          : 'No hay registros con este filtro.'}
      </p>
    );
  }
  return (
    <div>
      {truncated ? (
        <p className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          El recorrido no incluye todo el archivo. Puede haber registros fuera de esta consulta.
        </p>
      ) : null}
      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
        {items.map((item) => {
          const id = tab === 'paint' ? item.headQuoteId : item.id;
          const kind = tab === 'paint' ? 'commercial' : (item.contract === 'visual' ? 'visual' : 'repair');
          const title = vehicle(item) || id;
          const amount = listAmount(item, kind);
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => onSelect(id)}
                className={`flex w-full min-w-0 items-center justify-between gap-3 px-4 py-2.5 text-left ${selectedId === id ? 'bg-sky-50 dark:bg-sky-950/40' : ''}`}
              >
                <span className="min-w-0">
                  <span className="flex min-w-0 items-baseline gap-1.5">
                    <span className="truncate text-sm font-semibold">{title}</span>
                    <CatalogMark record={item} />
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-gray-500">
                    {tab === 'paint' ? `Cobertura: ${paintScopeLabel(item.paintScope)}` : id}
                    {tab === 'paint' && paintBodyworkLabel(item.paintScope) ? ` · Hojalatería: ${paintBodyworkLabel(item.paintScope)}` : ''}
                    {tab === 'paint' && item.currentColor ? ` · Color exterior: ${colorName(item.currentColor)}` : ''}
                    {tab === 'repairs' ? ` · ${EVIDENCE[item.evidence] ?? 'Sin fotografías'}` : ''}
                    {tab === 'paint' || amount == null ? '' : ` · ${money.format(amount)}`}
                  </span>
                  {tab === 'paint' ? (
                    <span className="mt-0.5 block truncate text-xs text-gray-500">
                      {id}
                      {amount == null ? '' : ` · Total cotizado: ${money.format(amount)}`}
                    </span>
                  ) : null}
                </span>
                <Integrity value={item.integrity} />
              </button>
            </li>
          );
        })}
      </ul>
      {hasMore ? (
        <button
          type="button"
          onClick={onMore}
          disabled={loadingMore}
          className="w-full border-t border-gray-100 px-4 py-3 text-sm font-medium text-sky-800 disabled:opacity-60 dark:border-gray-800 dark:text-sky-200"
        >
          {loadingMore ? 'Cargando…' : 'Más registros'}
        </button>
      ) : null}
    </div>
  );
}

function repairPages(data) {
  const pages = data?.pages ?? [];
  if (pages.length === 0) return null;
  const ready = pages.filter((page) => page?.status === 'ok');
  if (ready.length === 0) return pages[0];
  return {
    status: 'ok',
    data: {
      items: ready.flatMap((page) => page.data?.items ?? []),
      truncated: ready.some((page) => page.data?.truncated),
    },
  };
}

function Detail({ state, pending, failed, tab }) {
  if (failed || (state && state.status !== 'ok' && state.status !== 'missing')) {
    return <p className="text-sm text-gray-500">No se pudo abrir el detalle.</p>;
  }
  if (!state && !pending) return <p className="text-sm text-gray-500">Selecciona un registro para ver el detalle.</p>;
  if (pending || !state) return <p className="text-sm text-gray-500">Cargando el detalle…</p>;
  if (state.status === 'missing') return <p className="text-sm text-gray-500">No encontramos ese registro.</p>;
  return tab === 'visual'
    ? <VisualDetail record={state.data} />
    : tab === 'repair'
      ? <RepairDetail record={state.data} />
      : <CommercialDetail record={state.data} />;
}

export function VisualDetail({ record }) {
  const verified = (record.photos ?? []).filter((photo) => photo.verified).map((photo) => photo.id);
  const [galleryId, setGalleryId] = useState(null);
  const open = galleryId && verified.includes(galleryId) ? galleryId : null;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <header className="min-w-0">
        <VehicleIdentity record={record} heading />
        <PaintClassPills annotation={record.colorAnnotation} />
        <p className="mt-1 text-sm text-gray-500">{record.id}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <MetaChip>{ARCHIVE[record.archiveStatus] ?? record.archiveStatus}</MetaChip>
          <Integrity value={record.integrity} />
        </div>
        <ColorCorrection subjectId={record.id} />
        <InternalDamageReview subjectId={record.id} note={record.internalDamage} />
      </header>
      <WorkBoard lines={record.lines} documentTotal={record.quotedTotalMxn} subjectId={record.id} intervention={record.intervention} colorAnnotation={record.colorAnnotation} />
      <ObservationBoard observations={record.observations} lines={record.lines} />
      <section>
        <h3 className="text-sm font-semibold">Fotografías</h3>
        {correspondencePending(record.observations, record.lines) ? (
          <p className="mt-2 break-words text-xs leading-4 text-amber-800 dark:text-amber-200">
            Correspondencia pendiente de revisión. Estas fotografías no confirman la zona cotizada.
          </p>
        ) : null}
        {record.photos?.length ? (
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {record.photos.map((photo) => (
              <figure key={photo.id} className="min-w-0 overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700">
                {photo.verified ? (
                  <button type="button" className="block w-full" onClick={() => setGalleryId(photo.id)} aria-label={`Ampliar ${photo.id}`}>
                    <CalibrationPhoto caseId={record.id} photoId={photo.id} />
                  </button>
                ) : (
                  <div className="flex h-28 items-center justify-center bg-gray-50 text-xs text-gray-500 dark:bg-gray-800">
                    No disponible
                  </div>
                )}
                <figcaption className="truncate px-2 py-1 text-[11px] text-gray-500">{photo.id}</figcaption>
              </figure>
            ))}
          </div>
        ) : <p className="mt-2 text-sm text-gray-500">Este expediente no tiene fotografías.</p>}
      </section>
      {open ? (
        <PhotoGallery
          caseId={record.id}
          photoId={open}
          onClose={() => setGalleryId(null)}
          onStep={(step) => setGalleryId(galleryMove(verified, open, step))}
          hasPrevious={verified.indexOf(open) > 0}
          hasNext={verified.indexOf(open) < verified.length - 1}
        />
      ) : null}
    </div>
  );
}

function PhotoGallery({ caseId, photoId, onClose, onStep, hasPrevious, hasNext }) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft' && hasPrevious) onStep(-1);
      if (event.key === 'ArrowRight' && hasNext) onStep(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasNext, hasPrevious, onClose, onStep]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/80 p-3" role="dialog" aria-modal="true" aria-label="Fotografía ampliada">
      <button type="button" className="absolute inset-0" aria-label="Cerrar fotografía" onClick={onClose} />
      <div className="relative z-10 flex w-full max-w-3xl min-w-0 flex-col gap-3">
        <CalibrationPhoto caseId={caseId} photoId={photoId} frame="stage" />
        <div className="flex items-center justify-between gap-2">
          <button type="button" className="rounded-full bg-white px-3 py-1.5 text-sm font-medium text-gray-900 disabled:opacity-40" disabled={!hasPrevious} onClick={() => onStep(-1)}>Anterior</button>
          <p className="truncate text-xs text-white">{photoId}</p>
          <button type="button" className="rounded-full bg-white px-3 py-1.5 text-sm font-medium text-gray-900 disabled:opacity-40" disabled={!hasNext} onClick={() => onStep(1)}>Siguiente</button>
        </div>
      </div>
    </div>
  );
}

function CalibrationPhoto({ caseId, photoId, frame = 'thumb' }) {
  const queryClient = useQueryClient();
  const { user, taller } = useAuth();
  const { rejected } = useSessionCacheStatus();
  const scope = sessionScope(user, taller);
  const photoKey = workshopKey(scope, 'calibration', 'photo', caseId, photoId);
  const photoQuery = useQuery({
    queryKey: photoKey,
    enabled: hasSessionScope(scope) && !rejected,
    staleTime: Infinity,
    queryFn: async () => {
      const previous = queryClient.getQueryData(photoKey);
      const url = await loadCalibrationPhoto(caseId, photoId);
      return retainPhotoUrl(queryClient, previous, url);
    },
  });
  const src = !rejected && isSessionObjectUrl(photoQuery.data) ? photoQuery.data : '';
  const frameClass = frame === 'stage'
    ? 'max-h-[70vh] w-full rounded-xl bg-black object-contain'
    : 'h-28 w-full object-cover';
  if (src) return <img src={src} alt="" className={frameClass} />;
  return (
    <div className={`flex items-center justify-center bg-gray-50 text-xs text-gray-500 dark:bg-gray-800 ${frame === 'stage' ? 'h-64 w-full rounded-xl' : 'h-28'}`}>
      {photoQuery.isPending ? 'Cargando…' : 'No disponible'}
    </div>
  );
}

function EvidencePhoto({ kind, quoteId, evidenceId, frame = 'thumb' }) {
  const queryClient = useQueryClient();
  const { user, taller } = useAuth();
  const { rejected } = useSessionCacheStatus();
  const scope = sessionScope(user, taller);
  const photoKey = workshopKey(scope, 'calibration', 'evidence-photo', quoteId, evidenceId);
  const photoQuery = useQuery({
    queryKey: photoKey,
    enabled: hasSessionScope(scope) && !rejected,
    staleTime: Infinity,
    queryFn: async () => {
      const previous = queryClient.getQueryData(photoKey);
      const url = await loadCalibrationEvidencePhoto(kind, quoteId, evidenceId);
      return retainPhotoUrl(queryClient, previous, url);
    },
  });
  const src = !rejected && isSessionObjectUrl(photoQuery.data) ? photoQuery.data : '';
  const frameClass = frame === 'stage'
    ? 'max-h-[70vh] w-full rounded-xl bg-black object-contain'
    : 'h-28 w-full object-cover';
  if (src) return <img src={src} alt="" className={frameClass} />;
  return (
    <div className={`flex items-center justify-center bg-gray-50 text-xs text-gray-500 dark:bg-gray-800 ${frame === 'stage' ? 'h-64 w-full rounded-xl' : 'h-28'}`}>
      {photoQuery.isFetching ? 'Cargando…' : 'No disponible'}
    </div>
  );
}

function bytesToBase64(bytes) {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

async function digestHex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((item) => item.toString(16).padStart(2, '0')).join('');
}

function EvidenceCopy({ quoteId }) {
  const client = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [wantOrigin, setWantOrigin] = useState(false);
  const [provenanceId, setProvenanceId] = useState('');
  const [originNote, setOriginNote] = useState('');
  const [phase, setPhase] = useState('idle');
  const [preview, setPreview] = useState(null);
  const [seen, setSeen] = useState(false);
  const [notice, setNotice] = useState('');
  const previewRef = useRef(null);
  const originRef = useRef(null);
  const copyRef = useRef(null);
  const remember = (next) => {
    if (previewRef.current?.url && previewRef.current.url !== next?.url) URL.revokeObjectURL(previewRef.current.url);
    previewRef.current = next;
    setPreview(next);
  };
  useEffect(() => () => {
    if (previewRef.current?.url) URL.revokeObjectURL(previewRef.current.url);
  }, []);
  const clear = async (remote) => {
    const current = preview;
    remember(null);
    setSeen(false);
    setAdding(false);
    setWantOrigin(false);
    setProvenanceId('');
    setOriginNote('');
    setPhase('idle');
    if (remote && current?.previewId) {
      try {
        await cancelEvidencePreview(current.previewId);
      } catch {
        setNotice('Error recuperable');
      }
    }
  };
  const prepare = async (file, kind) => {
    if (!file || !quoteId || phase === 'archiving') return;
    setNotice('');
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length < 1 || bytes.length > 5 * 1024 * 1024) {
      setPhase('error');
      setNotice('Error recuperable');
      return;
    }
    const imageBase64 = bytesToBase64(bytes);
    try {
      if (kind === 'origin') {
        const noted = await holdEvidenceOrigin({ subjectId: quoteId, imageBase64 });
        setProvenanceId(noted.provenanceId);
        setNotice('La fotografía original quedó registrada. Selecciona una copia distinta.');
        return;
      }
      const held = await holdEvidencePreview({
        subjectId: quoteId,
        imageBase64,
        provenanceId: provenanceId || undefined,
      });
      const blob = await loadEvidencePreview(held.previewId);
      const served = new Uint8Array(await blob.arrayBuffer());
      const digest = await digestHex(served);
      if (digest !== held.sha256) throw new Error('bytes');
      const url = URL.createObjectURL(new Blob([served], { type: blob.type || 'image/png' }));
      remember({ previewId: held.previewId, sha256: held.sha256, url });
      setOriginNote(held.originProvenance === 'unavailable'
        ? 'No hay fotografía de origen. La procedencia queda registrada como no disponible.'
        : '');
      setSeen(false);
      setPhase('pending');
    } catch (error) {
      setPhase('error');
      setNotice(error?.code === 'distinct_copy'
        ? 'Hace falta una copia distinta de la fotografía original. Error recuperable'
        : 'Error recuperable');
    }
  };
  const archive = async () => {
    if (!preview || !seen) return;
    setPhase('archiving');
    setNotice('');
    try {
      const saved = await confirmEvidenceArchive({
        previewId: preview.previewId,
        subjectId: quoteId,
        sha256: preview.sha256,
      });
      await client.invalidateQueries({
        predicate: (query) => Array.isArray(query.queryKey) && query.queryKey.includes('calibration') && query.queryKey.includes('evidence'),
      });
      if (saved.archive === 'link_pending') {
        setPhase('error');
        setNotice('Revisión aprobada. Error recuperable');
        return;
      }
      remember(null);
      setSeen(false);
      setAdding(false);
      setWantOrigin(false);
      setProvenanceId('');
      setPhase('verified');
      setNotice('Revisión aprobada. Fotografía verificada');
    } catch {
      setPhase('error');
      setNotice('Error recuperable');
    }
  };
  return (
    <form
      className="mt-3 flex w-full min-w-0 flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (phase === 'pending' || phase === 'error') archive();
      }}
    >
      {preview ? (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Revisa los identificadores visibles en la copia que devuelve el servidor. Esa revisión no demuestra, por sí sola, que la copia esté anonimizada.
        </p>
      ) : null}
      {!adding && !preview ? (
        <button
          type="button"
          onClick={() => {
            setAdding(true);
            setPhase('idle');
            setNotice('');
          }}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium min-[390px]:w-auto dark:border-gray-600"
        >
          Añadir fotografía
        </button>
      ) : null}
      {adding && !preview ? (
        <div className="flex w-full min-w-0 flex-col gap-2 min-[390px]:flex-row">
          <input
            ref={originRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) prepare(file, 'origin');
            }}
          />
          <input
            ref={copyRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) prepare(file, 'copy');
            }}
          />
          {wantOrigin && !provenanceId ? (
            <button type="button" onClick={() => originRef.current?.click()} className="rounded-lg border border-gray-300 px-3 py-2 text-xs dark:border-gray-600">
              Seleccionar la fotografía original
            </button>
          ) : (
            <button type="button" onClick={() => copyRef.current?.click()} className="rounded-lg bg-sky-700 px-3 py-2 text-xs font-medium text-white">
              Seleccionar copia
            </button>
          )}
          {!wantOrigin && !provenanceId ? (
            <button type="button" onClick={() => setWantOrigin(true)} className="rounded-lg border border-gray-300 px-3 py-2 text-xs dark:border-gray-600">
              Tengo la fotografía original
            </button>
          ) : null}
          <button type="button" onClick={() => clear(false)} className="rounded-lg border border-gray-300 px-3 py-2 text-xs dark:border-gray-600">
            Cancelar
          </button>
        </div>
      ) : null}
      {phase === 'pending' || (phase === 'error' && preview) ? (
        <div className="min-w-0">
          <p className="text-sm font-medium">Copia pendiente de revisión</p>
          {originNote ? <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{originNote}</p> : null}
          <img src={preview.url} alt="" className="mt-2 max-h-64 w-full rounded-xl bg-black object-contain" />
          <label className="mt-2 flex items-start gap-2 text-sm">
            <input type="checkbox" checked={seen} onChange={(event) => setSeen(event.target.checked)} />
            Revisé los identificadores visibles en esta copia
          </label>
        </div>
      ) : null}
      {phase === 'archiving' ? <p className="text-sm font-medium">Archivo en curso</p> : null}
      {phase === 'verified' ? <p className="text-sm font-medium">Fotografía verificada</p> : null}
      {notice ? <p className="text-sm text-amber-700 dark:text-amber-300">{notice}</p> : null}
      {preview ? (
        <div className="flex flex-col gap-2 min-[390px]:flex-row">
          <button
            type="submit"
            disabled={!seen || phase === 'archiving'}
            className="rounded-lg bg-sky-700 px-3 py-2 text-xs font-medium text-white disabled:opacity-50"
          >
            Confirmar y archivar
          </button>
          <button
            type="button"
            disabled={phase === 'archiving'}
            onClick={() => clear(true)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-xs dark:border-gray-600"
          >
            Cancelar
          </button>
        </div>
      ) : null}
    </form>
  );
}

function LinkedEvidence({ kind, quoteId }) {
  const { user, taller } = useAuth();
  const { rejected } = useSessionCacheStatus();
  const scope = sessionScope(user, taller);
  const evidenceQuery = useQuery({
    queryKey: workshopKey(scope, 'calibration', 'evidence', kind, quoteId),
    enabled: hasSessionScope(scope) && !rejected && Boolean(quoteId),
    queryFn: () => fetchCalibrationDocument(calibrationEvidencePath(kind, quoteId)),
  });
  const items = evidenceQuery.data?.status === 'ok' ? (evidenceQuery.data.data?.items ?? []) : [];
  const verified = items.filter((item) => item.state === 'verified');
  const pending = items.filter((item) => item.state === 'privacy_pending' || item.state === 'link_pending');
  const [galleryId, setGalleryId] = useState(null);
  const open = galleryId && verified.some((item) => item.id === galleryId) ? galleryId : null;
  const empty = 'Sin fotografías';
  return (
    <section>
      <h3 className="text-sm font-semibold">Fotografías vinculadas</h3>
      <EvidenceCopy quoteId={quoteId} />
      {evidenceQuery.isError ? <p className="mt-2 text-sm text-gray-500">No se pudo consultar la evidencia.</p> : null}
      {!evidenceQuery.isError && items.length === 0 ? (
        <p className="mt-2 text-sm text-gray-500">{evidenceQuery.isFetching ? 'Cargando…' : empty}</p>
      ) : null}
      {verified.length ? (
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {verified.map((item) => (
            <figure key={item.id} className="min-w-0 overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700">
              <button type="button" className="block w-full" onClick={() => setGalleryId(item.id)} aria-label={`Ampliar ${item.id}`}>
                <EvidencePhoto kind={kind} quoteId={quoteId} evidenceId={item.id} />
              </button>
              <figcaption className="truncate px-2 py-1 text-[11px] text-gray-500">{LINKED_EVIDENCE.verified}</figcaption>
            </figure>
          ))}
        </div>
      ) : null}
      {pending.length ? (
        <ul className="mt-2 space-y-1 text-sm text-gray-600 dark:text-gray-300">
          {pending.map((item) => (
            <li key={item.id}>{LINKED_EVIDENCE[item.state] ?? item.state}</li>
          ))}
        </ul>
      ) : null}
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/80 p-3" role="dialog" aria-modal="true" aria-label="Fotografía vinculada">
          <button type="button" className="absolute inset-0" aria-label="Cerrar fotografía" onClick={() => setGalleryId(null)} />
          <div className="relative z-10 w-full max-w-3xl min-w-0">
            <EvidencePhoto kind={kind} quoteId={quoteId} evidenceId={open} frame="stage" />
          </div>
        </div>
      ) : null}
    </section>
  );
}

export function RepairDetail({ record }) {
  const revisions = record.revisions ?? [];
  const active = revisions.find((item) => item.id === record.headQuoteId) ?? revisions[revisions.length - 1] ?? null;
  const quoteId = active?.id ?? record.headQuoteId;
  const [openIds, setOpenIds] = useState(() => new Set());
  const toggleRevision = (id) => {
    setOpenIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const contracted = sumDeclared(active?.lines, 'contractedMxn', 'contractedValidation');
  const collected = sumDeclared(active?.lines, 'collectedMxn', 'collectedValidation');
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <header>
        <div className="min-w-0 text-sm text-gray-600 dark:text-gray-300">
          <VehicleIdentity record={active ?? record} />
          <CatalogMark record={active ?? record} />
        </div>
        <PaintClassPills annotation={(active ?? record).colorAnnotation} />
        <h2 className="mt-1 break-all text-2xl font-semibold tracking-tight">{quoteId}</h2>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <MetaChip>Evidencia textual</MetaChip>
          <Integrity value={record.integrity} />
          <MetaChip>{active?.revision ? `Revisión ${active.revision}` : 'Sin revisión'}</MetaChip>
        </div>
        {quoteId ? <ColorCorrection subjectId={quoteId} /> : null}
        {quoteId ? <InternalDamageReview subjectId={quoteId} note={(active ?? record).internalDamage} /> : null}
      </header>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <article className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 dark:border-gray-800 dark:bg-gray-950/50">
          <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">Total cotizado</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{active?.quotedTotalMxn == null ? 'No proporcionado' : money.format(active.quotedTotalMxn)}</p>
        </article>
        {contracted == null ? null : <PriceCard label="Contratado" value={contracted} validation="human_confirmed" />}
        {collected == null ? null : <PriceCard label="Cobrado" value={collected} validation="human_confirmed" />}
      </div>
      <LinkedEvidence kind="repair" quoteId={quoteId} />
      <WorkBoard lines={active?.lines} documentTotal={active?.quotedTotalMxn} subjectId={quoteId} intervention={active?.intervention} colorAnnotation={(active ?? record).colorAnnotation} />
      <section>
        <h3 className="text-sm font-semibold">Condiciones</h3>
        {active?.conditions?.length ? (
          <ul className="mt-2 space-y-1 text-sm text-gray-600 dark:text-gray-300">
            {active.conditions.map((condition) => <li key={condition} className="break-words">{condition}</li>)}
          </ul>
        ) : <p className="mt-2 text-sm text-gray-400">Sin condiciones declaradas.</p>}
      </section>
      <section>
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-sm font-semibold">Historial de revisiones</h3>
          <p className="text-xs text-gray-400">{revisionCount(revisions.length)}</p>
        </div>
        {revisions.length ? (
          <ol className="mt-2 space-y-2">
            {revisions.map((revision) => (
              <RepairRevision
                key={revision.id}
                revision={revision}
                active={revision.id === quoteId}
                expanded={openIds.has(revision.id)}
                onToggle={() => toggleRevision(revision.id)}
              />
            ))}
          </ol>
        ) : <p className="mt-2 text-sm text-gray-400">Sin revisiones.</p>}
      </section>
    </div>
  );
}

function RepairRevision({ revision, active, expanded, onToggle }) {
  const panelId = `rq-revision-${revision.id}`;
  return (
    <li className={`rounded-xl border p-3 ${active ? 'border-sky-300 bg-sky-50 dark:border-sky-800 dark:bg-sky-950/40' : 'border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-950/30'}`}>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={onToggle}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          onToggle();
        }}
        className="flex w-full min-w-0 items-start justify-between gap-2 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{revision.id}</span>
          <span className="mt-0.5 block truncate text-xs text-gray-500">
            Revisión {revision.revision ?? '—'}
            {vehicle(revision) ? ` · ${vehicle(revision)}` : ''}
            <CatalogMark record={revision} />
          </span>
          <span className="mt-1 block text-sm font-medium tabular-nums">
            Cotizado {revision.quotedTotalMxn == null ? 'No proporcionado' : money.format(revision.quotedTotalMxn)}
          </span>
        </span>
        {active ? <span className="shrink-0 rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-800 dark:bg-sky-900 dark:text-sky-100">Activa</span> : null}
      </button>
      <div id={panelId} hidden={!expanded}>
        <WorkBoard lines={revision.lines} documentTotal={revision.quotedTotalMxn} subjectId={revision.id} intervention={revision.intervention} compact />
        <div className="mt-3">
          <h3 className="text-sm font-semibold">Condiciones</h3>
          {revision.conditions?.length ? (
            <ul className="mt-2 space-y-1 text-sm text-gray-600 dark:text-gray-300">
              {revision.conditions.map((condition) => <li key={condition} className="break-words">{condition}</li>)}
            </ul>
          ) : <p className="mt-2 text-sm text-gray-400">Sin condiciones declaradas.</p>}
        </div>
      </div>
    </li>
  );
}

function SeverityNote({ subjectId, lineIds, annotation, compact = false, onZoneResult, pendingIds }) {
  const client = useQueryClient();
  const ids = [...new Set((lineIds ?? []).filter(Boolean))];
  const formKey = ids.join('-') || 'zona';
  const historyId = `severity-history-${subjectId}-${formKey}`;
  const verified = severityVerified(annotation);
  const [editing, setEditing] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [level, setLevel] = useState('');
  const headline = severityPresentation(annotation);
  const history = severityVisibleHistory(annotation);
  const showEditor = severityEditorOpen({
    annotation,
    compact,
    subjectId,
    lineCount: ids.length,
    editing,
  });
  const showConfirm = severityChangeRequested(annotation, level);
  const save = useMutation({
    mutationFn: (next) => confirmZoneLines(
      confirmTargets(ids, pendingIds),
      (lineId) => confirmCalibrationSeverity({ subjectId, lineId, level: next }),
    ),
    onSuccess: async (result) => {
      onZoneResult?.(result);
      if (result.recorded.length === 0) return;
      setEditing(false);
      setLevel('');
      await client.invalidateQueries({
        predicate: (query) => Array.isArray(query.queryKey) && query.queryKey.includes('calibration') && query.queryKey.includes('detail'),
      });
    },
  });
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">Severidad</p>
          <p className="mt-0.5 text-sm font-semibold text-gray-900 dark:text-gray-100">{headline.level}</p>
          {headline.state ? <p className="text-xs text-gray-500 dark:text-gray-400">{headline.state}</p> : null}
        </div>
        {verified && !editing && !compact && subjectId ? (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-sky-800 hover:bg-sky-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 dark:text-sky-200 dark:hover:bg-sky-950"
          >
            Modificar
          </button>
        ) : null}
      </div>
      {history.length > 0 ? (
        <div>
          <button
            type="button"
            aria-expanded={historyOpen}
            aria-controls={historyId}
            onClick={() => setHistoryOpen((current) => !current)}
            className="text-xs font-medium text-sky-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 dark:text-sky-200"
          >
            Ver historial de severidad
          </button>
          <ul id={historyId} hidden={!historyOpen} className="mt-1 space-y-1">
            {history.map((row) => (
              <li key={row.key} className="break-words text-[11px] leading-4 text-gray-500 dark:text-gray-400">{historyText(row)}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {showEditor ? (
        <form
          className="flex w-full min-w-0 flex-col gap-2 min-[390px]:flex-row min-[390px]:items-center"
          onSubmit={(event) => {
            event.preventDefault();
            if (!showConfirm || save.isPending) return;
            save.mutate(level);
          }}
        >
          <label className="sr-only" htmlFor={`severity-${subjectId}-${formKey}`}>Nivel de daño</label>
          <select
            id={`severity-${subjectId}-${formKey}`}
            value={level}
            onChange={(event) => setLevel(event.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-white px-2 py-2 text-xs text-gray-800 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-100"
          >
            <option value="">Elegir nivel</option>
            {SEVERITY_LEVELS.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </select>
          {showConfirm ? (
            <button
              type="submit"
              disabled={save.isPending}
              className="rounded-lg bg-sky-700 px-3 py-2 text-xs font-medium text-white disabled:opacity-50"
            >
              Confirmar
            </button>
          ) : null}
        </form>
      ) : null}
      {save.data?.pending.length > 0 && save.data.recorded.length === 0 ? <p className="text-xs text-amber-700 dark:text-amber-300">La confirmación no se registró.</p> : null}
      {save.isError ? <p className="text-xs text-amber-700 dark:text-amber-300">La confirmación no se registró.</p> : null}
    </div>
  );
}

function categoryAmount(summary, key) {
  const count = summary[`${key}Count`];
  const value = summary[key];
  if (value == null) return 'No proporcionado';
  if (count === 0 && summary.unclassified > 0) return '—';
  return money.format(value);
}

function zoneSeverity(lines) {
  const notes = lines.map((line) => line.severityAnnotation).filter(Boolean);
  const signatures = new Set(notes.map((note) => [
    note.level ?? '',
    note.status ?? '',
    note.provenance ?? '',
    note.inferenceMethod ?? '',
  ].join('\0')));
  const history = [];
  const seen = new Set();
  for (const note of notes) {
    for (const item of note.history ?? []) {
      const key = item.annotationId ? `${note.lineId}:${item.annotationId}` : `${note.lineId}|${item.level}|${item.status}|${item.provenance}`;
      if (seen.has(key)) continue;
      seen.add(key);
      history.push({ ...item, lineId: note.lineId });
    }
  }
  return {
    show: lines.some((line) => line.severityZone),
    annotation: signatures.size <= 1 && notes[0] ? { ...notes[0], history } : null,
    lineIds: lines.map((line) => line.lineId).filter(Boolean),
  };
}

function ObservationBoard({ observations, lines }) {
  const groups = groupObservations(observations, lines);
  const sections = [
    ['human', 'Declaraciones humanas', groups.human],
    ['visual', 'Observaciones visuales', groups.visual],
    ['review', 'Aspectos por verificar', groups.review],
    ['unknown', 'Procedencia no determinada', groups.unknown],
  ].filter(([, , items]) => items.length > 0);
  if (sections.length === 0) return null;
  return (
    <section aria-label="Observaciones">
      <h3 className="text-sm font-semibold">Observaciones</h3>
      {sections.map(([id, title, items]) => (
        <div key={id} className="mt-3">
          <h4 className="text-[11px] font-medium uppercase tracking-wide text-gray-400">{title}</h4>
          <ul className="mt-1 divide-y divide-gray-100 dark:divide-gray-800">
            {items.map((item) => (
              <li key={item.text} className="py-2">
                <p className="break-words text-sm leading-5 text-gray-700 dark:text-gray-200">{item.text}</p>
                {item.note && item.note !== title ? (
                  <p className="mt-1 break-words text-xs leading-4 text-amber-800 dark:text-amber-200">{item.note}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function EconomicSummary({ summary }) {
  return (
    <section className="grid grid-cols-1 gap-2 min-[390px]:grid-cols-2">
      <article className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 dark:border-gray-800 dark:bg-gray-950/50 min-[390px]:col-span-2">
        <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">Total cotizado del documento</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">{summary.documentTotal == null ? 'No proporcionado' : money.format(summary.documentTotal)}</p>
      </article>
      {summary.mode === 'combined' ? (
        <p className="break-words text-sm text-gray-600 min-[390px]:col-span-2 dark:text-gray-300">Precio conjunto · Sin desglose de componentes</p>
      ) : null}
      {summary.showParts ? (
        <article className="rounded-xl border border-gray-200 px-3 py-2.5 dark:border-gray-800">
          <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">Refacciones</p>
          <p className="mt-1 text-sm font-semibold tabular-nums">{categoryAmount(summary, 'parts')}</p>
        </article>
      ) : null}
      {summary.showLabor ? (
        <article className="rounded-xl border border-gray-200 px-3 py-2.5 dark:border-gray-800">
          <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">Mano de obra y pintura</p>
          <p className="mt-1 text-sm font-semibold tabular-nums">{categoryAmount(summary, 'labor')}</p>
        </article>
      ) : null}
      {summary.showUnclassified ? (
        <article className="rounded-xl border border-gray-200 px-3 py-2.5 dark:border-gray-800 min-[390px]:col-span-2">
          <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">Importes sin desglose</p>
          <p className="mt-1 text-sm font-semibold tabular-nums">{summary.unclassifiedAmount == null ? 'No proporcionado' : money.format(summary.unclassifiedAmount)}</p>
        </article>
      ) : null}
      {summary.reconciles ? null : (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 min-[390px]:col-span-2 dark:bg-amber-950/50 dark:text-amber-100">
          Advertencia de conciliación. El desglose no coincide con el total cotizado del documento.
        </p>
      )}
    </section>
  );
}

function ZoneCard({ zone, subjectId, compact = false, onZoneResult, pendingIds, mode }) {
  const [open, setOpen] = useState(true);
  const panelId = `zone-${subjectId}-${zone.id}`;
  const intervention = zoneIntervention(zone.lines);
  const labels = zone.lines.map((line) => (intervention ? breakdownLabel(line) : presentedAmountLabel(line, mode))).filter(Boolean).join(' · ');
  const severity = zoneSeverity(zone.lines);
  return (
    <li className="min-w-0 rounded-xl border border-gray-200 p-3 dark:border-gray-800">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full min-w-0 flex-col gap-1 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 min-[390px]:flex-row min-[390px]:items-start min-[390px]:justify-between"
      >
        <span className="min-w-0">
          <span className="block break-words text-sm font-semibold">{zone.name}</span>
          <span className="mt-0.5 block break-words text-xs text-gray-500">{labels}</span>
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums">{zone.subtotal == null ? 'Incompleto' : money.format(zone.subtotal)}</span>
      </button>
      {intervention ? (
        <div className="mt-2 space-y-0.5 text-sm">
          <p>Daño original: {intervention.originalDamage}</p>
          <p>Viabilidad: {intervention.viability}</p>
          <p>Tratamiento: {intervention.treatment}</p>
          <p className="text-xs text-gray-500">Dos conceptos de una sola intervención.</p>
        </div>
      ) : null}
      {!intervention && zone.lines.some((line) => line.zoneViability && line.zoneViability !== 'unknown') ? (
        <p className="mt-2 text-sm">Viabilidad: {viabilityLabel(zone.lines.find((line) => line.zoneViability && line.zoneViability !== 'unknown').zoneViability)}</p>
      ) : null}
      {severity.show && !intervention ? (
        <div className="mt-2">
          <SeverityNote subjectId={subjectId} lineIds={severity.lineIds} annotation={severity.annotation} compact={compact} onZoneResult={onZoneResult} pendingIds={pendingIds} />
        </div>
      ) : null}
      <div id={panelId} hidden={!open} className="mt-2 border-t border-gray-100 pt-2 dark:border-gray-800">
        <ul className="space-y-2">
          {zone.lines.map((line) => {
            const contracted = declaredAmount(line.contractedMxn, line.contractedValidation);
            const collected = declaredAmount(line.collectedMxn, line.collectedValidation);
            const amount = lineAmount(line);
            return (
              <li key={line.lineId ?? `${line.role}-${line.part}`} className="flex min-w-0 flex-col gap-0.5 text-sm">
                <span className="flex min-w-0 items-start justify-between gap-3">
                  <span className="min-w-0 break-words text-gray-600 dark:text-gray-300">{intervention ? breakdownLabel(line) : presentedAmountLabel(line, mode)}</span>
                  <span className="shrink-0 tabular-nums">{amount == null ? 'No proporcionado' : money.format(amount)}</span>
                </span>
                {intervention && replacementConditionLabel(line) ? <span className="text-xs text-gray-500">{replacementConditionLabel(line)}</span> : null}
                {intervention && priceBasisLabel(line) ? <span className="text-xs text-gray-500">{priceBasisLabel(line)}</span> : null}
                {intervention && line.commercialMarkupIncluded === true ? <span className="text-xs text-gray-500">Incluye el incremento comercial. No es el costo de compra.</span> : null}
                {contracted == null ? null : <span className="text-xs text-gray-500">Contratado {money.format(contracted)}</span>}
                {collected == null ? null : <span className="text-xs text-gray-500">Cobrado {money.format(collected)}</span>}
              </li>
            );
          })}
        </ul>
      </div>
    </li>
  );
}

function DeclarationReview({ subjectId, lines }) {
  const client = useQueryClient();
  const review = declaredSeverityReview(lines);
  const [result, setResult] = useState(null);
  const save = useMutation({
    mutationFn: (items) => confirmDeclaredSeverities({ subjectId, items }),
    onSuccess: async (report) => {
      setResult(report);
      await client.invalidateQueries({
        predicate: (query) => Array.isArray(query.queryKey) && query.queryKey.includes('calibration') && query.queryKey.includes('detail'),
      });
    },
  });
  if (!subjectId || review.length === 0) return null;
  const pending = result ? retryDeclarations(review, result.conflicts) : [];
  const targets = pending.length > 0 ? pending : review;
  return (
    <section className="rounded-xl border border-gray-200 p-3 dark:border-gray-800" aria-label="Severidades declaradas">
      <h3 className="text-sm font-semibold">Severidades declaradas</h3>
      <p className="mt-1 text-xs text-gray-500">{review.length === 1 ? '1 zona declarada' : `${review.length} zonas declaradas`}</p>
      <ul className="mt-2 divide-y divide-gray-100 dark:divide-gray-800">
        {review.map((item) => (
          <li key={item.annotationId} className="flex min-w-0 flex-col gap-0.5 py-2 min-[390px]:flex-row min-[390px]:items-baseline min-[390px]:justify-between">
            <span className="min-w-0 break-words text-sm text-gray-700 dark:text-gray-200">{item.name}</span>
            <span className="shrink-0 text-xs text-gray-500">{severityLevelLabel(item.level)} · Declarado por AutoFix</span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={save.isPending}
        onClick={() => save.mutate(targets)}
        className="mt-2 rounded-lg bg-sky-700 px-3 py-2 text-xs font-medium text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-50"
      >
        {pending.length > 0 ? 'Reintentar declaraciones pendientes' : 'Validar severidades declaradas'}
      </button>
      {save.isError ? <p className="mt-2 text-xs text-amber-800 dark:text-amber-200">La confirmación no se registró.</p> : null}
      {result?.complete ? <p className="mt-2 text-xs text-gray-500">Declaraciones validadas.</p> : null}
      {result && !result.complete ? (
        <p className="mt-2 break-words text-xs text-amber-800 dark:text-amber-200">
          La confirmación no cubre todas las declaraciones. Sin confirmar: {result.conflicts.map((item) => item.lineId).join(', ')}.
        </p>
      ) : null}
    </section>
  );
}

function WorkBoard({ lines, documentTotal, subjectId, intervention = null, compact = false, colorAnnotation = null }) {
  const prepared = applyIntervention(lines, intervention);
  const zones = groupWorkZones(prepared);
  const summary = financialPresentation(lines, documentTotal);
  const [severityNotice, setSeverityNotice] = useState(null);
  const onZoneResult = (result) => {
    if (result?.complete) setSeverityNotice(null);
    else if (result?.recorded.length > 0 && result.pending.length > 0) setSeverityNotice(result);
  };
  return (
    <section className={compact ? 'mt-3' : 'flex flex-col gap-3'}>
      {compact ? null : <DeclarationReview subjectId={subjectId} lines={lines} />}
      {compact ? null : <PaintSurchargeNote lines={prepared} annotation={colorAnnotation} documentTotal={documentTotal} />}
      {compact ? (
        summary.reconciles ? null : (
          <p className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/50 dark:text-amber-100">
            Advertencia de conciliación. El desglose no coincide con el total cotizado del documento.
          </p>
        )
      ) : <EconomicSummary summary={summary} />}
      {severityNotice ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/50 dark:text-amber-100">
          Advertencia de severidad. La confirmación no cubre toda la zona. Sin confirmar: {severityNotice.pending.join(', ')}.
        </p>
      ) : null}
      {zones.length ? (
        <ul className="flex flex-col gap-3">
          {zones.map((zone) => (
            <ZoneCard key={`${subjectId}-${zone.id}`} zone={zone} subjectId={subjectId} compact={compact} mode={summary.mode} onZoneResult={compact ? undefined : onZoneResult} pendingIds={severityNotice?.pending} />
          ))}
        </ul>
      ) : <p className="text-sm text-gray-500">Sin piezas registradas.</p>}
    </section>
  );
}

const PAINT_CORRECTIONS = [
  ['exterior_repaint', 'Repintado exterior', { mode: 'same_color', coverage: 'exterior' }],
  ['exterior_with_interiors', 'Repintado exterior con interiores', { mode: 'same_color', coverage: 'exterior_and_interiors' }],
  ['color_change_full', 'Cambio de color — exterior e interiores', { mode: 'color_change', coverage: 'exterior_and_interiors' }],
  ['color_change_exterior', 'Cambio de color — solo exterior', { mode: 'color_change', coverage: 'exterior' }],
  ['undetermined', 'Alcance por determinar', { mode: 'unknown', coverage: 'unknown' }],
];
const BODYWORK_INTENSITIES = [
  ['unknown', 'Intensidad desconocida'],
  ['light', 'Ligera'],
  ['moderate', 'Media'],
  ['major', 'Mayor'],
];

function coverageChoice(scope) {
  if (scope?.category === 'exterior_repaint') return 'exterior_repaint';
  if (scope?.category === 'exterior_with_interiors') return 'exterior_with_interiors';
  if (scope?.category === 'color_change_full') return 'color_change_full';
  if (scope?.mode === 'color_change' && scope?.coverage === 'exterior') return 'color_change_exterior';
  return 'undetermined';
}

function PaintScopeCorrection({ subjectId, scope }) {
  const client = useQueryClient();
  const classified = paintScopeClassified(scope);
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState('');
  const [intensity, setIntensity] = useState(scope?.bodyworkIntensity ?? 'unknown');
  const selected = PAINT_CORRECTIONS.find((item) => item[0] === choice);
  const unchanged = choice === coverageChoice(scope) && intensity === (scope?.bodyworkIntensity ?? 'unknown');
  const save = useMutation({
    mutationFn: () => {
      if (!selected || unchanged) throw new Error('alcance');
      return correctPaintScope({
        subjectId,
        mode: selected[2].mode,
        coverage: selected[2].coverage,
        bodywork: intensity === 'unknown' ? (scope?.bodywork ?? 'unknown') : 'included',
        bodyworkIntensity: intensity,
      });
    },
    onSuccess: async () => {
      await client.invalidateQueries({
        predicate: (query) => Array.isArray(query.queryKey) && query.queryKey.includes('calibration'),
      });
      setOpen(false);
    },
  });
  const close = () => {
    setOpen(false);
    setChoice('');
    setIntensity(scope?.bodyworkIntensity ?? 'unknown');
  };
  const bodywork = paintBodyworkLabel(scope);
  return (
    <div className="mt-3 max-w-sm">
      <p className="text-sm">Cobertura: {paintScopeLabel(scope)}</p>
      {bodywork ? <p className="mt-1 text-sm">Hojalatería: {bodywork}</p> : null}
      {open ? (
        <form className="mt-3" onSubmit={(event) => { event.preventDefault(); if (selected && !unchanged) save.mutate(); }}>
          <label className="block text-xs text-gray-500">
            Clasificación
            <select
              value={choice}
              aria-label="Elegir clasificación"
              onChange={(event) => setChoice(event.target.value)}
              className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
            >
              <option value="">Elegir clasificación</option>
              {PAINT_CORRECTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label className="mt-2 block text-xs text-gray-500">
            Hojalatería
            <select
              value={intensity}
              aria-label="Intensidad de hojalatería"
              onChange={(event) => setIntensity(event.target.value)}
              className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
            >
              {BODYWORK_INTENSITIES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <div className="mt-2 flex gap-3">
            <button
              type="submit"
              disabled={!choice || unchanged || save.isPending}
              className="text-sm font-medium text-sky-800 underline decoration-sky-700 underline-offset-2 disabled:opacity-50 dark:text-sky-200"
            >
              {save.isPending ? 'Guardando corrección…' : 'Guardar corrección'}
            </button>
            <button type="button" onClick={close} className="text-sm text-gray-500 underline underline-offset-2">
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          className="mt-2 text-sm font-medium text-sky-800 underline decoration-sky-700 underline-offset-2 dark:text-sky-200"
          onClick={() => {
            setChoice(coverageChoice(scope));
            setIntensity(scope?.bodyworkIntensity ?? 'unknown');
            setOpen(true);
          }}
        >
          {classified ? 'Corregir alcance' : 'Definir alcance'}
        </button>
      )}
    </div>
  );
}

export function CommercialDetail({ record }) {
  const revisions = record.revisions ?? [];
  const active = revisions.find((item) => item.id === record.headQuoteId) ?? revisions[revisions.length - 1] ?? null;
  const quoteId = active?.id ?? record.headQuoteId;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <header className="min-w-0">
        <div className="min-w-0 text-sm text-gray-600 dark:text-gray-300">
          <VehicleIdentity record={active ?? record} />
          <CatalogMark record={active ?? record} />
        </div>
        <PaintClassPills annotation={(active ?? record).colorAnnotation} />
        <h2 className="mt-1 break-words text-2xl font-semibold tracking-tight">{quoteId}</h2>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Integrity value={record.integrity} />
          <MetaChip>{active?.revision ? `Revisión ${active.revision}` : 'Sin revisión'}</MetaChip>
        </div>
        <p className="mt-2 text-xs text-gray-400">Contrato: {SERVICES[record.service] ?? 'Servicio no registrado'}</p>
        {quoteId ? <ColorCorrection subjectId={quoteId} /> : null}
        {quoteId ? <PaintScopeCorrection subjectId={quoteId} scope={active?.paintScope ?? record.paintScope} /> : null}
      </header>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <PriceCard label="Cotizado" value={active?.quotedMxn} validation={active?.quotedValidation} />
        <PriceCard label="Contratado" value={active?.contractedMxn} validation={active?.contractedValidation} />
        <PriceCard label="Cobrado" value={active?.collectedMxn} validation={active?.collectedValidation} />
      </div>
      <LinkedEvidence kind="commercial" quoteId={quoteId} />
      {additionalWork(active?.workScope).length ? (
        <section>
          <h3 className="text-sm font-semibold">Trabajos adicionales</h3>
          <ScopeList items={additionalWork(active?.workScope)} />
        </section>
      ) : null}
      <section>
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-sm font-semibold">Historial de revisiones</h3>
          <p className="text-xs text-gray-400">{revisionCount(revisions.length)}</p>
        </div>
        {revisions.length ? (
          <ol className="mt-2 space-y-2">
            {revisions.map((revision) => {
              const current = revision.id === quoteId;
              return (
                <li
                  key={revision.id}
                  className={`rounded-xl border p-3 ${current ? 'border-sky-300 bg-sky-50 dark:border-sky-800 dark:bg-sky-950/40' : 'border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-950/30'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{revision.id}</p>
                      <p className="mt-0.5 text-xs text-gray-500">
                        Revisión {revision.revision ?? '—'}
                        {vehicle(revision) ? ` · ${vehicle(revision)}` : ''}
                        <CatalogMark record={revision} />
                      </p>
                    </div>
                    {current ? (
                      <span className="shrink-0 rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-800 dark:bg-sky-900 dark:text-sky-100">
                        Activa
                      </span>
                    ) : null}
                  </div>
                  <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <RevisionPrice label="Cotizado" value={revision.quotedMxn} validation={revision.quotedValidation} />
                    <RevisionPrice label="Contratado" value={revision.contractedMxn} validation={revision.contractedValidation} />
                    <RevisionPrice label="Cobrado" value={revision.collectedMxn} validation={revision.collectedValidation} />
                  </dl>
                  {additionalWork(revision.workScope).length ? <ScopeList items={additionalWork(revision.workScope)} compact /> : null}
                </li>
              );
            })}
          </ol>
        ) : <p className="mt-2 text-sm text-gray-400">Sin revisiones.</p>}
      </section>
    </div>
  );
}

function MetaChip({ children }) {
  return (
    <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-semibold text-gray-700 dark:bg-gray-800 dark:text-gray-200">
      {children}
    </span>
  );
}

function PriceCard({ label, value, validation }) {
  const missing = validation === 'not_provided' || value == null;
  return (
    <article className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 dark:border-gray-800 dark:bg-gray-950/50">
      <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">{label}</p>
      <p className={`mt-1 text-sm tabular-nums ${missing ? 'font-medium text-gray-400 dark:text-gray-500' : 'font-semibold'}`}>
        {price(value, validation)}
      </p>
    </article>
  );
}

function RevisionPrice({ label, value, validation }) {
  const missing = validation === 'not_provided' || value == null;
  return (
    <div>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-gray-400">{label}</dt>
      <dd className={`mt-0.5 text-xs tabular-nums ${missing ? 'text-gray-400 dark:text-gray-500' : 'font-medium'}`}>
        {price(value, validation)}
      </dd>
    </div>
  );
}

function additionalWork(items) {
  return (items ?? []).filter((item) => item !== 'bodywork');
}

function ScopeList({ items, compact = false }) {
  const labels = (items ?? []).map((item) => WORK[item] ?? item);
  if (labels.length === 0) {
    return <p className={`${compact ? 'mt-3' : 'mt-2'} text-sm text-gray-400 dark:text-gray-500`}>Sin trabajos adicionales</p>;
  }
  return (
    <ul className={`${compact ? 'mt-3' : 'mt-2'} flex flex-wrap gap-2`}>
      {labels.map((label) => (
        <li key={label} className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
          {label}
        </li>
      ))}
    </ul>
  );
}

function revisionCount(count) {
  if (count === 1) return '1 revisión';
  return `${count} revisiones`;
}

function Integrity({ value }) {
  const complete = value === 'complete';
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${complete ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100'}`}>
      {complete ? 'Íntegro' : 'Incompleto'}
    </span>
  );
}

function vehicle(record) {
  return vehicleIdentityLabel(record);
}

export function VehicleIdentity({ record, heading = false }) {
  const name = vehicle(record);
  const Tag = heading ? 'h2' : 'p';
  return (
    <div className="min-w-0 break-words">
      <Tag className={heading ? 'break-words text-2xl font-semibold tracking-tight' : 'break-words'}>
        {name || (heading ? (record?.id || 'Vehículo incompleto') : 'Vehículo incompleto')}
      </Tag>
      <ColorBadge annotation={record?.colorAnnotation} />
    </div>
  );
}

function InternalDamageReview({ subjectId, note }) {
  const client = useQueryClient();
  const view = internalDamagePresentation(note);
  const [checked, setChecked] = useState(view.warning);
  useEffect(() => { setChecked(view.warning); }, [subjectId, view.warning]);
  const save = useMutation({
    mutationFn: (registered) => confirmInternalDamage({ subjectId, registered }),
    onSuccess: async () => {
      await client.invalidateQueries({
        predicate: (query) => Array.isArray(query.queryKey) && query.queryKey.includes('calibration') && query.queryKey.includes('detail'),
      });
    },
  });
  return (
    <div className="mt-3">
      <label className="flex items-start gap-2 text-sm text-gray-800 dark:text-gray-100" htmlFor={`internal-damage-${subjectId}`}>
        <input
          id={`internal-damage-${subjectId}`}
          type="checkbox"
          className="mt-1"
          checked={checked}
          onChange={(event) => {
            setChecked(event.target.checked);
            save.mutate(event.target.checked);
          }}
        />
        <span>Posibles daños internos</span>
      </label>
      <p className="mt-1 text-xs text-gray-500">{view.warning ? view.note : view.label}</p>
      {view.items.length > 0 ? (
        <ul className="mt-1 space-y-1 text-xs text-gray-600 dark:text-gray-300">
          {view.items.map((item) => <li key={`${item.scope}-${item.label}`}>{item.label}</li>)}
        </ul>
      ) : null}
      {save.isError ? <p className="mt-1 text-xs text-amber-800 dark:text-amber-200">La advertencia no se registró.</p> : null}
    </div>
  );
}

function PaintClassPills({ annotation }) {
  const view = paintClassPresentation(annotation);
  return (
    <div className="mt-2 flex min-w-0 flex-wrap gap-1.5">
      <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2 py-1 text-xs font-medium text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100">
        <ColorDot hex={view.swatch} />
        <span className="truncate">{view.baseLabel}</span>
      </span>
      <span className="inline-flex max-w-full items-center rounded-full border border-gray-200 bg-white px-2 py-1 text-xs text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300">
        <span className="truncate">{view.systemLabel}</span>
      </span>
    </div>
  );
}

function PaintSurchargeNote({ lines, annotation, documentTotal }) {
  const view = paintClassPresentation(annotation);
  const simulation = simulatePaintSurcharge(lines, view.paintSystem);
  if (simulation.status === 'unspecified' || simulation.status === 'not_applicable') return null;
  return (
    <p className="rounded-lg border border-gray-200 px-3 py-2 text-xs text-gray-600 dark:border-gray-800 dark:text-gray-300">
      {simulation.status === 'simulated'
        ? `Simulación comercial propuesta. Pintura ${money.format(simulation.baseMxn)} → ${money.format(simulation.adjustedMxn)}. No modifica la cotización${documentTotal == null ? '' : ` de ${money.format(documentTotal)}`}.`
        : simulation.message}
    </p>
  );
}

function ColorBadge({ annotation }) {
  const color = colorDisplay(annotation);
  if (!color || color.mode === 'unknown' || color.mode === 'single') return null;
  if (color.mode === 'change') {
    const items = [color.current, color.requested, color.original].filter(Boolean);
    if (items.length === 0) return null;
    return (
      <div className="mt-2 flex min-w-0 flex-wrap gap-2">
        {items.map((item) => <ColorTag key={item.role} item={item} emphasis={item.role === 'Color solicitado'} />)}
      </div>
    );
  }
  return (
    <div className="mt-2 min-w-0">
      <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2 py-1 text-xs font-medium text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100">
        <ColorDot hex={color.swatch} />
        <span className="truncate">{color.text}</span>
      </span>
      {color.note ? <p className="mt-1 break-words text-[11px] leading-4 text-gray-400">{color.note}</p> : null}
    </div>
  );
}

function ColorTag({ item, emphasis = false }) {
  return (
    <div className={`min-w-0 max-w-full rounded-xl border px-2.5 py-1.5 ${emphasis ? 'border-sky-300 bg-sky-50 dark:border-sky-800 dark:bg-sky-950/40' : 'border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900'}`}>
      <p className="text-[10px] font-medium uppercase tracking-wide text-gray-400">{item.role}</p>
      <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-sm font-medium text-gray-900 dark:text-gray-100">
        <ColorDot hex={item.swatch} />
        <span className="break-words">{item.label}</span>
      </p>
      {item.note ? <p className="mt-0.5 break-words text-[11px] leading-4 text-gray-400">{item.note}</p> : null}
    </div>
  );
}

function ColorDot({ hex }) {
  if (!hex) return null;
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-black/15"
      style={{ backgroundColor: hex }}
    />
  );
}

function ColorCorrection({ subjectId }) {
  const client = useQueryClient();
  const saving = useRef(false);
  const [open, setOpen] = useState(false);
  const [baseColor, setBaseColor] = useState('');
  const [paintSystem, setPaintSystem] = useState('');
  const [literalColor, setLiteralColor] = useState('');
  const [requestedColor, setRequestedColor] = useState('');
  const [paintCode, setPaintCode] = useState('');
  const reset = () => {
    setBaseColor('');
    setPaintSystem('');
    setLiteralColor('');
    setRequestedColor('');
    setPaintCode('');
  };
  useEffect(() => {
    setOpen(false);
    reset();
  }, [subjectId]);
  const save = useMutation({
    mutationFn: () => {
      const tone = PAINT_BASE_OPTIONS.find((item) => item.id === baseColor);
      return confirmVehicleColor({
        subjectId,
        exteriorColor: literalColor.trim() || tone?.label || '',
        requestedColor: requestedColor.trim(),
        paintCode: paintCode.trim(),
        baseColor,
        paintSystem: paintSystem || null,
      });
    },
    onSuccess: async () => {
      setOpen(false);
      reset();
      await client.invalidateQueries({
        predicate: (query) => Array.isArray(query.queryKey) && query.queryKey.includes('calibration') && query.queryKey.includes('detail'),
      });
    },
  });
  if (!open) {
    return (
      <button
        type="button"
        className="mt-2 text-xs text-gray-500 underline decoration-gray-400 underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
        onClick={() => setOpen(true)}
      >
        Corregir color
      </button>
    );
  }
  return (
    <form
      className="mt-3 flex min-w-0 flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!baseColor || save.isPending || saving.current) return;
        saving.current = true;
        save.mutate(undefined, { onSettled: () => { saving.current = false; } });
      }}
    >
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tono visual">
        {PAINT_BASE_OPTIONS.map((tone) => (
          <button
            key={tone.id}
            type="button"
            aria-pressed={baseColor === tone.id}
            onClick={() => setBaseColor(tone.id)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs ${baseColor === tone.id ? 'border-sky-500 text-gray-900 dark:text-gray-100' : 'border-gray-300 text-gray-600 dark:border-gray-700 dark:text-gray-300'}`}
          >
            <ColorDot hex={tone.hex} />
            {tone.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Sistema de pintura">
        <button
          type="button"
          aria-pressed={paintSystem === ''}
          onClick={() => setPaintSystem('')}
          className={`rounded-full border px-2 py-1 text-xs ${paintSystem === '' ? 'border-sky-500 text-gray-900 dark:text-gray-100' : 'border-gray-300 text-gray-600 dark:border-gray-700 dark:text-gray-300'}`}
        >
          No especificado
        </button>
        {PAINT_SYSTEM_OPTIONS.map((system) => (
          <button
            key={system.id}
            type="button"
            aria-pressed={paintSystem === system.id}
            onClick={() => setPaintSystem(system.id)}
            className={`rounded-full border px-2 py-1 text-xs ${paintSystem === system.id ? 'border-sky-500 text-gray-900 dark:text-gray-100' : 'border-gray-300 text-gray-600 dark:border-gray-700 dark:text-gray-300'}`}
          >
            {system.label}
          </button>
        ))}
      </div>
      <details className="text-xs text-gray-500">
        <summary>Color original, solicitado y código</summary>
        <label className="mt-2 block" htmlFor={`color-literal-${subjectId}`}>
          Nombre literal
          <input id={`color-literal-${subjectId}`} value={literalColor} onChange={(event) => setLiteralColor(event.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-100" />
        </label>
        <label className="mt-2 block" htmlFor={`color-requested-${subjectId}`}>
          Color solicitado
          <input id={`color-requested-${subjectId}`} value={requestedColor} onChange={(event) => setRequestedColor(event.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-100" />
        </label>
        <label className="mt-2 block" htmlFor={`color-code-${subjectId}`}>
          Código OEM
          <input id={`color-code-${subjectId}`} value={paintCode} onChange={(event) => setPaintCode(event.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-100" />
        </label>
      </details>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={save.isPending || !baseColor}
          className="w-fit rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-50 dark:border-gray-700 dark:text-gray-100"
        >
          Corregir color
        </button>
        <button
          type="button"
          onClick={() => { setOpen(false); reset(); }}
          className="w-fit rounded-lg px-3 py-2 text-xs text-gray-500"
        >
          Cancelar
        </button>
      </div>
      {save.isError ? <p className="break-words text-xs text-amber-800 dark:text-amber-200">La corrección de color no se registró.</p> : null}
    </form>
  );
}

function CatalogMark({ record }) {
  if (record?.presentation?.provenance !== 'catalog_inferred') return null;
  return <span className="shrink-0 text-[11px] font-normal text-gray-400">Catálogo</span>;
}
