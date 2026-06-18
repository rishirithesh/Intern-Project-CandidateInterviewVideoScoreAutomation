// lib/llm-evaluator.ts
import type {
  AudioMetrics,
  VideoMetrics,
  EvaluationResult,
  EvaluationScores,
  CriterionScore,
  TopicDetection,
} from "@/types/evaluation";

const OLLAMA_URL = process.env.OLLAMA_URL || "http://localhost:11434";
const MODEL = "qwen2.5vl:3b";

function buildSystemPrompt(): string {
  return `You are an expert candidate evaluation AI specializing in video interview assessment.
You evaluate candidates presenting on AI/healthcare/life sciences topics.
You produce structured JSON assessments based on transcript, audio metrics, and video metrics.
You NEVER use keyword matching. You evaluate through genuine understanding of content quality.
You ALWAYS respond with valid, complete JSON and nothing else.`;
}

function buildUserPrompt(
  transcript: string,
  audioMetrics: AudioMetrics,
  videoMetrics: VideoMetrics,
  durationSeconds: number
): string {
  return `Evaluate this candidate video presentation and return a JSON assessment.

## TRANSCRIPT
${transcript || "(No transcript available)"}

## AUDIO METRICS (from Librosa/Whisper)
- Speech rate: ${audioMetrics.speech_rate_wpm} WPM
- Pitch variance: ${audioMetrics.pitch_variance} (higher = more expressive)
- Pitch mean: ${audioMetrics.pitch_mean_hz} Hz
- Energy variance: ${audioMetrics.energy_variance}
- Monotony score: ${audioMetrics.monotony_score}/10 (10 = most monotone)
- Average pause duration: ${audioMetrics.average_pause_duration}s
- Pause frequency: ${audioMetrics.pause_frequency} pauses
- Filler word count: ${audioMetrics.filler_word_count}
- Speaking consistency: ${audioMetrics.speaking_consistency}
- Total words: ${audioMetrics.total_words}

## VIDEO METRICS (from OpenCV/MediaPipe)
- Face visibility: ${videoMetrics.face_visibility_percentage}%
- Eye contact: ${videoMetrics.eye_contact_percentage}%
- Head movement score: ${videoMetrics.head_movement_score}/10
- Posture stability: ${videoMetrics.posture_stability_score}/10
- Lighting score: ${videoMetrics.lighting_score}/10
- Background quality: ${videoMetrics.background_quality_score}/10
- Distraction score: ${videoMetrics.distraction_score}/10

## DURATION
${durationSeconds} seconds (${(durationSeconds / 60).toFixed(1)} minutes)
Ideal: 3-4 minutes (180-240 seconds)

## VALID TOPICS
The candidate should be presenting on ONE of these:
1. Artificial Intelligence in Healthcare
2. Recent Innovation in Healthcare That Inspired Me
3. Future of AI in Life Sciences

## INSTRUCTIONS
1. Read the complete transcript with deep understanding
2. Identify the topic naturally from context (do NOT use keyword matching)
3. Score each criterion 0-10 based on evidence
4. Provide specific evidence for every score
5. Return ONLY valid JSON matching this exact schema

## REQUIRED JSON SCHEMA
{
  "topic_detection": {
    "topic": "string - the specific topic identified",
    "confidence": 0.0-1.0,
    "explanation": "string - why you identified this topic",
    "is_valid_topic": true/false
  },
  "scores": {
    "communication": {
      "score": 0-10,
      "evidence": "specific evidence from transcript/metrics",
      "strengths": ["strength1", "strength2"],
      "weaknesses": ["weakness1"]
    },
    "clarity_of_speech": {
      "score": 0-10,
      "evidence": "evidence based on speech rate, whisper output quality",
      "strengths": [],
      "weaknesses": []
    },
    "english_fluency": {
      "score": 0-10,
      "evidence": "evidence from sentence structure, filler count, language quality",
      "strengths": [],
      "weaknesses": []
    },
    "voice_modulation": {
      "score": 0-10,
      "evidence": "evidence from pitch_variance, energy_variance, monotony_score",
      "strengths": [],
      "weaknesses": []
    },
    "content_structure": {
      "score": 0-10,
      "evidence": "evidence of introduction, body, conclusion, logical flow",
      "strengths": [],
      "weaknesses": []
    },
    "originality": {
      "score": 0-10,
      "evidence": "evidence of unique perspectives, creativity, independent thinking",
      "strengths": [],
      "weaknesses": []
    },
    "dressing_grooming": {
      "score": 0-10,
      "evidence": "evidence from face_visibility, visual professionalism indicators",
      "strengths": [],
      "weaknesses": []
    },
    "environment_professionalism": {
      "score": 0-10,
      "evidence": "evidence from lighting_score, background_quality, distraction_score",
      "strengths": [],
      "weaknesses": []
    },
    "time_management": {
      "score": 0-10,
      "evidence": "evidence based on duration vs ideal range",
      "strengths": [],
      "weaknesses": []
    }
  },
  "overall_strengths": ["strength1", "strength2", "strength3"],
  "overall_weaknesses": ["weakness1", "weakness2"],
  "improvement_suggestions": ["suggestion1", "suggestion2", "suggestion3"],
  "communication_analysis": "2-3 sentence analysis of communication quality",
  "content_analysis": "2-3 sentence analysis of content quality and relevance"
}

Return ONLY the JSON object. No markdown, no explanation, no code blocks.`;
}

