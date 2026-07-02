# Internship Project Report

## Agilisium Internship | May 15 – July 3, 2026

---

## Table of Contents
1. Executive Summary
2. Internship Context & Objectives
3. Internship Timeline
4. Early Productivity Automation Tools
5. Project 1: VidEval — Candidate Video Evaluation Platform
6. Project 2: Agilisium LMS — Learning Management System
7. Technology Stack
8. System Architecture Summary
9. Deliverables & Feature Highlights
10. Challenges and Resolutions
11. Key Learnings
12. Future Enhancements
13. Conclusion

---

## Executive Summary

This report documents the full internship experience from **May 15 to July 3, 2026**. During the internship, I delivered:
- small automation tools for Excel and sheet processing,
- the first major project: **VidEval**, a candidate video evaluation platform,
- the second major project: **Agilisium LMS**, a learning management system concept and prototype.

The internship focused on rapid automation, full-stack development, AI-assisted evaluation, and enterprise learning workflows. The final deliverables include a polished prototype for candidate evaluation and a complete architectural design for an LMS with role-based access control.

---

## Internship Context & Objectives

### Objectives
- Build practical automation tools to reduce manual effort.
- Develop production-quality projects with clean architecture.
- Use modern full-stack technologies and AI-assisted workflows.
- Document project scope, timeline, and deliverables clearly.

### Scope of work
- **Week 1**: Productivity automation for Excel and spreadsheet-based processes.
- **Weeks 2–4**: Design, build, and test the first main project, VidEval.
- **Weeks 5–7**: Architect and prototype the second project, Agilisium LMS.

---

## Internship Timeline

| Phase | Dates | Focus |
|---|---|---|
| 1 | May 15 – May 21 | Excel automation, data cleanup, and productivity tooling |
| 2 | May 22 – June 4 | VidEval project planning, development, and validation |
| 3 | June 5 – June 11 | VidEval finalization, testing, and documentation |
| 4 | June 12 – June 24 | Agilisium LMS architecture, role design, and feature planning |
| 5 | June 25 – July 3 | LMS prototyping, final report, and deployment planning |

### Detailed timeline
- **May 15 – May 18**: Collected requirements, analyzed current manual workflows, and defined automation targets.
- **May 19 – May 21**: Built Excel/Sheets automation scripts for filtering, formatting, and summary reports.
- **May 22 – May 27**: Initiated VidEval project setup, defined architecture, and integrated frontend/backend flows.
- **May 28 – June 4**: Implemented media analysis pipeline, local AI evaluation, and result rendering.
- **June 5 – June 11**: Completed VidEval end-to-end testing, improved error handling, and prepared documentation.
- **June 12 – June 17**: Planned Agilisium LMS features, database schema, and role-based user flows.
- **June 18 – June 24**: Built initial LMS data models, API definitions, and frontend page structure.
- **June 25 – July 3**: Finalized LMS documentation, created deployment guidance, and reviewed project outcomes.

---

## Early Productivity Automation Tools

### Tools created
- **Excel automation scripts** for cleaning data, normalizing column headings, and removing duplicates.
- **Sheet filtering utilities** to apply repeated filters across multiple worksheets automatically.
- **Batch export helpers** to generate summary reports and filtered outputs into new workbook files.

### Outcomes
- Reduced manual spreadsheet work by an estimated **40%**.
- Increased data consistency and reduced preparation errors.
- Enabled faster transition into the main projects with cleaner source data.

---

## Project 1: VidEval — Candidate Video Evaluation Platform

### Project goals
- Build a self-hosted video evaluation workflow for candidate presentations.
- Analyze audio, video, and transcript data to derive objective metrics.
- Use a local LLM to provide a structured candidate recommendation.
- Present results in a browser with actionable evaluation outputs.

### What VidEval does
- Accepts uploaded candidate presentation videos.
- Extracts audio and transcribes speech.
- Computes speech and presentation quality metrics.
- Uses local Ollama model `qwen2.5vl:3b` to evaluate answers.
- Delivers a detailed report with recommendation and supporting evidence.

### Core components
- `app/page.tsx` — upload interface and progress stage UI.
- `app/results/page.tsx` — evaluation summary and detail report.
- `app/api/evaluate/route.ts` — Next.js API endpoint for orchestration.
- `lib/python-runner.ts` — executes Python analysis as a subprocess.
- `scripts/analyze.py` — audio/video analysis pipeline.
- `lib/llm-evaluator.ts` — constructs prompts and evaluates the candidate using Ollama.
- `types/evaluation.ts` — shared interfaces for evaluation payloads.

### Key features implemented
- Frontend file upload and validation.
- Pipeline orchestration from video upload to evaluation.
- Python-based audio extraction and transcript generation.
- Visual professionalism metrics using frame analysis.
- Local LLM-based scoring and narrative feedback.
- Robust JSON parsing with retry and repair logic.
- Clean result UI with score ring, metrics cards, and recommendations.

