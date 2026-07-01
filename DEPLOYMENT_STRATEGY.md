# Video Eval Deployment Strategy

## Recommended Architecture

- Frontend: AWS S3 static website hosting + CloudFront
- Backend: AWS EC2 Free Tier instance running the Next.js backend and Python analysis
- LLM runtime: Ollama running locally on the same EC2 instance with `qwen2.5vl:3b`
- Communication:
  - Frontend uploads video to `https://<ec2-backend-domain>/api/evaluate`
  - Backend calls Ollama at `http://localhost:11434/api/chat`
  - Ollama is not exposed directly to the public internet

## Feasibility Assessment

This repository is feasible to deploy using the proposed architecture, with these important notes:

- The frontend is static and can be hosted on S3/CloudFront.
- The backend is currently a Next.js app with a `/api/evaluate` route that expects file upload.
- The backend requires Python and native dependencies (`ffmpeg`, `opencv-python`, `mediapipe`, `faster-whisper`, `librosa`, `moviepy`, etc.).
- Ollama can run locally on the EC2 instance, and the backend already uses environment variables for `OLLAMA_URL`, `OLLAMA_MODEL`, and `OLLAMA_CPU_ONLY`.

## Deployment Blockers and Issues

### 1. Hardcoded API endpoint in frontend
- `app/page.tsx` originally used `fetch("/api/evaluate")`.
- Fixed by adding `NEXT_PUBLIC_API_BASE_URL` and derived `API_ENDPOINT`.

### 2. CORS support missing on backend
- Backend must allow requests from the static site origin.
- Added CORS header helper and preflight support in `app/api/evaluate/route.ts`.

### 3. Local `process.env` dependency for Ollama and environment variables
- The code already uses `OLLAMA_URL`, `OLLAMA_MODEL`, and `OLLAMA_CPU_ONLY`.
- Make sure EC2 environment variables are configured.

### 4. Python dependencies and native binaries
- `scripts/analyze.py` depends on `ffmpeg`, Python packages, and CV libraries.
- EC2 Free Tier may be memory/CPU limited; `qwen2.5vl:3b` is large but can run in CPU-only mode.
- `OLLAMA_CPU_ONLY=true` is strongly recommended in EC2 Free Tier.

### 5. No `requirements.txt` or deployment docs for AWS
- Repository lacks a Python requirements file.
- Added `DEPLOYMENT_STRATEGY.md` with AWS and environment guidance.

### 6. No explicit static export target
- For S3 hosting, ensure only static assets are exported from Next.js.

## Required Code Changes File by File

### `app/page.tsx`
- Add `NEXT_PUBLIC_API_BASE_URL` support.
- Change `fetch("/api/evaluate")` to `fetch(API_ENDPOINT)`.

### `app/api/evaluate/route.ts`
- Add `buildCorsHeaders(req)` helper.
- Add `jsonResponse(...)` helper.
- Add `OPTIONS` handler for preflight responses.
- Return `Access-Control-Allow-Origin` for allowed frontend origins.
- Ensure all error and success responses use `jsonResponse(..., responseHeaders)`.

### `DEPLOYMENT_STRATEGY.md`
- Create this file with recommended AWS architecture, deployment steps, environment variables, and checklist.

## Necessary AWS Configuration

### Frontend (S3 + CloudFront)
- Build app and export only static files using `next export` or customized static export pipeline.
- Upload `out/` to S3.
- Configure CloudFront with the S3 bucket origin.
- Set `NEXT_PUBLIC_API_BASE_URL=https://<cloudfront-or-ec2-domain>` for frontend builds.

### Backend (EC2)
- Launch an EC2 Free Tier instance with enough disk space.
- Install Node 18+, Python 3.10+, and ffmpeg.
- Install Ollama and pull `qwen2.5vl:3b`.
- Install backend dependencies: `npm install`.
- Install Python packages:
  - `faster-whisper`
  - `librosa`
  - `opencv-python`
  - `mediapipe`
  - `moviepy`
  - `numpy`
- Configure `OLLAMA_CPU_ONLY=true`.
- Configure allowed origin: `ALLOWED_ORIGINS=https://<frontend-domain>`.
- If using a load balancer or domain, ensure `https` terminates either at CloudFront or on EC2.

### Security
- Do not expose Ollama’s port to the public internet.
- Keep backend API accessible only from the frontend origin and optionally restrict by AWS security groups.
- Use HTTPS for API traffic.

### Runtime Environment Variables on EC2
- `OLLAMA_URL=http://localhost:11434`
- `OLLAMA_MODEL=qwen2.5vl:3b`
- `OLLAMA_CPU_ONLY=true`
- `ALLOWED_ORIGINS=https://<frontend-domain>`
- `NODE_ENV=production`

## Deployment Checklist

1. [ ] Prepare EC2 instance
2. [ ] Install Node, Python, ffmpeg, Ollama
3. [ ] Pull Ollama model: `ollama pull qwen2.5vl:3b`
4. [ ] `npm install`
5. [ ] Install Python packages
6. [ ] Configure environment variables
7. [ ] Build backend: `npm run build`
8. [ ] Run backend: `npm start` or PM2/systemd
9. [ ] Ensure Ollama is running and reachable at `http://localhost:11434`
10. [ ] Build frontend with correct `NEXT_PUBLIC_API_BASE_URL`
11. [ ] Export static site to S3/CloudFront
12. [ ] Set S3/CloudFront CORS to allow frontend origin if needed
13. [ ] Test upload end to end

## Best Practices and Optimizations

- Use CPU-only Ollama mode on EC2 Free Tier.
- Keep video upload size limits in place (`1.5GB`).
- Use CloudFront to accelerate static frontend distribution.
- Use HTTPS, secure headers, and origin restrictions.
- Monitor EC2 CPU and RAM during evaluation.
- Add logs for backend errors and Ollama health.
- Consider replacing the backend with an API Gateway + Lambda only if Python/ffmpeg/etc. can be packaged and performance is acceptable — not recommended for this repo.

## Notes

- The architecture is feasible, but EC2 Free Tier may be very slow for `qwen2.5vl:3b` unless the instance has enough CPU and memory.
- The repository already contains most of the required environment variable support for Ollama.
- The main changes required are CORS support and static frontend API configuration.
