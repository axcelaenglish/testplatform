import { ExamFormId, QuestionItem } from '../types';
import { FORM_A_QUESTIONS } from './forms/formA';
import { FORM_B_QUESTIONS } from './forms/formB';
import { FORM_C_QUESTIONS } from './forms/formC';
import { FORM_D_QUESTIONS } from './forms/formD';
import { FORM_E_QUESTIONS } from './forms/formE';
import { PROGRESSIVE_FORM_EXTRAS } from './forms/progressiveExtras';

export { SCENE_IMAGES } from './questionMedia';

/**
 * Progressive CEFR Blueprint per Form (40 calibrated items/form × 5 parallel forms = 200 unique items):
 * - Pre-A1 (6 items): 3 Listening + 3 Reading (pure everyday comprehension)
 * - A1     (6 items): 3 Listening + 2 Reading + 1 Foundation Grammar/Vocab
 * - A2     (6 items): 2 Listening + 2 Reading + 2 Grammar & Vocab
 * - B1     (6 items): 2 Listening + 2 Reading + 2 Use of English (Grammar & Vocab)
 * - B2     (8 items): 2 Listening + 2 Reading + 4 Use of English (Grammar, Collocations, Word Formation)
 * - C1     (8 items): 2 Listening + 2 Reading + 4 Use of English (Advanced Grammar, Register, Idioms)
 */
function buildProgressiveForm(formId: ExamFormId, base: QuestionItem[]): QuestionItem[] {
  // Remove Pre-A1 UoE (replaced by +1 Listening & +1 Reading) and the 2nd A1 UoE (replaced by +1 Listening)
  const filteredBase = base.filter((q) => {
    if (q.tier === 'Pre-A1' && q.skill === 'use_of_english') return false;
    if (q.tier === 'A1' && q.skill === 'use_of_english' && q.id.endsWith('-u2')) return false;
    return true;
  });

  const extras = PROGRESSIVE_FORM_EXTRAS.filter((q) => q.formId === formId);
  return [...filteredBase, ...extras];
}

export const EXAM_FORM_BANKS: Record<ExamFormId, QuestionItem[]> = {
  'Form A': buildProgressiveForm('Form A', FORM_A_QUESTIONS),
  'Form B': buildProgressiveForm('Form B', FORM_B_QUESTIONS),
  'Form C': buildProgressiveForm('Form C', FORM_C_QUESTIONS),
  'Form D': buildProgressiveForm('Form D', FORM_D_QUESTIONS),
  'Form E': buildProgressiveForm('Form E', FORM_E_QUESTIONS),
};

export const DEFAULT_QUESTION_BANK: QuestionItem[] = [
  ...EXAM_FORM_BANKS['Form A'],
  ...EXAM_FORM_BANKS['Form B'],
  ...EXAM_FORM_BANKS['Form C'],
  ...EXAM_FORM_BANKS['Form D'],
  ...EXAM_FORM_BANKS['Form E'],
];
