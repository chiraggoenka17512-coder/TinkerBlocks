# TinkerBlocks Firestore Security Specification

## 1. Data Invariants
1. A student can only read, create, update, or delete their own `/users/{userId}` document and `/users/{userId}/projects/{projectId}` documents, and only when authenticated with a verified Google account (`email_verified == true`).
2. Every `ArduinoProject` must belong to an existing parent `/users/{userId}` document (Master Gate invariant).
3. Document IDs (`userId`, `projectId`), `ownerUid`, and `id` must strictly match `^[a-zA-Z0-9_\-]+$` and never exceed 128 characters.
4. `ownerUid`, `id`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must always equal `request.time`.
5. `workspaceState` must be a native Firestore Map containing only Blockly's `blocks` and optional `variables` keys (no unvalidated shadow fields or JSON-stringified blobs).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated `get` or `list` on `/users/u1/projects`.
2. Unverified email (`email_verified: false`) attempting `create` on `/users/u1/projects/p1`.
3. Cross-user read/list/write: user `u2` reading `/users/u1/projects/p1`.
4. Identity spoofing: user `u1` creating `/users/u1/projects/p1` with `ownerUid: "u2"`.
5. Shadow field injection: creating project with extra field `isAdmin: true`.
6. Orphaned write: creating `/users/u1/projects/p1` when `/users/u1` parent document does not exist.
7. Oversized `name` (> 80 chars) or empty `name` (`""`).
8. Invalid `boardId` (`"raspberry-pi"` instead of `uno-hc05` / `nano` / `esp32-ble`).
9. Malformed `projectId` (`"../../admin"` or > 128 chars).
10. Client-forged `createdAt` or `updatedAt` timestamp not equal to `request.time`.
11. Mutating immutable `ownerUid` or `createdAt` during `update`.
12. Injecting an extra key inside `workspaceState` beyond `['blocks', 'variables']`.
