export interface FeatureOption { value: number; label: string }
export interface FeatureMeta {
  name: string; label: string; group: string; kind: 'number' | 'choice'; help: string
  min?: number; max?: number; unit?: string; step?: number; integer?: boolean; options?: FeatureOption[]
}
export interface AgentInfo { key: string; name: string; icon: string; responsibility: string; task: string }
export interface Meta {
  features: FeatureMeta[]; urgent_symptoms: { id: string; label: string }[]; disclaimer: string
  limitations: string[]; models: string[]; agents: AgentInfo[]
}
export interface Prediction { model_name: string; predicted_class: number; estimated_probability: number }
export type Status = 'queued' | 'running' | 'completed' | 'failed' | 'needs_correction'
export interface Brief {
  id: string; date: string; status: Status; threshold: number; mean_probability: number | null
  agreement: number | null; category: string | null; models_positive: number | null; urgent: boolean
  predictions: Prediction[]; parameters: Record<string, number | null>; run_number: number; reports: number
}
export interface Contribution { feature: string; label: string; value_label: string; contribution: number }
export interface Narrative { text: string; source: string; provider?: string; model?: string; note?: string }
export interface Detail extends Omit<Brief, 'reports'> {
  urgent_symptoms: string[]; selected_model: string
  validation: { valid: boolean; errors: { field: string; label: string; code: string; message: string }[]; warnings: { field: string; message: string }[] } | null
  analysis: { reference_bands: { field: string; text: string; flag: boolean }[]; dataset_position: { field: string; label: string; text: string; unusual: boolean }[];
    patterns: { id: string; text: string }[]; flag_features: string[]; warnings: { field: string; message: string }[] } | null
  summary: { label: string; agreement: number; category: string; models_total: number; models_positive: number; models_negative: number;
    mean_probability: number; spread: number; significant_disagreement: boolean; narratives?: Record<string, Narrative> } | null
  explanation: { method: string; logistic: Contribution[]; per_model: Record<string, Contribution[]>; narrative: Narrative;
    disagreement: { models_positive: string[]; models_negative: string[]; drivers: { feature: string; label: string; gap: number }[] } | null; top_features: string[] } | null
  research: { available: boolean; limitation?: string; note?: string; entries: { id: string; title: string; summary: string; personalised: boolean;
    source: { publisher: string; title: string; url: string } }[] } | null
  failure: { agent: string; message: string } | null
  disclaimer: string; limitations: string[]
  reports: { id: string; created_at: string; size_bytes: number; url: string }[]
}
export interface AgentEvent { seq: number; run: number; agent: string; type: string; message: string; at: string; data?: Record<string, unknown> | null }
export interface Execution {
  id: number; assessment_id: string; run: number; agent_name: string; status: string; input_summary: string; output_summary: string
  execution_time: number; tool_calls: { tool: string; result: string; ms: number }[]; llm: Record<string, unknown> | null; error: string | null; created_at: string
}
export interface Progress { status: Status; run: number; events: AgentEvent[]; executions: Execution[] }
export interface ModelLab {
  trained_at: string; seed: number; threshold: number; y_test: number[]
  dataset: { name: string; n: number; n_train: number; n_test: number; no_disease: number; disease: number; split: string; cv: string; rows_with_missing_values: number }
  models: Record<string, { at_threshold: Metrics; default_threshold: Metrics; cv: Record<string, number>; roc: { fpr: number[]; tpr: number[] }; test_probabilities: number[] }>
}
export interface Metrics { accuracy: number; precision: number; recall: number; specificity: number; f1: number; roc_auc: number; confusion: { tn: number; fp: number; fn: number; tp: number } }
export interface User { id: string; name: string; email: string; created_at: string; preferences: { preferred_model?: string; default_threshold?: number }; auth_mode: string }
export interface AppConfig { auth_mode: 'local' | 'supabase'; llm: { configured: boolean; provider: string | null; model: string | null; mode: string }
  research_enabled: boolean; demo_pacing_ms: number; env: string; supabase?: { url: string; anon_key: string } }