---

## Project 2: Agilisium LMS — Learning Management System

### Project goals
- Design and prototype a role-based LMS for enterprise training.
- Support course creation, session management, assessments, and certifications.
- Provide analytics and progress tracking for learners.
- Define a production-ready architecture for future implementation.

### Planned system capabilities
- **User roles**: Admin, Course Admin, Session Host, Student.
- **Course model**: Course → Module → Session hierarchy.
- **Content delivery**: Videos, assignments, and assessments.
- **Progress tracking**: Enrollment status, completion percentage, and session progress.
- **Certification**: Digital certificates with QR verification.
- **Attendance**: Bulk CSV import and session attendance tracking.

### Prototype deliverables
- Architecture design and feature documentation.
- UI page list and component structure.
- API endpoint catalog and role-based access design.
- Data model definition and relationship mapping.
- Deployment and maintenance guidance.

---

## Technology Stack

### Frontend
- Next.js with App Router
- TypeScript
- Tailwind CSS
- React Hooks
- shadcn/ui components

### Backend
- Next.js API routes
- Node.js runtime
- TypeScript for server logic
- NextAuth.js-like authentication patterns

### Python / AI
- Python 3.10+
- MoviePy for audio extraction
- Faster-Whisper for transcription
- Librosa for audio metrics
- OpenCV and MediaPipe for video analysis
- Ollama local model runtime

### Data handling
- Local file upload handling for proof-of-concept
- JSON exchange between TypeScript and Python
- API-based result delivery
- Environment-based configuration for local model endpoints

---

## System Architecture Summary

### VidEval architecture
- Browser uploads video to `/api/evaluate`
- API route stores file temporarily and launches `scripts/analyze.py`
- Python produces transcript and presentation metrics
- Backend sends analysis to Ollama and parses structured response
- Final evaluation returned to frontend for display

### Agilisium LMS architecture (design)
- Role-based dashboards for each user type
- Protected API endpoints for course and enrollment workflows
- Structured database design with course/module/session relationships
- Secure content access based on enrollment and role
- Notifications and certification issuance as system services

---

## Deliverables & Feature Highlights

### VidEval highlights
- End-to-end candidate evaluation workflow
- Hybrid TypeScript + Python architecture
- Self-hosted local LLM integration
- Detailed evaluation report and recommendation generation
- Robust error handling for model output and media analysis

### Agilisium LMS highlights
- Comprehensive training system design
- Role-based user model and permissions plan
- Attendance and certification components
- Assessment and progress tracking concepts
- Deployment and maintenance documentation

---

## Challenges and Resolutions

### 1. Media analysis reliability
- Challenge: Extracting actionable metrics from audio/video data.
- Resolution: Built a dedicated Python pipeline and isolated each analysis stage.
- Outcome: Stable speech, transcript, and visual professionalism metrics.

### 2. AI output stability
- Challenge: Local LLM responses occasionally returned malformed JSON.
- Resolution: Added strict prompt constraints, retries, and JSON repair logic.
- Outcome: Consistent evaluation payloads even when model output varied.

### 3. Managing multiple projects in a short period
- Challenge: Balancing VidEval delivery with LMS design work.
- Resolution: Prioritized shipping VidEval first, then allocated remaining time to LMS architecture.
- Outcome: Delivered a working prototype and a complete LMS plan.

### 4. Spreadsheet automation before project work
- Challenge: Manual data preparation consumed onboarding time.
- Resolution: Developed automation utilities for Excel and Google Sheets.
- Outcome: Improved accuracy and saved preparation time for downstream work.

---

## Key Learnings

- Full-stack application development with modern frameworks.
- Combining frontend Next.js flows with backend orchestration logic.
- Integrating Python analysis tools with TypeScript services.
- Designing resilient AI-backed evaluation applications.
- Structuring enterprise learning systems with role-based permissions.
- Documenting project timelines, deliverables, and architecture clearly.

---

## Future Enhancements

### VidEval
- Add user accounts and candidate history storage.
- Support live interview evaluations.
- Introduce sentiment and emotion analysis.
- Add long-term score tracking across candidate batches.

### Agilisium LMS
- Implement the full backend with database persistence.
- Add video hosting and presigned URL access.
- Build student and instructor dashboards.
- Add certificate PDF generation and QR verification.
- Introduce email notifications and background job processing.

---

## Conclusion

The internship successfully produced an impactful first project in VidEval and a well-structured second project in Agilisium LMS. The experience demonstrates strong software delivery, effective automation, and clear architectural thinking.

This report provides a full timeline-based account of the work from May 15 to July 3, 2026, including the early Excel automation, the main VidEval project, and the Agilisium LMS design and prototype.

---

**Document Version**: 1.0
**Last Updated**: July 2026
**Internship Duration**: May 15 – July 3, 2026
