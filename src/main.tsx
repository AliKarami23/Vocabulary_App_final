import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const RELOAD_GUARD_KEY = 'luminalex_sw_reload_at';
let isReloadingForUpdate = false;

function reloadOnceForUpdate(): void {
  if (isReloadingForUpdate || typeof window === 'undefined') return;
  try {
    const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || '0');
    if (Date.now() - last < 15_000) return;
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
  } catch {
    // ignore storage errors in restricted browsing modes
  }
  isReloadingForUpdate = true;
  window.location.reload();
}

function setupPwaAutoRefresh(): void {
  if (typeof window === 'undefined' || !import.meta.env.PROD) return;

  // Recover if an old cached index.html references a pruned hashed CSS/JS bundle after deploy
  window.addEventListener(
    'error',
    (event) => {
      const target = event.target;
      if (
        target instanceof HTMLLinkElement &&
        target.rel === 'stylesheet' &&
        target.href.includes('/assets/index-')
      ) {
        reloadOnceForUpdate();
      } else if (
        target instanceof HTMLScriptElement &&
        target.src.includes('/assets/index-')
      ) {
        reloadOnceForUpdate();
      }
    },
    true
  );
  window.addEventListener('vite:preloadError', reloadOnceForUpdate);

  if (!('serviceWorker' in navigator)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) {
      reloadOnceForUpdate();
    }
  });

  const checkForUpdate = () => {
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => reg?.update().catch(() => {}))
      .catch(() => {});
  };

  window.addEventListener('online', checkForUpdate);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkForUpdate();
    }
  });
}

setupPwaAutoRefresh();

createRoot(document.getElementById('root')!).render(<App />);
