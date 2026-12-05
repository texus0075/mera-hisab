import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { BigExpenseItem, DayEntry, LedgerSettings, ThemeMode } from '../types/ledger';
import { hasEntryValues, normalizeBigExpenseSource, sanitizeAmount } from '../utils/ledger';

type HolidayMode = 'auto' | 'holiday' | 'working';

function toHolidayMode(override?: boolean): HolidayMode {
  if (override === true) return 'holiday';
  if (override === false) return 'working';
  return 'auto';
}

function fromHolidayMode(mode: unknown): boolean | undefined {
  if (mode === 'holiday') return true;
  if (mode === 'working') return false;
  return undefined;
}

function sanitizeBigExpensesForCloud(items: BigExpenseItem[], dateKey: string) {
  return (items ?? [])
    .slice(0, 30)
    .map((item, idx) => ({
      id: (item.id && String(item.id).trim() ? String(item.id).trim() : `bk-${dateKey}-${idx}`).slice(0, 64),
      amount: sanitizeAmount(item.amount),
      note: String(item.note ?? '').trim().slice(0, 120),
      source: normalizeBigExpenseSource(item.source),
    }))
    .filter((item) => item.amount > 0);
}

function buildUpdatePayload(entry: DayEntry) {
  return {
    cash: sanitizeAmount(entry.cash),
    online: sanitizeAmount(entry.online),
    shopSetAside: sanitizeAmount(entry.shopSetAside),
    dayExpense: sanitizeAmount(entry.dayExpense),
    bigExpenses: sanitizeBigExpensesForCloud(entry.bigExpenses, entry.date),
    note: String(entry.note ?? '').trim().slice(0, 200),
    holidayMode: toHolidayMode(entry.isHolidayOverride),
    updatedAt: serverTimestamp(),
  };
}

function buildCreatePayload(uid: string, entry: DayEntry) {
  return {
    ownerId: uid,
    date: entry.date,
    ...buildUpdatePayload(entry),
    createdAt: serverTimestamp(),
  };
}

function docToDayEntry(dateId: string, data: DocumentData): DayEntry {
  const bigExpenses: BigExpenseItem[] = Array.isArray(data.bigExpenses)
    ? data.bigExpenses
        .filter((item: unknown) => item && typeof item === 'object')
        .slice(0, 30)
        .map((item: Record<string, unknown>, idx: number) => ({
          id: typeof item.id === 'string' && item.id ? item.id.slice(0, 64) : `cld-${dateId}-${idx}`,
          amount: sanitizeAmount(item.amount),
          note: typeof item.note === 'string' ? item.note.slice(0, 120) : '',
          source: normalizeBigExpenseSource(item.source),
        }))
        .filter((item: BigExpenseItem) => item.amount > 0)
    : [];

  const isHolidayOverride = fromHolidayMode(data.holidayMode);

  return {
    date: dateId,
    cash: sanitizeAmount(data.cash),
    online: sanitizeAmount(data.online),
    shopSetAside: sanitizeAmount(data.shopSetAside),
    dayExpense: sanitizeAmount(data.dayExpense),
    bigExpenses,
    note: typeof data.note === 'string' ? data.note.slice(0, 200) : '',
    ...(typeof isHolidayOverride === 'boolean' ? { isHolidayOverride } : {}),
  };
}

