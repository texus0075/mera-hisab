import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthCsv,
  buildMonthlyWhatsAppSummary,
  calculateDayTotals,
  calculateMonthSummary,
  calculateYearSummary,
  createInitialSampleData,
  getBigExpensesForScope,
  isTuesdayDate,
  parseBackupJson,
  parseLedgerCsv,
  shiftDateKey,
} from './ledger';
import type { DayEntry } from '../types/ledger';

test('isTuesdayDate accurately identifies every Tuesday (Mangalwar)', () => {
  assert.equal(isTuesdayDate('2026-11-03'), true);
  assert.equal(isTuesdayDate('2026-11-10'), true);
  assert.equal(isTuesdayDate('2026-11-17'), true);
  assert.equal(isTuesdayDate('2026-11-24'), true);

  assert.equal(isTuesdayDate('2026-11-01'), false);
  assert.equal(isTuesdayDate('2026-11-02'), false);
  assert.equal(isTuesdayDate('2026-11-04'), false);
  assert.equal(isTuesdayDate('2026-11-29'), false);
});

test('shiftDateKey moves cleanly across days, month boundaries, and year boundaries', () => {
  assert.equal(shiftDateKey('2026-11-12', 1), '2026-11-13');
  assert.equal(shiftDateKey('2026-11-12', -1), '2026-11-11');
  assert.equal(shiftDateKey('2026-11-30', 1), '2026-12-01');
  assert.equal(shiftDateKey('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDateKey('2026-01-01', -1), '2025-12-31');
});

test('calculateDayTotals separates Self Bada Kharch vs Shop Fund Bada Kharch accurately', () => {
  const entry: DayEntry = {
    date: '2026-11-12',
    cash: 1200,
    online: 800,
    shopSetAside: 500,
    dayExpense: 150,
    bigExpenses: [
      { id: 'b1', amount: 250, note: 'Bijli', source: 'self' },
      { id: 'b2', amount: 300, note: 'Cream/Blade', source: 'shop' },
    ],
  };

  const totals = calculateDayTotals('2026-11-12', entry);
  assert.equal(totals.totalIncome, 2000);
  assert.equal(totals.selfBigExpenseTotal, 250);
  assert.equal(totals.shopFundSpent, 300);
  assert.equal(totals.bigExpenseTotal, 550);
  // Self Amount (Cash only) = 1200 - 500 (Shop Alag) - 150 (Din Kharch) - 250 (Self Bada Kharch) = 300
  assert.equal(totals.selfAmount, 300);
});

test('calculateDayTotals keeps Online separate so Shop Alag only deducts from Cash (200 Cash + 70 Online - 40 Shop = 160)', () => {
  const totals = calculateDayTotals('2026-12-05', {
    date: '2026-12-05',
    cash: 200,
    online: 70,
    shopSetAside: 40,
    dayExpense: 0,
    bigExpenses: [],
  });
  assert.equal(totals.totalIncome, 270);
  assert.equal(totals.selfAmount, 160);
});

test('calculateDayTotals handles negative selfAmount honestly when expenses exceed income', () => {
  const entry: DayEntry = {
    date: '2026-11-13',
    cash: 300,
    online: 0,
    shopSetAside: 100,
    dayExpense: 50,
    bigExpenses: [{ id: 'b1', amount: 500, note: 'Machine repair', source: 'self' }],
  };

  const totals = calculateDayTotals('2026-11-13', entry);
  assert.equal(totals.totalIncome, 300);
  assert.equal(totals.selfAmount, -350);
});

test('Tuesday defaults to holiday and supports manual working-day override', () => {
  const defaultTue = calculateDayTotals('2026-11-10');
  assert.equal(defaultTue.isTuesday, true);
  assert.equal(defaultTue.isHoliday, true);

  const workedTue = calculateDayTotals('2026-11-10', {
    date: '2026-11-10',
    cash: 500,
    online: 200,
    shopSetAside: 200,
    dayExpense: 50,
    bigExpenses: [],
    isHolidayOverride: false,
  });
  assert.equal(workedTue.isTuesday, true);
  assert.equal(workedTue.isHoliday, false);
  assert.equal(workedTue.selfAmount, 250);
});

test('calculateMonthSummary and calculateYearSummary compute Shop Fund balance, best day, and avg income', () => {
  const entries: Record<string, DayEntry> = {
    '2026-01-05': {
      date: '2026-01-05',
      cash: 1000,
      online: 500,
      shopSetAside: 300,
      dayExpense: 100,
      bigExpenses: [{ id: 'x1', amount: 200, note: 'Saman', source: 'shop' }],
    },
    '2026-11-12': {
      date: '2026-11-12',
      cash: 2000,
      online: 1000,
      shopSetAside: 800,
      dayExpense: 200,
      bigExpenses: [{ id: 'x2', amount: 400, note: 'Rent', source: 'self' }],
    },
  };

  const jan = calculateMonthSummary(2026, 0, entries);
  assert.equal(jan.totalIncome, 1500);
  assert.equal(jan.shopSetAside, 300);
  assert.equal(jan.shopFundSpent, 200);
  assert.equal(jan.shopFundBalance, 100);
  assert.equal(jan.selfAmount, 600); // 1000 - 300 - 100
  assert.equal(jan.avgDailyIncome, 1500);
  assert.equal(jan.bestDay?.date, '2026-01-05');

  const year = calculateYearSummary(2026, entries);
  assert.equal(year.months.length, 12);
  assert.equal(year.totalIncome, 4500);
  assert.equal(year.shopSetAside, 1100);
  assert.equal(year.shopFundSpent, 200);
  assert.equal(year.shopFundBalance, 900);
  assert.equal(year.selfAmount, 1200);
});

test('parseLedgerCsv accurately imports exported Mera Hisab salon CSV including Chhutti and Bada Kharch', () => {
  const sampleCsv = [
    'Tarikh,Din,Status,Cash Kamai,Online Kamai,Total Kamai,Shop Alag,Din Kharch,Bada Kharch,Jeb Mein Bacha,Bada Kharch Details,Note',
    '2026-11-07,Shanivar (Sat),Logged,160,0,160,40,0,0,120,,',
    '2026-11-15,Ravivar (Sun),Logged,20,30,50,0,10,350,-310,Bada Kharch: 350,',
    '2026-11-20,Shukravar (Fri),Chhutti,0,0,0,0,0,0,0,,',
    '2026-11-22,Ravivar (Sun),Logged,520,0,520,20,0,0,500,,Best Sunday',
    'TOTAL,November 2026,3 din,700,30,730,60,10,350,310,1 items,',
  ].join('\n');

  const res = parseLedgerCsv(sampleCsv);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.count, 4);
    assert.equal(res.entries['2026-11-07'].cash, 160);
    assert.equal(res.entries['2026-11-15'].bigExpenses[0].amount, 350);
    assert.equal(res.entries['2026-11-20'].isHolidayOverride, true);
    assert.equal(res.entries['2026-11-22'].note, 'Best Sunday');

    const nov = calculateMonthSummary(2026, 10, res.entries);
    assert.equal(nov.totalIncome, 730);
    assert.equal(nov.selfAmount, 280);
    assert.equal(nov.bestDay?.date, '2026-11-22');
  }
});

