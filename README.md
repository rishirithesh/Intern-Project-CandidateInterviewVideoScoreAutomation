# VidEval — AI-Powered Candidate Video Evaluation System

A fully offline, single-user candidate video evaluation system powered by Qwen2.5VL:3B via Ollama.

## Architecture

```
User uploads video
      ↓
/api/evaluate (Next.js API Route)
      ↓
scripts/analyze.py (Python)
  ├── MoviePy → Audio extraction → WAV
  ├── Faster-Whisper → Transcript + language detection
  ├── Librosa → Audio metrics (pitch, energy, pauses, fillers, monotony)
  └── OpenCV + MediaPipe Face Mesh → Video metrics (face, eyes, lighting, background)
      ↓
lib/llm-evaluator.ts
  └── Qwen2.5VL:3B via Ollama → Scores + evidence + reasoning
      ↓
JSON validation + retry + repair (3 attempts)
      ↓
/results page → Detailed assessment card
```

## Prerequisites

1. **Node.js 18+**
2. **Python 3.10+**
3. **Ollama** running locally with `qwen2.5vl:3b`:
   ```bash
   ollama serve
   ollama pull qwen2.5vl:3b
   ```

## Python Dependencies

```bash
pip install faster-whisper moviepy librosa numpy opencv-python mediapipe
```

## Installation

```bash
npm install
npm run dev
```

Open http://localhost:3000

## File Structure

```
video-eval/
├── app/
│   ├── page.tsx              # Upload interface + progress tracking
│   ├── results/page.tsx      # Detailed evaluation report card
│   ├── layout.tsx            # Root layout
│   ├── globals.css           # Global styles
│   └── api/evaluate/route.ts # Main API: orchestrates Python + LLM
├── lib/
│   ├── llm-evaluator.ts      # Ollama integration, retry/repair logic
│   └── python-runner.ts      # Python subprocess runner
├── scripts/
│   └── analyze.py            # Audio/video analysis pipeline
├── types/
│   └── evaluation.ts         # TypeScript interfaces
└── components/
    └── ui/
        ├── score-ring.tsx    # Circular score visualization
        └── metric-bar.tsx    # Metric progress bar
```

## Evaluation Criteria (Max 90 pts)

| # | Criterion | Score |
|---|-----------|-------|
| 1 | Communication | 0–10 |
| 2 | Clarity of Speech | 0–10 |
| 3 | English Fluency | 0–10 |
| 4 | Voice Modulation & Engagement | 0–10 |
| 5 | Content Structure | 0–10 |
| 6 | Originality | 0–10 |
| 7 | Dressing & Grooming | 0–10 |
| 8 | Environment & Professionalism | 0–10 |
| 9 | Time Management | 0–10 |

## Final Decision Thresholds

- **SELECTED**: Total > 70
- **MANUAL REVIEW**: Total 60–70
- **REJECTED**: Total < 60

## Topic Detection

Qwen2.5VL:3B reads the full transcript and determines which of 3 valid topics the candidate presented on — zero keyword matching.

## JSON Reliability

The LLM response goes through:
1. Attempt 1: Direct parse
2. Attempt 2: Strict re-prompt + parse
3. Attempt 3: Repair malformed JSON (trailing commas, unquoted keys, truncation)

Metric-based fallbacks ensure scores are always generated even if LLM fails.

## Environment Variable

```bash
OLLAMA_URL=http://localhost:11434  # default
```
