# VidEval / Agilisium-VidEval Project Report

## Project Summary

VidEval is a full-stack candidate video evaluation platform that combines multimedia analysis and local LLM reasoning. It allows a user to upload a candidate presentation video, analyzes the audio and video content, extracts a transcript, computes objective metrics, and uses a local generative AI model to produce a structured evaluation report.

The application is designed as a self-hosted assessment tool for candidates presenting on AI, healthcare, or life sciences topics. The system is structured to generate quantitative scores, evidence-backed observations, and a final hiring recommendation.

---

## Key Goals and Idea
    
- Provide a single-user candidate assessment workflow from video upload to final recommendation.
- Use local analysis pipelines and local model inference instead of external cloud evaluation APIs.
- Evaluate both objective signal metrics and semantic content quality.
- Output a structured JSON rubric allowing the frontend to render a polished report.
- Support evaluation across communication, speech quality, presentation professionalism, and time management.

---

## Tech Stack

### Frontend
- **Next.js 16**: React framework with app router and API route support.
- **React 19**: Client-side UI and state handling.
- **TypeScript**: Strong typing for frontend, backend, and shared models.
- **Tailwind CSS v4**: Utility-first styling.
- **React Hook Form** and **Zod**: Present as dependencies for future form validation and schema validation.

### Backend / Server
- **Next.js API route** in `app/api/evaluate/route.ts` for file upload and orchestration.
- **Node.js** runtime via Next.js.
- **Child process orchestration**: Python subprocess execution from Node.
- **TypeScript** for API route safety and shared type definitions.

### Python Analysis Pipeline
- **MoviePy**: Extracts audio tracks from uploaded video files.
- **Faster-Whisper**: Transcribes speech and detects language.
- **Librosa**: Computes audio metrics such as speech rate, pitch variance, pauses, monotony, and energy.
- **OpenCV**: Analyzes video frames.
- **MediaPipe Face Mesh**: Evaluates face visibility, eye contact, posture, lighting, and background quality.

### LLM Integration
- **Ollama** local LLM server.
- **Qwen2.5VL:3b** model for candidate evaluation.
- Uses direct HTTP calls to the Ollama chat API.

---

## Language Roles and Why TypeScript/JavaScript is the Main Language

### Primary application language
- The main application is built in **TypeScript / JavaScript**.
- This includes the frontend UI, the backend API route, shared type definitions, and the orchestration logic.
- The project is centered on **Next.js**, which uses React for the browser UI and Node-compatible server-side code for the API endpoint.

### Why TypeScript/JavaScript is used as the main language
- **Unified stack**: Next.js allows the same project to contain both frontend pages and backend API routes in one repository.
- **Developer productivity**: TypeScript provides compile-time safety and stronger typing across UI, server, and shared models.
- **Web-native execution**: The app runs directly in browsers and on a Node.js server without additional compilation targets.
- **Ecosystem**: React, Tailwind, and Next.js are industry-standard for modern web apps, making the main application easier to maintain and deploy.
- **Frontend and backend integration**: The same language can handle form submission, file upload, request orchestration, and response rendering.

### Frontend architecture
- The frontend lives in `app/page.tsx` and `app/results/page.tsx`.
- It is responsible for:
  - rendering the upload form,
  - validating video file selection,
  - displaying progress and stage indicators,
  - submitting the video via `fetch` to the API endpoint,
  - receiving and presenting the final evaluation results.
- The UI is styled with Tailwind CSS and uses React state hooks for interactivity.
- The frontend is fully client-side in the browser, while still integrated into Next.js for routing and layout.

### Backend architecture
- The backend is implemented as a Next.js API route in `app/api/evaluate/route.ts`.
- It is responsible for:
  - receiving multipart file uploads,
  - validating video input,
  - saving uploaded files to a temporary directory,
  - calling the Python analysis helper,
  - sending extracted metrics to the local LLM,
  - assembling the final JSON response.
