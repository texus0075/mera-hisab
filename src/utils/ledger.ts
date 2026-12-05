import type {
  BestDayInfo,
  BigExpenseItem,
  BigExpenseSource,
  DayEntry,
  DayTotals,
  LedgerData,
  LedgerSettings,
  MonthSummary,
  ThemeMode,
  YearSummary,
} from '../types/ledger';

export const STORAGE_KEY = 'mera_hisab_ledger_v1';

export const SALON_EXPENSE_TAGS = [
  'Saman',
  'Cream/Blade',
  'Bijli',
  'Rent',
  'Petrol',
  'Chai/Khana',
] as const;

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const WEEKDAY_LABELS = [
  { short: 'Ravi', en: 'Sun', isTuesday: false },
  { short: 'Som', en: 'Mon', isTuesday: false },
  { short: 'Mangal', en: 'Tue', isTuesday: true },
  { short: 'Budh', en: 'Wed', isTuesday: false },
  { short: 'Guru', en: 'Thu', isTuesday: false },
  { short: 'Shukr', en: 'Fri', isTuesday: false },
  { short: 'Shani', en: 'Sat', isTuesday: false },
] as const;

export const WEEKDAY_FULL = [
  'Ravivar (Sun)',
  'Somvar (Mon)',
  'Mangalwar (Tue)',
  'Budhvar (Wed)',
  'Guruvar (Thu)',
  'Shukravar (Fri)',
  'Shanivar (Sat)',
] as const;

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function sanitizeAmount(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(roundMoney(num), 10000000);
}

export function normalizeBigExpenseSource(src: unknown): BigExpenseSource {
  return src === 'shop' ? 'shop' : 'self';
}

export function formatDateKey(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateKey.split('-').map(Number);
  return {
    year: Number.isFinite(y) ? y : 2026,
    month: Number.isFinite(m) ? m - 1 : 0,
    day: Number.isFinite(d) ? d : 1,
  };
}

/**
 * Shifts a YYYY-MM-DD date key forward or backward by `deltaDays` (crossing month/year safely).
 */
export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const { year, month, day } = parseDateKey(dateKey);
  const dt = new Date(year, month, day + deltaDays);
  return formatDateKey(dt.getFullYear(), dt.getMonth(), dt.getDate());
}

export function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function getDayOfWeek(year: number, monthIndex: number, day: number): number {
  return new Date(year, monthIndex, day).getDay();
}

/**
 * Returns true if the given YYYY-MM-DD date falls on a Tuesday (Mangalwar).
 */
export function isTuesdayDate(dateKey: string): boolean {
  const { year, month, day } = parseDateKey(dateKey);
  return getDayOfWeek(year, month, day) === 2;
}

export function isDateHoliday(dateKey: string, entry?: DayEntry): boolean {
  if (entry && typeof entry.isHolidayOverride === 'boolean') {
    return entry.isHolidayOverride;
  }
  return isTuesdayDate(dateKey);
}

export function formatDisplayDate(dateKey: string): string {
  const { year, month, day } = parseDateKey(dateKey);
  const dow = getDayOfWeek(year, month, day);
  return `${String(day).padStart(2, '0')} ${MONTH_SHORT[month]} ${year}, ${WEEKDAY_FULL[dow]}`;
}

export function formatShortDate(dateKey: string): string {
  const { month, day } = parseDateKey(dateKey);
  return `${String(day).padStart(2, '0')} ${MONTH_SHORT[month]}`;
}

export function formatINR(amount: number, options?: { compact?: boolean; showSign?: boolean }): string {
  const rounded = roundMoney(amount);
  const isNeg = rounded < 0;
  const abs = Math.abs(rounded);

  if (options?.compact && abs >= 100000) {
    const lakhs = abs / 100000;
    const str = lakhs % 1 === 0 ? lakhs.toFixed(0) : lakhs.toFixed(1);
    return `${isNeg ? '-' : options?.showSign && rounded > 0 ? '+' : ''}₹${str}L`;
  }

  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: abs % 1 === 0 ? 0 : 2,
  }).format(abs);

  const prefix = isNeg ? '-₹' : options?.showSign && rounded > 0 ? '+₹' : '₹';
  return `${prefix}${formatted}`;
}

