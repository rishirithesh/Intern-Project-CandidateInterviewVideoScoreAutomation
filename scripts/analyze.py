#!/usr/bin/env python3
"""
Video Analysis Pipeline
Extracts audio, transcribes, analyzes audio/video metrics.
Outputs JSON to stdout.
"""

import sys
import json
import os
import warnings
import tempfile
import traceback
import shutil
import signal

warnings.filterwarnings("ignore")
os.environ["TOKENIZERS_PARALLELISM"] = "false"

# Track what stage we're at for graceful shutdown
CURRENT_STAGE = "init"
PARTIAL_RESULT = None

def timeout_handler(signum, frame):
    """Handle timeout signal gracefully"""
    global PARTIAL_RESULT
    sys.stderr.write(f"\n[TIMEOUT] Process interrupted at stage: {CURRENT_STAGE}\n")
    sys.stderr.flush()
    if PARTIAL_RESULT:
        print(json.dumps(PARTIAL_RESULT, ensure_ascii=False))
    sys.exit(1)

# Set timeout handler for SIGALRM (on Unix) and SIGTERM
signal.signal(signal.SIGTERM, timeout_handler)
try:
    signal.signal(signal.SIGALRM, timeout_handler)
except AttributeError:
    pass  # SIGALRM not available on Windows

DEFAULT_AUDIO_METRICS = {
    "speech_rate_wpm": 0.0,
    "average_pause_duration": 0.0,
    "pause_frequency": 0,
    "filler_word_count": 0,
    "pitch_variance": 0.0,
    "pitch_mean_hz": 0.0,
    "energy_variance": 0.0,
    "energy_mean": 0.0,
    "monotony_score": 0.0,
    "speaking_consistency": 0.0,
    "total_words": 0,
    "audio_duration_seconds": 0.0,
    "error": None,
}

DEFAULT_VIDEO_METRICS = {
    "face_visibility_percentage": 0.0,
    "eye_contact_percentage": 0.0,
    "head_movement_score": 0.0,
    "posture_stability_score": 0.0,
    "lighting_score": 0.0,
    "background_quality_score": 0.0,
    "distraction_score": 0.0,
    "frames_analyzed": 0,
    "face_detected_frames": 0,
    "error": None,
}

