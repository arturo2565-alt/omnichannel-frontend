import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { citedCorrection, presentV2Ingest } from '../src/calibrationV2Ingest.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('el ingestor sintético no abre el Price Engine ni la escritura humana', () => {
  const form = read('../src/CalibrationV2Ingest.jsx');
  const page = read('../src/CalibrationPage.jsx');
  const stats = page.slice(page.indexOf('function CalibrationStats'), page.indexOf('function Stat('));
  assert.match(form, /\/api\/calibration\/v2\/ingest\/prepare/);
  assert.match(form, /\/api\/calibration\/v2\/ingest\/register/);
  assert.match(form, /\/api\/calibration\/v2\/ingest\/photos/);
  assert.match(form, /La cantidad de archivos no acredita el almacenamiento/);
  assert.doesNotMatch(read('../src/calibrationV2Ingest.js'), /contentBase64/);
  assert.match(read('../src/CalibrationV2Lab.jsx'), /CalibrationV2Ingest/);
  assert.match(read('../src/CalibrationBenchPage.jsx'), /CalibrationV2Lab/);
  assert.doesNotMatch(page, /CalibrationV2Ingest|calibration\/v2/);
  assert.doesNotMatch(form, /price_matrix|Price Engine|human_verified|\/api\/calibration\/intake/);
  assert.doesNotMatch(stats, /CalibrationV2Ingest|calibration\/v2\/ingest/);
});

test('un baño global no presenta el calculado vacío como costo', () => {
  const view = presentV2Ingest({
    registerable: true,
    modelStatus: 'absent',
    modelMs: null,
    preparation: {
      channel: 'cq',
      declaredTotalMxn: 4500,
      calculatedTotalMxn: 0,
      lines: [],
      joints: [],
      gaps: [],
      proposals: [],
      reviewToken: 'abc',
    },
  });
  assert.equal(view.ready, true);
  assert.equal(view.declared, 4500);
  assert.equal(view.calculated, null);
  assert.equal(view.notice, 'Listo para revisión. Todavía no se ha registrado.');
});

test('una corrección solo se prellena si la frase está en el texto', () => {
  assert.equal(citedCorrection('Fiat Uno 2020 rojo', 'Fiat'), 'Fiat');
  assert.equal(citedCorrection('Fiat Uno 2020 rojo', 'Hyundai'), '');
  assert.equal(citedCorrection('Mercedes-Benz ML 350 2010', 'ML 350'), 'ML 350');
});
