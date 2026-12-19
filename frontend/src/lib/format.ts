export const CATEGORY: Record<string, { label: string; short: string; tone: 'teal' | 'amber' | 'rose' }> = {
  all_negative: { label: 'All models lean away from the disease pattern', short: 'Models agree: lower', tone: 'teal' },
  mixed: { label: 'The models give varying estimates', short: 'Models disagree', tone: 'amber' },
  all_positive: { label: 'All models lean towards the disease pattern', short: 'Models agree: higher', tone: 'rose' },
}
export const MODEL_COLORS: Record<string, string> = {
  'Logistic Regression': '#2563EB', 'Decision Tree': '#14B8A6', 'Random Forest': '#102A43', SVM: '#F59E0B', KNN: '#8B5CF6',
}
