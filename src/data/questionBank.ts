import { ExamFormId, QuestionItem } from '../types';
import { COMPREHENSIVE_LISTENING } from './forms/comprehensiveListening';
import { COMPREHENSIVE_READING } from './forms/comprehensiveReading';
import { COMPREHENSIVE_USE_OF_LANGUAGE } from './forms/comprehensiveUseOfLanguage';
import { FORM_A_QUESTIONS } from './forms/formA';
import { FORM_B_QUESTIONS } from './forms/formB';
import { FORM_C_QUESTIONS } from './forms/formC';
import { FORM_D_QUESTIONS } from './forms/formD';
import { FORM_E_QUESTIONS } from './forms/formE';
import { PROGRESSIVE_FORM_EXTRAS } from './forms/progressiveExtras';

export { SCENE_IMAGES } from './questionMedia';

/**
 * Progressive CEFR Blueprint per Form (40 calibrated items/form × 5 parallel forms = 200 items)
 * PLUS 108 Comprehensive Expansion items (36 Use of Language · 36 Reading across 12 passages · 36 Listening)
 * = 308 total calibrated CEFR items across Pre-A1 to C1.
 */
function buildProgressiveForm(formId: ExamFormId, base: QuestionItem[]): QuestionItem[] {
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

export const COMPREHENSIVE_EXPANSION_BANK: QuestionItem[] = [
  ...COMPREHENSIVE_USE_OF_LANGUAGE,
  ...COMPREHENSIVE_READING,
  ...COMPREHENSIVE_LISTENING,
];

export const DEFAULT_QUESTION_BANK: QuestionItem[] = [
  ...EXAM_FORM_BANKS['Form A'],
  ...EXAM_FORM_BANKS['Form B'],
  ...EXAM_FORM_BANKS['Form C'],
  ...EXAM_FORM_BANKS['Form D'],
  ...EXAM_FORM_BANKS['Form E'],
  ...COMPREHENSIVE_EXPANSION_BANK,
];