export function createEmptyEntry(dateKey: string): DayEntry {
  return {
    date: dateKey,
    cash: 0,
    online: 0,
    shopSetAside: 0,
    dayExpense: 0,
    bigExpenses: [],
    note: '',
  };
}

export function hasEntryValues(entry?: DayEntry): boolean {
  if (!entry) return false;
  return (
    sanitizeAmount(entry.cash) > 0 ||
    sanitizeAmount(entry.online) > 0 ||
    sanitizeAmount(entry.shopSetAside) > 0 ||
    sanitizeAmount(entry.dayExpense) > 0 ||
    (Array.isArray(entry.bigExpenses) && entry.bigExpenses.length > 0) ||
    Boolean(entry.note && entry.note.trim().length > 0)
  );
}

/**
 * Core daily accounting formula:
 * - Total Kamai = Cash + Online
 * - Self Big Expenses = Sum of Bada Kharch where source !== 'shop'
 * - Shop Fund Spent = Sum of Bada Kharch where source === 'shop'
 * - Bada Kharch Total = Self Big Expenses + Shop Fund Spent
 * - Jeb Mein Bacha (Self Amount) = Cash - Shop Alag - Din Kharch - Self Big Expenses (Online is kept separate)
 */
export function calculateDayTotals(dateKey: string, entry?: DayEntry): DayTotals {
  const isTuesday = isTuesdayDate(dateKey);
  const isHoliday = isDateHoliday(dateKey, entry);

  const cash = sanitizeAmount(entry?.cash ?? 0);
  const online = sanitizeAmount(entry?.online ?? 0);
  const totalIncome = roundMoney(cash + online);
  const shopSetAside = sanitizeAmount(entry?.shopSetAside ?? 0);
  const dayExpense = sanitizeAmount(entry?.dayExpense ?? 0);

  let selfBigExpenseTotal = 0;
  let shopFundSpent = 0;
  for (const item of entry?.bigExpenses ?? []) {
    const amt = sanitizeAmount(item.amount);
    if (normalizeBigExpenseSource(item.source) === 'shop') {
      shopFundSpent = roundMoney(shopFundSpent + amt);
    } else {
      selfBigExpenseTotal = roundMoney(selfBigExpenseTotal + amt);
    }
  }

  const bigExpenseTotal = roundMoney(selfBigExpenseTotal + shopFundSpent);
  const totalExpense = roundMoney(dayExpense + bigExpenseTotal);
  const selfAmount = roundMoney(cash - shopSetAside - dayExpense - selfBigExpenseTotal);

  return {
    cash,
    online,
    totalIncome,
    shopSetAside,
    dayExpense,
    bigExpenseTotal,
    selfBigExpenseTotal,
    shopFundSpent,
    totalExpense,
    selfAmount,
    hasData: hasEntryValues(entry),
    isHoliday,
    isTuesday,
  };
}

