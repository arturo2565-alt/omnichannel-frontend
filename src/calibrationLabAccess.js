import { isStagingApiOrigin } from './labInbox.js';

/** Ruta privada. No entra en el riel ni en el tablero. */
export const CALIBRATION_LAB_PATH = '/admin/calibracion/laboratorio';

export function calibrationLabVisible(apiOrigin) {
  return isStagingApiOrigin(apiOrigin);
}