- Backend logic is kept in TypeScript for type safety and consistency with the frontend.
- The backend also uses utility modules like `lib/python-runner.ts` and `lib/llm-evaluator.ts` to separate concerns.

### Python role and how it is used
- Python is used as a specialized analysis assistant, not as the main application language.
- The Python script is `scripts/analyze.py`.
- It is invoked from TypeScript using a subprocess call in `lib/python-runner.ts`.
- Its responsibilities include:
  - extracting audio from the video file,
  - transcribing speech into text,
  - computing detailed audio features,
  - analyzing sampled video frames,
  - evaluating visual professionalism metrics.
- The Python libraries are used because they provide mature multimedia and signal-processing tools that are difficult to replicate in pure JavaScript:
  - `moviepy` or `ffmpeg` for audio extraction,
  - `faster-whisper` for offline speech transcription,
  - `librosa` for audio feature extraction,
  - `opencv-python` for frame-level computer vision,
  - `mediapipe` for face mesh and eye/contact analysis.
- After analysis, Python prints JSON to stdout and the Node backend parses that JSON to continue the evaluation flow.

### How the two languages cooperate
- TypeScript handles orchestration, web presentation, and LLM evaluation.
- Python handles compute-intensive media analysis and produces structured metrics.
- The backend acts as a bridge: it runs Python as a helper and then uses the result in the main TypeScript evaluation pipeline.
- This hybrid approach keeps the main app in one modern web language while leveraging Python's strengths for audio/video processing.

---

## Repository Structure

- `app/page.tsx` — main upload page with drag/drop file selection and staged progress UI.
- `app/results/page.tsx` — results dashboard showing final score, topic detection, and criterion cards.
- `app/layout.tsx` — root HTML layout and metadata.
- `app/api/evaluate/route.ts` — evaluation API endpoint.
- `lib/python-runner.ts` — spawns and reads Python analysis subprocess output.
- `lib/llm-evaluator.ts` — constructs prompts, calls Ollama, parses JSON, repairs malformed outputs, and computes final evaluation objects.
- `scripts/analyze.py` — Python script responsible for audio/video analysis.
- `types/evaluation.ts` — shared TypeScript interfaces for audio metrics, video metrics, analysis results, and evaluation schema.
- `components/ui/metric-bar.tsx` — progress bar visualization component.
- `components/ui/score-ring.tsx` — circular score visualization component.

---

## Detailed Workflow

### 1. Video Upload UI

The homepage allows a user to:
- drag and drop a video file,
- click to open the file picker,
- automatically validate supported file types,
- display the selected file name and size,
- remove the selected video and choose another.

The client also simulates upload progress through six stages to give the user visual feedback during analysis.

### 2. API Request

When the user submits a video:
- the client sends the file to `/api/evaluate` as multipart form data.
- the API saves the file to a temporary location.
- the API validates file type and content.
- the API calls the Python analysis runner.

### 3. Python Multimedia Analysis

The Python pipeline performs several tasks:
- audio extraction from the video using MoviePy,
- speech transcription and language detection with Faster-Whisper,
- audio metrics extraction using Librosa (speech rate, pause duration, filler count, pitch and energy statistics, monotony, consistency),
- video frame analysis using OpenCV,
- face and visual professionalism metrics using MediaPipe Face Mesh.

The script returns its findings as JSON, which the Node backend parses and validates.

### 4. LLM Evaluation

The backend uses `lib/llm-evaluator.ts` to evaluate the candidate based on:
- transcript content,
- audio metrics,
- video metrics,
- presentation duration.

The evaluator:
- builds a system prompt for the model role,
- builds a user prompt containing transcript text and extracted metrics,
- requests the model to return only a strict JSON object.

### 5. JSON Parsing and Repair

Because models can return malformed JSON, the project includes robust handling:
- direct JSON extraction and parse,
- a second attempt with a stricter prompt,
- a repair function for common errors like trailing commas, unquoted keys, and truncated output.

