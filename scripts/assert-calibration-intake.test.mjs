import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { colorSourceLabel, intakeClearsForm, intakeKeepsDraft, intakePhotoUrls, intakeResultLabel, intakeShowsPriorReceipt, intakeStatusLines, selectedDetailTab, sendIntakePhotos, shouldResendIntakePhotos } from '../src/intakeView.js';

const page = readFileSync(new URL('../src/CalibrationPage.jsx', import.meta.url), 'utf8');
const view = readFileSync(new URL('../src/calibrationView.js', import.meta.url), 'utf8');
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
  assert.match(panel, /onPaste=\{onPaste\}/);
  assert.doesNotMatch(panel, /document\.addEventListener\(['"]paste['"]/);
  assert.match(panel, /Pega imágenes con ⌘ \+ V, arrástralas aquí o selecciona archivos/);
  assert.match(panel, /Portapapeles/);
  assert.match(panel, /grid-cols-3/);
  assert.match(panel, /sm:grid-cols-6/);
  assert.match(panel, /revokeObjectURL/);
  assert.match(page, /intakeOpen \? <IntakePanel/);
  assert.match(panel, /Preparar expediente/);
  assert.match(panel, /Revisar y registrar/);
  assert.match(panel, /aria-live="polite"/);
  assert.match(panel, /aria-busy=\{busy\}/);
  assert.match(panel, /Vista previa de fotografías/);
  assert.match(panel, /Resumen financiero/);
  assert.match(panel, /htmlFor="internal-damage"/);
  assert.match(panel, /Posibles daños internos/);
  assert.match(panel, /Advertencia\. No es un daño confirmado\./);
  assert.match(panel, /No especificado/);
  assert.equal(panel.includes('Sin daños internos'), false);
  assert.match(panel, /internalDamage: \{ reviewed: true, registered: internalRegistered \}/);
  assert.match(api, /\/api\/calibration\/internal-damage/);
  assert.match(page, /function InternalDamageReview/);
  assert.match(page, /confirmInternalDamage/);
  assert.match(panel, /line\.scope/);
  assert.match(panel, /Desconocido/);
  assert.match(panel, /Normalización pendiente/);
  assert.match(panel, /paintScopeLabel\(preview\.paintScope\)/);
  assert.match(page, /Repintado exterior/);
  assert.match(page, /Repintado exterior con interiores/);
  assert.match(page, /Cambio de color — exterior e interiores/);
  assert.match(page, /Alcance por determinar/);
  assert.match(page, /Corregir alcance/);
  assert.match(page, /Definir alcance/);
  assert.match(page, /Cancelar/);
  assert.match(page, /Cobertura:/);
  assert.match(page, /Hojalatería:/);
  assert.match(page, /Contrato:/);
  assert.match(page, /label="Alcance"/);
  assert.equal(page.includes('<h3 className="text-sm font-semibold">Alcance</h3>'), false);
  assert.match(panel, /preview\.notes/);
  assert.match(panel, /preview\.conditions/);
  assert.match(panel, /Preparando expediente…/);
  assert.match(panel, /Registrando expediente…/);
  assert.match(panel, /No se pudo completar/);
  assert.equal(selectedDetailTab('AF-000010', 'repairs'), 'visual');
  assert.equal(selectedDetailTab('RQ-000010', 'paint'), 'repair');
  assert.equal(selectedDetailTab('CQ-000010', 'repairs'), 'commercial');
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
  assert.match(panel, /intakeClearsForm/);
  assert.match(panel, /intakePhotoUrls/);
  assert.match(panel, /registerLock/);
  assert.match(panel, /void client\.invalidateQueries/);
  assert.equal(panel.includes('await client.invalidateQueries'), false);
  assert.match(panel, /intakeShowsPriorReceipt\(preview\)/);
  assert.match(panel, /setReceipt\(null\)/);
  assert.match(panel, /Inferencia no confirmada/);
  assert.match(panel, /Datos pendientes de revisión/);
  assert.match(panel, /Interpretación asistida por IA/);
  assert.match(panel, /Vehículo asistido/);
  assert.match(panel, /Vehículo sugerido/);
  assert.match(panel, /Aplicar vehículo sugerido/);
  assert.match(panel, /applySuggestedVehicle: true/);
  assert.match(panel, /vehicleSuggestionProof: proof/);
  assert.match(panel, /reviewToken,/);
  assert.match(panel, /No se reemplazó/);
  assert.match(panel, /La interpretación no reemplazó la extracción/);
  assert.match(panel, /Interpretación tradicional de respaldo/);
  assert.match(panel, /La marca inferida no se presenta como declaración humana/);
  assert.match(panel, /No entra al expediente/);
  assert.match(panel, /sendIntakePhotos/);
  assert.equal(panel.includes('status !== 400'), false);
  const registerStart = api.indexOf('export async function registerCalibrationIntake');
  assert.match(api.slice(registerStart), /await rejectPreview\(res\)/);
  assert.equal(panel.includes('JSON.stringify(preview.semantic)'), false);
  assert.equal(intakeShowsPriorReceipt(null), true);
  assert.equal(intakeShowsPriorReceipt({ disposition: 'requiere_correccion' }), false);
  assert.match(panel, /ref=\{quoteRef\}/);
  assert.match(panel, /break-words/);
  assert.match(panel, /flex-wrap/);
  const unknownColor = page.slice(page.indexOf('function ColorBadge'), page.indexOf('function ColorTag'));
  assert.match(view, /Color no determinado/);
  assert.match(view, /Acabado no especificado/);
  assert.match(page, /function PaintClassPills/);
  assert.match(page, /setOpen\(false\)/);
  assert.match(page, /Cancelar/);
  assert.match(page, /No especificado/);
  assert.doesNotMatch(unknownColor, /color\.provenance/);
  assert.doesNotMatch(unknownColor, /human_declaration/);
  assert.doesNotMatch(unknownColor, /visual_inference/);
  const saved = { disposition: 'registrado', recordId: 'AF-000099', photoArchive: 'archivado', severityApproval: 'validado', colorRecord: 'no_aplica' };
  assert.equal(intakeClearsForm(saved), true);
  assert.equal(intakeKeepsDraft(saved), false);
  assert.deepEqual(intakeStatusLines(saved), ['Registrado', 'Fotografías archivadas', 'Severidad humana verificada']);
  assert.equal(intakeClearsForm({ disposition: 'ya_existe', recordId: 'AF-000099' }), true);
  assert.equal(intakeKeepsDraft({ disposition: 'error_recuperable', recordId: 'AF-000099', photoArchive: 'pendiente' }), true);
  assert.equal(intakeClearsForm({ disposition: 'error_recuperable', recordId: 'AF-000099' }), false);
  assert.equal(intakeKeepsDraft({ disposition: 'evidencia_pendiente', recordId: 'AF-000099' }), true);
  assert.equal(intakeClearsForm({ disposition: 'enriquecimiento_pendiente', recordId: 'AF-000099', pendingNote: 'No hay permiso para confirmar la severidad.', severityApproval: 'propuesto', photoArchive: 'archivado', colorRecord: 'no_aplica' }), true);
  assert.equal(intakeStatusLines({ disposition: 'enriquecimiento_pendiente', recordId: 'AF-000099', pendingNote: 'No hay permiso para confirmar la severidad.', severityApproval: 'propuesto', photoArchive: 'archivado', colorRecord: 'no_aplica' }).at(-1), 'No hay permiso para confirmar la severidad.');
  assert.deepEqual(intakePhotoUrls([{ url: 'blob:uno' }, { url: 'blob:dos' }]), ['blob:uno', 'blob:dos']);
  assert.equal(intakeClearsForm({ disposition: 'registrado' }), false);
});

test('reenvía los bytes una sola vez y solo si la foto no está en el resguardo', async () => {
  const digest = 'a'.repeat(64);
  const items = [{ digest }];
  const encoded = new Map([[digest, 'QUJD']]);
  const miss = { status: 400, code: 'INTAKE_PHOTO_CACHE_MISS' };
  assert.equal(shouldResendIntakePhotos(miss), true);
  assert.equal(shouldResendIntakePhotos({ status: 400, code: 'invalid' }), false);
  assert.equal(shouldResendIntakePhotos({ status: 400, code: 'rejected' }), false);
  assert.equal(shouldResendIntakePhotos({ status: 400 }), false);
  assert.equal(shouldResendIntakePhotos({ status: 400, code: 'Bad Request' }), false);
  assert.equal(shouldResendIntakePhotos({ status: 401, code: 'INTAKE_PHOTO_CACHE_MISS' }), false);
  assert.equal(shouldResendIntakePhotos({ status: 403, code: 'INTAKE_PHOTO_CACHE_MISS' }), false);
  let calls = 0;
  const recovered = await sendIntakePhotos({
    items,
    encoded,
    readFiles: async () => [{ dataBase64: 'desde-archivo' }],
    send: async (photos) => {
      calls += 1;
      if (calls === 1) throw miss;
      return photos;
    },
  });
  assert.equal(calls, 2);
  assert.deepEqual(recovered, [{ dataBase64: 'QUJD' }]);
  for (const error of [
    { status: 400, code: 'invalid' },
    { status: 400, code: 'rejected' },
    { status: 400 },
    { status: 400, code: 'Bad Request' },
    { status: 500, code: 'INTAKE_PHOTO_CACHE_MISS' },
  ]) {
    let seen = 0;
    await assert.rejects(sendIntakePhotos({
      items,
      encoded,
      readFiles: async () => [],
      send: async () => {
        seen += 1;
        throw error;
      },
    }));
    assert.equal(seen, 1);
  }
  let repeated = 0;
  await assert.rejects(sendIntakePhotos({
    items,
    encoded,
    readFiles: async () => [{ dataBase64: 'desde-archivo' }],
    send: async () => {
      repeated += 1;
      throw miss;
    },
  }));
  assert.equal(repeated, 2);
});
