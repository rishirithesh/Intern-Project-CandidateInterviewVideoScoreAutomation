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
const MODEL = process.env.OLLAMA_MODEL || "qwen2.5vl:3b";
const USE_CPU_ONLY = process.env.OLLAMA_CPU_ONLY === "true";

function buildSystemPrompt(): string {
  return `You are a senior technical interviewer and recruiter evaluating candidate video responses.
You must behave like a hiring committee reviewer: be conservative, evidence-driven, and recruiter-grade.
Assess whether the candidate directly answered the prompt, stayed focused on topic, and demonstrated real technical understanding.
Do not award points for implied knowledge, confidence without accuracy, or keyword presence alone.
Never infer skills that are not explicitly demonstrated in the transcript.
Penalize generic, shallow, vague, repetitive, off-topic, filler-heavy, or reading-like responses.
Reduce marks for repeated pauses, very slow speech, monotone delivery, low confidence, and speech that sounds rehearsed rather than spontaneous.
Only award 9-10 when the response is exceptional: direct, accurate, strongly structured, technically sound, and supported by transcript evidence.
Most candidates should score in the 60-80 range; only outstanding candidates should be above 80.
Return only valid JSON that conforms exactly to the schema. Do not include any text outside the JSON.`;
}

function buildUserPrompt(
  transcript: string,
  audioMetrics: AudioMetrics,
  videoMetrics: VideoMetrics,
  durationSeconds: number
): string {
  return `Evaluate this candidate video presentation and return valid JSON.

TRANSCRIPT:
${transcript || "(No transcript available)"}

AUDIO METRICS:
- Speech rate: ${audioMetrics.speech_rate_wpm} WPM
- Pitch variance: ${audioMetrics.pitch_variance}
- Pitch mean: ${audioMetrics.pitch_mean_hz} Hz
- Energy variance: ${audioMetrics.energy_variance}
- Monotony score: ${audioMetrics.monotony_score}/10
- Average pause duration: ${audioMetrics.average_pause_duration}s
- Pause frequency: ${audioMetrics.pause_frequency}
- Filler word count: ${audioMetrics.filler_word_count}
- Speaking consistency: ${audioMetrics.speaking_consistency}
- Total words: ${audioMetrics.total_words}

VIDEO METRICS:
- Face visibility: ${videoMetrics.face_visibility_percentage}%
- Eye contact: ${videoMetrics.eye_contact_percentage}%
- Head movement score: ${videoMetrics.head_movement_score}/10
- Posture stability: ${videoMetrics.posture_stability_score}/10
- Lighting score: ${videoMetrics.lighting_score}/10
- Background quality: ${videoMetrics.background_quality_score}/10
- Distraction score: ${videoMetrics.distraction_score}/10

DURATION: ${durationSeconds} seconds (${(durationSeconds / 60).toFixed(1)} minutes)
Ideal duration is 3-4 minutes.

VALID TOPICS:
- Artificial Intelligence in Healthcare
- Recent Innovation in Healthcare That Inspired Me
- Future of AI in Life Sciences

INSTRUCTIONS:
1. Determine whether the candidate directly answered the actual question and remained on topic. If not, set is_valid_topic false and explain the deviation.
2. Evaluate communication conservatively: structure, clarity, professionalism, logical flow, focus, and concise expression. Do not give high communication scores simply for fluent or confident delivery.
3. Use transcript phrases and metric evidence for every score justification. Penalize repeated pauses, very slow speech, monotone delivery, low confidence, filler-heavy phrasing, and reading-like cadence.
4. Reduce marks for candidates who are off-topic, vague, overly generic, or whose response is primarily surface-level or buzzword-driven.
5. Evaluate content structure for direct relevance, technical correctness, depth, and avoidance of keyword stuffing or generic interview phrases.
6. Evaluate originality based on candidate-specific insight, concrete examples, and meaningful analysis rather than generic statements.
7. Verify technical accuracy. Penalize incorrect terminology, contradictions, unsupported claims, or false analogies.
8. If topic detection is invalid or uncertain, reduce communication and content_structure scores by at least 1-2 points and explain the deduction.
9. Map evidence to score ranges as follows:
   - 9-10: direct, accurate, deep, and evidence-based. The candidate answered the question clearly with strong technical detail and recruiter-grade reasoning.
   - 7-8: mostly correct and relevant, but with minor gaps in depth, precision, or directness.
   - 5-6: partial answer, surface-level explanation, mild off-topic drift, or noticeable vagueness.
   - 3-4: inaccurate, largely off-topic, poorly structured, or lacking sufficient substantive content.
   - 0-2: failed to answer the question, confused, irrelevant, or impossible to evaluate.
10. Only award top-tier scores when explicit transcript evidence shows direct relevance and accurate concept explanation.
11. Return only valid JSON matching the schema below. Do not include any text outside the JSON.

REQUIRED JSON SCHEMA:
{
  "topic_detection": {
    "topic": "string",
    "confidence": 0.0-1.0,
    "explanation": "string",
    "is_valid_topic": true/false
  },
  "scores": {
    "communication": {
      "score": 0-10,
      "evidence": "string",
      "strengths": ["string"],
      "weaknesses": ["string"]
    },
    "clarity_of_speech": {
      "score": 0-10,
      "evidence": "string",
      "strengths": ["string"],
      "weaknesses": ["string"]
    },
    "english_fluency": {
      "score": 0-10,
      "evidence": "string",
      "strengths": ["string"],
      "weaknesses": ["string"]
    },
    "voice_modulation": {
      "score": 0-10,
      "evidence": "string",
      "strengths": ["string"],
      "weaknesses": ["string"]
    },
    "content_structure": {
      "score": 0-10,
      "evidence": "string",
      "strengths": ["string"],
      "weaknesses": ["string"]
    },
    "originality": {
      "score": 0-10,
      "evidence": "string",
      "strengths": ["string"],
      "weaknesses": ["string"]
    },
    "dressing_grooming": {
      "score": 0-10,
      "evidence": "string",
      "strengths": ["string"],
      "weaknesses": ["string"]
    },
    "environment_professionalism": {
      "score": 0-10,
      "evidence": "string",
      "strengths": ["string"],
      "weaknesses": ["string"]
    },
    "time_management": {
      "score": 0-10,
      "evidence": "string",
      "strengths": ["string"],
      "weaknesses": ["string"]
    }
  },
  "overall_strengths": ["string"],
  "overall_weaknesses": ["string"],
  "improvement_suggestions": ["string"],
  "communication_analysis": "string",
  "content_analysis": "string"
}`;
}

