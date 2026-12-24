export type PageId =
  | 'login'
  | 'dashboard'
  | 'complaints'
  | 'import'
  | 'complaint_detail'
  | 'ai_intelligence'
  | 'indicators'
  | 'evidence'
  | 'payment_intel'
  | 'risk_assessment'
  | 'relationship_graph'
  | 'review_queue'
  | 'reports'
  | 'audit_logs'
  | 'user_management'
  | 'ai_settings'
  | 'system_settings'
  | 'user_profile'
  | 'copilot'
  | 'ocr_scanner'
  | 'campaigns'
  | 'semantic_search'
  | 'timeline'
  | 'phishing'
  | 'heatmap'
  | 'alerts'
  | 'report_verification'
  | 'voice_assistant';

export interface UserProfile {
  id: number;
  username: string;
  full_name: string;
  email: string | null;
  role: string;
  permissions: string[];
  is_active: boolean;
  must_change_password: boolean;
  created_at: string | null;
  last_login_at: string | null;
}

export interface ComplaintSummary {
  id: number;
  complaint_ref: string;
  title: string;
  raw_text: string;
  suspect_details: string;
  district?: string | null;
  language_detected: string;
  fraud_category: string;
  reported_loss_amount: number | null;
  reported_loss_currency: string;
  status: string;
  review_priority: string;
  ai_status: string;
  indicator_count: number;
  linked_complaints: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface DashboardStats {
  total_complaints: number;
  pending_review: number;
  escalated: number;
  dismissed: number;
  verified: number;
  unique_indicators: number;
  evidence_count: number;
  high_critical_priority: number;
  by_category: { name: string; count: number }[];
  by_priority: { name: string; count: number }[];
  by_language: { name: string; count: number }[];
}

export interface AIHealth {
  status: 'online' | 'offline';
  url: string;
  configured_model: string;
  model_available: boolean;
  installed_models: string[];
  error: string | null;
}

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}
