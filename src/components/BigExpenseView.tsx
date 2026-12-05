import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { BigExpenseSource, DayEntry } from '../types/ledger';
import {
  MONTH_NAMES,
  SALON_EXPENSE_TAGS,
  formatDateKey,
  formatDisplayDate,
  formatINR,
  getBigExpensesForScope,
  getDaysInMonth,
  normalizeBigExpenseSource,
  sanitizeAmount,
} from '../utils/ledger';

interface BigExpenseViewProps {
  year: number;
  month: number;
  selectedDate: string;
  entries: Record<string, DayEntry>;
  threshold: 100 | 150;
  onChangeThreshold: (threshold: 100 | 150) => void;
  onAddBigExpense: (dateKey: string, amount: number, note: string, source: BigExpenseSource) => void;
  onDeleteBigExpense: (dateKey: string, itemId: string) => void;
  onSelectDateToEdit: (dateKey: string) => void;
}

export const BigExpenseView: React.FC<BigExpenseViewProps> = ({
  year,
  month,
  selectedDate,
  entries,
  threshold,
  onChangeThreshold,
  onAddBigExpense,
  onDeleteBigExpense,
  onSelectDateToEdit,
}) => {
  const [scope, setScope] = useState<'month' | 'year'>('month');
  const [dateInput, setDateInput] = useState(() => {
    const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
    return selectedDate.startsWith(prefix) ? selectedDate : formatDateKey(year, month, 1);
  });
  const [amountStr, setAmountStr] = useState('');
  const [note, setNote] = useState('');
  const [source, setSource] = useState<BigExpenseSource>('self');
  const [formError, setFormError] = useState('');

  const items = getBigExpensesForScope(entries, year, scope === 'month' ? month : 'all');
  const totalAmount = items.reduce((sum, entry) => sum + sanitizeAmount(entry.item.amount), 0);
  const shopFundedTotal = items.reduce(
    (sum, entry) =>
      normalizeBigExpenseSource(entry.item.source) === 'shop'
        ? sum + sanitizeAmount(entry.item.amount)
        : sum,
    0
  );

  const minDate = `${year}-01-01`;
  const maxDate = `${year}-12-${String(getDaysInMonth(year, 11)).padStart(2, '0')}`;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = sanitizeAmount(Number(amountStr));
    if (!amountStr.trim() || amt <= 0) {
      setFormError('Sahi amount likhein.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
      setFormError('Sahi tarikh chunein.');
      return;
    }
    onAddBigExpense(dateInput, amt, note.trim() || 'Bada Kharch', source);
    setAmountStr('');
    setNote('');
    setFormError('');
  };

  const parsedAmt = sanitizeAmount(Number(amountStr));
  const belowThreshold = amountStr.trim() !== '' && parsedAmt > 0 && parsedAmt < threshold;

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111214] px-5 py-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">
            Bada Kharch Register (₹{threshold}+)
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            ₹{threshold} ya usse zyada ka kharch — Kamai/Jeb se ya Shop Fund se alag track karein
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-zinc-900 p-1"
            role="tablist"
            aria-label="Bada kharch scope"
          >
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'month'}
              onClick={() => setScope('month')}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                scope === 'month'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              {MONTH_NAMES[month]}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'year'}
              onClick={() => setScope('year')}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                scope === 'year'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              Pura {year}
            </button>
          </div>

          <div
            className="flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-zinc-900 p-1"
            aria-label="Bada kharch limit"
          >
            {([100, 150] as const).map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => onChangeThreshold(val)}
                className={`min-h-[36px] rounded-lg px-3 py-1.5 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  threshold === val
                    ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                ₹{val}+
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Add Bada Kharch Form (Soft Rose Box) */}
      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-rose-900 dark:text-rose-200">
            Naya Bada Kharch Likhein
          </h3>
          <div className="inline-flex rounded-lg border border-rose-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setSource('self')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                source === 'self'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
              }`}
            >
              Kamai / Jeb se
            </button>
            <button
              type="button"
              onClick={() => setSource('shop')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                source === 'shop'
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
              }`}
            >
              Shop Fund se
            </button>
          </div>
        </div>

        {/* 1-Tap Salon Tags */}
        <div className="flex flex-wrap gap-1.5">
          {SALON_EXPENSE_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setNote(tag)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                note === tag
                  ? 'border-rose-400 dark:border-rose-600 bg-rose-100 dark:bg-rose-900/60 text-rose-900 dark:text-rose-200'
                  : 'border-rose-200/80 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 hover:bg-rose-100/60 dark:hover:bg-zinc-800'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-3">
            <label htmlFor="bk-date" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
              Tarikh
            </label>
            <input
              id="bk-date"
              type="date"
              min={minDate}
              max={maxDate}
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-rose-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-zinc-100 focus:border-rose-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="bk-amount" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
              Amount (₹)
            </label>
            <input
              id="bk-amount"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              placeholder={`Jaise ${threshold + 100}`}
              value={amountStr}
              onChange={(e) => {
                setAmountStr(e.target.value);
                if (formError) setFormError('');
              }}
              className="w-full min-h-[44px] rounded-xl border border-rose-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-zinc-100 tabular-nums focus:border-rose-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-4">
            <label htmlFor="bk-note" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
              Kis Cheez Par Kharch Hua
            </label>
            <input
              id="bk-note"
              type="text"
              placeholder="Saman, Cream/Blade, Bijli, Rent..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-rose-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-rose-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 dark:bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 dark:hover:bg-teal-500 transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Jodein
            </button>
          </div>
        </div>

        {formError && <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{formError}</p>}
        {belowThreshold && (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            Note: Yeh ₹{threshold} se kam hai, par phir bhi save ho jayega aur total mein judega.
          </p>
        )}
      </form>

      {/* Summary + List */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111214] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 px-5 py-3.5">
          <div className="text-xs text-slate-600 dark:text-zinc-400">
            <span>{scope === 'month' ? `${MONTH_NAMES[month]} ${year}` : `Pura Saal ${year}`}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{items.length} entries</span>
            {shopFundedTotal > 0 && (
              <>
                <span className="mx-2" aria-hidden="true">·</span>
                <span className="text-amber-700 dark:text-amber-400 font-medium">
                  Shop Fund se: {formatINR(shopFundedTotal)}
                </span>
              </>
            )}
          </div>
          <div className="font-mono text-base font-bold text-rose-700 dark:text-rose-400 tabular-nums">
            Total: {formatINR(totalAmount)}
          </div>
        </div>

        {items.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-zinc-300">
              Abhi koi Bada Kharch nahi likha gaya hai.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              Upar form se ya kisi bhi tarikh ke editor mein Bada Kharch jodein.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-zinc-800/80">
            {items.map(({ date, item }) => {
              const isShop = normalizeBigExpenseSource(item.source) === 'shop';
              return (
                <li
                  key={`${date}-${item.id}`}
                  className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-zinc-900/70 transition-colors"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectDateToEdit(date)}
                      className="text-left focus-visible:outline-none focus-visible:underline"
                    >
                      <p className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                        {item.note}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                        {formatDisplayDate(date)}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span
                          className={
                            isShop
                              ? 'font-medium text-amber-700 dark:text-amber-400'
                              : 'text-slate-500 dark:text-zinc-400'
                          }
                        >
                          {isShop ? 'Shop Fund se' : 'Kamai/Jeb se'}
                        </span>
                      </p>
                    </button>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-base font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                      {formatINR(item.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteBigExpense(date, item.id)}
                      aria-label={`Delete ${item.note} on ${date}`}
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 dark:text-zinc-500 hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-700 dark:hover:text-rose-300 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
