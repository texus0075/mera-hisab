import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Check,
  X,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Copy,
} from 'lucide-react';
import type { BigExpenseItem, BigExpenseSource, DayEntry } from '../types/ledger';
import {
  SALON_EXPENSE_TAGS,
  calculateDayTotals,
  createEmptyEntry,
  formatDisplayDate,
  formatINR,
  isTuesdayDate,
  normalizeBigExpenseSource,
  sanitizeAmount,
  shiftDateKey,
} from '../utils/ledger';

interface DayEditorProps {
  dateKey: string;
  entry?: DayEntry;
  bigExpenseThreshold: 100 | 150;
  onSave: (entry: DayEntry) => void;
  onClear: (dateKey: string) => void;
  onNavigateDate: (nextDateKey: string) => void;
  onClose?: () => void;
  isSheet?: boolean;
}

function toInputStr(val: number): string {
  return val > 0 ? String(val) : '';
}

export const DayEditor: React.FC<DayEditorProps> = ({
  dateKey,
  entry,
  bigExpenseThreshold,
  onSave,
  onClear,
  onNavigateDate,
  onClose,
  isSheet = false,
}) => {
  const uid = useId();
  const isTue = isTuesdayDate(dateKey);

  const [cashStr, setCashStr] = useState(() => toInputStr(entry?.cash ?? 0));
  const [onlineStr, setOnlineStr] = useState(() => toInputStr(entry?.online ?? 0));
  const [shopStr, setShopStr] = useState(() => toInputStr(entry?.shopSetAside ?? 0));
  const [dayExpStr, setDayExpStr] = useState(() => toInputStr(entry?.dayExpense ?? 0));
  const [bigExpenses, setBigExpenses] = useState<BigExpenseItem[]>(() =>
    (entry?.bigExpenses ?? []).map((b) => ({
      ...b,
      source: normalizeBigExpenseSource(b.source),
    }))
  );
  const [note, setNote] = useState(() => entry?.note ?? '');
  const [isHolidayOverride, setIsHolidayOverride] = useState<boolean | undefined>(
    entry?.isHolidayOverride
  );

  // Quick-add state for a new Bada Kharch item on this date
  const [newBigAmount, setNewBigAmount] = useState('');
  const [newBigNote, setNewBigNote] = useState('');
  const [newBigSource, setNewBigSource] = useState<BigExpenseSource>('self');
  const [bigError, setBigError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [dayCopied, setDayCopied] = useState(false);

  const addQuickAmount = (
    currentStr: string,
    setter: React.Dispatch<React.SetStateAction<string>>,
    delta: number
  ) => {
    const base = sanitizeAmount(currentStr === '' ? 0 : Number(currentStr));
    setter(String(base + delta));
    setIsDirty(true);
  };

  const handleCopyDayHisab = async () => {
    const lines = [
      `📅 *${formatDisplayDate(dateKey)}*`,
      `💵 Cash Kamai: ${formatINR(liveTotals.cash)}`,
      `📱 Online / UPI: ${formatINR(liveTotals.online)}`,
      `💰 Total Kamai: ${formatINR(liveTotals.totalIncome)}`,
      `🏪 Shop Alag (Cash se): -${formatINR(liveTotals.shopSetAside)}`,
      `🧾 Din + Bada Kharch: -${formatINR(liveTotals.dayExpense + liveTotals.selfBigExpenseTotal)}`,
      `✅ *Jeb Mein Bacha (Cash): ${formatINR(liveTotals.selfAmount)}*`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(lines);
    } catch {
      const area = document.createElement('textarea');
      area.value = lines;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setDayCopied(true);
    window.setTimeout(() => setDayCopied(false), 1800);
  };
  const [isDirty, setIsDirty] = useState(false);

  // Swipe gesture tracking
  const touchStartRef = useRef<{ x: number; y: number; ignore: boolean } | null>(null);

  useEffect(() => {
    setCashStr(toInputStr(entry?.cash ?? 0));
    setOnlineStr(toInputStr(entry?.online ?? 0));
    setShopStr(toInputStr(entry?.shopSetAside ?? 0));
    setDayExpStr(toInputStr(entry?.dayExpense ?? 0));
    setBigExpenses(
      (entry?.bigExpenses ?? []).map((b) => ({
        ...b,
        source: normalizeBigExpenseSource(b.source),
      }))
    );
    setNote(entry?.note ?? '');
    setIsHolidayOverride(entry?.isHolidayOverride);
    setNewBigAmount('');
    setNewBigNote('');
    setNewBigSource('self');
    setBigError('');
    setSavedNotice(false);
    setIsDirty(false);
  }, [dateKey, entry]);

  const draftEntry: DayEntry = {
    date: dateKey,
    cash: sanitizeAmount(cashStr === '' ? 0 : Number(cashStr)),
    online: sanitizeAmount(onlineStr === '' ? 0 : Number(onlineStr)),
    shopSetAside: sanitizeAmount(shopStr === '' ? 0 : Number(shopStr)),
    dayExpense: sanitizeAmount(dayExpStr === '' ? 0 : Number(dayExpStr)),
    bigExpenses,
    note: note.trim(),
    ...(typeof isHolidayOverride === 'boolean' ? { isHolidayOverride } : {}),
  };

  const liveTotals = calculateDayTotals(dateKey, draftEntry);

  const buildEntryToSave = (): DayEntry => {
    let finalBigExpenses = [...bigExpenses];
    const pendingBigAmt = sanitizeAmount(Number(newBigAmount));
    if (newBigAmount.trim() && pendingBigAmt > 0) {
      finalBigExpenses = [
        ...finalBigExpenses,
        {
          id: `bk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          amount: pendingBigAmt,
          note: newBigNote.trim() || 'Bada Kharch',
          source: newBigSource,
        },
      ];
      setBigExpenses(finalBigExpenses);
      setNewBigAmount('');
      setNewBigNote('');
    }

    return {
      ...draftEntry,
      bigExpenses: finalBigExpenses,
      ...(isTue &&
      typeof isHolidayOverride === 'undefined' &&
      (draftEntry.cash > 0 || draftEntry.online > 0)
        ? { isHolidayOverride: false }
        : {}),
    };
  };

  const commitSave = () => {
    const toSave = buildEntryToSave();
    onSave(toSave);
    setIsDirty(false);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1600);
  };

  const handleShiftDay = (delta: -1 | 1, forceSave = false) => {
    if (forceSave || isDirty || (newBigAmount.trim() && sanitizeAmount(Number(newBigAmount)) > 0)) {
      const toSave = buildEntryToSave();
      onSave(toSave);
      setIsDirty(false);
    }
    onNavigateDate(shiftDateKey(dateKey, delta));
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLFormElement>) => {
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    const isTextInput =
      target?.tagName === 'TEXTAREA' ||
      (target?.tagName === 'INPUT' && (target as HTMLInputElement).type === 'text');
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      ignore: Boolean(isTextInput),
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLFormElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || start.ignore || e.changedTouches.length !== 1) return;

    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;

    if (Math.abs(dx) >= 55 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      if (dx < 0) {
        // Swipe left -> next day
        handleShiftDay(1);
      } else {
        // Swipe right -> previous day
        handleShiftDay(-1);
      }
    }
  };

  const handleToggleHoliday = () => {
    const nextHoliday = !liveTotals.isHoliday;
    if (nextHoliday === isTue) {
      setIsHolidayOverride(undefined);
    } else {
      setIsHolidayOverride(nextHoliday);
    }
    setIsDirty(true);
  };

  const handleAddBigExpense = () => {
    const amt = sanitizeAmount(Number(newBigAmount));
    if (!newBigAmount.trim() || amt <= 0) {
      setBigError('Sahi amount likhein (0 se zyada).');
      return;
    }
    const item: BigExpenseItem = {
      id: `bk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      amount: amt,
      note: newBigNote.trim() || 'Bada Kharch',
      source: newBigSource,
    };
    setBigExpenses((prev) => [...prev, item]);
    setNewBigAmount('');
    setNewBigNote('');
    setBigError('');
    setIsDirty(true);
  };

  const handleRemoveBigExpense = (id: string) => {
    setBigExpenses((prev) => prev.filter((item) => item.id !== id));
    setIsDirty(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    commitSave();
  };

  const handleResetDay = () => {
    const empty = createEmptyEntry(dateKey);
    setCashStr('');
    setOnlineStr('');
    setShopStr('');
    setDayExpStr('');
    setBigExpenses([]);
    setNote('');
    setIsHolidayOverride(undefined);
    setNewBigAmount('');
    setNewBigNote('');
    setNewBigSource('self');
    setBigError('');
    setIsDirty(false);
    onClear(empty.date);
  };

  const parsedPendingBig = sanitizeAmount(Number(newBigAmount));
  const showLowThresholdHint =
    newBigAmount.trim() !== '' && parsedPendingBig > 0 && parsedPendingBig < bigExpenseThreshold;

  return (
    <form
      onSubmit={handleSubmit}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`flex flex-col min-h-0 bg-white dark:bg-[#111214] ${
        isSheet
          ? 'flex-1 h-full max-h-full'
          : 'rounded-2xl border border-slate-200 dark:border-zinc-800'
      }`}
      aria-label="Din ka hisab form"
    >
      {/* Top Pinned Header with Date Arrows + Always-Visible Save Button */}
      <div className="shrink-0 border-b border-slate-200 dark:border-zinc-800 px-4 py-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={() => handleShiftDay(-1)}
              aria-label="Pichla din"
              title="Pichla din"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="min-w-0 px-1 text-center flex-1">
              <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 whitespace-nowrap">
                {formatDisplayDate(dateKey).split(',')[0]}
              </h2>
              <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 truncate">
                {formatDisplayDate(dateKey).split(',')[1]?.trim()}
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleShiftDay(1)}
              aria-label="Agla din"
              title="Agla din"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="submit"
              data-testid="day-save-btn"
              className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white transition-all whitespace-nowrap shrink-0 active:scale-[0.98] ${
                savedNotice
                  ? 'bg-emerald-600 dark:bg-emerald-600'
                  : 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
              }`}
            >
              <Check className="h-3.5 w-3.5" />
              {savedNotice ? 'Saved' : 'Save'}
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Editor band karein"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>

        {/* Status + Holiday Toggle + Swipe Cue */}
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 text-slate-500 dark:text-zinc-400 min-w-0 truncate">
            <span className={liveTotals.isHoliday ? 'text-amber-700 dark:text-amber-400 font-medium' : ''}>
              {liveTotals.isHoliday ? 'Chhutti Din' : 'Kaam Ka Din'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-400 dark:text-zinc-500 truncate">
              Swipe se din badlein
            </span>
          </div>

          <button
            type="button"
            onClick={handleToggleHoliday}
            className={`min-h-[30px] rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              liveTotals.isHoliday
                ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                : 'border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
            }`}
          >
            {liveTotals.isHoliday ? 'Kaam Kiya?' : 'Chhutti Karein'}
          </button>
        </div>
      </div>

      {/* Scrollable form body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 space-y-3.5 pb-safe">
        {liveTotals.isHoliday && !liveTotals.hasData && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/75 dark:bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
            <p className="font-semibold">Aaj Chhutti hai (Mangalwar).</p>
            <p className="mt-0.5 text-amber-800 dark:text-amber-300/90">
              Shop khuli thi ya kharch hua ho toh seedha amount likhkar Save karein.
            </p>
          </div>
        )}

        {/* Section 1: Pure Din Ki Kamai (Soft Emerald Cash + Soft Sky Online) */}
        <section className="space-y-2.5" aria-label="Kamai">
          <div className="flex items-baseline justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
              1. Pure Din Ki Kamai
            </h3>
            <span className="font-mono text-sm font-bold text-teal-700 dark:text-teal-400 tabular-nums">
              Total: {formatINR(liveTotals.totalIncome)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {/* Soft Emerald Cash Box */}
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/65 dark:bg-emerald-950/30 p-2.5">
              <label
                htmlFor={`${uid}-cash`}
                className="block text-xs font-semibold text-emerald-800 dark:text-emerald-300 mb-1.5"
              >
                Cash Kamai (₹)
              </label>
              <input
                id={`${uid}-cash`}
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder="0"
                value={cashStr}
                onChange={(e) => {
                  setCashStr(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full min-h-[42px] rounded-lg border border-emerald-300/80 dark:border-emerald-700/70 bg-white dark:bg-zinc-950 px-3 py-1.5 font-mono text-base font-semibold text-slate-900 dark:text-zinc-100 tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {[50, 100, 200, 500].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => addQuickAmount(cashStr, setCashStr, amt)}
                    className="rounded-md bg-emerald-100/80 dark:bg-emerald-900/40 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200/80 dark:hover:bg-emerald-800/60"
                  >
                    +{amt}
                  </button>
                ))}
              </div>
            </div>

            {/* Soft Sky Online/UPI Box */}
            <div className="rounded-xl border border-sky-200 dark:border-sky-800/70 bg-sky-50/65 dark:bg-sky-950/30 p-2.5">
              <label
                htmlFor={`${uid}-online`}
                className="block text-xs font-semibold text-sky-800 dark:text-sky-300 mb-1.5"
              >
                Online / UPI (₹)
              </label>
              <input
                id={`${uid}-online`}
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder="0"
                value={onlineStr}
                onChange={(e) => {
                  setOnlineStr(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full min-h-[42px] rounded-lg border border-sky-300/80 dark:border-sky-700/70 bg-white dark:bg-zinc-950 px-3 py-1.5 font-mono text-base font-semibold text-slate-900 dark:text-zinc-100 tabular-nums focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {[50, 100, 200, 500].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => addQuickAmount(onlineStr, setOnlineStr, amt)}
                    className="rounded-md bg-sky-100/80 dark:bg-sky-900/40 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-sky-800 dark:text-sky-300 hover:bg-sky-200/80 dark:hover:bg-sky-800/60"
                  >
                    +{amt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Shop Alag (Soft Amber) & Din Kharch (Soft Orange) */}
        <section className="space-y-2.5" aria-label="Shop alag aur din kharch">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
            2. Shop Alag aur Din Kharch
          </h3>

          <div className="grid grid-cols-2 gap-2.5">
            {/* Soft Amber Shop Alag Box */}
            <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/65 dark:bg-amber-950/30 p-2.5">
              <label
                htmlFor={`${uid}-shop`}
                className="block text-xs font-semibold text-amber-800 dark:text-amber-300 mb-1.5"
              >
                Shop Alag (₹)
              </label>
              <input
                id={`${uid}-shop`}
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder="0"
                value={shopStr}
                onChange={(e) => {
                  setShopStr(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full min-h-[42px] rounded-lg border border-amber-300/80 dark:border-amber-700/70 bg-white dark:bg-zinc-950 px-3 py-1.5 font-mono text-base font-semibold text-slate-900 dark:text-zinc-100 tabular-nums focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {[20, 40, 50, 100].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => addQuickAmount(shopStr, setShopStr, amt)}
                    className="rounded-md bg-amber-100/80 dark:bg-amber-900/40 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-200/80 dark:hover:bg-amber-800/60"
                  >
                    +{amt}
                  </button>
                ))}
              </div>
            </div>

            {/* Soft Orange Din Kharch Box */}
            <div className="rounded-xl border border-orange-200 dark:border-orange-800/70 bg-orange-50/65 dark:bg-orange-950/30 p-2.5">
              <label
                htmlFor={`${uid}-dayexp`}
                className="block text-xs font-semibold text-orange-800 dark:text-orange-300 mb-1.5"
              >
                Din Kharch (₹)
              </label>
              <input
                id={`${uid}-dayexp`}
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder="0"
                value={dayExpStr}
                onChange={(e) => {
                  setDayExpStr(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full min-h-[42px] rounded-lg border border-orange-300/80 dark:border-orange-700/70 bg-white dark:bg-zinc-950 px-3 py-1.5 font-mono text-base font-semibold text-slate-900 dark:text-zinc-100 tabular-nums focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
              />
            </div>
          </div>
        </section>

        {/* Section 3: Bada Kharch (Soft Rose) */}
        <section
          className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/50 dark:bg-rose-950/25 p-3 space-y-2.5"
          aria-label="Bada kharch"
        >
          <div className="flex items-baseline justify-between">
            <h3 className="text-xs font-bold text-rose-800 dark:text-rose-300">
              3. Bada Kharch (₹{bigExpenseThreshold}+)
            </h3>
            <span className="font-mono text-sm font-bold text-rose-700 dark:text-rose-400 tabular-nums">
              {formatINR(liveTotals.bigExpenseTotal)}
            </span>
          </div>

          {bigExpenses.length > 0 && (
            <ul className="divide-y divide-rose-100 dark:divide-rose-900/50 rounded-lg border border-rose-200/80 dark:border-rose-900/60 bg-white/90 dark:bg-zinc-950/90">
              {bigExpenses.map((item) => {
                const isShop = normalizeBigExpenseSource(item.source) === 'shop';
                return (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 dark:text-zinc-100 truncate">
                        {item.note}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        {isShop ? (
                          <span className="font-medium text-amber-700 dark:text-amber-400">
                            Shop Fund se
                          </span>
                        ) : (
                          <span>Kamai/Jeb se</span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono text-sm font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
                        {formatINR(item.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveBigExpense(item.id)}
                        aria-label={`Delete bada kharch ${item.note}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 dark:text-zinc-500 hover:bg-rose-100 dark:hover:bg-rose-950 hover:text-rose-700 dark:hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* 1-Tap Salon Expense Quick Tags */}
          <div className="flex flex-wrap gap-1.5" aria-label="Quick salon tags">
            {SALON_EXPENSE_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setNewBigNote(tag)}
                className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                  newBigNote === tag
                    ? 'border-rose-400 dark:border-rose-600 bg-rose-100 dark:bg-rose-900/60 text-rose-900 dark:text-rose-200'
                    : 'border-rose-200/80 dark:border-zinc-700 bg-white/80 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 hover:bg-rose-100/60 dark:hover:bg-zinc-800'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-5">
              <label htmlFor={`${uid}-big-amt`} className="sr-only">
                Bada Kharch Amount
              </label>
              <input
                id={`${uid}-big-amt`}
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder={`₹${bigExpenseThreshold}+ amount`}
                value={newBigAmount}
                onChange={(e) => {
                  setNewBigAmount(e.target.value);
                  if (bigError) setBigError('');
                }}
                className="w-full min-h-[42px] rounded-lg border border-rose-300/80 dark:border-rose-800/70 bg-white dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-sm text-slate-900 dark:text-zinc-100 tabular-nums focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
              />
            </div>
            <div className="col-span-5">
              <label htmlFor={`${uid}-big-note`} className="sr-only">
                Bada Kharch Note
              </label>
              <input
                id={`${uid}-big-note`}
                type="text"
                placeholder="Kis cheez par?"
                value={newBigNote}
                onChange={(e) => setNewBigNote(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-rose-300/80 dark:border-rose-800/70 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-sm text-slate-900 dark:text-zinc-100 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
              />
            </div>
            <div className="col-span-2">
              <button
                type="button"
                onClick={handleAddBigExpense}
                aria-label="Bada kharch jodein"
                className="flex h-[42px] w-full items-center justify-center rounded-lg border border-rose-300 dark:border-rose-700 bg-rose-100 dark:bg-rose-900/50 text-rose-800 dark:text-rose-200 hover:bg-rose-200/80 dark:hover:bg-rose-900 transition-colors"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Kahan se kharch hua: Kamai/Jeb se vs Shop Fund se */}
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-600 dark:text-zinc-400 font-medium">Kahan se kata:</span>
            <div className="inline-flex rounded-lg border border-rose-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-0.5">
              <button
                type="button"
                onClick={() => setNewBigSource('self')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  newBigSource === 'self'
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                }`}
              >
                Kamai / Jeb se
              </button>
              <button
                type="button"
                onClick={() => setNewBigSource('shop')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  newBigSource === 'shop'
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                }`}
              >
                Shop Fund se
              </button>
            </div>
          </div>

          {bigError && <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{bigError}</p>}
          {showLowThresholdHint && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Yeh ₹{bigExpenseThreshold} se kam hai — chahein toh Din Kharch mein likh sakte hain.
            </p>
          )}
        </section>

        {/* Optional Day Note */}
        <div>
          <label
            htmlFor={`${uid}-note`}
            className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1"
          >
            Din Ka Note (Optional)
          </label>
          <input
            id={`${uid}-note`}
            type="text"
            placeholder="Koi khas baat ya yaad rakhne ki cheez..."
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setIsDirty(true);
            }}
            className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-sm text-slate-900 dark:text-zinc-100 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        {/* Live Automatic Formula Summary (Soft Teal Card) */}
        <div
          className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/60 dark:bg-teal-950/30 px-3.5 py-3 space-y-1.5"
          data-testid="day-formula-summary"
        >
          <div className="flex items-center justify-between text-xs text-slate-700 dark:text-zinc-300">
            <span>Total Kamai (Cash + Online)</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
              {formatINR(liveTotals.totalIncome)}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-700 dark:text-zinc-300">
            <span>Cash Kamai (Online alag)</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
              {formatINR(liveTotals.cash)}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-amber-800 dark:text-amber-300">
            <span>− Shop Alag</span>
            <span className="font-mono font-medium tabular-nums">
              {formatINR(liveTotals.shopSetAside)}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-rose-700 dark:text-rose-300">
            <span>− Din Kharch + Bada Kharch (Jeb se)</span>
            <span className="font-mono font-medium tabular-nums">
              {formatINR(liveTotals.dayExpense + liveTotals.selfBigExpenseTotal)}
            </span>
          </div>
          {liveTotals.shopFundSpent > 0 && (
            <div className="flex items-center justify-between text-[11px] text-amber-700 dark:text-amber-400">
              <span>Shop Fund se kharch (Jeb se nahi kata)</span>
              <span className="font-mono tabular-nums">{formatINR(liveTotals.shopFundSpent)}</span>
            </div>
          )}
          <div className="border-t border-teal-200/80 dark:border-teal-800/60 pt-2 flex items-center justify-between gap-2">
            <div>
              <span className="text-sm font-bold text-teal-950 dark:text-teal-200 block">
                Jeb Mein Bacha (Cash)
              </span>
              <span className="text-[10px] text-teal-700 dark:text-teal-400">
                Online hisab alag rakha gaya hai
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyDayHisab}
                title="Din ka hisab copy karein"
                className="inline-flex items-center gap-1 rounded-lg border border-teal-300/80 dark:border-teal-700 bg-white/80 dark:bg-zinc-900 px-2 py-1 text-[11px] font-semibold text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/40 transition-colors"
              >
                {dayCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                <span>{dayCopied ? 'Copied' : 'Copy'}</span>
              </button>
              <span
                className={`font-mono text-lg font-bold tabular-nums ${
                  liveTotals.selfAmount < 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-teal-800 dark:text-teal-300'
                }`}
                data-testid="live-self-amount"
              >
                {formatINR(liveTotals.selfAmount)}
              </span>
            </div>
          </div>
        </div>

        {/* Inline Action Row: Save & Next Day + Reset */}
        <div className="flex items-center gap-2 pt-0.5 pb-2">
          <button
            type="button"
            onClick={() => handleShiftDay(1, true)}
            data-testid="save-next-day-btn"
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 dark:bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 dark:hover:bg-teal-500 active:scale-[0.99] transition-all whitespace-nowrap"
          >
            <span>Save &amp; Agla Din</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleResetDay}
            aria-label="Is din ka hisab saaf karein"
            title="Is din ka data hatayein"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-zinc-100 transition-colors"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>
    </form>
  );
};
