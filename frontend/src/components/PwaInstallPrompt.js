'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';

const DISMISS_KEY = 'ai-smart-farming-install-dismissed';

export default function PwaInstallPrompt() {
  const [isStandalone, setIsStandalone] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalling, setIsInstalling] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    setIsStandalone(Boolean(standalone));
    setIsOffline(!window.navigator.onLine);
    setDismissed(window.localStorage.getItem(DISMISS_KEY) === '1');

    if ('serviceWorker' in window.navigator) {
      window.navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .catch((error) => {
          console.error('Service worker registration failed', error);
        });
    }

    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setDeferredPrompt(event);
    };

    const handleAppInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
      setDismissed(false);
      window.localStorage.removeItem(DISMISS_KEY);
    };

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const canShowInstall = useMemo(() => {
    return !isStandalone && Boolean(deferredPrompt) && !dismissed;
  }, [deferredPrompt, dismissed, isStandalone]);

  const hideBanner = () => {
    setDismissed(true);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DISMISS_KEY, '1');
    }
  };

  const installApp = async () => {
    if (!deferredPrompt || isInstalling) {
      return;
    }

    setIsInstalling(true);
    try {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
    } finally {
      setDeferredPrompt(null);
      setIsInstalling(false);
    }
  };

  if (!isOffline && !canShowInstall) {
    return null;
  }

  return (
    <div className="fixed inset-x-0 top-3 z-50 px-3 sm:px-4">
      <div className="mx-auto flex max-w-xl items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 rounded-lg bg-emerald-100 p-2 text-emerald-800">
            {isOffline ? <WifiOff size={16} /> : <Download size={16} />}
          </span>
          <div>
            <p className="text-sm font-semibold text-emerald-950">
              {isOffline ? 'You are offline' : 'Install AI Smart Farming App'}
            </p>
            <p className="text-xs text-emerald-700">
              {isOffline
                ? 'Previously visited pages still work with offline support.'
                : 'Add to home screen for full-screen app experience and quick access.'}
            </p>
            {!isOffline ? (
              <button
                type="button"
                onClick={installApp}
                disabled={isInstalling}
                className="mt-2 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isInstalling ? 'Preparing...' : 'Install App'}
              </button>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          onClick={hideBanner}
          className="rounded-full border border-emerald-200 p-1.5 text-emerald-700 transition hover:bg-emerald-50"
          aria-label="Dismiss prompt"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
