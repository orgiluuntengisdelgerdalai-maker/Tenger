# Security Specification (`firestore.rules`)

## 1. Data Invariants
- Global default-deny rule rejects all unmatched paths (`match /{document=**} { allow read, write: if false; }`).
- Firebase Admin access (`isAdmin()`) is strictly bound to bootstrapped UID `HNiqeGbtO2XvjAR7mHhq7XZMbDi1`, verified owner email `orgiluuntengisdelgerdalai@gmail.com` (`email_verified == true`), or a verified user whose UID exists in `/admins/{uid}`.
- `/cache/{docId}` only permits document ID `latest` (`docId == 'latest'`), `list` is disabled. Updates must satisfy `isValidCacheLatest(incoming())` and exact `affectedKeys().hasOnly(...)`; non-admin updates enforce the 9-minute cooldown from `existing().updatedAt`, while verified admins may refresh or delete `cache/latest`.
- `/readings/{readingId}` documents are append-only (`update` disabled), MUST have valid IDs, exact keys `['avgAqi', 'level', 'stationCount', 'at']`, `at == request.time`, integer `avgAqi` `0..1000`, `stationCount` `0..50`, bounded queries (`limit <= 144`), and delete restricted to `isAdmin()`.
- `/users/{userId}` isolates PII (`email`) so `get` is restricted strictly to `isOwner(userId)` or `isAdmin()`, `list` is restricted to `isAdmin()` with `limit <= 100`, non-admins cannot set `role: 'admin'` on create or alter `role` on update, and `uid` + `createdAt` are immutable.
- `/admins/{userId}` allows only `isAdmin()` to read, create (with `grantedBy == request.auth.uid` and `createdAt == request.time`), or remove delegated admin UIDs (cannot delete root UID `HNiqeGbtO2XvjAR7mHhq7XZMbDi1`).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Shadow field on `cache/latest`: `{ stations: [], avgAqi: 42, level: 'Сайн', updatedAt: serverTimestamp(), cleanest3: [] }`
2. Forged past timestamp on `cache/latest`: `{ stations: [], avgAqi: 42, level: 'Сайн', updatedAt: new Date('2020-01-01') }`
3. Wrong document ID in `cache`: `cache/malicious`
4. Oversized `stations` array (> 50 items) in `cache/latest`
5. Non-admin delete attempt on `cache/latest` or `readings/{id}`
6. Shadow field on `readings`: `{ avgAqi: 42, level: 'Сайн', stationCount: 5, at: serverTimestamp(), admin: true }`
7. Forged `at` timestamp on `readings` (`at !== request.time`)
8. Self-assigned admin privilege by non-admin on `/users/{uid}` create (`role: 'admin'`)
9. Role escalation update by non-admin on `/users/{uid}` (`role: 'admin'`)
10. Cross-user PII read/write attempt by non-admin on `/users/{otherUid}`
11. Unverified email spoofing `orgiluuntengisdelgerdalai@gmail.com` with `email_verified: false` attempting admin actions
12. Non-admin write/read attempt on `/admins/{uid}` or unbounded `list` query on `/readings` (`limit > 144`)
