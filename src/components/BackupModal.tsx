import React, { useRef, useState } from 'react';
import {
  Download,
  Upload,
  Trash2,
  X,
  Cloud,
  LogOut,
  FileSpreadsheet,
  Sun,
  Moon,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { DayEntry, LedgerData, ThemeMode } from '../types/ledger';
import { formatINR, parseBackupJson, parseLedgerCsv } from '../utils/ledger';

interface BackupModalProps {
  data: LedgerData;
  cloudUser: User | null;
  cloudSyncing: boolean;
  cloudError: string | null;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  onClose: () => void;
  onRestore: (nextData: LedgerData, mode?: 'merge' | 'replace') => void;
  onImportCsvEntries: (entries: Record<string, DayEntry>) => void;
  onResetAll: () => void;
  onChangeThreshold: (threshold: 100 | 150) => void;
  onChangeTheme: (theme: ThemeMode) => void;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  data,
  cloudUser,
  cloudSyncing,
  cloudError,
  onSignInGoogle,
  onSignOutGoogle,
  onClose,
  onRestore,
  onImportCsvEntries,
  onResetAll,
  onChangeThreshold,
  onChangeTheme,
}) => {
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [confirmClear, setConfirmClear] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [pendingJson, setPendingJson] = useState<{
    fileName: string;
    parsed: LedgerData;
    dates: string[];
    totalCash: number;
    totalOnline: number;
  } | null>(null);

  const entryCount = Object.keys(data.entries).length;

  const handleGoogleLogin = async () => {
    setAuthBusy(true);
    setStatusMessage(null);
    try {
      await onSignInGoogle();
      setStatusMessage({
        type: 'ok',
        text: 'Google Cloud Backup chalu ho gaya! Ab aapka data delete nahi hoga.',
      });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/unauthorized-domain') {
        setStatusMessage({
          type: 'err',
          text: `Domain "${window.location.hostname}" Firebase Authorized Domains mein add nahi hai. Neeche diye link se add karein ya concise-rhino-bdrm3.web.app par kholein.`,
        });
      } else if (code === 'auth/popup-closed-by-user') {
        setStatusMessage({
          type: 'err',
          text: 'Google login popup band ho gaya. Dobara click karke apna Gmail chunein.',
        });
      } else {
        setStatusMessage({
          type: 'err',
          text: err instanceof Error ? err.message : 'Google Login pura nahi hua. Dobara koshish karein.',
        });
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleLogout = async () => {
    setAuthBusy(true);
    try {
      await onSignOutGoogle();
      setStatusMessage({ type: 'ok', text: 'Cloud account sign out ho gaya.' });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDownloadBackup = () => {
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const today = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mera-hisab-backup-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage({
      type: 'ok',
      text: 'Backup file download ho gayi. Isse phone mein safe rakhein.',
    });
  };

  const handleJsonFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = parseBackupJson(text);
      if (!result.ok) {
        setPendingJson(null);
        setStatusMessage({ type: 'err', text: result.error });
      } else {
        const dates = Object.keys(result.data.entries).sort();
        let totalCash = 0;
        let totalOnline = 0;
        for (const key of dates) {
          totalCash += result.data.entries[key]?.cash ?? 0;
          totalOnline += result.data.entries[key]?.online ?? 0;
        }
        setPendingJson({
          fileName: file.name,
          parsed: { ...result.data, isSampleSeeded: false },
          dates,
          totalCash,
          totalOnline,
        });
        setStatusMessage(null);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const applyPendingJson = (mode: 'merge' | 'replace') => {
    if (!pendingJson) return;
    onRestore(pendingJson.parsed, mode);
    setStatusMessage({
      type: 'ok',
      text: `${pendingJson.dates.length} din ka JSON backup (${mode === 'merge' ? 'Merge' : 'Replace'}) safalta se lag gaya!`,
    });
    setPendingJson(null);
  };

  const handleCsvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = parseLedgerCsv(text);
      if (!result.ok) {
        setStatusMessage({ type: 'err', text: result.error });
      } else {
        onImportCsvEntries(result.entries);
        setStatusMessage({
          type: 'ok',
          text: `CSV se ${result.count} din ka hisab safely import ho gaya!`,
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 dark:bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111214] p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="backup-modal-title" className="text-base font-bold text-slate-900 dark:text-zinc-100">
              Cloud Backup &amp; Settings
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
              Abhi kul {entryCount} din ka hisab saved hai.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Settings band karein"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 dark:text-zinc-500 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-700 dark:hover:text-zinc-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Cloud Auto-Save Section (Google Sign-In) */}
        <div className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/55 dark:bg-teal-950/30 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <p className="text-xs font-bold text-teal-900 dark:text-teal-200">
                Permanent Cloud Backup
              </p>
            </div>
            {cloudUser && (
              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                {cloudSyncing ? 'Syncing...' : 'Auto-Save On'}
              </span>
            )}
          </div>

          {cloudUser ? (
            <div className="space-y-2">
              <p className="text-xs text-slate-700 dark:text-zinc-300 break-all">
                Account: <strong>{cloudUser.email}</strong>
              </p>
              <p className="text-[11px] text-teal-800 dark:text-teal-300/90">
                Aapka har din ka hisab automatically cloud mein save ho raha hai. Phone badalne par bhi login karte hi data wapas mil jayega.
              </p>
              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogleLogout}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-60"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-700 dark:text-zinc-300">
                Google se login karein taaki aapka pura hisab permanent cloud mein save rahe aur kabhi delete na ho.
              </p>
              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogleLogin}
                data-testid="google-signin-btn"
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 dark:bg-teal-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 dark:hover:bg-teal-500 transition-colors disabled:opacity-60"
              >
                <Cloud className="h-4 w-4" />
                {authBusy ? 'Login ho raha hai...' : 'Google se Login Karein (Auto Cloud Save)'}
              </button>
            </div>
          )}

          {cloudError && (
            <div className="space-y-1 text-xs font-medium text-rose-700 dark:text-rose-400">
              <p>{cloudError}</p>
              {cloudError.includes('Authorized Domains') && (
                <a
                  href="https://console.firebase.google.com/project/concise-rhino-bdrm3/authentication/settings"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block underline text-teal-700 dark:text-teal-300"
                >
                  Firebase Authorized Domains kholein →
                </a>
              )}
            </div>
          )}
        </div>

        {/* Theme & Big Expense Limit */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">App Theme</p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onChangeTheme('light')}
                className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  data.settings.theme === 'light'
                    ? 'border-teal-700 bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                    : 'border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                Light
              </button>
              <button
                type="button"
                onClick={() => onChangeTheme('dark')}
                className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  data.settings.theme === 'dark'
                    ? 'border-teal-500 bg-teal-950/60 text-teal-300'
                    : 'border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                Black
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">Bada Kharch Limit</p>
            <div className="grid grid-cols-2 gap-1.5">
              {([100, 150] as const).map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onChangeThreshold(val)}
                  className={`min-h-[40px] rounded-xl border px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors ${
                    data.settings.bigExpenseThreshold === val
                      ? 'border-teal-700 dark:border-teal-500 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                      : 'border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300'
                  }`}
                >
                  ₹{val}+
                </button>
              ))}
            </div>
          </div>
        </div>

        <hr className="border-slate-100 dark:border-zinc-800" />

        {/* File Import & Export (CSV + JSON) */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
            CSV Import &amp; File Backup
          </p>

          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            data-testid="csv-import-btn"
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/35 px-3 py-2.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/60 transition-colors"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Purani CSV File Import Karein (e.g. Nov Sheet)
          </button>
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleCsvFileChange}
            className="hidden"
            aria-label="CSV file import karein"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-zinc-100 px-3 py-2 text-xs font-semibold text-white dark:text-zinc-950 hover:bg-slate-800 dark:hover:bg-zinc-200 transition-colors"
            >
              <Download className="h-4 w-4" />
              JSON Save
            </button>

            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
            >
              <Upload className="h-4 w-4" />
              JSON Restore
            </button>
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleJsonFileChange}
              className="hidden"
              aria-label="Backup JSON file chunein"
            />
          </div>

          {pendingJson && (
            <div className="rounded-xl border border-teal-300 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 p-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-teal-950 dark:text-teal-200 truncate">
                  JSON Preview: {pendingJson.fileName}
                </p>
                <button
                  type="button"
                  onClick={() => setPendingJson(null)}
                  className="text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-700 dark:text-zinc-300">
                <span>Din: <strong>{pendingJson.dates.length}</strong></span>
                <span>
                  Dates:{' '}
                  <strong>
                    {pendingJson.dates[0] ?? '—'} → {pendingJson.dates[pendingJson.dates.length - 1] ?? '—'}
                  </strong>
                </span>
                <span>Cash: <strong className="font-mono">{formatINR(pendingJson.totalCash)}</strong></span>
                <span>Online: <strong className="font-mono">{formatINR(pendingJson.totalOnline)}</strong></span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => applyPendingJson('merge')}
                  className="min-h-[38px] rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold px-2.5 py-1.5"
                >
                  Merge (Purana + Naya)
                </button>
                <button
                  type="button"
                  onClick={() => applyPendingJson('replace')}
                  className="min-h-[38px] rounded-lg border border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300 font-semibold px-2.5 py-1.5"
                >
                  Replace (Sirf JSON)
                </button>
              </div>
            </div>
          )}
        </div>

        {statusMessage && (
          <p
            className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
              statusMessage.type === 'ok'
                ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200'
                : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
            }`}
          >
            {statusMessage.text}
          </p>
        )}

        <hr className="border-slate-100 dark:border-zinc-800" />

        {/* Clear All Data with safe 2-step confirmation */}
        <div className="space-y-2">
          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/50 dark:bg-rose-950/25 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
            >
              <Trash2 className="h-4 w-4" />
              Sara Data Saaf Karein (Khali Khata)
            </button>
          ) : (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-3.5 space-y-2.5">
              <p className="text-xs font-semibold text-rose-900 dark:text-rose-200">
                Pakka? Isse abhi tak likha sara hisab hat jayega. Pehle JSON Save kar sakte hain.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetAll();
                    setConfirmClear(false);
                    setStatusMessage({
                      type: 'ok',
                      text: 'Khata bilkul khali ho gaya. Ab apna hisab shuru karein.',
                    });
                  }}
                  className="flex-1 min-h-[40px] rounded-lg bg-rose-700 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-800"
                >
                  Haan, Saaf Karein
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="flex-1 min-h-[40px] rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800"
                >
                  Nahi
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
