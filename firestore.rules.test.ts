/**
 * Phase 0 Payload-First Security Test Specification (Dirty Dozen)
 * Verifies all 12 adversarial attack vectors against firestore.rules invariants.
 * Run against Firebase Rules Unit Testing emulator when executing automated security suites.
 */

export interface AdversarialPayloadCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialPayloadCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Submission Create',
    operation: 'create',
    path: '/submissions/sub_spoof_1',
    auth: { uid: 'learner_a', email: 'a@example.com', email_verified: true },
    payload: { id: 'sub_spoof_1', ownerId: 'learner_b', overallBand: 'B2' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow / Ghost Field Injection',
    operation: 'create',
    path: '/submissions/sub_ghost_2',
    auth: { uid: 'learner_a', email: 'a@example.com', email_verified: true },
    payload: { id: 'sub_ghost_2', ownerId: 'learner_a', ghostAdminFlag: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified Email Admin Spoof',
    operation: 'list',
    path: '/submissions',
    auth: { uid: 'spoof_uid', email: 'axcela.english@gmail.com', email_verified: false },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Cross-User PII Read',
    operation: 'get',
    path: '/submissions/sub_owned_by_a',
    auth: { uid: 'learner_b', email: 'b@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unscoped Collection List Scrape',
    operation: 'list',
    path: '/submissions',
    auth: { uid: 'learner_b', email: 'b@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Terminal CEFR Score Tampering',
    operation: 'update',
    path: '/submissions/sub_owned_by_a',
    auth: { uid: 'learner_a', email: 'a@example.com', email_verified: true },
    payload: { overallBand: 'C1' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/submissions/sub_time_7',
    auth: { uid: 'learner_a', email: 'a@example.com', email_verified: true },
    payload: { id: 'sub_time_7', ownerId: 'learner_a', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Document ID Poisoning',
    operation: 'create',
    path: '/submissions/bad$id with spaces',
    auth: { uid: 'learner_a', email: 'a@example.com', email_verified: true },
    payload: { id: 'bad$id with spaces', ownerId: 'learner_a' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'String Boundary Exhaustion (learnerName > 120 chars)',
    operation: 'create',
    path: '/submissions/sub_bloat_9',
    auth: { uid: 'learner_a', email: 'a@example.com', email_verified: true },
    payload: { id: 'sub_bloat_9', ownerId: 'learner_a', learnerName: 'A'.repeat(200) },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Non-Admin Question Bank Write',
    operation: 'create',
    path: '/questionBank/q_inject_10',
    auth: { uid: 'learner_a', email: 'a@example.com', email_verified: true },
    payload: { id: 'q_inject_10', tier: 'B2', skill: 'reading', type: 'mcq' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Non-Admin Webhook Settings Read',
    operation: 'get',
    path: '/settings/global',
    auth: { uid: 'learner_a', email: 'a@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Admin Privilege Self-Escalation',
    operation: 'create',
    path: '/admins/learner_a',
    auth: { uid: 'learner_a', email: 'a@example.com', email_verified: true },
    payload: { email: 'a@example.com', role: 'admin' },
    expectedResult: 'PERMISSION_DENIED',
  },
];