export async function ensureUserProfile(
  user: User,
  fallbackSettings: LedgerSettings
): Promise<LedgerSettings> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      const bigExpenseThreshold: 100 | 150 = data.bigExpenseThreshold === 150 ? 150 : 100;
      const theme: ThemeMode = data.theme === 'dark' ? 'dark' : 'light';
      return { bigExpenseThreshold, theme };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  try {
    await setDoc(ref, {
      ownerId: user.uid,
      bigExpenseThreshold: fallbackSettings.bigExpenseThreshold === 150 ? 150 : 100,
      theme: fallbackSettings.theme === 'dark' ? 'dark' : 'light',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return fallbackSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveUserSettingsCloud(
  uid: string,
  settings: LedgerSettings
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      bigExpenseThreshold: settings.bigExpenseThreshold === 150 ? 150 : 100,
      theme: settings.theme === 'dark' ? 'dark' : 'light',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveDayEntryCloud(
  uid: string,
  entry: DayEntry,
  knownCloudDates: Set<string>
): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) return;
  const path = `users/${uid}/entries/${entry.date}`;
  const ref = doc(db, 'users', uid, 'entries', entry.date);

  if (!hasEntryValues(entry) && typeof entry.isHolidayOverride !== 'boolean') {
    if (knownCloudDates.has(entry.date)) {
      await deleteDayEntryCloud(uid, entry.date);
    }
    return;
  }

  if (knownCloudDates.has(entry.date)) {
    try {
      await updateDoc(ref, buildUpdatePayload(entry));
      return;
    } catch {
      // Fallback to checking existence if local set drifted
    }
  }

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, buildUpdatePayload(entry));
      knownCloudDates.add(entry.date);
    } else {
      await setDoc(ref, buildCreatePayload(uid, entry));
      knownCloudDates.add(entry.date);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDayEntryCloud(uid: string, dateKey: string): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
  const path = `users/${uid}/entries/${dateKey}`;
  const ref = doc(db, 'users', uid, 'entries', dateKey);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function uploadEntriesBatchToCloud(
  uid: string,
  entries: Record<string, DayEntry>,
  knownCloudDates: Set<string>
): Promise<number> {
  const validEntries = Object.values(entries).filter(
    (entry) =>
      /^\d{4}-\d{2}-\d{2}$/.test(entry.date) &&
      (hasEntryValues(entry) || typeof entry.isHolidayOverride === 'boolean')
  );

  if (validEntries.length === 0) return 0;

  let uploaded = 0;
  const chunkSize = 350;
  for (let i = 0; i < validEntries.length; i += chunkSize) {
    const chunk = validEntries.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const entry of chunk) {
      const ref = doc(db, 'users', uid, 'entries', entry.date);
      if (knownCloudDates.has(entry.date)) {
        batch.update(ref, buildUpdatePayload(entry));
      } else {
        batch.set(ref, buildCreatePayload(uid, entry));
      }
    }
    try {
      await batch.commit();
      for (const entry of chunk) {
        knownCloudDates.add(entry.date);
      }
      uploaded += chunk.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/entries`);
    }
  }

  return uploaded;
}

export async function deleteAllUserEntriesCloud(
  uid: string,
  dateKeys: string[]
): Promise<void> {
  const validDates = dateKeys.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
  if (validDates.length === 0) return;

  const chunkSize = 350;
  for (let i = 0; i < validDates.length; i += chunkSize) {
    const chunk = validDates.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const dateKey of chunk) {
      batch.delete(doc(db, 'users', uid, 'entries', dateKey));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}/entries`);
    }
  }
}

export interface CloudLedgerSnapshot {
  entries: Record<string, DayEntry>;
  cloudDateKeys: Set<string>;
}

export function subscribeUserLedger(
  uid: string,
  callbacks: {
    onEntries: (snapshot: CloudLedgerSnapshot) => void;
    onSettings: (settings: LedgerSettings) => void;
    onError: (err: unknown) => void;
  }
): () => void {
  const profilePath = `users/${uid}`;
  const entriesPath = `users/${uid}/entries`;

  const unsubProfile = onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      const bigExpenseThreshold: 100 | 150 = data.bigExpenseThreshold === 150 ? 150 : 100;
      const theme: ThemeMode = data.theme === 'dark' ? 'dark' : 'light';
      callbacks.onSettings({ bigExpenseThreshold, theme });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, profilePath);
      } catch (wrapped) {
        callbacks.onError(wrapped);
      }
    }
  );

  const entriesQuery = query(collection(db, 'users', uid, 'entries'), where('ownerId', '==', uid));
  const unsubEntries = onSnapshot(
    entriesQuery,
    (querySnap) => {
      const entries: Record<string, DayEntry> = {};
      const cloudDateKeys = new Set<string>();
      querySnap.forEach((docSnap) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(docSnap.id)) return;
        cloudDateKeys.add(docSnap.id);
        entries[docSnap.id] = docToDayEntry(docSnap.id, docSnap.data());
      });
      callbacks.onEntries({ entries, cloudDateKeys });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, entriesPath);
      } catch (wrapped) {
        callbacks.onError(wrapped);
      }
    }
  );

  return () => {
    unsubProfile();
    unsubEntries();
  };
}
