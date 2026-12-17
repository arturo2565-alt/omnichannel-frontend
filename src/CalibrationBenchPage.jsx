import { Library } from 'lucide-react';
import { API_ORIGIN_URL } from './apiConfig.js';
import { CalibrationV2Lab } from './CalibrationV2Lab.jsx';
import { calibrationLabVisible } from './calibrationLabAccess.js';
import { OmnichannelLeftRail } from './OmnichannelLeftRail.jsx';
import { ThemeToggle } from './ThemeToggle.jsx';
import { useAuth } from './AuthContext.jsx';
import { useSessionCacheStatus } from './sessionCacheStatus.js';
import { hasSessionScope, sessionScope } from './sessionQuery.js';

export default function CalibrationBenchPage() {
  const { user, taller } = useAuth();
  const { rejected } = useSessionCacheStatus();
  const scope = sessionScope(user, taller);
  const allowed = calibrationLabVisible(API_ORIGIN_URL);
  const enabled = allowed && hasSessionScope(scope) && !rejected;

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
              <div className="min-w-0">
                <h1 className="text-xl font-bold">Laboratorio de calibración</h1>
                <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
                  Herramienta privada de desarrollo. No forma parte del Centro habitual.
                </p>
              </div>
            </div>
            <div className="lg:hidden">
              <ThemeToggle placement="header" />
            </div>
          </div>
        </header>
        <main className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-5 sm:px-6">
          {allowed ? (
            <CalibrationV2Lab enabled={enabled} scopeKey={scope} />
          ) : (
            <p className="text-sm text-gray-600 dark:text-gray-300">Esta página no está disponible.</p>
          )}
        </main>
      </div>
    </div>
  );
}
