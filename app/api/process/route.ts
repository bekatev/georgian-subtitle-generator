import { NextRequest } from 'next/server';
import { spawn } from 'child_process';
import { writeFile, unlink, mkdir } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import os from 'os';
import crypto from 'crypto';

interface SubtitleEntry {
  index: number;
  startTime: string;
  endTime: string;
  georgian: string;
  english: string;
}

const MAX_FILE_SIZE = 500 * 1024 * 1024; // 500MB limit
const ALLOWED_VIDEO_TYPES = [
  'video/mp4', 'video/mpeg', 'video/quicktime', 'video/x-msvideo',
  'video/x-matroska', 'video/webm', 'video/ogg', 'video/3gpp',
  'application/octet-stream' // Some browsers send this for video files
];

async function sendSSE(encoder: TextEncoder, controller: ReadableStreamDefaultController, data: object) {
  const message = `data: ${JSON.stringify(data)}\n\n`;
  controller.enqueue(encoder.encode(message));
}

export async function POST(request: NextRequest) {
  const encoder = new TextEncoder();
  
  try {
    const contentLength = request.headers.get('content-length');
    if (contentLength && parseInt(contentLength) > MAX_FILE_SIZE) {
      return Response.json({ error: `File too large. Maximum size is ${MAX_FILE_SIZE / 1024 / 1024}MB` }, { status: 413 });
    }

    const formData = await request.formData();
    const file = formData.get('video') as File;
    
    if (!file) {
      return Response.json({ error: 'No video file provided' }, { status: 400 });
    }

    if (file.size === 0) {
      return Response.json({ error: 'File is empty' }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return Response.json({ error: `File too large. Maximum size is ${MAX_FILE_SIZE / 1024 / 1024}MB` }, { status: 413 });
    }

    // Validate file type (check both MIME type and extension)
    const fileName = file.name.toLowerCase();
    const hasValidExtension = /\.(mp4|avi|mov|mkv|webm|flv|wmv|m4v|3gp|mpeg|mpg|ogv)$/.test(fileName);
    const hasValidMimeType = ALLOWED_VIDEO_TYPES.some(type => file.type.includes(type.split('/')[1]) || file.type === type);
    
    if (!hasValidExtension && !hasValidMimeType) {
      return Response.json({ 
        error: 'Invalid file type. Please upload a video file (MP4, AVI, MOV, MKV, etc.)' 
      }, { status: 400 });
    }

    // Create a streaming response
    const stream = new ReadableStream({
      async start(controller) {
        let tempVideoPath: string | null = null;
        
        try {
          // Save uploaded file to temporary location
          const bytes = await file.arrayBuffer();
          const buffer = Buffer.from(bytes);
          
          // Create secure temp directory
          const tempDir = join(os.tmpdir(), 'subtitle-processor');
          if (!existsSync(tempDir)) {
            await mkdir(tempDir, { recursive: true });
          }
          
          // Create temp file with random secure name
          const randomId = crypto.randomBytes(16).toString('hex');
          const ext = fileName.split('.').pop() || 'mp4';
          const safeExt = ext.replace(/[^a-z0-9]/g, '').substring(0, 10);
          tempVideoPath = join(tempDir, `video-${randomId}.${safeExt}`);
          
          await writeFile(tempVideoPath, buffer);
          
          await sendSSE(encoder, controller, { 
            status: 'Video uploaded, starting processing...', 
            progress: 5 
          });

          // Spawn Python process
          const pythonScript = join(process.cwd(), 'scripts', 'process_video.py');
          const pythonPath = process.env.PYTHON_PATH || 'python3';
          
          const pythonProcess = spawn(pythonPath, [pythonScript, tempVideoPath], {
            env: {
              ...process.env,
              PATH: `${process.env.PATH || ''}:/home/ubuntu/.local/bin:/usr/local/bin:/usr/bin`,
              PYTHONUNBUFFERED: '1'
            }
          });

          let errorBuffer = '';

          // Handle Python stdout
          pythonProcess.stdout.on('data', async (data) => {
            const lines = data.toString().split('\n');
            
            for (const line of lines) {
              if (line.trim()) {
                try {
                  const jsonData = JSON.parse(line);
                  await sendSSE(encoder, controller, jsonData);
                  
                  // If we got the complete signal, we're done
                  if (jsonData.complete) {
                    pythonProcess.kill();
                  }
                } catch (e) {
                  // Not JSON, might be debug output
                  console.log('Python output:', line);
                }
              }
            }
          });

          // Handle Python stderr
          pythonProcess.stderr.on('data', (data) => {
            errorBuffer += data.toString();
            console.error('Python stderr:', data.toString());
          });

          // Wait for process to complete
          await new Promise<void>((resolve, reject) => {
            pythonProcess.on('close', (code) => {
              if (code === 0) {
                resolve();
              } else {
                reject(new Error(`Processing failed: ${errorBuffer || 'Unknown error'}`));
              }
            });

            pythonProcess.on('error', (err) => {
              reject(new Error(`Failed to start processor: ${err.message}`));
            });

            // Timeout after 10 minutes
            setTimeout(() => {
              pythonProcess.kill();
              reject(new Error('Processing timeout - video may be too long'));
            }, 10 * 60 * 1000);
          });

          controller.close();
          
        } catch (error) {
          console.error('Processing error:', error);
          await sendSSE(encoder, controller, { 
            error: error instanceof Error ? error.message : 'Processing failed',
            progress: 0
          });
          controller.close();
        } finally {
          // Cleanup temporary file
          if (tempVideoPath) {
            try {
              await unlink(tempVideoPath);
            } catch (e) {
              console.error('Failed to delete temp file:', e);
            }
          }
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
    
  } catch (error) {
    console.error('Request handling error:', error);
    return Response.json(
      { error: error instanceof Error ? error.message : 'Failed to process video' },
      { status: 500 }
    );
  }
}
