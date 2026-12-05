import React from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import type { YearSummary } from '../types/ledger';
import { MONTH_NAMES, formatINR } from '../utils/ledger';

interface YearlyViewProps {
  yearSummary: YearSummary;
  onChangeYear: (year: number) => void;
  onOpenMonth: (year: number, monthIndex: number) => void;
}

export const YearlyView: React.FC<YearlyViewProps> = ({
  yearSummary,
  onChangeYear,
  onOpenMonth,
}) => {
  const { year } = yearSummary;

  return (
    <div className="space-y-4">
      {/* Year Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111214] px-5 py-3.5">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">
            Pure Saal Ka Hisab — {year}
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Har mahine ka total aur pure saal ka grand total. Kisi bhi mahine par tap karke uska calendar kholein.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeYear(year - 1)}
            aria-label="Pichla saal"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <span className="min-w-[68px] text-center font-mono text-base font-bold text-slate-900 dark:text-zinc-100 tabular-nums">
            {year}
          </span>
          <button
            type="button"
            onClick={() => onChangeYear(year + 1)}
            aria-label="Agla saal"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* 4 Soft Color-Coded Annual Grand Totals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" data-testid="year-summary-strip">
        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 px-4 py-4">
          <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            Saal Ki Total Kamai
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-zinc-100 tabular-nums">
            {formatINR(yearSummary.totalIncome)}
          </p>
          <p className="mt-1 text-[11px] font-mono tabular-nums">
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              Cash {formatINR(yearSummary.cash, { compact: true })}
            </span>
            <span className="mx-1.5 text-slate-400">·</span>
            <span className="font-semibold text-sky-700 dark:text-sky-400">
              UPI {formatINR(yearSummary.online, { compact: true })}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 px-4 py-4">
          <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Saal Ka Shop Alag</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-zinc-100 tabular-nums">
            {formatINR(yearSummary.shopSetAside)}
          </p>
          <p className="mt-1 text-[11px] font-mono text-amber-800 dark:text-amber-400 tabular-nums">
            {yearSummary.shopFundSpent > 0
              ? `Shop Fund Bacha ${formatINR(yearSummary.shopFundBalance, { compact: true })}`
              : `Likhe din: ${yearSummary.loggedDays} · Chhutti: ${yearSummary.holidayDays}`}
          </p>
        </div>

        <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/45 dark:bg-rose-950/20 px-4 py-4">
          <p className="text-xs font-semibold text-rose-800 dark:text-rose-300">Saal Ka Kul Kharch</p>
          <p className="mt-1 font-mono text-2xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
            {formatINR(yearSummary.totalExpense)}
          </p>
          <p className="mt-1 text-[11px] font-mono tabular-nums">
            <span className="font-semibold text-orange-700 dark:text-orange-400">
              Din {formatINR(yearSummary.dayExpense, { compact: true })}
            </span>
            <span className="mx-1.5 text-slate-400">·</span>
            <span className="font-semibold text-rose-700 dark:text-rose-400">
              Bada {formatINR(yearSummary.bigExpenseTotal, { compact: true })}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/60 dark:bg-teal-950/35 px-4 py-4">
          <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">
            Saal Ka Jeb Mein Bacha
          </p>
          <p
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              yearSummary.selfAmount < 0
                ? 'text-rose-700 dark:text-rose-400'
                : 'text-teal-800 dark:text-teal-300'
            }`}
          >
            {formatINR(yearSummary.selfAmount)}
          </p>
          <p className="mt-1 text-[11px] text-teal-700 dark:text-teal-400">
            Final Annual Self Amount
          </p>
        </div>
      </div>

      {/* Month-by-Month 12 Row Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111214] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 text-xs font-semibold">
                <th className="sticky left-0 z-10 bg-slate-50 dark:bg-zinc-900 px-4 py-3 text-slate-600 dark:text-zinc-300">
                  Mahina
                </th>
                <th className="px-3 py-3 text-right text-slate-600 dark:text-zinc-400">Din / Chhutti</th>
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
              {yearSummary.months.map((ms) => {
                const hasData = ms.loggedDays > 0;
                return (
                  <tr
                    key={ms.month}
                    className="bg-white dark:bg-[#111214] hover:bg-slate-50 dark:hover:bg-zinc-900/80 transition-colors"
                  >
                    <td className="sticky left-0 z-10 bg-inherit px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onOpenMonth(year, ms.month)}
                        className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-zinc-100 hover:text-teal-700 dark:hover:text-teal-400 focus-visible:outline-none focus-visible:underline"
                      >
                        <span>{MONTH_NAMES[ms.month]}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400 dark:text-zinc-500" />
                      </button>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                      {ms.loggedDays} / {ms.holidayDays}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {hasData ? formatINR(ms.cash) : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs text-sky-700 dark:text-sky-400 tabular-nums">
                      {hasData ? formatINR(ms.online) : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                      {hasData ? formatINR(ms.totalIncome) : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs text-amber-800 dark:text-amber-400 tabular-nums">
                      {hasData ? formatINR(ms.shopSetAside) : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs text-orange-700 dark:text-orange-400 tabular-nums">
                      {hasData ? formatINR(ms.dayExpense) : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs text-rose-700 dark:text-rose-400 tabular-nums">
                      {hasData ? formatINR(ms.bigExpenseTotal) : '—'}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono text-xs font-bold tabular-nums ${
                        !hasData
                          ? 'text-slate-300 dark:text-zinc-700'
                          : ms.selfAmount < 0
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-teal-700 dark:text-teal-400'
                      }`}
                    >
                      {hasData ? formatINR(ms.selfAmount) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>

            <tfoot>
              <tr className="border-t-2 border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 font-mono text-xs font-bold text-slate-900 dark:text-zinc-100">
                <td className="sticky left-0 z-10 bg-slate-50 dark:bg-zinc-900 px-4 py-3.5 font-sans">
                  Pure Saal Ka Total
                </td>
                <td className="px-3 py-3.5 text-right tabular-nums">
                  {yearSummary.loggedDays} / {yearSummary.holidayDays}
                </td>
                <td className="px-3 py-3.5 text-right text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {formatINR(yearSummary.cash)}
                </td>
                <td className="px-3 py-3.5 text-right text-sky-700 dark:text-sky-400 tabular-nums">
                  {formatINR(yearSummary.online)}
                </td>
                <td className="px-3 py-3.5 text-right tabular-nums">
                  {formatINR(yearSummary.totalIncome)}
                </td>
                <td className="px-3 py-3.5 text-right text-amber-800 dark:text-amber-400 tabular-nums">
                  {formatINR(yearSummary.shopSetAside)}
                </td>
                <td className="px-3 py-3.5 text-right text-orange-700 dark:text-orange-400 tabular-nums">
                  {formatINR(yearSummary.dayExpense)}
                </td>
                <td className="px-3 py-3.5 text-right text-rose-700 dark:text-rose-400 tabular-nums">
                  {formatINR(yearSummary.bigExpenseTotal)}
                </td>
                <td
                  className={`px-4 py-3.5 text-right tabular-nums ${
                    yearSummary.selfAmount < 0
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-teal-800 dark:text-teal-300'
                  }`}
                >
                  {formatINR(yearSummary.selfAmount)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
