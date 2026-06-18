// types/evaluation.ts

export interface AudioMetrics {
  speech_rate_wpm: number;
  average_pause_duration: number;
  pause_frequency: number;
  filler_word_count: number;
  pitch_variance: number;
  pitch_mean_hz: number;
  energy_variance: number;
  energy_mean: number;
  monotony_score: number;
  speaking_consistency: number;
  total_words: number;
  audio_duration_seconds: number;
  error?: string;
}

export interface VideoMetrics {
  face_visibility_percentage: number;
  eye_contact_percentage: number;
  head_movement_score: number;
  posture_stability_score: number;
  lighting_score: number;
  background_quality_score: number;
  distraction_score: number;
  frames_analyzed: number;
  face_detected_frames: number;
  error?: string;
}

export interface PythonAnalysisResult {
  transcript: string;
  duration: number;
  detected_language?: string;
  language_probability?: number;
  audio_metrics: AudioMetrics;
  video_metrics: VideoMetrics;
  error?: string;
}

export interface CriterionScore {
  score: number; // 0-10
  evidence: string;
  strengths: string[];
  weaknesses: string[];
}

export interface TopicDetection {
  topic: string;
  confidence: number; // 0-1
  explanation: string;
  is_valid_topic: boolean;
}

export interface EvaluationScores {
  communication: CriterionScore;
  clarity_of_speech: CriterionScore;
  english_fluency: CriterionScore;
  voice_modulation: CriterionScore;
  content_structure: CriterionScore;
  originality: CriterionScore;
  dressing_grooming: CriterionScore;
  environment_professionalism: CriterionScore;
  time_management: CriterionScore;
}

export interface EvaluationResult {
  topic_detection: TopicDetection;
  scores: EvaluationScores;
  total_score: number;
  max_score: number;
  final_decision: "SELECTED" | "MANUAL REVIEW" | "REJECTED";
  overall_strengths: string[];
  overall_weaknesses: string[];
  improvement_suggestions: string[];
  communication_analysis: string;
  content_analysis: string;
  raw_ai_output: {
    system_prompt: string;
    user_prompt: string;
    raw_response: string;
    parsed_json: unknown;
    validation_status: string;
    attempts: number;
  };
}

export interface FullEvaluation {
  video_filename: string;
  processed_at: string;
  duration_seconds: number;
  transcript: string;
  detected_language?: string;
  audio_metrics: AudioMetrics;
  video_metrics: VideoMetrics;
  evaluation: EvaluationResult;
  processing_metadata: {
    python_analysis_ms: number;
    llm_evaluation_ms: number;
    total_ms: number;
  };
}
