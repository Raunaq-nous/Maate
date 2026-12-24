// ============================================
// Maate Web — Plain names for kinds of papers and events
// ============================================

const PAPERS: Record<string, string> = {
  LAB_REPORT: 'Lab Report',
  PRESCRIPTION: 'Prescription',
  IMAGING: 'Scan',
  DISCHARGE_SUMMARY: 'Discharge summary',
  VACCINATION: 'Vaccination',
  INSURANCE: 'Insurance',
  REFERRAL: 'Referral',
  CONSENT_FORM: 'Consent form',
  DOCTOR_NOTE: 'Doctor’s note',
  OTHER: 'Paper',
};

export const paperKind = (type?: string | null) =>
  (type && PAPERS[type]) ||
  (type ? type.charAt(0) + type.slice(1).toLowerCase().replace(/_/g, ' ') : 'Paper');

const MEALS: Record<string, string> = {
  BEFORE_MEAL: 'before a meal',
  AFTER_MEAL: 'after a meal',
  WITH_MEAL: 'with a meal',
  EMPTY_STOMACH: 'on an empty stomach',
};
/** Empty for ANY, so nothing is said when there is nothing to say. */
export const mealWords = (relation?: string | null) => (relation && MEALS[relation]) || '';

export const sentence = (word: string) => word.charAt(0) + word.slice(1).toLowerCase();
