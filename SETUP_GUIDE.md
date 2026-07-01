# Video Evaluation System - Setup Guide

## Overview
This guide helps you set up and run the video evaluation system with Ollama for LLM-based scoring.

## Key Features
✅ **Deterministic Scoring** - Temperature set to 0.0 for consistent results across re-evaluations  
✅ **No Data Persistence** - All evaluations are ephemeral (no database/storage)  
✅ **Error Recovery** - Graceful fallbacks when Python analysis or LLM fails  
✅ **Clean Temp Files** - Automatic cleanup of uploaded videos and temp files  

## Prerequisites
- Node.js 18+
- Python 3.8+
- ffmpeg (for audio extraction)
- Ollama installed and running locally
- Required Python packages: `faster-whisper`, `librosa`, `opencv-python`, `mediapipe`, `moviepy`

## Quick Start

### 1. Install Dependencies
```bash
npm install
pip install -r requirements.txt  # if available, or:
pip install faster-whisper librosa opencv-python mediapipe moviepy torch
```

### 2. Start Ollama
```bash
# On Windows (if installed via installer):
# Ollama runs as a service, verify it's running:
curl http://localhost:11434/api/tags

# Or start manually:
ollama serve
```

### 3. Pull the Model
```bash
ollama pull qwen2.5vl:3b
```

### 4. Fix GPU Discovery Timeouts (IMPORTANT)

If you see errors like:
```
time=... level=WARN source=runner.go:575 msg="llama-server GPU discovery watchdog timed out"
```

**Solution**: Create `.env.local` with:
```env
OLLAMA_CPU_ONLY=true
```

This disables GPU detection and uses CPU inference instead (slower but reliable).

### 5. Start Development Server
```bash
npm run dev
```

Open http://localhost:3000

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `OLLAMA_URL` | `http://localhost:11434` | Ollama server address |
| `OLLAMA_MODEL` | `qwen2.5vl:3b` | LLM model name |
| `OLLAMA_CPU_ONLY` | `false` | Disable GPU discovery to avoid timeouts |

## How It Works

### Request Flow
1. **Video Upload** → Saved to temp file  
2. **Python Analysis** (150s timeout)
   - Audio extraction via ffmpeg
   - Transcription via Whisper
   - Audio metrics analysis (speech rate, pitch, pauses, etc.)
   - Video metrics analysis (face detection, eye contact, lighting, etc.)
3. **LLM Evaluation** (120s timeout)
   - System prompts guide scoring
   - Temperature = 0.0 → Deterministic scores
   - Returns JSON with 9 criteria scores (0-10 scale)
4. **Response** → Returns full evaluation result
5. **Cleanup** → Temp files deleted

### Scoring Guarantees
- **Deterministic**: Same video always gets same score (temperature 0.0)
- **Evidence-based**: Each score includes transcript evidence & reasoning
- **No storage**: Nothing persists (no database writes)
- **Atomic**: Each evaluation is independent

## Troubleshooting

### "Ollama error: connection refused"
```bash
# Check Ollama is running:
curl http://localhost:11434/api/tags

# Start Ollama if needed:
ollama serve
```

### "GPU discovery watchdog timed out"
```bash
# Set environment variable:
OLLAMA_CPU_ONLY=true
```

### "Python analysis timeout"
This can happen if:
- Video is too large (>1.5GB)
- ffmpeg not installed
- Python dependencies missing

Check server logs for details.

### "LLM evaluation timeout"
Usually means:
- Ollama server is slow/unresponsive
- Model not loaded in memory
- Network issues

Try restarting Ollama or using `OLLAMA_CPU_ONLY=true`

## Performance Notes
- **With GPU** (~1-2 min per video): CUDA-enabled system
- **CPU-only** (~3-5 min per video): `OLLAMA_CPU_ONLY=true`
- **Python analysis**: 30-60s depending on video length and content complexity
- **LLM scoring**: 60-90s for full analysis

## File Cleanup
All temporary files are automatically deleted after evaluation:
- ✅ Uploaded video
- ✅ Extracted audio
- ✅ Temp working files

No manual cleanup needed.

## API Endpoint

### POST `/api/evaluate`
**Request**: Multipart form data with video file
```bash
curl -F "video=@myvideo.mp4" http://localhost:3000/api/evaluate
```

**Response**: JSON with full evaluation result
```json
{
  "video_filename": "myvideo.mp4",
  "processed_at": "2026-06-25T12:00:00Z",
  "duration_seconds": 3.5,
  "transcript": "...",
  "audio_metrics": {...},
  "video_metrics": {...},
  "evaluation": {
    "topic_detection": {...},
    "scores": {
      "communication": {...},
      "clarity_of_speech": {...},
      ...
    },
    "overall_strengths": [...],
    "overall_weaknesses": [...],
    "improvement_suggestions": [...]
  },
  "processing_metadata": {
    "python_analysis_ms": 45000,
    "llm_evaluation_ms": 60000,
    "total_ms": 105000
  }
}
```

## Next Steps
- Configure Ollama for your system
- Run the dev server
- Upload a test video
- Check the evaluation results

For issues, check server logs at:
- Console output from `npm run dev`
- Browser DevTools Network tab for API responses