export function calculateMonthSummary(
  year: number,
  monthIndex: number,
  entries: Record<string, DayEntry>
): MonthSummary {
  const totalDays = getDaysInMonth(year, monthIndex);
  let loggedDays = 0;
  let holidayDays = 0;
  let cash = 0;
  let online = 0;
  let totalIncome = 0;
  let shopSetAside = 0;
  let shopFundSpent = 0;
  let dayExpense = 0;
  let bigExpenseTotal = 0;
  let selfBigExpenseTotal = 0;
  let totalExpense = 0;
  let selfAmount = 0;
  let bigExpenseCount = 0;
  let bestDay: BestDayInfo | null = null;

  for (let day = 1; day <= totalDays; day++) {
    const key = formatDateKey(year, monthIndex, day);
    const entry = entries[key];
    const totals = calculateDayTotals(key, entry);

    if (totals.isHoliday) {
      holidayDays += 1;
    }

    if (totals.hasData) {
      loggedDays += 1;
      if (totals.totalIncome > 0 && (!bestDay || totals.totalIncome > bestDay.totalIncome)) {
        bestDay = {
          date: key,
          totalIncome: totals.totalIncome,
          selfAmount: totals.selfAmount,
        };
      }
    }

    cash = roundMoney(cash + totals.cash);
    online = roundMoney(online + totals.online);
    totalIncome = roundMoney(totalIncome + totals.totalIncome);
    shopSetAside = roundMoney(shopSetAside + totals.shopSetAside);
    shopFundSpent = roundMoney(shopFundSpent + totals.shopFundSpent);
    dayExpense = roundMoney(dayExpense + totals.dayExpense);
    bigExpenseTotal = roundMoney(bigExpenseTotal + totals.bigExpenseTotal);
    selfBigExpenseTotal = roundMoney(selfBigExpenseTotal + totals.selfBigExpenseTotal);
    totalExpense = roundMoney(totalExpense + totals.totalExpense);
    selfAmount = roundMoney(selfAmount + totals.selfAmount);
    bigExpenseCount += entry?.bigExpenses?.length ?? 0;
  }

  const shopFundBalance = roundMoney(shopSetAside - shopFundSpent);
  const avgDailyIncome = loggedDays > 0 ? roundMoney(totalIncome / loggedDays) : 0;

  return {
    year,
    month: monthIndex,
    totalDays,
    loggedDays,
    holidayDays,
    cash,
    online,
    totalIncome,
    shopSetAside,
    shopFundSpent,
    shopFundBalance,
    dayExpense,
    bigExpenseTotal,
    selfBigExpenseTotal,
    totalExpense,
    selfAmount,
    bigExpenseCount,
    avgDailyIncome,
    bestDay,
  };
}

export function calculateYearSummary(
  year: number,
  entries: Record<string, DayEntry>
): YearSummary {
  const months: MonthSummary[] = [];
  let loggedDays = 0;
  let holidayDays = 0;
  let cash = 0;
  let online = 0;
  let totalIncome = 0;
  let shopSetAside = 0;
  let shopFundSpent = 0;
  let dayExpense = 0;
  let bigExpenseTotal = 0;
  let selfBigExpenseTotal = 0;
  let totalExpense = 0;
  let selfAmount = 0;
  let bigExpenseCount = 0;

  for (let m = 0; m < 12; m++) {
    const ms = calculateMonthSummary(year, m, entries);
    months.push(ms);
    loggedDays += ms.loggedDays;
    holidayDays += ms.holidayDays;
    cash = roundMoney(cash + ms.cash);
    online = roundMoney(online + ms.online);
    totalIncome = roundMoney(totalIncome + ms.totalIncome);
    shopSetAside = roundMoney(shopSetAside + ms.shopSetAside);
    shopFundSpent = roundMoney(shopFundSpent + ms.shopFundSpent);
    dayExpense = roundMoney(dayExpense + ms.dayExpense);
    bigExpenseTotal = roundMoney(bigExpenseTotal + ms.bigExpenseTotal);
    selfBigExpenseTotal = roundMoney(selfBigExpenseTotal + ms.selfBigExpenseTotal);
    totalExpense = roundMoney(totalExpense + ms.totalExpense);
    selfAmount = roundMoney(selfAmount + ms.selfAmount);
    bigExpenseCount += ms.bigExpenseCount;
  }

  return {
    year,
    months,
    loggedDays,
    holidayDays,
    cash,
    online,
    totalIncome,
    shopSetAside,
    shopFundSpent,
    shopFundBalance: roundMoney(shopSetAside - shopFundSpent),
    dayExpense,
    bigExpenseTotal,
    selfBigExpenseTotal,
    totalExpense,
    selfAmount,
    bigExpenseCount,
  };
}

