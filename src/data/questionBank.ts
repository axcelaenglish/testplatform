import { ExamFormId, QuestionItem } from '../types';
import { FORM_A_QUESTIONS } from './forms/formA';
import { FORM_A_EXPANSION } from './forms/formAExpansion';
import { FORM_B_QUESTIONS } from './forms/formB';
import { FORM_B_EXPANSION } from './forms/formBExpansion';
import { FORM_C_QUESTIONS } from './forms/formC';
import { FORM_C_EXPANSION } from './forms/formCExpansion';
import { FORM_D_QUESTIONS } from './forms/formD';
import { FORM_D_EXPANSION } from './forms/formDExpansion';
import { FORM_E_QUESTIONS } from './forms/formE';
import { FORM_E_EXPANSION } from './forms/formEExpansion';
import { PROGRESSIVE_FORM_EXTRAS } from './forms/progressiveExtras';

export { SCENE_IMAGES } from './questionMedia';

/**
 * 5 Zero-Overlap Parallel Exam Forms (Form A – Form E):
 * Each Form contains EXACTLY 108 calibrated items spanning Pre-A1 (Beginner) → C1:
 *   - 6 Core Tiers × 18 items/tier = 108 items per Form:
 *       • 6 Listening items / tier (36 Listening per Form)
 *       • 6 Reading items / tier   (36 Reading per Form, including multi-question passages)
 *       • 6 Use of Language / tier (36 Use of Language per Form: Grammar + Vocabulary)
 *   - 5 Parallel Forms × 108 items = 540 unique zero-overlap CEFR items!
 *   - Sufficient same-level, same-skill depth within every single Form for
 *     Double-Check & Triple-Check adaptive confirmation.
 */
function buildFullParallelForm(
  formId: ExamFormId,
  base: QuestionItem[],
  expansion: QuestionItem[]
): QuestionItem[] {
  const filteredBase = base.filter((q) => {
    if (q.tier === 'Pre-A1' && q.skill === 'use_of_english') return false;
    if (q.tier === 'A1' && q.skill === 'use_of_english' && q.id.endsWith('-u2')) return false;
    return true;
  });

  const extras = PROGRESSIVE_FORM_EXTRAS.filter((q) => q.formId === formId);
  return [...filteredBase, ...extras, ...expansion].map((q) => ({
    ...q,
    formId,
  }));
}

export const EXAM_FORM_BANKS: Record<ExamFormId, QuestionItem[]> = {
  'Form A': buildFullParallelForm('Form A', FORM_A_QUESTIONS, FORM_A_EXPANSION),
  'Form B': buildFullParallelForm('Form B', FORM_B_QUESTIONS, FORM_B_EXPANSION),
  'Form C': buildFullParallelForm('Form C', FORM_C_QUESTIONS, FORM_C_EXPANSION),
  'Form D': buildFullParallelForm('Form D', FORM_D_QUESTIONS, FORM_D_EXPANSION),
  'Form E': buildFullParallelForm('Form E', FORM_E_QUESTIONS, FORM_E_EXPANSION),
};

export const DEFAULT_QUESTION_BANK: QuestionItem[] = [
  ...EXAM_FORM_BANKS['Form A'],
  ...EXAM_FORM_BANKS['Form B'],
  ...EXAM_FORM_BANKS['Form C'],
  ...EXAM_FORM_BANKS['Form D'],
  ...EXAM_FORM_BANKS['Form E'],
];