test('getBigExpensesForScope filters by month or full year and sorts newest first', () => {
  const sample = createInitialSampleData(2026, 10);
  const novItems = getBigExpensesForScope(sample.entries, 2026, 10);
  assert.equal(novItems.length, 3);
  assert.ok(novItems[0].date >= novItems[1].date);

  const octItems = getBigExpensesForScope(sample.entries, 2026, 9);
  assert.equal(octItems.length, 0);
});

test('parseBackupJson validates good backups, defaults theme, and rejects corrupt input', () => {
  const sample = createInitialSampleData(2026, 10);
  const parsed = parseBackupJson(JSON.stringify(sample));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(Object.keys(parsed.data.entries).length, 6);
    assert.equal(parsed.data.settings.theme, 'light');
  }

  assert.equal(parseBackupJson('not json').ok, false);
  assert.equal(parseBackupJson(JSON.stringify({ hello: 'world' })).ok, false);
});

test('buildMonthCsv and buildMonthlyWhatsAppSummary output accurate totals', () => {
  const sample = createInitialSampleData(2026, 10);
  const csv = buildMonthCsv(2026, 10, sample.entries);
  const lines = csv.split('\n');
  assert.equal(lines.length, 32);
  assert.ok(lines[lines.length - 1].startsWith('TOTAL,November 2026'));

  const summary = calculateMonthSummary(2026, 10, sample.entries);
  const waText = buildMonthlyWhatsAppSummary(summary);
  assert.ok(waText.includes('November 2026'));
  assert.ok(waText.includes('Jeb Mein Bacha'));
});