async function callOllama(
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const response = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      stream: false,
      options: {
        temperature: 0.3,
        top_p: 0.9,
        num_predict: 2000,
      },
    }),
    signal: AbortSignal.timeout(180_000),
  });

  if (!response.ok) {
    throw new Error(`Ollama error ${response.status}: ${await response.text()}`);
  }

  const data = await response.json();
  return data.message?.content || data.response || "";
}

function extractJSON(raw: string): string {
  // Remove markdown code blocks
  let cleaned = raw
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();

  // Find first { and last }
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) {
    cleaned = cleaned.slice(start, end + 1);
  }

  return cleaned;
}

function repairJSON(raw: string): string {
  let s = extractJSON(raw);

  // Fix common issues
  // Trailing commas before } or ]
  s = s.replace(/,\s*([}\]])/g, "$1");
  // Fix unquoted keys
  s = s.replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)(\s*:)/g, '$1"$2"$3');
  // Fix single quotes
  s = s.replace(/'/g, '"');
  // Truncated JSON — try to close open structures
  const opens = (s.match(/\{/g) || []).length;
  const closes = (s.match(/\}/g) || []).length;
  if (opens > closes) {
    s += "}".repeat(opens - closes);
  }
  const arrOpens = (s.match(/\[/g) || []).length;
  const arrCloses = (s.match(/\]/g) || []).length;
  if (arrOpens > arrCloses) {
    s += "]".repeat(arrOpens - arrCloses);
  }

  return s;
}

function validateParsed(parsed: unknown): parsed is Record<string, unknown> {
  if (!parsed || typeof parsed !== "object") return false;
  const p = parsed as Record<string, unknown>;
  if (!p.topic_detection || !p.scores) return false;
  const s = p.scores as Record<string, unknown>;
  const required = [
    "communication",
    "clarity_of_speech",
    "english_fluency",
    "voice_modulation",
    "content_structure",
    "originality",
    "dressing_grooming",
    "environment_professionalism",
    "time_management",
  ];
  return required.every((k) => k in s);
}

function computeTimeManagementScore(durationSeconds: number): CriterionScore {
  let score: number;
  let evidence: string;

  if (durationSeconds >= 150 && durationSeconds <= 300) {
    score = 10;
    evidence = `Excellent timing: ${(durationSeconds / 60).toFixed(1)} minutes — within ideal 2.5-5 minute range.`;
  } else if (durationSeconds >= 301 && durationSeconds <= 330) {
    score = 9;
    evidence = `Good timing: ${(durationSeconds / 60).toFixed(1)} minutes — slightly over ideal but acceptable.`;
  } else if (durationSeconds >= 331 && durationSeconds <= 360) {
    score = 8;
    evidence = `Acceptable timing: ${(durationSeconds / 60).toFixed(1)} minutes — moderately over ideal.`;
  } else if (durationSeconds >= 361 && durationSeconds <= 390) {
    score = 7;
    evidence = `Borderline timing: ${(durationSeconds / 60).toFixed(1)} minutes — over ideal range.`;
  } else if (durationSeconds >= 391 && durationSeconds <= 420) {
    score = 6;
    evidence = `Over time: ${(durationSeconds / 60).toFixed(1)} minutes — exceeded recommended range.`;
  } else if (durationSeconds >= 120 && durationSeconds < 150) {
    score = 9;
    evidence = `Short but adequate: ${(durationSeconds / 60).toFixed(1)} minutes.`;
  } else if (durationSeconds >= 90 && durationSeconds < 120) {
    score = 8;
    evidence = `Brief presentation: ${(durationSeconds / 60).toFixed(1)} minutes — below ideal.`;
  } else if (durationSeconds >= 60 && durationSeconds < 90) {
    score = 6;
    evidence = `Too short: ${(durationSeconds / 60).toFixed(1)} minutes — significantly below ideal.`;
  } else if (durationSeconds < 60) {
    score = 3;
    evidence = `Very short: ${(durationSeconds / 60).toFixed(1)} minutes — insufficient presentation length.`;
  } else {
    score = 5;
    evidence = `Exceeded maximum: ${(durationSeconds / 60).toFixed(1)} minutes — presentation ran too long.`;
  }

  return {
    score,
    evidence,
    strengths: score >= 8 ? ["Appropriate duration", "Good pacing"] : [],
    weaknesses:
      score < 7 ? ["Presentation length outside optimal range"] : [],
  };
}

