export interface User {
  id: string;
  email: string;
  full_name: string;
  auth_provider: string;
  role: "student" | "organization" | string;
  college: string | null;
  graduation_year: number | null;
  target_role: string | null;
  experience_level: string;
  avatar_url: string | null;
  org_name?: string | null;
  org_website?: string | null;
  org_location?: string | null;
  org_description?: string | null;
  xp_points: number;
  current_streak: number;
  longest_streak: number;
  last_practice_date: string | null;
  created_at: string;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface ScoreTrendPoint {
  session_id: string;
  label: string;
  date: string;
  role_title: string;
  overall: number;
  technical: number;
  communication: number;
  clarity: number;
  confidence: number;
}

export interface RoundBreakdownPoint {
  round_type: string;
  label: string;
  average_score: number;
  sessions_count: number;
}

export interface WeakAreaItem {
  area: string;
  score: number;
  gap: number;
  recommendation: string;
  module_id: string | null;
}

export interface BadgeItem {
  id: string;
  code: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  earned: boolean;
  earned_at: string | null;
}

export interface StreakDayItem {
  date: string;
  active: boolean;
  xp_earned: number;
  activities: string[];
}

export interface AdaptiveModulePreview {
  id: string;
  title: string;
  weak_area_tag: string;
  module_type: string;
  estimated_min: number;
  xp_reward: number;
  status: string;
  description: string;
}

export interface RecentSessionItem {
  id: string;
  role_title: string;
  status: string;
  overall_score: number | null;
  technical_score: number | null;
  communication_score: number | null;
  clarity_score: number | null;
  confidence_score: number | null;
  integrity_score: number;
  created_at: string;
}

export interface DashboardSummary {
  total_sessions: number;
  average_score: number;
  score_delta: number;
  average_integrity: number;
  xp_points: number;
  level: number;
  next_level_xp: number;
  current_streak: number;
  longest_streak: number;
  modules_completed: number;
  modules_total: number;
  badges_earned: number;
  badges_total: number;
  score_trends: ScoreTrendPoint[];
  round_breakdown: RoundBreakdownPoint[];
  weak_areas: WeakAreaItem[];
  recent_sessions: RecentSessionItem[];
  adaptive_modules: AdaptiveModulePreview[];
  badges: BadgeItem[];
  streak_calendar: StreakDayItem[];
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  category: string;
  action_url: string | null;
  is_read: boolean;
  created_at: string;
}

export interface NotificationsListResponse {
  unread_count: number;
  items: NotificationItem[];
}

export interface JobDescription {
  id: string;
  title: string;
  company: string | null;
  raw_text: string;
  parsed_skills: {
    required?: string[];
    preferred?: string[];
    keywords?: string[];
  };
  difficulty: string;
  created_at: string;
}

export interface StructuredResumeData {
  contact: {
    full_name: string;
    email: string;
    phone: string;
    location: string;
    linkedin: string;
    github: string;
  };
  summary: string;
  education: Array<{
    degree: string;
    institution: string;
    year: string;
    gpa: string;
  }>;
  experience: Array<{
    role: string;
    company: string;
    duration: string;
    bullets: string[];
  }>;
  projects: Array<{
    name: string;
    tech_stack: string;
    description: string;
    bullets: string[];
  }>;
  skills: string[];
  certifications: string[];
}

export interface ResumeAnalysisFeedback {
  ats_score?: number;
  summary?: string;
  matched_keywords?: string[];
  missing_keywords?: string[];
  formatting_fixes?: string[];
  impact_suggestions?: Array<{ before: string; after: string }>;
  metrics_detected?: number;
  action_verbs_detected?: number;
  word_count?: number;
  ai_provider?: string;
}

export interface ResumeRecord {
  id: string;
  title: string;
  source_type: string;
  file_url: string | null;
  raw_text: string;
  structured_data: Partial<StructuredResumeData>;
  target_jd_id: string | null;
  ats_score: number | null;
  analysis_feedback: ResumeAnalysisFeedback;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export interface SoftSkillMetric {
  id: string;
  round_id: string;
  window_start_sec: number;
  window_end_sec: number;
  eye_contact_pct: number;
  posture_score: number;
  gesture_score: number;
  face_detected_pct: number;
  head_pose_avg: Record<string, number>;
}

export interface InterviewMessage {
  id: string;
  round_id: string;
  sender: string;
  content: string;
  speaking_wpm: number | null;
  filler_word_count: number;
  filler_words: Record<string, number>;
  duration_ms: number | null;
  created_at: string;
}

export interface ProctoringEvent {
  id: string;
  session_id: string;
  round_id: string | null;
  event_type: string;
  severity: string;
  event_metadata: Record<string, unknown>;
  occurred_at: string;
}

export interface InterviewRoundReport {
  id: string;
  round_number: number;
  round_type: string;
  status: string;
  round_score: number | null;
  subscores: Record<string, number>;
  feedback_summary: string | null;
  strengths: string[];
  improvements: string[];
  duration_sec: number;
  messages: InterviewMessage[];
}

export interface InterviewReport {
  id: string;
  role_title: string;
  status: string;
  overall_score: number | null;
  technical_score: number | null;
  communication_score: number | null;
  clarity_score: number | null;
  confidence_score: number | null;
  integrity_score: number;
  soft_skill_summary: {
    eye_contact_avg?: number;
    posture_avg?: number;
    gesture_avg?: number;
    windows_analyzed?: number;
    summary?: string;
  };
  created_at: string;
  ended_at: string | null;
  rounds: InterviewRoundReport[];
  soft_skill_timeline: SoftSkillMetric[];
  proctoring_events: ProctoringEvent[];
  actionable_tips: string[];
}

export interface CodingPrompt {
  id: string;
  title: string;
  difficulty: string;
  description: string;
  examples: Array<{ input: string; output: string }>;
  starter_code: Record<string, string>;
  test_cases: Array<{ input: string; expected: string }>;
}

export interface LiveInterviewRound {
  id: string;
  round_number: number;
  round_type: "hr" | "technical" | "managerial" | string;
  status: string;
  round_score: number | null;
  coding_prompt: CodingPrompt | null;
  messages: Array<{
    id: string;
    round_id?: string;
    sender: string;
    content: string;
    speaking_wpm?: number | null;
    filler_word_count?: number;
    filler_words?: Record<string, number>;
    created_at: string;
  }>;
}

export interface InterviewerPersona {
  id: string;
  name: string;
  agent_name: string;
  tagline: string;
  tone: string;
  accent: string;
  badge: string;
  sample_style: string;
}

export interface LiveInterviewSession {
  id: string;
  role_title: string;
  interviewer_mode?: string;
  persona?: Partial<InterviewerPersona>;
  status: string;
  current_round: number;
  integrity_score: number;
  started_at: string | null;
  rounds: LiveInterviewRound[];
  proctoring_events: Array<{
    id: string;
    event_type: string;
    severity: string;
    metadata: Record<string, unknown>;
    occurred_at: string;
  }>;
}

export interface CodeExecuteResponse {
  id: string | null;
  language: string;
  stdout: string;
  stderr: string;
  passed_tests: number;
  total_tests: number;
  runtime_ms: number;
  status: string;
  engine: string;
}

export interface OrgVacancy {
  id: string;
  title: string;
  company: string;
  location: string;
  work_mode: "remote" | "hybrid" | "onsite" | string;
  job_type: "full_time" | "internship" | string;
  required_skills: string[];
  description: string;
  apply_url: string | null;
  status: "open" | "closed" | string;
  posted_at: string;
  applicants_count: number;
  shortlisted_count: number;
  avg_match_score: number;
}

export interface OrgApplicant {
  id: string;
  job_id: string;
  job_title: string;
  student_id: string;
  student_name: string;
  student_email: string;
  student_college: string | null;
  student_graduation_year: number | null;
  match_score: number;
  readiness_tag: string;
  matched_skills: string[];
  missing_skills: string[];
  status: "applied" | "shortlisted" | "interviewing" | "rejected" | "hired" | string;
  org_notes: string;
  has_resume: boolean;
  resume_title: string | null;
  applied_at: string;
}

export interface OrgDashboardCharts {
  pipeline: Array<{ stage: string; count: number; color: string }>;
  match_distribution: Array<{ band: string; label: string; count: number }>;
  by_vacancy: Array<{ title: string; full_title: string; applicants: number; avg_match: number }>;
  skills: Array<{ skill: string; matched: number; missing: number; total: number }>;
}

export interface OrgDashboardData {
  org_name: string;
  stats: {
    total_vacancies: number;
    open_vacancies: number;
    total_applicants: number;
    shortlisted: number;
    interviewing: number;
    hired: number;
    avg_match_score: number;
  };
  charts?: OrgDashboardCharts;
  recent_vacancies: OrgVacancy[];
  top_applicants: OrgApplicant[];
}

export interface OrgResumePreview {
  application_id: string;
  student_name: string;
  student_email: string;
  match_score: number;
  resume_title: string;
  structured_data: Partial<StructuredResumeData>;
  raw_text: string;
}
