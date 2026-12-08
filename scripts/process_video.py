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
import time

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
        '-loglevel', 'error',  # Only show errors
        output_audio
    ]
    
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        raise Exception(f"Failed to extract audio: {result.stderr or 'Unknown error'}")
    
    # Check if audio file was created and has content
    if not os.path.exists(output_audio) or os.path.getsize(output_audio) == 0:
        raise Exception("Audio extraction produced empty file. The video may not contain audio.")
    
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
        verbose=False,
        word_timestamps=False,
        initial_prompt="Georgian speech transcription."  # Helps with language detection
    )
    
    if not result.get('segments'):
        raise Exception("No speech detected in the audio. Please ensure the video contains Georgian speech.")
    
    log_progress("Transcription complete", 60)
    return result

def translate_text_with_context(text, context_before="", context_after="", source='ka', target='en', retry_count=3):
    """
    Translate text using Google Translate with context for better grammar.
    Uses surrounding context to improve translation quality.
    """
    if not text or not text.strip():
        return ""
    
    for attempt in range(retry_count):
        try:
            translator = GoogleTranslator(source=source, target=target)
            
            # For better grammar, translate with context
            if context_before or context_after:
                # Build context string
                full_text = ""
                if context_before:
                    full_text += context_before + " "
                full_text += f"[[[{text}]]]"  # Mark the main text
                if context_after:
                    full_text += " " + context_after
                
                # Translate with context
                if len(full_text) <= 5000:
                    translated_full = translator.translate(full_text)
                    # Extract the marked section
                    if '[[[' in translated_full and ']]]' in translated_full:
                        start = translated_full.find('[[[') + 3
                        end = translated_full.find(']]]')
                        translated_text = translated_full[start:end].strip()
                        # Clean up any remaining markers
                        translated_text = translated_text.replace('[[[', '').replace(']]]', '')
                        return translated_text
            
            # Fallback: translate without context or if context method failed
            if len(text) > 5000:
                # Split by sentences for long text
                sentences = text.replace('!', '.').replace('?', '.').split('.')
                translated_parts = []
                for sentence in sentences:
                    if sentence.strip():
                        translated_parts.append(translator.translate(sentence.strip()))
                return '. '.join(translated_parts)
            else:
                return translator.translate(text)
                
        except Exception as e:
            if attempt < retry_count - 1:
                time.sleep(1)  # Wait before retry
                continue
            else:
                return f"[Translation error: {str(e)}]"
    
    return "[Translation unavailable]"

def format_srt_time(seconds):
    """Convert seconds to SRT time format"""
    hours = int(seconds // 3600)
    minutes = int((seconds % 3600) // 60)
    secs = int(seconds % 60)
    millis = int((seconds % 1) * 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{millis:03d}"

def generate_subtitles(transcription_result):
    """Generate subtitle entries from Whisper transcription with context-aware translation"""
    log_progress("Translating to English with context...", 65)
    
    subtitles = []
    segments = transcription_result['segments']
    
    if not segments:
        raise Exception("No segments found in transcription")
    
    total_segments = len(segments)
    
    for idx, segment in enumerate(segments):
        # Update progress during translation
        if idx % 3 == 0 or idx == total_segments - 1:
            progress = 65 + int((idx / total_segments) * 25)
            log_progress(f"Translating segment {idx + 1}/{total_segments}...", progress)
        
        georgian_text = segment['text'].strip()
        
        if not georgian_text:
            continue
        
        # Get context from neighboring segments for better translation
        context_before = ""
        context_after = ""
        
        if idx > 0:
            context_before = segments[idx - 1]['text'].strip()
        if idx < len(segments) - 1:
            context_after = segments[idx + 1]['text'].strip()
        
        # Translate with context for grammatically correct output
        try:
            english_text = translate_text_with_context(
                georgian_text,
                context_before=context_before,
                context_after=context_after
            )
            
            # Clean up the translation
            english_text = english_text.strip()
            
            # Ensure proper capitalization
            if english_text and not english_text[0].isupper():
                english_text = english_text[0].upper() + english_text[1:]
                
        except Exception as e:
            english_text = f"[Translation error: {str(e)}]"
        
        subtitles.append({
            'index': len(subtitles) + 1,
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
    
    if os.path.getsize(video_path) == 0:
        print(json.dumps({"error": "Video file is empty"}), flush=True)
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
            
            if not subtitles:
                raise Exception("No subtitles generated. The video may not contain recognizable Georgian speech.")
            
            # Step 4: Output results
            log_progress("Processing complete!", 100)
            print(json.dumps({"subtitles": subtitles, "complete": True}), flush=True)
            
        finally:
            # Cleanup
            if os.path.exists(audio_path):
                os.unlink(audio_path)
    
    except Exception as e:
        error_msg = str(e)
        # Provide user-friendly error messages
        if "ffmpeg" in error_msg.lower():
            error_msg = "Failed to process video file. The file may be corrupted or in an unsupported format."
        elif "no speech" in error_msg.lower() or "no segments" in error_msg.lower():
            error_msg = "No Georgian speech detected in the video. Please ensure the video contains clear Georgian audio."
        
        print(json.dumps({"error": error_msg}), flush=True)
        sys.exit(1)

if __name__ == '__main__':
    main()
