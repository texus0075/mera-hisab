import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Table2,
  ReceiptIndianRupee,
  BarChart3,
  Settings,
  Plus,
  Sun,
  Moon,
  Cloud,
} from 'lucide-react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import {
  deleteAllUserEntriesCloud,
  deleteDayEntryCloud,
  ensureUserProfile,
  saveDayEntryCloud,
  saveUserSettingsCloud,
  subscribeUserLedger,
  uploadEntriesBatchToCloud,
} from './services/cloudSync';
import type { ActiveTab, BigExpenseSource, DayEntry, LedgerData, ThemeMode } from './types/ledger';
import {
  calculateMonthSummary,
  calculateYearSummary,
  createEmptyEntry,
  createEmptyLedgerData,
  getTodayDateKey,
  hasEntryValues,
  loadLedgerData,
  parseDateKey,
  saveLedgerData,
} from './utils/ledger';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { CalendarView } from './components/CalendarView';
import { DayEditor } from './components/DayEditor';
import { MonthSheetView } from './components/MonthSheetView';
import { BigExpenseView } from './components/BigExpenseView';
import { YearlyView } from './components/YearlyView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { BackupModal } from './components/BackupModal';

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; shortLabel: string; icon: typeof CalendarDays }> = [
  { id: 'calendar', label: 'Calendar', shortLabel: 'Calendar', icon: CalendarDays },
  { id: 'sheet', label: 'Mahina Sheet', shortLabel: 'Sheet', icon: Table2 },
  { id: 'big-expenses', label: 'Bada Kharch', shortLabel: 'Bada Kharch', icon: ReceiptIndianRupee },
  { id: 'yearly', label: 'Saal Ka Hisab', shortLabel: 'Saal', icon: BarChart3 },
];