function buildFallbackEvaluation(
  durationSeconds: number,
  audioMetrics: AudioMetrics,
  videoMetrics: VideoMetrics
): Partial<EvaluationScores> {
  const timeScore = computeTimeManagementScore(durationSeconds);

  // Build metric-based fallback scores
  const pitch = audioMetrics.pitch_variance || 0;
  const voiceScore = Math.min(
    10,
    Math.max(
      3,
      5 + (pitch > 100 ? 3 : pitch > 50 ? 1 : -1) - (audioMetrics.monotony_score > 7 ? 2 : 0)
    )
  );

  const fillerPenalty = Math.min(4, Math.floor(audioMetrics.filler_word_count / 5));
  const fluencyScore = Math.max(3, 8 - fillerPenalty);

  const speechRate = audioMetrics.speech_rate_wpm;
  const clarityScore = speechRate > 80 && speechRate < 180 ? 7 : speechRate > 50 ? 6 : 4;

  const faceScore = videoMetrics.face_visibility_percentage > 80 ? 8 : videoMetrics.face_visibility_percentage > 50 ? 6 : 4;
  const envScore = Math.round((videoMetrics.lighting_score + videoMetrics.background_quality_score) / 2);

  return {
    time_management: timeScore,
    voice_modulation: {
      score: voiceScore,
      evidence: `Pitch variance: ${pitch.toFixed(0)}, Monotony: ${audioMetrics.monotony_score}/10`,
      strengths: voiceScore >= 7 ? ["Vocal variety present"] : [],
      weaknesses: voiceScore < 6 ? ["Limited vocal modulation detected"] : [],
    },
    clarity_of_speech: {
      score: clarityScore,
      evidence: `Speech rate: ${speechRate} WPM (ideal: 120-160 WPM)`,
      strengths: clarityScore >= 7 ? ["Clear speech pace"] : [],
      weaknesses: clarityScore < 6 ? ["Speech rate outside optimal range"] : [],
    },
    english_fluency: {
      score: fluencyScore,
      evidence: `Filler words detected: ${audioMetrics.filler_word_count}`,
      strengths: fluencyScore >= 7 ? ["Relatively fluent delivery"] : [],
      weaknesses: fillerPenalty > 2 ? ["High filler word frequency"] : [],
    },
    dressing_grooming: {
      score: faceScore,
      evidence: `Face visible in ${videoMetrics.face_visibility_percentage}% of frames`,
      strengths: faceScore >= 7 ? ["Good camera presence"] : [],
      weaknesses: faceScore < 6 ? ["Limited face visibility"] : [],
    },
    environment_professionalism: {
      score: envScore,
      evidence: `Lighting: ${videoMetrics.lighting_score}/10, Background: ${videoMetrics.background_quality_score}/10`,
      strengths: envScore >= 7 ? ["Acceptable recording environment"] : [],
      weaknesses: envScore < 5 ? ["Poor recording conditions"] : [],
    },
  };
}

