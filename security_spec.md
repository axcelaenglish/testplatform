# Security Specification — CEFR Adaptive Placement & Proficiency Platform

## 1. Data Invariants
1. **Submission Ownership & PII Isolation**: Every `/submissions/{submissionId}` document contains candidate PII (`learnerName`, `learnerEmail`). Only the authenticated owner (`resource.data.ownerId == request.auth.uid`) or a verified Admin (`axcela.english@gmail.com` with `email_verified == true`, or existing `/admins/{uid}`) may read a submission.
2. **Verified Write Gate**: All Firestore writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Submission Integrity**: Once created with `status == 'completed'` and `createdAt == request.time`, a learner can never alter their CEFR scores, transcripts, `ownerId`, or `createdAt`. Only a verified Admin may update `webhookStatus` or delete a submission.
4. **Admin-Only Question Bank & Webhook Settings**: Authenticated learners may read active questions in `/questionBank/{questionId}`, while only verified Admins can create, update, or delete questions or access `/settings/{settingId}`.
5. **No Self-Assigned Admin Roles**: `/admins/{adminUid}` denies all client writes (`create`, `update`, `delete`).
6. **Strict Schema & Size Guards**: Every string field enforces `.size()` limits verbatim from `firebase-blueprint.json`, every document ID passes `isValidId()` regex `^[a-zA-Z0-9_\-]+$`, and every array enforces bounded `.size()` and first-element type validation.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Fail with PERMISSION_DENIED)
1. **Identity Spoofing on Create**: Learner A submits `/submissions/sub_1` with `ownerId: "victim_uid"`.
2. **Ghost / Shadow Field Injection**: Learner submits `/submissions/sub_2` with extra key `isAdminOverride: true`.
3. **Unverified Email Admin Spoof**: Attacker sets email to `axcela.english@gmail.com` with `email_verified: false` and tries to list `/submissions`.
4. **PII Cross-Read**: Learner B attempts `get` on Learner A's `/submissions/sub_1`.
5. **Client-Delegated List Scrape**: Learner B attempts unfiltered `list` on `/submissions` without `where('ownerId', '==', uid)`.
6. **Terminal Score Tampering**: Learner A attempts `update` on their own completed submission to change `overallBand` from `"B1"` to `"C1"`.
7. **Timestamp Forgery**: Learner A attempts `create` on `/submissions/sub_3` with a backdated client timestamp instead of `request.time`.
8. **ID Poisoning**: Attacker attempts `create` at `/submissions/invalid..id$$$with_spaces`.
9. **Denial-of-Wallet String Bloat**: Attacker attempts `create` on `/submissions/sub_4` with `learnerName` length > 120 characters.
10. **Non-Admin Question Bank Tampering**: Regular verified learner attempts `create` or `update` on `/questionBank/q1`.
11. **Non-Admin Webhook Exfiltration**: Regular verified learner attempts `get` or `update` on `/settings/global`.
12. **Self-Promotion to Admin**: Regular verified learner attempts `create` on `/admins/{theirUid}` with `{ role: "admin" }`.