def extract_audio_ffmpeg(video_path: str, audio_path: str) -> float:
    """Extract audio using ffmpeg subprocess — works on all platforms."""
    import subprocess
    ffmpeg_exe = shutil.which("ffmpeg")
    ffprobe_exe = shutil.which("ffprobe")
    if not ffmpeg_exe or not ffprobe_exe:
        try:
            import imageio_ffmpeg as iio_ffmpeg
            ffmpeg_exe = ffmpeg_exe or iio_ffmpeg.get_ffmpeg_exe()
            ffprobe_exe = ffprobe_exe or ffmpeg_exe
        except Exception:
            ffmpeg_exe = ffmpeg_exe or "ffmpeg"
            ffprobe_exe = ffprobe_exe or "ffprobe"
    cmd = [
        ffmpeg_exe, "-y", "-i", video_path,
        "-vn", "-acodec", "pcm_s16le",
        "-ar", "16000", "-ac", "1",
        audio_path
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(f"ffmpeg failed: {result.stderr[-300:]}")

    # Get duration via ffprobe
    probe = subprocess.run(
        [ffprobe_exe, "-v", "error", "-show_entries", "format=duration",
         "-of", "default=noprint_wrappers=1:nokey=1", video_path],
        capture_output=True, text=True
    )
    try:
        return float(probe.stdout.strip())
    except:
        return 0.0


def extract_audio_moviepy(video_path: str, audio_path: str):
    """Try MoviePy v1 then v2 import styles."""
    # MoviePy v1 style
    try:
        from moviepy.editor import VideoFileClip
        clip = VideoFileClip(video_path)
        duration = float(clip.duration)
        audio = clip.audio
        if audio is None:
            clip.close()
            raise RuntimeError("No audio track in video")
        audio.write_audiofile(audio_path, fps=16000, logger=None)
        clip.close()
        return duration
    except ImportError:
        pass

    # MoviePy v2 style
    from moviepy.video.io.VideoFileClip import VideoFileClip as VFC
    clip = VFC(video_path)
    duration = float(clip.duration)
    audio = clip.audio
    if audio is None:
        clip.close()
        raise RuntimeError("No audio track in video")
    audio.write_audiofile(audio_path, fps=16000, logger=None)
    clip.close()
    return duration


def analyze_video(video_path: str) -> dict:
    global CURRENT_STAGE, PARTIAL_RESULT
    CURRENT_STAGE = "analyze_video_init"
    
    # Early check: report missing optional dependencies to help debugging
    missing = []
    try:
        import faster_whisper  # type: ignore
    except Exception:
        missing.append("faster_whisper")
    try:
        import librosa  # type: ignore
    except Exception:
        missing.append("librosa")
    try:
        import cv2  # type: ignore
    except Exception:
        missing.append("opencv-python (cv2)")
    try:
        import mediapipe  # type: ignore
    except Exception:
        missing.append("mediapipe")
    try:
        from moviepy.editor import VideoFileClip  # type: ignore
    except Exception:
        # moviepy not strictly required if ffmpeg is available
        missing.append("moviepy (optional)")

    import shutil as _shutil
    ffmpeg_bin = _shutil.which("ffmpeg")
    if not ffmpeg_bin:
        missing.append("ffmpeg (binary)")

    if missing:
        print(json.dumps({"progress": "missing_dependencies", "missing": missing}), file=sys.stderr, flush=True)
    
    result = {
        "transcript": "",
        "duration": 0.0,
        "audio_metrics": DEFAULT_AUDIO_METRICS.copy(),
        "video_metrics": DEFAULT_VIDEO_METRICS.copy(),
        "error": None
    }
    PARTIAL_RESULT = result

    # ── Audio Extraction ──────────────────────────────────────────
    audio_path = tempfile.mktemp(suffix=".wav")
    CURRENT_STAGE = "audio_extraction"
    print(json.dumps({"progress": "start_audio_extraction"}), file=sys.stderr, flush=True)
    try:
        # Try ffmpeg first (most reliable cross-platform)
        try:
            result["duration"] = extract_audio_ffmpeg(video_path, audio_path)
            print(json.dumps({"progress": "ffmpeg_extraction_done", "duration": result["duration"]}), file=sys.stderr, flush=True)
        except Exception as ffmpeg_err:
            # Fallback to MoviePy
            try:
                result["duration"] = extract_audio_moviepy(video_path, audio_path)
                print(json.dumps({"progress": "moviepy_extraction_done", "duration": result["duration"]}), file=sys.stderr, flush=True)
            except Exception as moviepy_err:
                result["error"] = f"Audio extraction failed. ffmpeg: {ffmpeg_err} | moviepy: {moviepy_err}"
                return result
    except Exception as e:
        result["error"] = f"Audio extraction failed: {str(e)}"
        return result

    # ── Transcription ─────────────────────────────────────────────
    CURRENT_STAGE = "transcription"
    print(json.dumps({"progress": "start_transcription"}), file=sys.stderr, flush=True)
    try:
        from faster_whisper import WhisperModel
        model = WhisperModel("base", device="cpu", compute_type="int8")
        segments, info = model.transcribe(audio_path, beam_size=5)
        print(json.dumps({"progress": "transcription_done", "language": info.language}), file=sys.stderr, flush=True)
        segments_list = list(segments)
        result["transcript"] = " ".join(s.text.strip() for s in segments_list).strip()
        result["detected_language"] = info.language
        result["language_probability"] = float(info.language_probability)
    except Exception as e:
        result["error"] = f"Transcription failed: {str(e)}"
        # Continue without transcript

    # ── Audio Analysis ────────────────────────────────────────────
    CURRENT_STAGE = "audio_analysis"
    print(json.dumps({"progress": "start_audio_analysis"}), file=sys.stderr, flush=True)
    try:
        import librosa
        import numpy as np

        y, sr = librosa.load(audio_path, sr=16000)
        duration = float(librosa.get_duration(y=y, sr=sr))

        # Pitch analysis
        pitches, magnitudes = librosa.piptrack(y=y, sr=sr)
        pitch_values = []
        for t in range(pitches.shape[1]):
            index = magnitudes[:, t].argmax()
            pitch = pitches[index, t]
            if pitch > 50 and pitch < 500:
                pitch_values.append(float(pitch))

        pitch_variance = float(np.var(pitch_values)) if pitch_values else 0.0
        pitch_mean = float(np.mean(pitch_values)) if pitch_values else 0.0

        # Energy analysis
        rms = librosa.feature.rms(y=y)[0]
        energy_variance = float(np.var(rms))
        energy_mean = float(np.mean(rms))

        # Speech rate estimation
        tempo, _ = librosa.beat.beat_track(y=y, sr=sr)
        onset_frames = librosa.onset.onset_detect(y=y, sr=sr)
        onset_times = librosa.frames_to_time(onset_frames, sr=sr)

        words = result["transcript"].split() if result["transcript"] else []
        word_count = len(words)
        speech_rate = (word_count / duration * 60) if duration > 0 else 0

        # Keep audio duration available for downstream analysis even if the
        # initial ffprobe duration extraction failed or returned 0.
        result["duration"] = round(duration, 1)

        # Pauses detection via silence
        non_silent_intervals = librosa.effects.split(y, top_db=25)
        silent_durations = []
        for i in range(1, len(non_silent_intervals)):
            gap = (non_silent_intervals[i][0] - non_silent_intervals[i-1][1]) / sr
            if gap > 0.3:
                silent_durations.append(gap)

        avg_pause = float(np.mean(silent_durations)) if silent_durations else 0.0
        pause_freq = len(silent_durations)

        # Filler word count (via transcript rough estimate)
        filler_words = ["um", "uh", "like", "you know", "basically", "literally", "actually", "so", "right"]
        transcript_lower = result["transcript"].lower() if result["transcript"] else ""
        filler_count = sum(transcript_lower.split().count(f) for f in filler_words)

        # Monotony score: low variance = monotone (0-10, 10=monotone)
        if pitch_values:
            pitch_cv = float(np.std(pitch_values) / pitch_mean) if pitch_mean > 0 else 0
            monotony_score = max(0.0, min(10.0, 10.0 - (pitch_cv * 20)))
        else:
            monotony_score = 8.0

        # Speaking consistency
        rms_cv = float(np.std(rms) / np.mean(rms)) if np.mean(rms) > 0 else 0
        speaking_consistency = max(0.0, min(10.0, min(rms_cv * 10, 10.0)))

        result["audio_metrics"] = {
            "speech_rate_wpm": round(speech_rate, 1),
            "average_pause_duration": round(avg_pause, 2),
            "pause_frequency": pause_freq,
            "filler_word_count": filler_count,
            "pitch_variance": round(pitch_variance, 2),
            "pitch_mean_hz": round(pitch_mean, 1),
            "energy_variance": round(float(energy_variance), 6),
            "energy_mean": round(float(energy_mean), 4),
            "monotony_score": round(monotony_score, 1),
            "speaking_consistency": round(speaking_consistency, 2),
            "total_words": word_count,
            "audio_duration_seconds": round(duration, 1)
        }
        PARTIAL_RESULT = result
    except Exception as e:
        result["audio_metrics"] = DEFAULT_AUDIO_METRICS.copy()
        result["audio_metrics"]["error"] = str(e)
        result["error"] = result["error"] or f"Audio analysis failed: {e}"
        PARTIAL_RESULT = result
        print(json.dumps({"progress": "audio_analysis_failed", "error": str(e)}), file=sys.stderr, flush=True)

    # ── Video Analysis ────────────────────────────────────────────
    CURRENT_STAGE = "video_analysis"
    print(json.dumps({"progress": "start_video_analysis"}), file=sys.stderr, flush=True)
    try:
        import cv2
        import mediapipe as mp

        mp_face = mp.solutions.face_mesh
        cap = cv2.VideoCapture(video_path)
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        fps = cap.get(cv2.CAP_PROP_FPS) or 25
        sample_every = max(1, int(fps * 2))  # sample every 2 seconds

        face_detected_frames = 0
        eye_contact_frames = 0
        head_movement_scores = []
        lighting_scores = []
        prev_nose = None
        sampled = 0
        background_variance_scores = []

        with mp_face.FaceMesh(
            static_image_mode=False,
            max_num_faces=1,
            refine_landmarks=True,
            min_detection_confidence=0.5
        ) as face_mesh:
            frame_idx = 0
            while cap.isOpened():
                ret, frame = cap.read()
                if not ret:
                    break
                frame_idx += 1
                if frame_idx % sample_every != 0:
                    continue

                sampled += 1
                rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                h, w, _ = frame.shape

                # Lighting analysis
                gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
                brightness = float(gray.mean())
                # 0-10: ideal 100-180
                if 100 <= brightness <= 180:
                    light_score = 10.0
                elif brightness < 100:
                    light_score = max(0, brightness / 10.0)
                else:
                    light_score = max(0, 10.0 - (brightness - 180) / 10.0)
                lighting_scores.append(light_score)

                # Background quality via variance in background region
                bg_region = frame[0:h//3, :]
                bg_var = float(cv2.Laplacian(cv2.cvtColor(bg_region, cv2.COLOR_BGR2GRAY), cv2.CV_64F).var())
                # Low variance = clean background (good), high = cluttered (bad)
                bg_score = max(0, min(10.0, 10.0 - bg_var / 500.0))
                background_variance_scores.append(bg_score)

                # Face analysis
                results = face_mesh.process(rgb)
                if results.multi_face_landmarks:
                    face_detected_frames += 1
                    lm = results.multi_face_landmarks[0].landmark

                    # Nose tip landmark 4 for head movement
                    nose = lm[4]
                    nose_pos = (nose.x, nose.y)
                    if prev_nose:
                        dx = abs(nose_pos[0] - prev_nose[0])
                        dy = abs(nose_pos[1] - prev_nose[1])
                        movement = (dx + dy) * 100
                        head_movement_scores.append(float(movement))
                    prev_nose = nose_pos

                    # Eye contact estimation using iris landmarks
                    # Left iris: 474-477, Right iris: 469-472
                    try:
                        left_iris_x = lm[473].x  # center of left iris
                        right_iris_x = lm[468].x  # center of right iris
                        left_eye_left = lm[33].x
                        left_eye_right = lm[133].x
                        right_eye_left = lm[362].x
                        right_eye_right = lm[263].x

                        # Check if iris is centered (looking forward)
                        left_ratio = (left_iris_x - left_eye_left) / max(left_eye_right - left_eye_left, 0.001)
                        right_ratio = (right_iris_x - right_eye_left) / max(right_eye_right - right_eye_left, 0.001)
                        # Centered means ratio ~0.4-0.6
                        looking_forward = (0.3 < left_ratio < 0.7) and (0.3 < right_ratio < 0.7)
                        if looking_forward:
                            eye_contact_frames += 1
                    except:
                        eye_contact_frames += 1  # assume forward if can't determine

        cap.release()

        print(json.dumps({"progress": "video_analysis_done", "frames": sampled, "face_frames": face_detected_frames}), file=sys.stderr, flush=True)

        face_pct = (face_detected_frames / sampled * 100) if sampled > 0 else 0
        eye_pct = (eye_contact_frames / face_detected_frames * 100) if face_detected_frames > 0 else 0
        avg_lighting = float(sum(lighting_scores) / len(lighting_scores)) if lighting_scores else 5.0
        avg_bg = float(sum(background_variance_scores) / len(background_variance_scores)) if background_variance_scores else 5.0

        # Head movement: moderate is good, too much or too little is bad
        avg_movement = float(sum(head_movement_scores) / len(head_movement_scores)) if head_movement_scores else 0
        if 0.5 <= avg_movement <= 3.0:
            head_score = 10.0
        elif avg_movement < 0.5:
            head_score = max(5.0, 10.0 - (0.5 - avg_movement) * 5)
        else:
            head_score = max(2.0, 10.0 - (avg_movement - 3.0) * 1.5)

        # Posture stability: inverse of excessive movement
        posture_score = max(2.0, 10.0 - avg_movement * 0.5) if avg_movement > 5 else 9.0

        result["video_metrics"] = {
            "face_visibility_percentage": round(face_pct, 1),
            "eye_contact_percentage": round(eye_pct, 1),
            "head_movement_score": round(head_score, 1),
            "posture_stability_score": round(posture_score, 1),
            "lighting_score": round(avg_lighting, 1),
            "background_quality_score": round(avg_bg, 1),
            "distraction_score": round(max(0, 10 - avg_bg), 1),
            "frames_analyzed": sampled,
            "face_detected_frames": face_detected_frames
        }
        PARTIAL_RESULT = result
        CURRENT_STAGE = "complete"

    except Exception as e:
        result["video_metrics"]["error"] = str(e)
        result["video_metrics"]["traceback"] = traceback.format_exc()
        PARTIAL_RESULT = result
        result["error"] = result["error"] or f"Video analysis failed: {e}"
        print(json.dumps({"progress": "video_analysis_failed", "error": str(e)}), file=sys.stderr, flush=True)

    # Cleanup
    try:
        os.remove(audio_path)
    except:
        pass

    return result


if __name__ == "__main__":
    try:
        if len(sys.argv) < 2:
            raise ValueError("No video path provided")

        video_path = sys.argv[1]
        if not os.path.exists(video_path):
            raise FileNotFoundError(f"Video file not found: {video_path}")

        output = analyze_video(video_path)
        print(json.dumps(output, ensure_ascii=False))
    except Exception as exc:
        error_payload = {
            "transcript": "",
            "duration": 0.0,
            "detected_language": None,
            "language_probability": None,
            "audio_metrics": DEFAULT_AUDIO_METRICS.copy(),
            "video_metrics": DEFAULT_VIDEO_METRICS.copy(),
            "error": str(exc),
            "traceback": traceback.format_exc(),
        }
        print(json.dumps(error_payload, ensure_ascii=False))
        sys.exit(1)