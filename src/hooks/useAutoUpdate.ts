import { useCallback, useEffect, useRef, useState } from 'react';

const RELOAD_GUARD_KEY = 'axcela_reloaded_build_version';
const CHECK_INTERVAL_MS = 3 * 60 * 1000; // 3 minutes

interface UseAutoUpdateOptions {
  /**
   * When true (e.g. candidate is actively taking a test or reading their just-finished report),
   * never interrupt them with an automatic reload. Instead flag `updateAvailable` so reload
   * happens smoothly once they finish or click reload.
   */
  deferReload: boolean;
}

export function useAutoUpdate({ deferReload }: UseAutoUpdateOptions) {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [remoteVersion, setRemoteVersion] = useState<string | null>(null);
  const deferRef = useRef(deferReload);
  deferRef.current = deferReload;

  const triggerReload = useCallback((version: string | null) => {
    try {
      if (version) {
        sessionStorage.setItem(RELOAD_GUARD_KEY, version);
      }
    } catch {
      // Ignore storage access errors
    }
    window.location.reload();
  }, []);

  const checkForUpdate = useCallback(async () => {
    // Only auto-reload in production builds (skip in Vite dev mode)
    if (import.meta.env.DEV) return;
    const currentVersion =
      typeof __APP_BUILD_VERSION__ === 'string' ? __APP_BUILD_VERSION__ : '';
    if (!currentVersion) return;

    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { version?: string };
      if (!data.version || data.version === currentVersion) return;

      // Guard against reload loop if CDN briefly serves stale HTML
      try {
        if (sessionStorage.getItem(RELOAD_GUARD_KEY) === data.version) {
          return;
        }
      } catch {
        // Ignore
      }

      setRemoteVersion(data.version);
      setUpdateAvailable(true);

      if (!deferRef.current) {
        triggerReload(data.version);
      }
    } catch {
      // Ignore offline/network errors
    }
  }, [triggerReload]);

  // If a newer version arrived while deferred, auto-reload once the user is no longer in an active exam
  useEffect(() => {
    if (updateAvailable && !deferReload) {
      triggerReload(remoteVersion);
    }
  }, [updateAvailable, deferReload, remoteVersion, triggerReload]);

  useEffect(() => {
    if (import.meta.env.DEV) return;

    // Initial check shortly after load
    const initialTimer = window.setTimeout(() => {
      void checkForUpdate();
    }, 5000);

    const intervalId = window.setInterval(() => {
      void checkForUpdate();
    }, CHECK_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate();
      }
    };

    const handleFocus = () => {
      void checkForUpdate();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [checkForUpdate]);

  return {
    updateAvailable,
    reloadNow: () => triggerReload(remoteVersion),
  };
}