If the LLM response still cannot be validated, fallback scores are computed for several criteria using deterministic audio/video metrics.

### 6. Score Aggregation and Decision

The final evaluation object includes:
- `topic_detection`, with confidence and validity,
- a `scores` object for nine criteria,
- `overall_strengths`, `overall_weaknesses`, and `improvement_suggestions`,
- `communication_analysis` and `content_analysis` text fields,
- `raw_ai_output` debugging data.

The scoring system totals up to 90 points. Final decisions are derived as:
- `SELECTED` for scores above 70,
- `MANUAL REVIEW` for 60–70,
- `REJECTED` for below 60.

### 7. Result Display

The result page loads stored evaluation data from `sessionStorage` and renders:
- an overall score ring,
- topic detection summary,
- short candidate metrics cards,
- expandable criterion cards with evidence, strengths, and weaknesses,
- an assessment recommendation badge.

---

## Evaluation Dimensions

The rubric includes nine criteria:
- Communication
- Clarity of Speech
- English Fluency
- Voice Modulation & Engagement
- Content Structure
- Originality
- Dressing & Grooming
- Environment & Professionalism
- Time Management

Additional numeric evidence includes speech rate, total words, duration, face visibility, lighting, background quality, and more.

---

## Unique Strengths

- Multi-modal evaluation: audio, video, and transcript are combined.
- Self-hosted local AI model usage via Ollama.
- Clear report structure with evidence-backed scoring.
- Robust handling of imperfect model outputs.
- Modern UI with progressive upload and result presentation.

---

## Requirements and Setup

### Prerequisites
- **Node.js 18+**
- **Python 3.10+**
- **Ollama** running locally with `qwen2.5vl:3b`

### Installation
- `npm install`
- `npm run dev`

### Python environment
- `pip install faster-whisper moviepy librosa numpy opencv-python mediapipe`

### Ollama setup
- `ollama serve`
- `ollama pull qwen2.5vl:3b`

---

## Deployment on Vercel

### Vercel deployment scope
- The Next.js frontend and API route can be deployed to Vercel as a standard static/serverless application.
- Vercel is well-suited for the React/Next.js portions of the project.
- However, this project currently depends on two locally hosted capabilities that are not directly supported by Vercel:
  - Python subprocess execution for `scripts/analyze.py`,
  - a local Ollama model server (`Qwen2.5VL:3b`).

### Recommended deployment approach
- Deploy the Next.js app to Vercel for the UI and API route.
- Host the Python analysis pipeline on a separate backend service or self-hosted server.
- Host Ollama on a machine with local model access and expose a secure API endpoint for the Next.js app.
- The Next.js API can then call that external service instead of spawning Python and calling local Ollama directly.

### Vercel deployment steps
1. Connect the repository to Vercel.
2. Set the framework preset to **Next.js**.
3. Configure environment variables:
   - `OLLAMA_URL` should point to the external Ollama service if Ollama is hosted outside Vercel.
4. Deploy the project.

### Practical caveats
- Vercel does not allow arbitrary long-running Python subprocesses in its serverless environment.
- Vercel does not host local Ollama models by default.
- For a full working deployment, you will likely need:
  - a separate Python-capable backend server,
  - a separate Ollama hosting environment,
  - or a refactor that moves analysis into an API service accessible by the deployed Next.js app.

### Alternative production architecture
- Keep the frontend and API routing on Vercel.
- Expose an external service for media analysis and LLM evaluation.
- Use Vercel only for user-facing pages and request proxying.
- This hybrid approach preserves the main Next.js experience while supporting Python and Ollama on the infrastructure that can run them.

---

## Conclusion

VidEval is a polished proof-of-concept for candidate video assessment. It combines web UI, Python-based audio/video signal extraction, and local LLM evaluation to produce a structured hiring recommendation. The approach is ideal for secure, local evaluation workflows that need both measurable metrics and narrative judgment.
