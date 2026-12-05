# Security Specification — Mera Hisab Firestore Rules

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` and `/users/{userId}/entries/{dateId}` is private to `request.auth.uid == userId` with `request.auth.token.email_verified == true`. No cross-user reads or writes are permitted.
2. **Master Gate**: Every write or single-doc read on `/users/{userId}/entries/{dateId}` verifies the parent `/users/{userId}` document exists and belongs to `request.auth.uid`.
3. **Strict Schema & Bounded Sizes**: All string fields enforce `.size()` bounds; `bigExpenses` array is capped at `<= 30` items; monetary fields must be numbers between `0` and `10000000`; `date` must match `^\d{4}-\d{2}-\d{2}$` and equal `{dateId}`.
4. **Immutability & Server Timestamps**: `ownerId`, `date`, and `createdAt` are immutable after create. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
5. **No Shadow Fields**: `hasAll` + `hasOnly` on create and `affectedKeys().hasOnly(...)` on update block any extra fields.

## 2. The Dirty Dozen Adversarial Payloads
1. **Unauthenticated read/write**: `auth: null` reading `/users/u1/entries/2026-11-12` -> `PERMISSION_DENIED`.
2. **Unverified email write**: `auth.token.email_verified: false` creating `/users/u1` -> `PERMISSION_DENIED`.
3. **Cross-user read**: `u2` reading `/users/u1` or `/users/u1/entries/2026-11-12` -> `PERMISSION_DENIED`.
4. **Identity spoofing**: `u1` creating `/users/u1/entries/2026-11-12` with `ownerId: "u2"` -> `PERMISSION_DENIED`.
5. **Shadow field injection**: `u1` updating `/users/u1` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Immutable field tampering**: `u1` updating `createdAt` or `ownerId` on existing entry -> `PERMISSION_DENIED`.
7. **Forged client timestamp**: `u1` creating entry with backdated `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
8. **Path ID poisoning**: `u1` creating entry with invalid `{dateId}` like `"bad-id-1234567890"` -> `PERMISSION_DENIED`.
9. **Orphaned subcollection write**: `u1` creating `/users/u1/entries/2026-11-12` when parent `/users/u1` does not exist -> `PERMISSION_DENIED`.
10. **Value poisoning (type/range)**: `u1` updating `cash: -500` or `cash: "1000"` -> `PERMISSION_DENIED`.
11. **Array DoW overflow**: `u1` writing `bigExpenses` with `31` elements -> `PERMISSION_DENIED`.
12. **Unbounded string DoW**: `u1` writing `note` with 500 characters (`> 200`) -> `PERMISSION_DENIED`.
