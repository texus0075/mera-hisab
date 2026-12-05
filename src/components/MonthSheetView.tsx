import React, { useState } from 'react';
import { Download, Copy, Check } from 'lucide-react';
import type { DayEntry, MonthSummary } from '../types/ledger';
import {
  MONTH_NAMES,
  WEEKDAY_LABELS,
  buildMonthCsv,
  buildMonthlyWhatsAppSummary,
  calculateDayTotals,
  formatDateKey,
  formatINR,
  getDayOfWeek,
  getDaysInMonth,
} from '../utils/ledger';

interface MonthSheetViewProps {
  year: number;
  month: number;
  entries: Record<string, DayEntry>;
  monthSummary: MonthSummary;
  onSelectDateToEdit: (dateKey: string) => void;
}

type SheetFilter = 'all' | 'logged' | 'holiday';

export const MonthSheetView: React.FC<MonthSheetViewProps> = ({
  year,
  month,
  entries,
  monthSummary,
  onSelectDateToEdit,
}) => {
  const [filter, setFilter] = useState<SheetFilter>('all');
  const [copied, setCopied] = useState(false);
  const totalDays = getDaysInMonth(year, month);

  const rows = Array.from({ length: totalDays }, (_, i) => {
    const day = i + 1;
    const dateKey = formatDateKey(year, month, day);
    const entry = entries[dateKey];
    const totals = calculateDayTotals(dateKey, entry);
    const dow = getDayOfWeek(year, month, day);
    return {
      day,
      dateKey,
      dowLabel: WEEKDAY_LABELS[dow].short,
      entry,
      totals,
    };
  }).filter((row) => {
    if (filter === 'logged') return row.totals.hasData;
    if (filter === 'holiday') return row.totals.isHoliday;
    return true;
  });

  const handleDownloadCsv = () => {
    const csv = buildMonthCsv(year, month, entries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mera-hisab-${year}-${String(month + 1).padStart(2, '0')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopySummary = async () => {
    const text = buildMonthlyWhatsAppSummary(monthSummary);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111214] px-4 py-3.5">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">
            {MONTH_NAMES[month]} {year} — Rozana Sheet
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Kisi bhi tarikh par tap karein us din ka hisab likhne ya badalne ke liye
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-zinc-900 p-1"
            role="tablist"
            aria-label="Sheet filter"
          >
            {(
              [
                { id: 'all', label: 'Sab Din' },
                { id: 'logged', label: 'Likhe Din' },
                { id: 'holiday', label: 'Chhutti' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filter === tab.id
                    ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCopySummary}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy Summary'}
          </button>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            CSV Download
          </button>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111214] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 text-xs font-semibold">
                <th className="sticky left-0 z-10 bg-slate-50 dark:bg-zinc-900 px-4 py-3 text-slate-600 dark:text-zinc-300">
                  Tarikh
                </th>
                <th className="px-3 py-3 text-right text-emerald-700 dark:text-emerald-400">Cash</th>
                <th className="px-3 py-3 text-right text-sky-700 dark:text-sky-400">Online</th>
                <th className="px-3 py-3 text-right text-slate-700 dark:text-zinc-200">Total Kamai</th>
                <th className="px-3 py-3 text-right text-amber-700 dark:text-amber-400">Shop Alag</th>
                <th className="px-3 py-3 text-right text-orange-700 dark:text-orange-400">Din Kharch</th>
                <th className="px-3 py-3 text-right text-rose-700 dark:text-rose-400">Bada Kharch</th>
                <th className="px-4 py-3 text-right text-teal-800 dark:text-teal-300">Jeb Mein Bacha</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500 dark:text-zinc-400">
                    Is filter mein koi din nahi mila.
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const { totals } = row;
                  const isHolidayBlank = totals.isHoliday && !totals.hasData;
                  return (
                    <tr
                      key={row.dateKey}
                      className={`transition-colors ${
                        isHolidayBlank
                          ? 'bg-amber-50/40 dark:bg-amber-950/20 hover:bg-amber-50/80 dark:hover:bg-amber-950/35'
                          : 'bg-white dark:bg-[#111214] hover:bg-slate-50 dark:hover:bg-zinc-900/80'
                      }`}
                    >
                      <td className="sticky left-0 z-10 bg-inherit px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => onSelectDateToEdit(row.dateKey)}
                          className="text-left group focus-visible:outline-none focus-visible:underline"
                        >
                          <span className="font-mono text-xs font-semibold text-slate-900 dark:text-zinc-100 tabular-nums group-hover:text-teal-700 dark:group-hover:text-teal-400">
                            {String(row.day).padStart(2, '0')} {MONTH_NAMES[month].slice(0, 3)}
                          </span>
                          <span className="ml-2 text-xs text-slate-500 dark:text-zinc-400">
                            {row.dowLabel}
                          </span>
                          {totals.isHoliday && (
                            <span className="ml-2 text-[11px] font-medium text-amber-800 dark:text-amber-400">
                              · Chhutti
                            </span>
                          )}
                        </button>
                      </td>

                      <td className="px-3 py-2.5 text-right font-mono text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {totals.cash > 0 ? formatINR(totals.cash) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs text-sky-700 dark:text-sky-400 tabular-nums">
                        {totals.online > 0 ? formatINR(totals.online) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                        {totals.totalIncome > 0 ? formatINR(totals.totalIncome) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs text-amber-800 dark:text-amber-400 tabular-nums">
                        {totals.shopSetAside > 0 ? formatINR(totals.shopSetAside) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs text-orange-700 dark:text-orange-400 tabular-nums">
                        {totals.dayExpense > 0 ? formatINR(totals.dayExpense) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs text-rose-700 dark:text-rose-400 tabular-nums">
                        {totals.bigExpenseTotal > 0 ? formatINR(totals.bigExpenseTotal) : '—'}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono text-xs font-bold tabular-nums ${
                          !totals.hasData
                            ? 'text-slate-300 dark:text-zinc-700'
                            : totals.selfAmount < 0
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-teal-700 dark:text-teal-400'
                        }`}
                      >
                        {totals.hasData ? formatINR(totals.selfAmount) : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            <tfoot>
              <tr className="border-t-2 border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 font-mono text-xs font-bold text-slate-900 dark:text-zinc-100">
                <td className="sticky left-0 z-10 bg-slate-50 dark:bg-zinc-900 px-4 py-3.5 font-sans">
                  Mahine Ka Total
                </td>
                <td className="px-3 py-3.5 text-right text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {formatINR(monthSummary.cash)}
                </td>
                <td className="px-3 py-3.5 text-right text-sky-700 dark:text-sky-400 tabular-nums">
                  {formatINR(monthSummary.online)}
                </td>
                <td className="px-3 py-3.5 text-right tabular-nums">
                  {formatINR(monthSummary.totalIncome)}
                </td>
                <td className="px-3 py-3.5 text-right text-amber-800 dark:text-amber-400 tabular-nums">
                  {formatINR(monthSummary.shopSetAside)}
                </td>
                <td className="px-3 py-3.5 text-right text-orange-700 dark:text-orange-400 tabular-nums">
                  {formatINR(monthSummary.dayExpense)}
                </td>
                <td className="px-3 py-3.5 text-right text-rose-700 dark:text-rose-400 tabular-nums">
                  {formatINR(monthSummary.bigExpenseTotal)}
                </td>
                <td
                  className={`px-4 py-3.5 text-right tabular-nums ${
                    monthSummary.selfAmount < 0
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-teal-800 dark:text-teal-300'
                  }`}
                >
                  {formatINR(monthSummary.selfAmount)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