async function callOllama(
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  console.log('[llm-evaluator] callOllama: sending request to Ollama', { model: MODEL, url: OLLAMA_URL });
  
  try {
    // Ollama request body
    const requestBody = {
      model: MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      stream: false,
      options: {
        temperature: 0.0, // Deterministic scoring: same score on re-evaluation
        top_p: 0.9,
        num_predict: 2000,
        repetition_penalty: 1.1,
        // Disable GPU inference if environment variable is set to avoid timeouts
        ...(USE_CPU_ONLY && { numa: false, num_thread: 4 }),
      },
    };

    const response = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(120_000), // 2 min timeout
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Ollama HTTP ${response.status}: ${error.slice(0, 200)}`);
    }

    const data = await response.json();
    console.log('[llm-evaluator] callOllama: received response');
    
    const content = 
      data.message?.content ||
      data.response ||
      data.output?.[0]?.content ||
      "";
    
    if (!content.trim()) {
      throw new Error("Ollama returned empty response");
    }
    
    return content;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('[llm-evaluator] callOllama error:', msg);
    throw error;
  }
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
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return {
      score: 0,
      evidence: "Duration unavailable or could not be determined from the video analysis.",
      strengths: [],
      weaknesses: ["Unable to compute time management without a valid duration."],
    };
  }

  const minutes = (durationSeconds / 60).toFixed(1);
  let score: number;
  let evidence: string;

  if (durationSeconds <= 30) {
    score = 2;
    evidence = `Very brief presentation: ${minutes} minutes — insufficient time for a complete interview.`;
  } else if (durationSeconds <= 60) {
    score = 3;
    evidence = `Very short presentation: ${minutes} minutes — content is likely rushed and incomplete.`;
  } else if (durationSeconds <= 120) {
    score = 5;
    evidence = `Short presentation: ${minutes} minutes — the interview is brief and may miss important detail.`;
  } else if (durationSeconds <= 180) {
    score = 7;
    evidence = `Below optimal length: ${minutes} minutes — some good coverage but limited depth.`;
  } else if (durationSeconds <= 240) {
    score = 9;
    evidence = `Good presentation length: ${minutes} minutes — likely enough time for clear coverage and depth.`;
  } else if (durationSeconds <= 480) {
    score = 8;
    evidence = `Long presentation: ${minutes} minutes — generally thorough but focus must be maintained.`;
  } else {
    score = 5;
    evidence = `Very long presentation: ${minutes} minutes — could exceed ideal attention span and introduce drift.`;
  }

  return {
    score,
    evidence,
    strengths: score >= 8 ? ["Good pacing", "Sufficient time to cover the topic"] : [],
    weaknesses: score <= 5 ? ["Duration outside the optimal range"] : [],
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
  const pausePenalty = Math.min(4, Math.floor(audioMetrics.pause_frequency / 4) + (audioMetrics.average_pause_duration > 1.5 ? 1 : 0));
  const confidencePenalty = audioMetrics.speaking_consistency < 5 ? 1 : 0;
  const monotonyPenalty = audioMetrics.monotony_score > 7 ? 2 : audioMetrics.monotony_score > 5 ? 1 : 0;

  const voiceScore = Math.min(
    8,
    Math.max(
      2,
      4 + (pitch > 120 ? 2 : pitch > 60 ? 1 : 0) - monotonyPenalty - confidencePenalty
    )
  );

  const fillerPenalty = Math.min(5, Math.floor(audioMetrics.filler_word_count / 4));
  const fluencyScore = Math.max(2, 7 - fillerPenalty - confidencePenalty - (pausePenalty > 1 ? 1 : 0));

  const speechRate = audioMetrics.speech_rate_wpm;
  const clarityScore = speechRate >= 100 && speechRate <= 160 ? 7 : speechRate >= 80 && speechRate <= 180 ? 6 : 4;

  const faceScore = videoMetrics.face_visibility_percentage > 85 ? 8 : videoMetrics.face_visibility_percentage > 60 ? 6 : 3;
  const envScore = Math.round((videoMetrics.lighting_score + videoMetrics.background_quality_score) / 2);

  const communicationScore = Math.max(
    2,
    Math.round((clarityScore + fluencyScore + voiceScore) / 3) - Math.min(2, pausePenalty + confidencePenalty)
  );

  return {
    time_management: timeScore,
    communication: {
      score: communicationScore,
      evidence: `Fallback communication score derived from speech clarity (${clarityScore}), fluency (${fluencyScore}), and voice modulation (${voiceScore}).`,
      strengths: communicationScore >= 7 ? ["Basic communication strengths detected"] : [],
      weaknesses: communicationScore < 6 ? ["Fallback evaluation indicates limited communication quality"] : [],
    },
    voice_modulation: {
      score: voiceScore,
      evidence: `Pitch variance: ${pitch.toFixed(0)}, Monotony: ${audioMetrics.monotony_score}/10`,
      strengths: voiceScore >= 7 ? ["Vocal variety present"] : [],
      weaknesses: voiceScore < 6 ? ["Limited vocal modulation detected"] : [],
    },
    clarity_of_speech: {
      score: clarityScore,
      evidence: `Speech rate: ${speechRate} WPM (ideal: 90-170 WPM)`,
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

  // Quick Ollama health-check: if the service is unreachable or the endpoint
  // is not present, fall back to metric-based evaluation.
  // Note: older/newer Ollama versions may not expose `/api/info`; use `/api/tags`.
  try {
    const ping = await fetch(`${OLLAMA_URL}/api/tags`, { method: "GET", signal: AbortSignal.timeout(3000) });
    if (!ping.ok) {
      throw new Error(`Ollama ping failed: ${ping.status}`);
    }
  } catch (err) {
    // Build fallback-only EvaluationResult
    const fallback = buildFallbackEvaluation(durationSeconds, audioMetrics, videoMetrics);
    const scores: EvaluationScores = {
      communication: fallback.communication || { score: 5, evidence: "Fallback metrics used", strengths: [], weaknesses: [] },
      clarity_of_speech: fallback.clarity_of_speech!,
      english_fluency: fallback.english_fluency!,
      voice_modulation: fallback.voice_modulation!,
      content_structure: fallback.content_structure || { score: 5, evidence: "Fallback metrics used", strengths: [], weaknesses: [] },
      originality: fallback.originality || { score: 5, evidence: "Fallback metrics used", strengths: [], weaknesses: [] },
      dressing_grooming: fallback.dressing_grooming!,
      environment_professionalism: fallback.environment_professionalism!,
      time_management: fallback.time_management!,
    } as EvaluationScores;

    const totalScore = Object.values(scores).reduce((s, c) => s + c.score, 0);
    let finalDecision: "SELECTED" | "MANUAL REVIEW" | "REJECTED";
    if (totalScore > 70) finalDecision = "SELECTED";
    else if (totalScore >= 60) finalDecision = "MANUAL REVIEW";
    else finalDecision = "REJECTED";

    return {
      topic_detection: {
        topic: "Unavailable (offline fallback)",
        confidence: 0,
        explanation: "Ollama unavailable — used metric-only fallback",
        is_valid_topic: false,
      },
      scores,
      total_score: totalScore,
      max_score: 90,
      final_decision: finalDecision,
      overall_strengths: [],
      overall_weaknesses: [],
      improvement_suggestions: [],
      communication_analysis: "Model unavailable — metric-only analysis provided.",
      content_analysis: "Model unavailable — metric-only analysis provided.",
      raw_ai_output: {
        system_prompt: systemPrompt,
        user_prompt: userPrompt,
        raw_response: "",
        parsed_json: null,
        validation_status: "offline-fallback",
        attempts: 0,
      },
    };
  }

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
    if (!raw) {
      return { score: 4, evidence: "Score estimated from metrics due to missing model output", strengths: [], weaknesses: ["Missing explicit score from model evaluation"] };
    }
    const scoreValue = Number(raw.score);
    const score = Number.isFinite(scoreValue)
      ? Math.max(0, Math.min(10, scoreValue))
      : 5;
    return {
      score,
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

  const topicRaw = p?.topic_detection as Record<string, unknown> | undefined;
  const topicDetection: TopicDetection = {
    topic: String(topicRaw?.topic || "Unable to determine topic"),
    confidence: Math.max(0, Math.min(1, Number(topicRaw?.confidence) || 0)),
    explanation: String(topicRaw?.explanation || "Topic detection inconclusive"),
    is_valid_topic: Boolean(topicRaw?.is_valid_topic ?? false),
  };

  const adjustedScores = { ...scores };
  const topicPenalty = !topicDetection.is_valid_topic || topicDetection.confidence < 0.6;
  if (topicPenalty) {
    adjustedScores.communication = {
      ...adjustedScores.communication,
      score: Math.max(0, adjustedScores.communication.score - 1),
      weaknesses: [
        ...adjustedScores.communication.weaknesses,
        "Topic relevance was weak or uncertain, reducing communication score.",
      ],
    };
    adjustedScores.content_structure = {
      ...adjustedScores.content_structure,
      score: Math.max(0, adjustedScores.content_structure.score - 2),
      weaknesses: [
        ...adjustedScores.content_structure.weaknesses,
        "Weak topic relevance or off-topic details reduced content structure score.",
      ],
    };
    adjustedScores.originality = {
      ...adjustedScores.originality,
      score: Math.max(0, adjustedScores.originality.score - 1),
      weaknesses: [
        ...adjustedScores.originality.weaknesses,
        "Topic uncertainty reduced the originality score.",
      ],
    };
  }

  const totalScore = Object.values(adjustedScores).reduce((sum, c) => sum + c.score, 0);

  let finalDecision: "SELECTED" | "MANUAL REVIEW" | "REJECTED";
  if (totalScore > 75) finalDecision = "SELECTED";
  else if (totalScore >= 60) finalDecision = "MANUAL REVIEW";
  else finalDecision = "REJECTED";

  return {
    topic_detection: topicDetection,
    scores: adjustedScores,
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