export async function evaluateWithLLM(
  transcript: string,
  audioMetrics: AudioMetrics,
  videoMetrics: VideoMetrics,
  durationSeconds: number
): Promise<EvaluationResult> {
  const systemPrompt = buildSystemPrompt();
  const userPrompt = buildUserPrompt(
    transcript,
    audioMetrics,
    videoMetrics,
    durationSeconds
  );

  let rawResponse = "";
  let parsed: unknown = null;
  let validationStatus = "failed";
  let attempts = 0;

  // Attempt 1: Direct parse
  try {
    attempts = 1;
    rawResponse = await callOllama(systemPrompt, userPrompt);
    const extracted = extractJSON(rawResponse);
    parsed = JSON.parse(extracted);
    if (validateParsed(parsed)) {
      validationStatus = "valid (attempt 1)";
    } else {
      throw new Error("Schema validation failed");
    }
  } catch {

    // Attempt 2: Regenerate with stricter prompt
    try {
      attempts = 2;
      const strictPrompt = userPrompt + "\n\nCRITICAL: Return ONLY raw JSON. No text before or after. Start with { and end with }.";
      rawResponse = await callOllama(systemPrompt, strictPrompt);
      const extracted = extractJSON(rawResponse);
      parsed = JSON.parse(extracted);
      if (validateParsed(parsed)) {
        validationStatus = "valid (attempt 2)";
      } else {
        throw new Error("Schema validation failed attempt 2");
      }
    } catch {

      // Attempt 3: Repair
      try {
        attempts = 3;
        const repaired = repairJSON(rawResponse);
        parsed = JSON.parse(repaired);
        if (validateParsed(parsed)) {
          validationStatus = "repaired (attempt 3)";
        } else {
          validationStatus = "partial (fallback applied)";
        }
      } catch {
        validationStatus = "fallback only";
        parsed = null;
      }
    }
  }

  // Extract or build scores
  const p = parsed as Record<string, unknown> | null;
  const rawScores = (p?.scores as Record<string, unknown>) || {};

  function extractCriterion(key: string): CriterionScore {
    const raw = rawScores[key] as Record<string, unknown> | undefined;
    if (!raw) return { score: 5, evidence: "Score estimated from metrics", strengths: [], weaknesses: [] };
    return {
      score: Math.max(0, Math.min(10, Number(raw.score) || 5)),
      evidence: String(raw.evidence || ""),
      strengths: Array.isArray(raw.strengths) ? raw.strengths.map(String) : [],
      weaknesses: Array.isArray(raw.weaknesses) ? raw.weaknesses.map(String) : [],
    };
  }

  const fallback = buildFallbackEvaluation(durationSeconds, audioMetrics, videoMetrics);

  const scores: EvaluationScores = {
    communication: extractCriterion("communication"),
    clarity_of_speech: rawScores.clarity_of_speech
      ? extractCriterion("clarity_of_speech")
      : fallback.clarity_of_speech!,
    english_fluency: rawScores.english_fluency
      ? extractCriterion("english_fluency")
      : fallback.english_fluency!,
    voice_modulation: rawScores.voice_modulation
      ? extractCriterion("voice_modulation")
      : fallback.voice_modulation!,
    content_structure: extractCriterion("content_structure"),
    originality: extractCriterion("originality"),
    dressing_grooming: rawScores.dressing_grooming
      ? extractCriterion("dressing_grooming")
      : fallback.dressing_grooming!,
    environment_professionalism: rawScores.environment_professionalism
      ? extractCriterion("environment_professionalism")
      : fallback.environment_professionalism!,
    time_management: fallback.time_management!, // Always computed deterministically
  };

  const totalScore = Object.values(scores).reduce((sum, c) => sum + c.score, 0);

  let finalDecision: "SELECTED" | "MANUAL REVIEW" | "REJECTED";
  if (totalScore > 70) finalDecision = "SELECTED";
  else if (totalScore >= 60) finalDecision = "MANUAL REVIEW";
  else finalDecision = "REJECTED";

  const topicRaw = p?.topic_detection as Record<string, unknown> | undefined;
  const topicDetection: TopicDetection = {
    topic: String(topicRaw?.topic || "Unable to determine topic"),
    confidence: Math.max(0, Math.min(1, Number(topicRaw?.confidence) || 0)),
    explanation: String(topicRaw?.explanation || "Topic detection inconclusive"),
    is_valid_topic: Boolean(topicRaw?.is_valid_topic ?? false),
  };

  return {
    topic_detection: topicDetection,
    scores,
    total_score: totalScore,
    max_score: 90,
    final_decision: finalDecision,
    overall_strengths: Array.isArray(p?.overall_strengths)
      ? (p.overall_strengths as unknown[]).map(String)
      : [],
    overall_weaknesses: Array.isArray(p?.overall_weaknesses)
      ? (p.overall_weaknesses as unknown[]).map(String)
      : [],
    improvement_suggestions: Array.isArray(p?.improvement_suggestions)
      ? (p.improvement_suggestions as unknown[]).map(String)
      : [],
    communication_analysis: String(p?.communication_analysis || "Analysis not available."),
    content_analysis: String(p?.content_analysis || "Analysis not available."),
    raw_ai_output: {
      system_prompt: systemPrompt,
      user_prompt: userPrompt,
      raw_response: rawResponse,
      parsed_json: parsed,
      validation_status: validationStatus,
      attempts,
    },
  };
}
