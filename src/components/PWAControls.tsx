import { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';

export function PWAInstallButton({
  variant = 'compact',
}: {
  variant?: 'compact' | 'card';
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    if (variant === 'card') {
      return (
        <button
          type="button"
          onClick={install}
          className="flex w-full items-center justify-between rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-4 text-left transition-colors hover:bg-emerald-500/18 cursor-pointer"
        >
          <div className="flex items-start gap-3">
            <Smartphone className="mt-0.5 h-5 w-5 text-emerald-400" />
            <div>
              <div className="text-sm font-semibold text-white">
                Installer l’application (Hors ligne)
              </div>
              <div className="mt-0.5 text-xs text-slate-300">
                Ajoutez Forge 2D sur votre appareil pour l’utiliser sans connexion internet.
              </div>
            </div>
          </div>
          <Download className="h-4 w-4 shrink-0 text-emerald-300" />
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={install}
        className="flex w-full items-center justify-center gap-1.5 rounded-md border border-emerald-400/30 bg-emerald-500/12 px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-3.5 w-3.5" />
        <span>Installer (Hors ligne)</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="flex w-full items-center justify-center gap-1.5 rounded-md border border-white/12 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Smartphone className="h-3.5 w-3.5 text-sky-400" />
          <span>Installer sur iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-xl border border-white/12 bg-[#141923] p-5 shadow-2xl">
              <div className="flex items-start justify-between">
                <h3 className="font-display text-base font-bold text-white">
                  Installer sur iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded p-1 text-slate-400 hover:bg-white/8 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                1. Touchez le bouton <strong>Partager</strong> dans la barre de Safari.
                <br />
                2. Faites défiler et touchez <strong>Sur l’écran d’accueil</strong> pour utiliser Forge 2D sans connexion.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-lg bg-sky-500 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 left-72 z-50 flex items-center gap-2 rounded-lg border border-amber-400/30 bg-[#141923] px-3 py-1.5 text-xs font-medium text-amber-300 shadow-lg">
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Mode hors ligne · Cache local actif</span>
    </div>
  );
}
