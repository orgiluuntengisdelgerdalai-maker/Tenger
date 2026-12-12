# Security Specification (`firestore.rules`)

## 1. Data Invariants
- Global default-deny rule rejects all unmatched paths (`match /{document=**} { allow read, write: if false; }`).
- `/cache/{docId}` only permits document ID `latest` (`docId == 'latest'`), `list` is disabled, `delete` is disabled.
- `/cache/latest` documents MUST contain exact keys `['stations', 'avgAqi', 'level', 'updatedAt']`, `updatedAt == request.time`, `avgAqi` integer `0..1000`, `level` in the 6 Mongolian AQI categories, and `stations` list length `0..50` with strict per-station schema validation on `stations[0]`.
- `/cache/latest` updates require `isValidCacheLatest(incoming())`, exact `affectedKeys().hasOnly(...)`, and a 9-minute cooldown from `existing().updatedAt`.
- `/readings/{readingId}` documents are append-only (`update` and `delete` disabled), MUST have valid IDs, exact keys `['avgAqi', 'level', 'stationCount', 'at']`, `at == request.time`, integer `avgAqi` `0..1000`, `stationCount` `0..50`, and bounded queries (`limit <= 144` + timestamp range on `at`).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Shadow field on `cache/latest`: `{ stations: [], avgAqi: 42, level: 'Сайн', updatedAt: serverTimestamp(), cleanest3: [] }`
2. Forged past timestamp on `cache/latest`: `{ stations: [], avgAqi: 42, level: 'Сайн', updatedAt: new Date('2020-01-01') }`
3. Wrong document ID in `cache`: `cache/malicious`
4. Oversized `stations` array (> 50 items) in `cache/latest`
5. Invalid AQI level string in `cache/latest`: `level: 'Custom'`
6. Negative or float `avgAqi` (`-5` or `42.5`)
7. Oversized `station.name` (> 120 chars) inside `stations[0]`
8. Delete attempt on `cache/latest`
9. Shadow field on `readings`: `{ avgAqi: 42, level: 'Сайн', stationCount: 5, at: serverTimestamp(), admin: true }`
10. Forged `at` timestamp on `readings` (`at !== request.time`)
11. Update or delete attempt on existing `readings/{id}`
12. Unbounded list query on `readings` without `limit <= 144` or arbitrary collection `/users/1`
