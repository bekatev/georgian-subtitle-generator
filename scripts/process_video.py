#!/usr/bin/env python3
"""
Process video file: extract audio, transcribe Georgian, translate to English, generate subtitles
"""
import sys
import json
import os
import tempfile
import subprocess
from pathlib import Path
import whisper
from deep_translator import GoogleTranslator

def log_progress(status, progress):
    """Send progress update to parent process"""
    print(json.dumps({"status": status, "progress": progress}), flush=True)

def extract_audio(video_path, output_audio):
    """Extract audio from video using ffmpeg"""
    log_progress("Extracting audio from video...", 10)
    
    cmd = [
        'ffmpeg', '-i', video_path,
        '-vn',  # No video
        '-acodec', 'pcm_s16le',  # PCM 16-bit
        '-ar', '16000',  # 16kHz sample rate
        '-ac', '1',  # Mono
        '-y',  # Overwrite
        output_audio
    ]
    
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        raise Exception(f"FFmpeg error: {result.stderr}")
    
    log_progress("Audio extracted successfully", 25)

def transcribe_audio(audio_path, language='ka'):
    """Transcribe audio using Whisper"""
    log_progress("Loading Whisper model...", 30)
    
    # Use base model for speed, can upgrade to 'small' or 'medium' for better accuracy
    model = whisper.load_model("base")
    
    log_progress("Transcribing Georgian audio...", 40)
    
    result = model.transcribe(
        audio_path,
        language=language,  # Georgian
        task='transcribe',
        verbose=False
    )
    
    log_progress("Transcription complete", 60)
    return result

def translate_text(text, source='ka', target='en'):
    """Translate text using Google Translate (free)"""
    try:
        translator = GoogleTranslator(source=source, target=target)
        # Google Translate has a limit, so we split if needed
        if len(text) > 5000:
            # Split by sentences
            parts = text.split('. ')
            translated_parts = []
            for part in parts:
                if part.strip():
                    translated_parts.append(translator.translate(part))
            return '. '.join(translated_parts)
        else:
            return translator.translate(text)
    except Exception as e:
        # Fallback if translation fails
        return f"[Translation unavailable: {str(e)}]"

def format_srt_time(seconds):
    """Convert seconds to SRT time format"""
    hours = int(seconds // 3600)
    minutes = int((seconds % 3600) // 60)
    secs = int(seconds % 60)
    millis = int((seconds % 1) * 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{millis:03d}"

def generate_subtitles(transcription_result):
    """Generate subtitle entries from Whisper transcription"""
    log_progress("Translating to English...", 65)
    
    subtitles = []
    segments = transcription_result['segments']
    
    total_segments = len(segments)
    
    for idx, segment in enumerate(segments):
        # Update progress during translation
        if idx % 5 == 0:
            progress = 65 + int((idx / total_segments) * 25)
            log_progress(f"Translating segment {idx + 1}/{total_segments}...", progress)
        
        georgian_text = segment['text'].strip()
        
        # Translate to English
        try:
            english_text = translate_text(georgian_text)
        except Exception as e:
            english_text = f"[Translation error: {str(e)}]"
        
        subtitles.append({
            'index': idx + 1,
            'startTime': format_srt_time(segment['start']),
            'endTime': format_srt_time(segment['end']),
            'georgian': georgian_text,
            'english': english_text
        })
    
    log_progress("Translation complete", 90)
    return subtitles

def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No video file provided"}), flush=True)
        sys.exit(1)
    
    video_path = sys.argv[1]
    
    if not os.path.exists(video_path):
        print(json.dumps({"error": f"Video file not found: {video_path}"}), flush=True)
        sys.exit(1)
    
    try:
        # Create temporary file for audio
        with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as temp_audio:
            audio_path = temp_audio.name
        
        try:
            # Step 1: Extract audio
            extract_audio(video_path, audio_path)
            
            # Step 2: Transcribe
            transcription = transcribe_audio(audio_path, language='ka')
            
            # Step 3: Translate and generate subtitles
            subtitles = generate_subtitles(transcription)
            
            # Step 4: Output results
            log_progress("Processing complete!", 100)
            print(json.dumps({"subtitles": subtitles, "complete": True}), flush=True)
            
        finally:
            # Cleanup
            if os.path.exists(audio_path):
                os.unlink(audio_path)
    
    except Exception as e:
        print(json.dumps({"error": str(e)}), flush=True)
        sys.exit(1)

if __name__ == '__main__':
    main()
