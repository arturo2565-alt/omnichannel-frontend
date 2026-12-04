import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { colorSourceLabel, intakeResultLabel } from '../src/intakeView.js';

const page = readFileSync(new URL('../src/CalibrationPage.jsx', import.meta.url), 'utf8');
const panel = readFileSync(new URL('../src/IntakePanel.jsx', import.meta.url), 'utf8');
const api = readFileSync(new URL('../src/calibrationApi.js', import.meta.url), 'utf8');

test('el ingreso cabe en el centro y no abre otra sección principal', () => {
  assert.match(page, /Nuevo expediente/);
  assert.match(page, /IntakePanel/);
  const tablistStart = page.indexOf('role="tablist"');
  const tablistEnd = page.indexOf('</div>', tablistStart);
  assert.equal(page.slice(tablistStart, tablistEnd).includes('Nuevo expediente'), false);
  assert.match(panel, /htmlFor="intake-text"/);
  assert.match(panel, /htmlFor="intake-photos"/);
  assert.match(panel, /Preparar expediente/);
  assert.match(panel, /Revisar y registrar/);
  assert.match(panel, /aria-live="polite"/);
  assert.match(panel, /Color exterior:/);
  assert.match(panel, /Color solicitado:/);
  assert.match(panel, /sm:grid-cols-/);
  assert.match(api, /\/api\/calibration\/intake\/prepare/);
  assert.match(api, /\/api\/calibration\/intake\/register/);
  assert.match(api, /intakeReviewed: true/);
  assert.match(panel, /corrections: reviewed/);
  assert.equal(intakeResultLabel('registrado'), 'Registrado');
  assert.equal(intakeResultLabel('ya_existe'), 'Ya existe');
  assert.equal(intakeResultLabel('requiere_correccion'), 'Requiere corrección');
  assert.equal(intakeResultLabel('evidencia_pendiente'), 'Evidencia pendiente');
  assert.equal(intakeResultLabel('enriquecimiento_pendiente'), 'Enriquecimiento pendiente');
  assert.equal(intakeResultLabel('error_recuperable'), 'Error recuperable');
  assert.equal(colorSourceLabel('human_declaration'), 'Declarado por AutoFix');
  assert.equal(colorSourceLabel('visual_inference'), 'Propuesta IA');
});