export interface FlattenedBigExpense {
  date: string;
  item: BigExpenseItem;
}

export function getBigExpensesForScope(
  entries: Record<string, DayEntry>,
  year: number,
  monthIndex: number | 'all'
): FlattenedBigExpense[] {
  const result: FlattenedBigExpense[] = [];
  const prefix =
    monthIndex === 'all'
      ? `${year}-`
      : `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;

  const matchingDates = Object.keys(entries)
    .filter((dateKey) => dateKey.startsWith(prefix))
    .sort((a, b) => (a < b ? 1 : -1));

  for (const dateKey of matchingDates) {
    const entry = entries[dateKey];
    if (!entry?.bigExpenses?.length) continue;
    for (const item of entry.bigExpenses) {
      result.push({ date: dateKey, item });
    }
  }

  return result;
}

export interface CalendarCell {
  dateKey: string | null;
  dayNumber: number | null;
}

export function getMonthGridCells(year: number, monthIndex: number): CalendarCell[] {
  const firstDow = getDayOfWeek(year, monthIndex, 1);
  const totalDays = getDaysInMonth(year, monthIndex);
  const cells: CalendarCell[] = [];

  for (let i = 0; i < firstDow; i++) {
    cells.push({ dateKey: null, dayNumber: null });
  }
  for (let d = 1; d <= totalDays; d++) {
    cells.push({
      dateKey: formatDateKey(year, monthIndex, d),
      dayNumber: d,
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ dateKey: null, dayNumber: null });
  }
  return cells;
}

export function getTodayDateKey(): string {
  const now = new Date();
  return formatDateKey(now.getFullYear(), now.getMonth(), now.getDate());
}

export function createInitialSampleData(referenceYear: number, referenceMonth: number): LedgerData {
  const entries: Record<string, DayEntry> = {};

  const sampleTemplates: Array<{
    cash: number;
    online: number;
    shopSetAside: number;
    dayExpense: number;
    bigExpenses: BigExpenseItem[];
    note: string;
  }> = [
    {
      cash: 1150,
      online: 650,
      shopSetAside: 500,
      dayExpense: 90,
      bigExpenses: [{ id: 'sample-1', amount: 250, note: 'Saman', source: 'shop' }],
      note: 'Achha din raha',
    },
    {
      cash: 900,
      online: 500,
      shopSetAside: 400,
      dayExpense: 80,
      bigExpenses: [],
      note: '',
    },
    {
      cash: 1400,
      online: 850,
      shopSetAside: 600,
      dayExpense: 110,
      bigExpenses: [{ id: 'sample-2', amount: 180, note: 'Petrol', source: 'self' }],
      note: '',
    },
    {
      cash: 850,
      online: 450,
      shopSetAside: 350,
      dayExpense: 70,
      bigExpenses: [],
      note: '',
    },
    {
      cash: 1250,
      online: 700,
      shopSetAside: 500,
      dayExpense: 95,
      bigExpenses: [{ id: 'sample-3', amount: 320, note: 'Bijli', source: 'self' }],
      note: '',
    },
    {
      cash: 1050,
      online: 600,
      shopSetAside: 450,
      dayExpense: 85,
      bigExpenses: [],
      note: '',
    },
  ];

  const daysInMonth = getDaysInMonth(referenceYear, referenceMonth);
  let sampleIdx = 0;
  for (let d = 1; d <= Math.min(daysInMonth, 10) && sampleIdx < sampleTemplates.length; d++) {
    const key = formatDateKey(referenceYear, referenceMonth, d);
    if (isTuesdayDate(key)) continue;
    const tpl = sampleTemplates[sampleIdx++];
    entries[key] = {
      date: key,
      cash: tpl.cash,
      online: tpl.online,
      shopSetAside: tpl.shopSetAside,
      dayExpense: tpl.dayExpense,
      bigExpenses: tpl.bigExpenses.map((b) => ({ ...b })),
      note: tpl.note,
    };
  }

  return {
    version: 1,
    entries,
    settings: {
      bigExpenseThreshold: 100,
      theme: 'light',
    },
    isSampleSeeded: true,
  };
}

export function createEmptyLedgerData(
  threshold: 100 | 150 = 100,
  theme: ThemeMode = 'light'
): LedgerData {
  return {
    version: 1,
    entries: {},
    settings: {
      bigExpenseThreshold: threshold,
      theme,
    },
    isSampleSeeded: false,
  };
}

export function loadLedgerData(): LedgerData {
  const now = new Date();
  const fallback = createInitialSampleData(now.getFullYear(), now.getMonth());
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback));
      return fallback;
    }
    const parsed = parseBackupJson(raw);
    return parsed.ok ? parsed.data : fallback;
  } catch {
    return fallback;
  }
}

export function saveLedgerData(data: LedgerData): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function parseBackupJson(
  raw: string
): { ok: true; data: LedgerData } | { ok: false; error: string } {
  try {
    const obj = JSON.parse(raw) as Partial<LedgerData>;
    if (!obj || typeof obj !== 'object' || !obj.entries || typeof obj.entries !== 'object') {
      return { ok: false, error: 'Yeh sahi backup file nahi hai.' };
    }

    const sanitizedEntries: Record<string, DayEntry> = {};
    for (const [key, val] of Object.entries(obj.entries)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !val || typeof val !== 'object') continue;
      const bigExpenses: BigExpenseItem[] = Array.isArray(val.bigExpenses)
        ? val.bigExpenses
            .filter((item) => item && typeof item === 'object')
            .slice(0, 30)
            .map((item, idx) => ({
              id: typeof item.id === 'string' && item.id ? item.id.slice(0, 64) : `imp-${key}-${idx}`,
              amount: sanitizeAmount(item.amount),
              note: typeof item.note === 'string' ? item.note.slice(0, 120) : '',
              source: normalizeBigExpenseSource(item.source),
            }))
            .filter((item) => item.amount > 0)
        : [];

      const entry: DayEntry = {
        date: key,
        cash: sanitizeAmount(val.cash),
        online: sanitizeAmount(val.online),
        shopSetAside: sanitizeAmount(val.shopSetAside),
        dayExpense: sanitizeAmount(val.dayExpense),
        bigExpenses,
        note: typeof val.note === 'string' ? val.note.slice(0, 200) : '',
        ...(typeof val.isHolidayOverride === 'boolean'
          ? { isHolidayOverride: val.isHolidayOverride }
          : {}),
      };

      if (hasEntryValues(entry) || typeof entry.isHolidayOverride === 'boolean') {
        sanitizedEntries[key] = entry;
      }
    }

    const threshold: LedgerSettings['bigExpenseThreshold'] =
      obj.settings?.bigExpenseThreshold === 150 ? 150 : 100;
    const theme: ThemeMode = obj.settings?.theme === 'dark' ? 'dark' : 'light';

    return {
      ok: true,
      data: {
        version: 1,
        entries: sanitizedEntries,
        settings: { bigExpenseThreshold: threshold, theme },
        isSampleSeeded: Boolean(obj.isSampleSeeded),
      },
    };
  } catch {
    return { ok: false, error: 'File padhne mein dikkat aayi. Sahi JSON backup chunein.' };
  }
}

/**
 * Splits a single CSV line respecting quoted commas and escaped double quotes.
 */
function splitCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cols.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols;
}

/**
 * Parses a Mera Hisab exported CSV back into DayEntry records so users can import their
 * existing monthly sheets effortlessly without losing any past data.
 */
export function parseLedgerCsv(
  rawCsv: string
): { ok: true; entries: Record<string, DayEntry>; count: number } | { ok: false; error: string } {
  const lines = rawCsv
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return { ok: false, error: 'CSV file khali hai ya sahi format mein nahi hai.' };
  }

  const header = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const idxDate = header.findIndex((h) => h.includes('tarikh') || h === 'date');
  const idxStatus = header.findIndex((h) => h.includes('status'));
  const idxCash = header.findIndex((h) => h.includes('cash'));
  const idxOnline = header.findIndex((h) => h.includes('online') || h.includes('upi'));
  const idxShop = header.findIndex((h) => h.includes('shop'));
  const idxDayExp = header.findIndex((h) => h.includes('din kharch'));
  const idxBigExp = header.findIndex((h) => h === 'bada kharch');
  const idxBigDetails = header.findIndex((h) => h.includes('bada kharch details'));
  const idxNote = header.findIndex((h) => h === 'note');

  if (idxDate === -1 || idxCash === -1) {
    return {
      ok: false,
      error: 'CSV header match nahi hua. Mera Hisab se download ki hui CSV chunein.',
    };
  }

  const entries: Record<string, DayEntry> = {};

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const dateKey = (cols[idxDate] ?? '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;

    const status = idxStatus >= 0 ? (cols[idxStatus] ?? '').trim().toLowerCase() : '';
    const cash = sanitizeAmount(idxCash >= 0 ? cols[idxCash] : 0);
    const online = sanitizeAmount(idxOnline >= 0 ? cols[idxOnline] : 0);
    const shopSetAside = sanitizeAmount(idxShop >= 0 ? cols[idxShop] : 0);
    const dayExpense = sanitizeAmount(idxDayExp >= 0 ? cols[idxDayExp] : 0);
    const bigExpTotalCol = sanitizeAmount(idxBigExp >= 0 ? cols[idxBigExp] : 0);
    const bigDetailsStr = idxBigDetails >= 0 ? (cols[idxBigDetails] ?? '').trim() : '';
    const note = idxNote >= 0 ? (cols[idxNote] ?? '').trim().slice(0, 200) : '';

    const bigExpenses: BigExpenseItem[] = [];
    if (bigDetailsStr) {
      const parts = bigDetailsStr.split('|').map((p) => p.trim()).filter(Boolean);
      parts.slice(0, 30).forEach((part, idx) => {
        const isShop = /\[shop\]/i.test(part);
        const cleaned = part.replace(/\[shop\]/i, '').trim();
        const colonIdx = cleaned.lastIndexOf(':');
        if (colonIdx > 0) {
          const itemNote = cleaned.slice(0, colonIdx).trim() || 'Bada Kharch';
          const amt = sanitizeAmount(cleaned.slice(colonIdx + 1).trim());
          if (amt > 0) {
            bigExpenses.push({
              id: `csv-${dateKey}-${idx}`,
              amount: amt,
              note: itemNote.slice(0, 120),
              source: isShop ? 'shop' : 'self',
            });
          }
        }
      });
    }

    if (bigExpenses.length === 0 && bigExpTotalCol > 0) {
      bigExpenses.push({
        id: `csv-${dateKey}-0`,
        amount: bigExpTotalCol,
        note: 'Bada Kharch',
        source: 'self',
      });
    }

    const isTue = isTuesdayDate(dateKey);
    let isHolidayOverride: boolean | undefined;
    if (status === 'chhutti' && !isTue) {
      isHolidayOverride = true;
    } else if (status === 'logged' && isTue) {
      isHolidayOverride = false;
    }

    const entry: DayEntry = {
      date: dateKey,
      cash,
      online,
      shopSetAside,
      dayExpense,
      bigExpenses,
      note,
      ...(typeof isHolidayOverride === 'boolean' ? { isHolidayOverride } : {}),
    };

    if (hasEntryValues(entry) || typeof isHolidayOverride === 'boolean') {
      entries[dateKey] = entry;
    }
  }

  const count = Object.keys(entries).length;
  if (count === 0) {
    return { ok: false, error: 'Is CSV mein koi din ka data nahi mila.' };
  }

  return { ok: true, entries, count };
}

export function buildMonthlyWhatsAppSummary(summary: MonthSummary): string {
  const lines = [
    `*Mera Hisab — ${MONTH_NAMES[summary.month]} ${summary.year}*`,
    `Kaam ke din: ${summary.loggedDays} | Chhutti: ${summary.holidayDays}`,
    `Total Kamai: ${formatINR(summary.totalIncome)} (Cash ${formatINR(summary.cash)} + Online ${formatINR(summary.online)})`,
    `Shop Alag: ${formatINR(summary.shopSetAside)}${
      summary.shopFundSpent > 0
        ? ` (Kharch ${formatINR(summary.shopFundSpent)}, Shop Fund Bacha ${formatINR(summary.shopFundBalance)})`
        : ''
    }`,
    `Din Kharch: ${formatINR(summary.dayExpense)} | Bada Kharch: ${formatINR(summary.bigExpenseTotal)}`,
    `*Jeb Mein Bacha (Self): ${formatINR(summary.selfAmount)}*`,
  ];

  if (summary.loggedDays > 0) {
    lines.push(`Roz ki Average Kamai: ${formatINR(summary.avgDailyIncome)}`);
  }
  if (summary.bestDay) {
    lines.push(
      `Sabse Achha Din: ${formatShortDate(summary.bestDay.date)} (${formatINR(summary.bestDay.totalIncome)})`
    );
  }

  return lines.join('\n');
}

export function buildMonthCsv(
  year: number,
  monthIndex: number,
  entries: Record<string, DayEntry>
): string {
  const days = getDaysInMonth(year, monthIndex);
  const header = [
    'Tarikh',
    'Din',
    'Status',
    'Cash Kamai',
    'Online Kamai',
    'Total Kamai',
    'Shop Alag',
    'Din Kharch',
    'Bada Kharch',
    'Jeb Mein Bacha',
    'Bada Kharch Details',
    'Note',
  ];

  const rows: string[][] = [header];
  const summary = calculateMonthSummary(year, monthIndex, entries);

  for (let d = 1; d <= days; d++) {
    const key = formatDateKey(year, monthIndex, d);
    const entry = entries[key];
    const totals = calculateDayTotals(key, entry);
    const dow = WEEKDAY_FULL[getDayOfWeek(year, monthIndex, d)];
    const status = totals.isHoliday ? 'Chhutti' : totals.hasData ? 'Logged' : '-';
    const bigDetails = (entry?.bigExpenses ?? [])
      .map((b) => {
        const tag = normalizeBigExpenseSource(b.source) === 'shop' ? ' [Shop]' : '';
        return `${b.note || 'Bada Kharch'}${tag}: ${b.amount}`;
      })
      .join(' | ');

    rows.push([
      key,
      dow,
      status,
      String(totals.cash),
      String(totals.online),
      String(totals.totalIncome),
      String(totals.shopSetAside),
      String(totals.dayExpense),
      String(totals.bigExpenseTotal),
      String(totals.selfAmount),
      bigDetails,
      entry?.note ?? '',
    ]);
  }

  rows.push([
    'TOTAL',
    `${MONTH_NAMES[monthIndex]} ${year}`,
    `${summary.loggedDays} din`,
    String(summary.cash),
    String(summary.online),
    String(summary.totalIncome),
    String(summary.shopSetAside),
    String(summary.dayExpense),
    String(summary.bigExpenseTotal),
    String(summary.selfAmount),
    `${summary.bigExpenseCount} items`,
    '',
  ]);

  return rows
    .map((cols) =>
      cols
        .map((c) => {
          const escaped = String(c).replace(/"/g, '""');
          return /[",\n]/.test(escaped) ? `"${escaped}"` : escaped;
        })
        .join(',')
    )
    .join('\n');
}
