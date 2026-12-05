export type BigExpenseSource = 'self' | 'shop';

export interface BigExpenseItem {
  id: string;
  amount: number;
  note: string;
  /** 'self' deducts from Jeb Mein Bacha (default); 'shop' deducts from Shop Fund / Galla */
  source?: BigExpenseSource;
}

export interface DayEntry {
  /** ISO date key: YYYY-MM-DD */
  date: string;
  /** Cash earned during the day */
  cash: number;
  /** Online / UPI earned during the day */
  online: number;
  /** Amount set aside for shop (Shop Alag / Shop Fund) */
  shopSetAside: number;
  /** Regular daily expense (Din Kharch) */
  dayExpense: number;
  /** Additional big expenses (100+ / 150+) linked to this date */
  bigExpenses: BigExpenseItem[];
  /** Optional short note for the day */
  note?: string;
  /**
   * Optional override for holiday status.
   * When undefined, Tuesdays (Mangalwar) default to holiday (true), other days to false.
   */
  isHolidayOverride?: boolean;
}

export interface DayTotals {
  cash: number;
  online: number;
  totalIncome: number;
  shopSetAside: number;
  dayExpense: number;
  /** All big expenses combined (self + shop) */
  bigExpenseTotal: number;
  /** Big expenses deducted from Kamai/Jeb */
  selfBigExpenseTotal: number;
  /** Big expenses deducted from Shop Fund / Galla */
  shopFundSpent: number;
  totalExpense: number;
  /** Final Jeb Mein Bacha = Total Income - Shop Set Aside - Day Expense - Self Big Expenses */
  selfAmount: number;
  hasData: boolean;
  isHoliday: boolean;
  isTuesday: boolean;
}

export interface BestDayInfo {
  date: string;
  totalIncome: number;
  selfAmount: number;
}

export interface MonthSummary {
  year: number;
  /** 0-indexed month (0 = Jan, 11 = Dec) */
  month: number;
  totalDays: number;
  loggedDays: number;
  holidayDays: number;
  cash: number;
  online: number;
  totalIncome: number;
  shopSetAside: number;
  shopFundSpent: number;
  shopFundBalance: number;
  dayExpense: number;
  bigExpenseTotal: number;
  selfBigExpenseTotal: number;
  totalExpense: number;
  selfAmount: number;
  bigExpenseCount: number;
  avgDailyIncome: number;
  bestDay: BestDayInfo | null;
}

export interface YearSummary {
  year: number;
  months: MonthSummary[];
  loggedDays: number;
  holidayDays: number;
  cash: number;
  online: number;
  totalIncome: number;
  shopSetAside: number;
  shopFundSpent: number;
  shopFundBalance: number;
  dayExpense: number;
  bigExpenseTotal: number;
  selfBigExpenseTotal: number;
  totalExpense: number;
  selfAmount: number;
  bigExpenseCount: number;
}

export type ThemeMode = 'light' | 'dark';

export interface LedgerSettings {
  /** Threshold hint for Bada Kharch (₹100 or ₹150) */
  bigExpenseThreshold: 100 | 150;
  /** UI Theme mode */
  theme: ThemeMode;
}

export interface LedgerData {
  version: 1;
  entries: Record<string, DayEntry>;
  settings: LedgerSettings;
  isSampleSeeded?: boolean;
}

export type ActiveTab = 'calendar' | 'sheet' | 'big-expenses' | 'yearly';
