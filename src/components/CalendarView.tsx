import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Check } from 'lucide-react';
import type { DayEntry, MonthSummary } from '../types/ledger';
import {
  MONTH_NAMES,
  WEEKDAY_LABELS,
  buildMonthlyWhatsAppSummary,
  calculateDayTotals,
  formatINR,
  formatShortDate,
  getMonthGridCells,
  getTodayDateKey,
} from '../utils/ledger';

interface CalendarViewProps {
  year: number;
  month: number;
  selectedDate: string;
  entries: Record<string, DayEntry>;
  monthSummary: MonthSummary;
  onSelectDate: (dateKey: string) => void;
  onChangeMonth: (nextYear: number, nextMonth: number) => void;
}

const YEAR_OPTIONS = [2024, 2025, 2026, 2027, 2028, 2029, 2030];

export const CalendarView: React.FC<CalendarViewProps> = ({
  year,
  month,
  selectedDate,
  entries,
  monthSummary,
  onSelectDate,
  onChangeMonth,
}) => {
  const cells = getMonthGridCells(year, month);
  const todayKey = getTodayDateKey();
  const [copied, setCopied] = useState(false);

  const handlePrevMonth = () => {
    if (month === 0) {
      onChangeMonth(year - 1, 11);
    } else {
      onChangeMonth(year, month - 1);
    }
  };

  const handleNextMonth = () => {
    if (month === 11) {
      onChangeMonth(year + 1, 0);
    } else {
      onChangeMonth(year, month + 1);
    }
  };

  const handleCopySummary = async () => {
    const text = buildMonthlyWhatsAppSummary(monthSummary);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older mobile browsers without clipboard permission
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="space-y-4">
      {/* Month & Year Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111214] px-4 py-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Pichla mahina"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-2">
            <label htmlFor="month-select" className="sr-only">
              Mahina chunein
            </label>
            <select
              id="month-select"
              value={month}
              onChange={(e) => onChangeMonth(year, Number(e.target.value))}
              className="min-h-[40px] rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 px-3 py-1.5 font-display text-sm font-bold text-slate-900 dark:text-zinc-100 focus:border-teal-600 focus:outline-none"
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx}>
                  {name}
                </option>
              ))}
            </select>

            <label htmlFor="year-select" className="sr-only">
              Saal chunein
            </label>
            <select
              id="year-select"
              value={year}
              onChange={(e) => onChangeMonth(Number(e.target.value), month)}
              className="min-h-[40px] rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 px-3 py-1.5 font-mono text-sm font-semibold text-slate-900 dark:text-zinc-100 tabular-nums focus:border-teal-600 focus:outline-none"
            >
              {YEAR_OPTIONS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Agla mahina"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              const todayParts = todayKey.split('-').map(Number);
              if (todayParts.length === 3) {
                onChangeMonth(todayParts[0], todayParts[1] - 1);
                onSelectDate(todayKey);
              }
            }}
            className="min-h-[36px] rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30 px-2.5 py-1 text-xs font-semibold text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/40 transition-colors"
          >
            Aaj
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
          <span>Likhe Din: {monthSummary.loggedDays}</span>
          <span aria-hidden="true">·</span>
          <span className="text-amber-700 dark:text-amber-400 font-medium">
            Chhutti: {monthSummary.holidayDays}
          </span>
        </div>
      </div>

      {/* 4-Metric Soft Color-Coded Monthly Live Totals Strip */}
      <div
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
        aria-label="Mahine ka live total"
        data-testid="month-summary-strip"
      >
        {/* Total Kamai with distinct Emerald Cash & Sky Online + Split Bar */}
        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 px-3.5 sm:px-4 py-3.5 shadow-sm">
          <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">Total Kamai</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-slate-900 dark:text-zinc-100 tabular-nums">
            {formatINR(monthSummary.totalIncome)}
          </p>
          <div className="mt-1.5 h-1.5 w-full rounded-full bg-sky-200 dark:bg-sky-900/60 overflow-hidden">
            <div
              className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all"
              style={{
                width: `${
                  monthSummary.totalIncome > 0
                    ? Math.round((monthSummary.cash / monthSummary.totalIncome) * 100)
                    : 0
                }%`,
              }}
            />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums">
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              Cash {formatINR(monthSummary.cash, { compact: true })}
            </span>
            <span className="font-semibold text-sky-700 dark:text-sky-400">
              UPI {formatINR(monthSummary.online, { compact: true })}
            </span>
          </div>
        </div>

        {/* Shop Alag / Shop Fund (Soft Amber) */}
        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 px-3.5 sm:px-4 py-3.5">
          <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Shop Alag</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-slate-900 dark:text-zinc-100 tabular-nums">
            {formatINR(monthSummary.shopSetAside)}
          </p>
          <p className="mt-1 text-[11px] font-mono text-amber-800 dark:text-amber-400 tabular-nums">
            {monthSummary.shopFundSpent > 0
              ? `Fund Bacha ${formatINR(monthSummary.shopFundBalance, { compact: true })}`
              : 'Shop ke liye jama'}
          </p>
        </div>

        {/* Kul Kharch (Soft Rose + Orange Din) */}
        <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/45 dark:bg-rose-950/20 px-3.5 sm:px-4 py-3.5">
          <p className="text-xs font-semibold text-rose-800 dark:text-rose-300">Kul Kharch</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
            {formatINR(monthSummary.totalExpense)}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums">
            <span className="font-semibold text-orange-700 dark:text-orange-400">
              Din {formatINR(monthSummary.dayExpense, { compact: true })}
            </span>
            <span className="font-semibold text-rose-700 dark:text-rose-400">
              Bada {formatINR(monthSummary.bigExpenseTotal, { compact: true })}
            </span>
          </div>
        </div>

        {/* Jeb Mein Bacha (Soft Teal) */}
        <div className="rounded-2xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/60 dark:bg-teal-950/35 px-3.5 sm:px-4 py-3.5 shadow-sm">
          <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">Jeb Mein Bacha</p>
          <p
            className={`mt-1 font-mono text-lg sm:text-xl font-bold tabular-nums ${
              monthSummary.selfAmount < 0
                ? 'text-rose-700 dark:text-rose-400'
                : 'text-teal-800 dark:text-teal-300'
            }`}
          >
            {formatINR(monthSummary.selfAmount)}
          </p>
          <p className="mt-1 text-[11px] text-teal-700 dark:text-teal-400">Cash Bacha (Online alag)</p>
        </div>
      </div>

      {/* Compact Monthly Report Bar + 1-Tap WhatsApp Summary Copy */}
      <div
        className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111214] px-4 py-2.5 text-xs"
        data-testid="monthly-report-bar"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600 dark:text-zinc-400">
          <span>
            Avg Roz Kamai:{' '}
            <strong className="font-mono text-slate-900 dark:text-zinc-100 tabular-nums">
              {formatINR(monthSummary.avgDailyIncome)}
            </strong>
          </span>
          {monthSummary.bestDay && (
            <span>
              Best Din:{' '}
              <strong className="font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatShortDate(monthSummary.bestDay.date)} ({formatINR(monthSummary.bestDay.totalIncome)})
              </strong>
            </span>
          )}
          <span>
            Shop Fund Bacha:{' '}
            <strong className="font-mono text-amber-800 dark:text-amber-400 tabular-nums">
              {formatINR(monthSummary.shopFundBalance)}
            </strong>
          </span>
        </div>

        <button
          type="button"
          onClick={handleCopySummary}
          data-testid="copy-summary-btn"
          className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            copied
              ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
              : 'border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
          }`}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? 'Summary Copied' : 'WhatsApp Summary Copy'}</span>
        </button>
      </div>

      {/* Interactive Monthly Calendar Grid */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111214] overflow-hidden">
        {/* Weekday Header Row */}
        <div className="grid grid-cols-7 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/90">
          {WEEKDAY_LABELS.map((day) => (
            <div
              key={day.en}
              className={`py-2.5 text-center ${
                day.isTuesday
                  ? 'bg-amber-50/80 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                  : 'text-slate-600 dark:text-zinc-300'
              }`}
            >
              <span className="block text-xs font-semibold">{day.short}</span>
              <span className="hidden sm:block text-[10px] text-slate-400 dark:text-zinc-500">
                {day.isTuesday ? 'Chhutti' : day.en}
              </span>
            </div>
          ))}
        </div>

        {/* Date Cells */}
        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-zinc-800/80">
          {cells.map((cell, idx) => {
            if (!cell.dateKey || cell.dayNumber === null) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="min-h-[76px] sm:min-h-[96px] bg-slate-50/40 dark:bg-zinc-950/60"
                  aria-hidden="true"
                />
              );
            }

            const entry = entries[cell.dateKey];
            const totals = calculateDayTotals(cell.dateKey, entry);
            const isSelected = cell.dateKey === selectedDate;
            const isToday = cell.dateKey === todayKey;
            const hasBig = totals.bigExpenseTotal > 0;

            const compactMobileVal = (val: number) => {
              const abs = Math.abs(val);
              const sign = val < 0 ? '-' : '';
              if (abs >= 100000) return `${sign}${(abs / 100000).toFixed(1)}L`;
              if (abs >= 10000) return `${sign}${(abs / 1000).toFixed(1)}k`;
              return `${sign}${Math.round(abs)}`;
            };

            return (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() => onSelectDate(cell.dateKey!)}
                aria-label={`${cell.dayNumber} ${MONTH_NAMES[month]} ${year}${
                  totals.isHoliday ? ' Mangalwar Chhutti' : ''
                }${totals.hasData ? `, Kamai ${totals.totalIncome}, Bacha ${totals.selfAmount}` : ''}`}
                aria-pressed={isSelected}
                className={`group relative flex flex-col justify-between min-h-[76px] sm:min-h-[98px] px-1 py-1.5 sm:p-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 ${
                  isSelected
                    ? 'bg-teal-50/85 dark:bg-teal-950/55 ring-2 ring-inset ring-teal-700 dark:ring-teal-500 z-10'
                    : totals.isHoliday && !totals.hasData
                    ? 'bg-amber-50/45 dark:bg-amber-950/20 hover:bg-amber-50/90 dark:hover:bg-amber-950/35'
                    : 'bg-white dark:bg-[#111214] hover:bg-slate-50 dark:hover:bg-zinc-900'
                }`}
              >
                {/* Top row: Date number + Today marker */}
                <div className="flex items-center justify-between w-full gap-0.5">
                  <span
                    className={`inline-flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-md font-mono text-[11px] sm:text-xs font-semibold tabular-nums ${
                      isToday
                        ? 'bg-slate-900 dark:bg-teal-500 text-white dark:text-zinc-950'
                        : isSelected
                        ? 'text-teal-900 dark:text-teal-200 font-bold'
                        : totals.isHoliday
                        ? 'text-amber-900 dark:text-amber-300'
                        : 'text-slate-700 dark:text-zinc-300'
                    }`}
                  >
                    {cell.dayNumber}
                  </span>

                  {hasBig && (
                    <span
                      className="text-[10px] font-semibold text-rose-700 dark:text-rose-400"
                      title={`Bada Kharch: ${formatINR(totals.bigExpenseTotal)}`}
                    >
                      B
                    </span>
                  )}
                </div>

                {/* Bottom data preview */}
                <div className="mt-auto w-full space-y-0.5">
                  {totals.hasData ? (
                    <>
                      <p className="font-mono text-[10px] sm:text-xs font-semibold text-slate-900 dark:text-zinc-100 tabular-nums tracking-tight">
                        <span className="sm:hidden">{compactMobileVal(totals.totalIncome)}</span>
                        <span className="hidden sm:inline">
                          {formatINR(totals.totalIncome, { compact: true })}
                        </span>
                      </p>
                      <p
                        className={`font-mono text-[10px] sm:text-[11px] font-medium tabular-nums tracking-tight ${
                          totals.selfAmount < 0
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-teal-700 dark:text-teal-400'
                        }`}
                      >
                        <span className="sm:hidden">{compactMobileVal(totals.selfAmount)}</span>
                        <span className="hidden sm:inline">
                          {formatINR(totals.selfAmount, { compact: true })}
                        </span>
                      </p>
                    </>
                  ) : totals.isHoliday ? (
                    <p className="text-[10px] sm:text-[11px] font-medium text-amber-800 dark:text-amber-400 truncate">
                      Chhutti
                    </p>
                  ) : (
                    <p className="text-[10px] text-slate-300 dark:text-zinc-700 group-hover:text-slate-400 dark:group-hover:text-zinc-500">
                      <span className="sm:hidden">+</span>
                      <span className="hidden sm:inline">+ Likhein</span>
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Clean Unboxed Legend Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/70 px-4 py-2.5 text-xs text-slate-500 dark:text-zinc-400">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>Upar: Total Kamai (₹)</span>
            <span aria-hidden="true">·</span>
            <span className="text-teal-700 dark:text-teal-400 font-medium">
              Neeche: Jeb Mein Bacha (₹)
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-rose-700 dark:text-rose-400 font-medium">B = Bada Kharch</span>
          </div>
          <span className="text-amber-800 dark:text-amber-400 font-medium">
            Har Mangalwar = Chhutti
          </span>
        </div>
      </div>
    </div>
  );
};
