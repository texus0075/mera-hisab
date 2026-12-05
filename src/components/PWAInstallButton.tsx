import React, { useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Mobile par app install karein"
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'h-10 px-2.5 text-xs font-semibold' : 'min-h-[40px] px-3.5 py-2 text-xs font-semibold'
        }`}
      >
        <Smartphone className="h-4 w-4 text-teal-700 dark:text-teal-400" />
        <span>{compact ? 'Install' : 'Phone App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 dark:bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111214] p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="install-guide-title" className="text-base font-bold text-slate-900 dark:text-zinc-100">
                  Apne Mobile Par Install Karein
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                  Yeh app bina internet ke bhi aapke phone mein chalega aur Google Login se cloud mein bhi safe rahega.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Guide band karein"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 dark:text-zinc-500 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-700 dark:hover:text-zinc-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2 text-sm text-slate-700 dark:text-zinc-300 list-decimal list-inside">
                <li>Safari mein neeche <strong>Share</strong> button par tap karein.</li>
                <li>Neeche scroll karke <strong>Add to Home Screen</strong> chunein.</li>
                <li><strong>Add</strong> dabayein — Mera Hisab icon home screen par aa jayega.</li>
              </ol>
            ) : (
              <ol className="space-y-2 text-sm text-slate-700 dark:text-zinc-300 list-decimal list-inside">
                <li>Apne Android phone ke <strong>Chrome</strong> browser mein yeh link kholein.</li>
                <li>Upar right side mein <strong>3 dots (⋮)</strong> menu par tap karein.</li>
                <li><strong>Add to Home screen</strong> ya <strong>Install app</strong> par tap karein.</li>
                <li>Confirm karein — app seedha aapke mobile mein app icon ki tarah install ho jayega aur offline chalega.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-teal-700 dark:bg-teal-600 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 dark:hover:bg-teal-500 transition-colors"
            >
              Samajh Gaya
            </button>
          </div>
        </div>
      )}
    </>
  );
};
