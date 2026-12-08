'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Upload, Download, FileVideo, Languages, Subtitles, CheckCircle } from 'lucide-react';

interface SubtitleEntry {
  index: number;
  startTime: string;
  endTime: string;
  georgian: string;
  english: string;
}

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [subtitles, setSubtitles] = useState<SubtitleEntry[]>([]);
  const [error, setError] = useState('');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    try {
      console.log('File change event triggered');
      
      if (!e.target.files || e.target.files.length === 0) {
        console.log('No files selected');
        return;
      }
      
      const selectedFile = e.target.files[0];
      console.log('File selected:', {
        name: selectedFile.name,
        size: selectedFile.size,
        type: selectedFile.type
      });
      
      // Basic validation
      if (selectedFile.size === 0) {
        setError('Selected file is empty');
        return;
      }
      
      if (selectedFile.size > 500 * 1024 * 1024) {
        setError('File is too large. Maximum size is 500MB');
        return;
      }
      
      setFile(selectedFile);
      setError('');
      setSubtitles([]);
      console.log('File set successfully');
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error';
      setError(`Error selecting file: ${errorMsg}`);
      console.error('File selection error:', err);
    }
  };

  const handleProcess = async () => {
    if (!file) {
      setError('Please select a video file first');
      return;
    }

    console.log('Starting processing for file:', file.name);
    setProcessing(true);
    setProgress(0);
    setError('');
    setStatus('Uploading video...');

    let formData: FormData;
    try {
      formData = new FormData();
      formData.append('video', file);
      console.log('FormData created successfully');
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error';
      setError(`Error preparing upload: ${errorMsg}`);
      setProcessing(false);
      return;
    }

    try {
      console.log('Sending request to /api/process');
      const response = await fetch('/api/process', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Processing failed');
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        throw new Error('No response stream available');
      }

      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              if (data.progress !== undefined) {
                setProgress(data.progress);
              }
              if (data.status) {
                setStatus(data.status);
              }
              if (data.subtitles) {
                setSubtitles(data.subtitles);
              }
              if (data.error) {
                setError(data.error);
              }
            } catch (e) {
              console.error('Failed to parse SSE data:', e);
            }
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setProcessing(false);
      setStatus('');
    }
  };

  const downloadSRT = (language: 'georgian' | 'english') => {
    if (subtitles.length === 0) return;

    const srtContent = subtitles.map(sub => {
      const text = language === 'georgian' ? sub.georgian : sub.english;
      return `${sub.index}\n${sub.startTime} --> ${sub.endTime}\n${text}\n`;
    }).join('\n');

    const blob = new Blob([srtContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `subtitles_${language}.srt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900">
      <div className="container mx-auto px-4 py-12">
        <div className="max-w-4xl mx-auto space-y-8">
          {/* Header */}
          <div className="text-center space-y-4">
            <div className="flex items-center justify-center gap-3">
              <div className="p-3 bg-blue-600 rounded-xl">
                <Subtitles className="w-8 h-8 text-white" />
              </div>
              <h1 className="text-4xl font-bold text-slate-900 dark:text-slate-50">
                Georgian to English Subtitles
              </h1>
            </div>
            <p className="text-lg text-slate-600 dark:text-slate-400 max-w-2xl mx-auto">
              Automatically transcribe Georgian audio and generate English subtitles for your videos
            </p>
          </div>

          {/* Upload Card */}
          <Card className="border-2 border-dashed">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileVideo className="w-5 h-5" />
                Upload Video
              </CardTitle>
              <CardDescription>
                Select a video file with Georgian audio (MP4, AVI, MOV, etc.)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-4">
                <div className="flex flex-col gap-3">
                  <input
                    id="video-upload"
                    type="file"
                    onChange={handleFileChange}
                    disabled={processing}
                    style={{ display: 'none' }}
                  />
                  
                  <button
                    type="button"
                    onClick={() => document.getElementById('video-upload')?.click()}
                    disabled={processing}
                    className="flex h-12 w-full items-center justify-center rounded-lg border-2 border-dashed border-blue-300 bg-blue-50 dark:bg-blue-950 px-4 text-sm font-medium text-blue-700 dark:text-blue-300 cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-900 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <FileVideo className="w-5 h-5 mr-2" />
                    {file ? `Selected: ${file.name}` : 'Click here to select your video'}
                  </button>
                  
                  {file && (
                    <div className="flex flex-col gap-2">
                      <div className="p-3 bg-green-50 dark:bg-green-950 border border-green-200 dark:border-green-800 rounded-lg">
                        <p className="text-sm text-green-800 dark:text-green-200 font-medium">
                          ✓ File ready: {file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)
                        </p>
                      </div>
                      
                      <Button
                        onClick={handleProcess}
                        disabled={processing}
                        size="lg"
                        className="w-full h-12 text-base"
                      >
                        {processing ? (
                          <>Processing... Please wait</>
                        ) : (
                          <>
                            <Upload className="w-5 h-5 mr-2" />
                            Start Processing Video
                          </>
                        )}
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {file && !processing && (
                <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  <p className="text-sm text-slate-700 dark:text-slate-300">
                    <strong>Selected:</strong> {file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)
                  </p>
                </div>
              )}

              {processing && (
                <div className="space-y-3">
                  <Progress value={progress} className="h-2" />
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600 dark:text-slate-400">{status}</span>
                    <Badge variant="secondary">{progress}%</Badge>
                  </div>
                </div>
              )}

              {error && (
                <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
                  <p className="text-sm text-red-800 dark:text-red-200">{error}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Subtitles Preview */}
          {subtitles.length > 0 && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Languages className="w-5 h-5" />
                      Generated Subtitles
                    </CardTitle>
                    <CardDescription>
                      {subtitles.length} subtitle entries generated
                    </CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      onClick={() => downloadSRT('georgian')}
                      variant="outline"
                      size="sm"
                    >
                      <Download className="w-4 h-4 mr-2" />
                      Georgian SRT
                    </Button>
                    <Button
                      onClick={() => downloadSRT('english')}
                      size="sm"
                    >
                      <Download className="w-4 h-4 mr-2" />
                      English SRT
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="max-h-96 overflow-y-auto space-y-4">
                  {subtitles.slice(0, 10).map((sub) => (
                    <div
                      key={sub.index}
                      className="p-4 bg-slate-50 dark:bg-slate-800 rounded-lg space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <Badge variant="outline">#{sub.index}</Badge>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {sub.startTime} → {sub.endTime}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                          🇬🇪 {sub.georgian}
                        </p>
                        <p className="text-sm text-slate-600 dark:text-slate-400">
                          🇬🇧 {sub.english}
                        </p>
                      </div>
                    </div>
                  ))}
                  {subtitles.length > 10 && (
                    <p className="text-center text-sm text-slate-500 dark:text-slate-400">
                      Showing first 10 of {subtitles.length} entries. Download SRT files to see all.
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Info Card */}
          <Card className="bg-green-50 dark:bg-green-950/30 border-green-200 dark:border-green-900">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-green-600" />
                Fully Functional - Ready to Use
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <ol className="list-decimal list-inside space-y-2 text-sm text-slate-700 dark:text-slate-300">
                <li>Upload your video file with Georgian audio</li>
                <li>Audio is extracted using FFmpeg</li>
                <li>Georgian speech is transcribed using OpenAI Whisper (local)</li>
                <li>Text is translated from Georgian to English using Google Translate</li>
                <li>Subtitle files (SRT format) are generated for both languages</li>
              </ol>
              
              <div className="p-3 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 rounded-lg">
                <p className="text-sm text-blue-800 dark:text-blue-200">
                  <strong>✨ This is a fully functional application!</strong> It uses:
                </p>
                <ul className="mt-2 space-y-1 text-xs text-blue-700 dark:text-blue-300 ml-4">
                  <li>• <strong>Whisper AI</strong> for Georgian speech recognition</li>
                  <li>• <strong>Google Translate</strong> for Georgian-English translation (free tier)</li>
                  <li>• <strong>FFmpeg</strong> for audio extraction</li>
                  <li>• <strong>No API keys required</strong> - everything runs locally</li>
                </ul>
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg">
                <p className="text-xs text-amber-800 dark:text-amber-200">
                  <strong>Note:</strong> First-time processing may take longer as Whisper downloads 
                  the AI model (~140MB). Subsequent videos will process faster. Processing time 
                  depends on video length and your hardware.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
