import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { calibrationLabVisible, CALIBRATION_LAB_PATH } from '../src/calibrationLabAccess.js';
import { presentV2Lab, presentV2Money } from '../src/calibrationV2Lab.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('el laboratorio no alimenta los contadores humanos', () => {
  const page = read('../src/CalibrationPage.jsx');
  const lab = read('../src/CalibrationV2Lab.jsx');
  const labPage = read('../src/CalibrationBenchPage.jsx');
  const rail = read('../src/OmnichannelLeftRail.jsx');
  const dashboard = read('../src/DashboardView.jsx');
  const routes = read('../src/main.jsx');
  const stats = page.slice(page.indexOf('function CalibrationStats'), page.indexOf('function Stat('));
  assert.doesNotMatch(page, /CalibrationV2Lab|calibration\/v2|Heritage|Sintético|outbox/);
  assert.match(page, /<CalibrationStats data=\{summary\.data\} \/>/);
  assert.match(page, /Nuevo expediente/);
  assert.match(page, /IntakePanel/);
  assert.match(labPage, /allowed \? \(/);
  assert.match(labPage, /<CalibrationV2Lab /);
  assert.match(lab, /Calibration V2 · Laboratorio/);
  assert.match(routes, /path="\/admin\/calibracion\/laboratorio"/);
  assert.equal(CALIBRATION_LAB_PATH, '/admin/calibracion/laboratorio');
  assert.doesNotMatch(rail, /laboratorio/);
  assert.doesNotMatch(dashboard, /laboratorio/);
  assert.doesNotMatch(stats, /syntheticCases|calibration\/v2/);
  assert.doesNotMatch(lab, /Price Engine|price_matrix|method: 'POST'/);
});

test('el laboratorio solo se muestra contra un origen de staging', () => {
  assert.equal(calibrationLabVisible('https://pegazuz-backend-staging-staging.up.railway.app'), true);
  assert.equal(calibrationLabVisible('https://omnichannel-backend-production.up.railway.app'), false);
  assert.equal(calibrationLabVisible('https://caboose.proxy.rlwy.net'), false);
  assert.equal(calibrationLabVisible('http://localhost:3000'), false);
});

test('CQ-800050 conserva el declarado y no presenta el calculado vacío como costo', () => {
  const view = presentV2Lab(
    { available: true, heritage: { documents: 71 }, cases: { synthetic: 1, human: 0 }, duplicateSubjects: 0 },
    {
      available: true,
      subjectId: 'CQ-800050',
      provenance: 'synthetic',
      make: null,
      model: null,
      year: null,
      declaredTotalMxn: 4500,
      calculatedTotalMxn: 0,
      archiveStatus: 'not_required',
      lines: [],
    },
    { photos: [] },
    { status: 'exported' },
  );
  assert.equal(view.file.subjectId, 'CQ-800050');
  assert.equal(view.file.provenance, 'Sintética');
  assert.equal(view.file.identity, 'No proporcionado');
  assert.equal(view.file.declared, presentV2Money(4500));
  assert.equal(view.file.declaredStored, 4500);
  assert.equal(view.file.calculatedStored, 0);
  assert.equal(view.file.breakdown, 'Sin partidas');
  assert.equal(view.file.calculated, null);
  assert.deepEqual(view.file.lines, []);
  assert.equal(view.file.outbox, 'Exportada');
  assert.equal(view.humanCases, 0);
  assert.doesNotMatch(JSON.stringify({
    declared: view.file.declared,
    breakdown: view.file.breakdown,
    calculated: view.file.calculated,
    lines: view.file.lines,
  }), /\$0|Baño de pintura/);
});

test('una partida existente se muestra y el calculado solo entonces', () => {
  const view = presentV2Lab(
    { available: true, heritage: { documents: 71 }, cases: { synthetic: 1, human: 0 }, duplicateSubjects: 0 },
    {
      available: true,
      subjectId: 'CQ-800099',
      provenance: 'synthetic',
      declaredTotalMxn: 1000,
      calculatedTotalMxn: 1000,
      archiveStatus: 'not_required',
      lines: [{ lineId: 'L01', part: 'puerta', priceMxn: 1000, evidence: 'hoja' }],
    },
    { photos: [{ photoId: 'IMG-000001', storageStatus: 'pending' }] },
    { status: 'retrying' },
  );
  assert.equal(view.file.breakdown, 'Con partidas');
  assert.equal(view.file.calculated, presentV2Money(1000));
  assert.equal(view.file.lines[0].part, 'puerta');
  assert.equal(view.file.photos[0].status, 'Pendiente');
  assert.equal(view.file.outbox, 'En reintento');
});

test('sin esquema el centro V1 queda fuera del aviso', () => {
  const view = presentV2Lab({ available: false, reason: 'schema_absent' });
  assert.equal(view.available, false);
  assert.match(view.notice, /Centro V1 sigue igual/);
});