export default function App() {
  const todayKey = useMemo(() => getTodayDateKey(), []);
  const initialDate = useMemo(() => parseDateKey(todayKey), [todayKey]);

  const [ledger, setLedger] = useState<LedgerData>(() => loadLedgerData());
  const [activeTab, setActiveTab] = useState<ActiveTab>('calendar');
  const [viewYear, setViewYear] = useState<number>(initialDate.year);
  const [viewMonth, setViewMonth] = useState<number>(initialDate.month);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [mobileSheetOpen, setMobileSheetOpen] = useState<boolean>(false);
  const [backupOpen, setBackupOpen] = useState<boolean>(false);

  // Firebase Cloud Auth & Sync State
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudReady, setCloudReady] = useState<boolean>(false);
  const [cloudSyncing, setCloudSyncing] = useState<boolean>(false);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const ledgerRef = useRef<LedgerData>(ledger);
  ledgerRef.current = ledger;
  const knownCloudDatesRef = useRef<Set<string>>(new Set());

  const isOnline = useOnlineStatus();

  // Persist to localStorage on every ledger update
  useEffect(() => {
    saveLedgerData(ledger);
  }, [ledger]);

  // Sync HTML .dark class and mobile theme-color meta tag
  useEffect(() => {
    const isDark = ledger.settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#050507' : '#0F766E');
    }
  }, [ledger.settings.theme]);

  // Handle redirect-based Google Sign-In result on mobile/popup-blocked browsers
  useEffect(() => {
    void getRedirectResult(auth).catch((err: unknown) => {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/unauthorized-domain') {
        setCloudError(
          `Domain "${window.location.hostname}" Firebase Authorized Domains mein add nahi hai.`
        );
      }
    });
  }, []);

  // Firebase Auth listener + real-time Cloud Firestore subscription
  useEffect(() => {
    let unsubCloud: (() => void) | null = null;
    let cancelled = false;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubCloud) {
        unsubCloud();
        unsubCloud = null;
      }

      if (!user) {
        setCloudUser(null);
        setCloudReady(false);
        setCloudSyncing(false);
        setCloudError(null);
        knownCloudDatesRef.current = new Set();
        return;
      }

      setCloudUser(user);
      setCloudSyncing(true);
      setCloudError(null);

      try {
        const cloudSettings = await ensureUserProfile(user, ledgerRef.current.settings);
        if (cancelled) return;

        setLedger((prev) => ({
          ...prev,
          settings: cloudSettings,
        }));
        setCloudReady(true);

        let initialMergeDone = false;

        unsubCloud = subscribeUserLedger(user.uid, {
          onSettings: (settings) => {
            setLedger((prev) => {
              if (
                prev.settings.bigExpenseThreshold === settings.bigExpenseThreshold &&
                prev.settings.theme === settings.theme
              ) {
                return prev;
              }
              return { ...prev, settings };
            });
          },
          onEntries: async ({ entries: cloudEntries, cloudDateKeys }) => {
            knownCloudDatesRef.current = new Set(cloudDateKeys);

            if (!initialMergeDone) {
              initialMergeDone = true;
              const currentLocal = ledgerRef.current;

              // Find local non-sample entries that do not yet exist in cloud
              const localToUpload: Record<string, DayEntry> = {};
              if (!currentLocal.isSampleSeeded) {
                for (const [dateKey, localEntry] of Object.entries(currentLocal.entries)) {
                  if (!cloudDateKeys.has(dateKey)) {
                    localToUpload[dateKey] = localEntry;
                  }
                }
              }

              if (Object.keys(localToUpload).length > 0) {
                try {
                  await uploadEntriesBatchToCloud(user.uid, localToUpload, knownCloudDatesRef.current);
                } catch {
                  setCloudError('Kuch purani local entries cloud par upload nahi ho sakin.');
                }
              }

              const mergedEntries = { ...localToUpload, ...cloudEntries };
              const hasAnyCloudOrLocal = Object.keys(mergedEntries).length > 0;

              setLedger((prev) => ({
                ...prev,
                entries: hasAnyCloudOrLocal ? mergedEntries : prev.isSampleSeeded ? prev.entries : {},
                isSampleSeeded: hasAnyCloudOrLocal ? false : prev.isSampleSeeded,
              }));
              setCloudSyncing(false);
              return;
            }

            setLedger((prev) => ({
              ...prev,
              entries: cloudEntries,
              isSampleSeeded: Object.keys(cloudEntries).length > 0 ? false : prev.isSampleSeeded,
            }));
            setCloudSyncing(false);
          },
          onError: () => {
            setCloudSyncing(false);
            setCloudError('Cloud sync mein temporary dikkat aayi. Local save chalu hai.');
          },
        });
      } catch {
        if (!cancelled) {
          setCloudSyncing(false);
          setCloudError('Cloud profile connect nahi ho paya. Local save chalu hai.');
        }
      }
    });

    return () => {
      cancelled = true;
      if (unsubCloud) unsubCloud();
      unsubAuth();
    };
  }, []);

  const monthSummary = useMemo(
    () => calculateMonthSummary(viewYear, viewMonth, ledger.entries),
    [viewYear, viewMonth, ledger.entries]
  );

  const yearSummary = useMemo(
    () => calculateYearSummary(viewYear, ledger.entries),
    [viewYear, ledger.entries]
  );

  const handleSignInGoogle = async () => {
    setCloudError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        const msg = `Domain "${window.location.hostname}" Firebase Authorized Domains mein add nahi hai.`;
        setCloudError(msg);
      }
      throw err;
    }
  };

  const handleSignOutGoogle = async () => {
    await signOut(auth);
  };

  const handleSaveEntry = (nextEntry: DayEntry) => {
    setLedger((prev) => {
      const nextEntries = { ...prev.entries };
      if (!hasEntryValues(nextEntry) && typeof nextEntry.isHolidayOverride !== 'boolean') {
        delete nextEntries[nextEntry.date];
      } else {
        nextEntries[nextEntry.date] = nextEntry;
      }
      return {
        ...prev,
        entries: nextEntries,
        isSampleSeeded: false,
      };
    });

    if (cloudUser && cloudReady) {
      void saveDayEntryCloud(cloudUser.uid, nextEntry, knownCloudDatesRef.current).catch(() => {
        setCloudError('Entry phone mein save ho gayi, par cloud sync pending hai.');
      });
    }
  };

  const handleClearEntry = (dateKey: string) => {
    setLedger((prev) => {
      const nextEntries = { ...prev.entries };
      delete nextEntries[dateKey];
      return {
        ...prev,
        entries: nextEntries,
      };
    });

    if (cloudUser && cloudReady && knownCloudDatesRef.current.has(dateKey)) {
      knownCloudDatesRef.current.delete(dateKey);
      void deleteDayEntryCloud(cloudUser.uid, dateKey).catch(() => {
        setCloudError('Cloud se entry delete karne mein dikkat aayi.');
      });
    }
  };

  const handleAddBigExpense = (
    dateKey: string,
    amount: number,
    note: string,
    source: BigExpenseSource
  ) => {
    let updatedEntry: DayEntry | null = null;
    setLedger((prev) => {
      const existing = prev.entries[dateKey] ?? createEmptyEntry(dateKey);
      const nextEntry: DayEntry = {
        ...existing,
        bigExpenses: [
          ...existing.bigExpenses,
          {
            id: `bk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            amount,
            note,
            source,
          },
        ],
      };
      updatedEntry = nextEntry;
      return {
        ...prev,
        entries: {
          ...prev.entries,
          [dateKey]: nextEntry,
        },
        isSampleSeeded: false,
      };
    });

    if (cloudUser && cloudReady && updatedEntry) {
      void saveDayEntryCloud(cloudUser.uid, updatedEntry, knownCloudDatesRef.current).catch(() => {
        setCloudError('Bada Kharch cloud par sync nahi ho paya.');
      });
    }
  };

  const handleDeleteBigExpense = (dateKey: string, itemId: string) => {
    let updatedEntry: DayEntry | null = null;
    let shouldDeleteDoc = false;

    setLedger((prev) => {
      const existing = prev.entries[dateKey];
      if (!existing) return prev;
      const updated: DayEntry = {
        ...existing,
        bigExpenses: existing.bigExpenses.filter((b) => b.id !== itemId),
      };
      const nextEntries = { ...prev.entries };
      if (!hasEntryValues(updated) && typeof updated.isHolidayOverride !== 'boolean') {
        delete nextEntries[dateKey];
        shouldDeleteDoc = true;
      } else {
        nextEntries[dateKey] = updated;
        updatedEntry = updated;
      }
      return {
        ...prev,
        entries: nextEntries,
      };
    });

    if (cloudUser && cloudReady) {
      if (shouldDeleteDoc && knownCloudDatesRef.current.has(dateKey)) {
        knownCloudDatesRef.current.delete(dateKey);
        void deleteDayEntryCloud(cloudUser.uid, dateKey).catch(() => {});
      } else if (updatedEntry) {
        void saveDayEntryCloud(cloudUser.uid, updatedEntry, knownCloudDatesRef.current).catch(() => {});
      }
    }
  };

  const handleChangeThreshold = (threshold: 100 | 150) => {
    const nextSettings = {
      ...ledger.settings,
      bigExpenseThreshold: threshold,
    };
    setLedger((prev) => ({
      ...prev,
      settings: nextSettings,
    }));

    if (cloudUser && cloudReady) {
      void saveUserSettingsCloud(cloudUser.uid, nextSettings).catch(() => {});
    }
  };

  const handleChangeTheme = (theme: ThemeMode) => {
    const nextSettings = {
      ...ledger.settings,
      theme,
    };
    setLedger((prev) => ({
      ...prev,
      settings: nextSettings,
    }));

    if (cloudUser && cloudReady) {
      void saveUserSettingsCloud(cloudUser.uid, nextSettings).catch(() => {});
    }
  };

  const handleToggleTheme = () => {
    handleChangeTheme(ledger.settings.theme === 'dark' ? 'light' : 'dark');
  };

  const handleImportCsvEntries = (importedEntries: Record<string, DayEntry>) => {
    setLedger((prev) => ({
      ...prev,
      entries: {
        ...(prev.isSampleSeeded ? {} : prev.entries),
        ...importedEntries,
      },
      isSampleSeeded: false,
    }));

    // Jump calendar view to the month of the latest imported date
    const sortedDates = Object.keys(importedEntries).sort();
    if (sortedDates.length > 0) {
      const latest = parseDateKey(sortedDates[sortedDates.length - 1]);
      setViewYear(latest.year);
      setViewMonth(latest.month);
      setSelectedDate(sortedDates[sortedDates.length - 1]);
    }

    if (cloudUser && cloudReady) {
      void uploadEntriesBatchToCloud(cloudUser.uid, importedEntries, knownCloudDatesRef.current).catch(
        () => {
          setCloudError('CSV phone mein import ho gaya, par cloud upload mein dikkat aayi.');
        }
      );
    }
  };

  const handleRestoreJson = (restored: LedgerData, mode: 'merge' | 'replace' = 'merge') => {
    let finalEntries: Record<string, DayEntry> = restored.entries;
    setLedger((prev) => {
      const baseEntries = prev.isSampleSeeded || mode === 'replace' ? {} : prev.entries;
      finalEntries = { ...baseEntries, ...restored.entries };
      return {
        ...restored,
        entries: finalEntries,
        isSampleSeeded: false,
      };
    });

    const sortedDates = Object.keys(restored.entries).sort();
    if (sortedDates.length > 0) {
      const latest = parseDateKey(sortedDates[sortedDates.length - 1]);
      setViewYear(latest.year);
      setViewMonth(latest.month);
      setSelectedDate(sortedDates[sortedDates.length - 1]);
    }

    if (cloudUser && cloudReady) {
      void saveUserSettingsCloud(cloudUser.uid, restored.settings).catch(() => {});
      void uploadEntriesBatchToCloud(cloudUser.uid, finalEntries, knownCloudDatesRef.current).catch(
        () => {
          setCloudError('JSON restore ho gaya, par cloud sync mein dikkat aayi.');
        }
      );
    }
  };

  const handleSelectDate = (dateKey: string, openMobile = true) => {
    const parsed = parseDateKey(dateKey);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
    setSelectedDate(dateKey);
    if (openMobile && window.innerWidth < 1024) {
      setMobileSheetOpen(true);
    }
  };

  const handleNavigateDate = (nextDateKey: string) => {
    const parsed = parseDateKey(nextDateKey);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
    setSelectedDate(nextDateKey);
  };

  const handleSelectDateFromOtherTab = (dateKey: string) => {
    const parsed = parseDateKey(dateKey);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
    setSelectedDate(dateKey);
    setActiveTab('calendar');
    if (window.innerWidth < 1024) {
      setMobileSheetOpen(true);
    }
  };

  const handleOpenToday = () => {
    const parsed = parseDateKey(todayKey);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
    setSelectedDate(todayKey);
    setActiveTab('calendar');
    if (window.innerWidth < 1024) {
      setMobileSheetOpen(true);
    }
  };

  const handleChangeMonth = (nextYear: number, nextMonth: number) => {
    setViewYear(nextYear);
    setViewMonth(nextMonth);
    const currentSelected = parseDateKey(selectedDate);
    if (currentSelected.year !== nextYear || currentSelected.month !== nextMonth) {
      const targetDay =
        nextYear === initialDate.year && nextMonth === initialDate.month
          ? todayKey
          : `${nextYear}-${String(nextMonth + 1).padStart(2, '0')}-01`;
      setSelectedDate(targetDay);
    }
  };

  const handleClearSampleData = () => {
    const existingDates = Array.from(knownCloudDatesRef.current);
    setLedger(createEmptyLedgerData(ledger.settings.bigExpenseThreshold, ledger.settings.theme));
    if (cloudUser && cloudReady && existingDates.length > 0) {
      knownCloudDatesRef.current.clear();
      void deleteAllUserEntriesCloud(cloudUser.uid, existingDates).catch(() => {
        setCloudError('Cloud data saaf karne mein dikkat aayi.');
      });
    }
  };

  const isDark = ledger.settings.theme === 'dark';

  return (
    <div className="min-h-screen bg-[#F6F7F9] dark:bg-[#050507] text-slate-900 dark:text-zinc-100 pb-20 lg:pb-10 transition-colors">
      {/* Desktop Top Bar (3-zone contract) + Compact Mobile Header (54px) */}
      <header className="sticky top-0 z-30 h-[54px] lg:h-16 border-b border-slate-200 dark:border-zinc-800 bg-white/95 dark:bg-[#0B0C0E]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-3 lg:gap-8 px-4 lg:px-6">
          {/* Zone 1: Single-line Brand Title */}
          <button
            type="button"
            onClick={() => setActiveTab('calendar')}
            className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-zinc-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:text-teal-700 dark:focus-visible:text-teal-400"
          >
            Mera Hisab
          </button>

          {/* Zone 2: Desktop 4 clean single-line navigation links */}
          <nav
            className="hidden lg:flex items-center gap-7"
            aria-label="Mukhya navigation"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-teal-800 dark:text-teal-400 font-semibold'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-teal-700 dark:bg-teal-400"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Theme + Primary CTA (Desktop) / Compact actions (Mobile) */}
          <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleTheme}
              data-testid="theme-toggle-btn"
              aria-label={isDark ? 'Light theme lagayein' : 'Black dark theme lagayein'}
              title={isDark ? 'Light Mode' : 'Dark Black Mode'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-amber-300 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="lg:hidden flex items-center gap-1.5">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={() => setBackupOpen(true)}
                data-testid="mobile-settings-btn"
                aria-label="Backup aur settings kholein"
                className={`relative flex h-10 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition-colors ${
                  cloudUser
                    ? 'border-teal-300 dark:border-teal-700 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300'
                    : 'border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
                }`}
              >
                <Settings className="h-4 w-4" />
                {!cloudUser && <span>Login</span>}
                {cloudUser && (
                  <span
                    className="h-2 w-2 rounded-full bg-emerald-500"
                    aria-hidden="true"
                  />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={handleOpenToday}
              className="hidden lg:inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-teal-700 dark:bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 dark:hover:bg-teal-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Aaj Ki Entry
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 lg:px-6 pt-4 lg:pt-6 space-y-4">
        {/* Utility bar on Desktop (Backup/Cloud & PWA Install cleanly in workspace) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500 dark:text-zinc-400">
            <span>Personal Salon Ledger</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Auto Total Formula</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Har Mangalwar Chhutti</span>
          </div>

          <div className="hidden lg:flex items-center gap-2">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setBackupOpen(true)}
              data-testid="desktop-settings-btn"
              className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border bg-white dark:bg-zinc-900 px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                cloudUser
                  ? 'border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-300 hover:bg-teal-50/50 dark:hover:bg-zinc-800'
                  : 'border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
              }`}
            >
              {cloudUser ? (
                <Cloud className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Settings className="h-4 w-4 text-slate-500 dark:text-zinc-400" />
              )}
              {cloudUser ? 'Cloud Backup On' : 'Cloud Backup & CSV'}
            </button>
          </div>
        </div>

        {/* Helpful Sample Data Bar (dismissible / one-tap start fresh) */}
        {ledger.isSampleSeeded && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111214] px-4 py-3 text-xs text-slate-700 dark:text-zinc-300">
            <p>
              <strong>Sample Hisab dikhaya gaya hai</strong> taaki aap calendar aur formula dekh sakein. Apna khali khata shuru karein ya Settings se apni purani CSV import karein.
            </p>
            <button
              type="button"
              onClick={handleClearSampleData}
              className="min-h-[36px] rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              Sample Hatayein (Khali Karein)
            </button>
          </div>
        )}

        {/* Active View */}
        {activeTab === 'calendar' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-8">
              <CalendarView
                year={viewYear}
                month={viewMonth}
                selectedDate={selectedDate}
                entries={ledger.entries}
                monthSummary={monthSummary}
                onSelectDate={(dateKey) => handleSelectDate(dateKey, true)}
                onChangeMonth={handleChangeMonth}
              />
            </div>

            {/* Desktop Inline Sticky Day Editor */}
            <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-20">
              <DayEditor
                dateKey={selectedDate}
                entry={ledger.entries[selectedDate]}
                bigExpenseThreshold={ledger.settings.bigExpenseThreshold}
                onSave={handleSaveEntry}
                onClear={handleClearEntry}
                onNavigateDate={handleNavigateDate}
              />
            </aside>
          </div>
        )}

        {activeTab === 'sheet' && (
          <MonthSheetView
            year={viewYear}
            month={viewMonth}
            entries={ledger.entries}
            monthSummary={monthSummary}
            onSelectDateToEdit={handleSelectDateFromOtherTab}
          />
        )}

        {activeTab === 'big-expenses' && (
          <BigExpenseView
            year={viewYear}
            month={viewMonth}
            selectedDate={selectedDate}
            entries={ledger.entries}
            threshold={ledger.settings.bigExpenseThreshold}
            onChangeThreshold={handleChangeThreshold}
            onAddBigExpense={handleAddBigExpense}
            onDeleteBigExpense={handleDeleteBigExpense}
            onSelectDateToEdit={handleSelectDateFromOtherTab}
          />
        )}

        {activeTab === 'yearly' && (
          <YearlyView
            yearSummary={yearSummary}
            onChangeYear={(nextY) => setViewYear(nextY)}
            onOpenMonth={(y, m) => {
              handleChangeMonth(y, m);
              setActiveTab('calendar');
            }}
          />
        )}
      </main>

      {/* Mobile Bottom Sheet for Editing Selected Date */}
      {mobileSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-900/55 dark:bg-black/75 backdrop-blur-xs lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Din ka hisab editor"
        >
          <div className="w-full h-[88dvh] max-h-[88vh] flex flex-col rounded-t-3xl bg-white dark:bg-[#111214] overflow-hidden shadow-2xl border-t border-slate-200 dark:border-zinc-800">
            <div className="shrink-0 flex justify-center pt-2.5 pb-1 bg-white dark:bg-[#111214]">
              <div className="h-1.5 w-10 rounded-full bg-slate-300 dark:bg-zinc-700" aria-hidden="true" />
            </div>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <DayEditor
                dateKey={selectedDate}
                entry={ledger.entries[selectedDate]}
                bigExpenseThreshold={ledger.settings.bigExpenseThreshold}
                onSave={(saved) => {
                  handleSaveEntry(saved);
                }}
                onClear={handleClearEntry}
                onNavigateDate={handleNavigateDate}
                onClose={() => setMobileSheetOpen(false)}
                isSheet
              />
            </div>
          </div>
        </div>
      )}

      {/* Mobile Fixed Bottom Navigation Bar (56px height; 54 + 56 = 110px <= 15% of 844px) */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 h-14 border-t border-slate-200 dark:border-zinc-800 bg-white/95 dark:bg-[#0B0C0E]/95 backdrop-blur-md lg:hidden pb-safe"
        aria-label="Mobile navigation"
      >
        <div className="grid h-full grid-cols-4 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex h-full flex-col items-center justify-center gap-0.5 transition-colors ${
                  isActive
                    ? 'text-teal-700 dark:text-teal-400 font-semibold'
                    : 'text-slate-500 dark:text-zinc-500'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[10px] leading-none whitespace-nowrap">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Offline Banner (only shown when offline) */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-16 left-4 z-40 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg lg:bottom-4"
        >
          Offline Mode — Sara data phone mein save ho raha hai.
        </div>
      )}

      {/* Backup & Settings Modal */}
      {backupOpen && (
        <BackupModal
          data={ledger}
          cloudUser={cloudUser}
          cloudSyncing={cloudSyncing}
          cloudError={cloudError}
          onSignInGoogle={handleSignInGoogle}
          onSignOutGoogle={handleSignOutGoogle}
          onClose={() => setBackupOpen(false)}
          onRestore={handleRestoreJson}
          onImportCsvEntries={handleImportCsvEntries}
          onResetAll={handleClearSampleData}
          onChangeThreshold={handleChangeThreshold}
          onChangeTheme={handleChangeTheme}
        />
      )}
    </div>
  );
}
