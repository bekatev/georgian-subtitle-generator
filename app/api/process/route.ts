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
const MAX_CONCURRENT_PROCESSING = 3; // Maximum concurrent video processing
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute
const MAX_REQUESTS_PER_WINDOW = 5; // Max 5 requests per minute per IP

const ALLOWED_VIDEO_TYPES = [
  'video/mp4', 'video/mpeg', 'video/quicktime', 'video/x-msvideo',
  'video/x-matroska', 'video/webm', 'video/ogg', 'video/3gpp',
  'application/octet-stream' // Some browsers send this for video files
];

// Simple in-memory rate limiter and concurrency tracker
const rateLimiter = new Map<string, { count: number; resetTime: number }>();
let activeProcessing = 0;

function getClientIP(request: NextRequest): string {
  // For Cursor/Grok Build hosting, use a header set by the platform
  // Fall back to 'unknown' - never trust client-supplied headers for rate limiting
  const platformIP = request.headers.get('x-real-ip') || 
                     request.headers.get('cf-connecting-ip');
  return platformIP || 'unknown';
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const record = rateLimiter.get(ip);
  
  if (!record || now > record.resetTime) {
    rateLimiter.set(ip, { count: 1, resetTime: now + RATE_LIMIT_WINDOW });
    return true;
  }
  
  if (record.count >= MAX_REQUESTS_PER_WINDOW) {
    return false;
  }
  
  record.count++;
  return true;
}

function cleanupRateLimiter() {
  const now = Date.now();
  for (const [ip, record] of rateLimiter.entries()) {
    if (now > record.resetTime) {
      rateLimiter.delete(ip);
    }
  }
}

// Cleanup rate limiter every minute
setInterval(cleanupRateLimiter, 60000);

async function sendSSE(encoder: TextEncoder, controller: ReadableStreamDefaultController, data: object) {
  const message = `data: ${JSON.stringify(data)}\n\n`;
  controller.enqueue(encoder.encode(message));
}

export async function POST(request: NextRequest) {
  const encoder = new TextEncoder();
  let processingStarted = false; // Track if we incremented the counter
  
  try {
    // Get client IP for rate limiting (using platform-provided headers only)
    const ip = getClientIP(request);
    
    // Check rate limit
    if (!checkRateLimit(ip)) {
      return Response.json({ 
        error: 'Rate limit exceeded. Please wait a minute and try again.' 
      }, { status: 429 });
    }
    
    // Check concurrency limit BEFORE any processing
    if (activeProcessing >= MAX_CONCURRENT_PROCESSING) {
      return Response.json({ 
        error: 'Server is busy processing other videos. Please try again in a moment.' 
      }, { status: 503 });
    }

    // Check content length BEFORE reading body
    const contentLength = request.headers.get('content-length');
    if (contentLength) {
      const size = parseInt(contentLength);
      if (size > MAX_FILE_SIZE) {
        return Response.json({ 
          error: `File too large. Maximum size is ${MAX_FILE_SIZE / 1024 / 1024}MB` 
        }, { status: 413 });
      }
    }

    // Read formData with size enforcement
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch (error) {
      // Don't decrement counter here - we never incremented it
      return Response.json({ 
        error: 'Invalid request format. Please ensure you are uploading a valid video file.' 
      }, { status: 400 });
    }

    const file = formData.get('video') as File;
    
    if (!file) {
      return Response.json({ error: 'No video file provided' }, { status: 400 });
    }

    if (file.size === 0) {
      return Response.json({ error: 'File is empty' }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return Response.json({ 
        error: `File too large. Maximum size is ${MAX_FILE_SIZE / 1024 / 1024}MB` 
      }, { status: 413 });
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

    // NOW increment active processing counter (after all validation)
    activeProcessing++;
    processingStarted = true;

    // Create a streaming response
    const stream = new ReadableStream({
      async start(controller) {
        let tempVideoPath: string | null = null;
        
        try {
          // Save uploaded file to temporary location
          const bytes = await file.arrayBuffer();
          const buffer = Buffer.from(bytes);
          
          // Create secure temp directory with restricted permissions
          const tempDir = join(os.tmpdir(), 'subtitle-processor');
          if (!existsSync(tempDir)) {
            await mkdir(tempDir, { recursive: true, mode: 0o700 }); // Owner only
          }
          
          // Create temp file with random secure name
          const randomId = crypto.randomBytes(16).toString('hex');
          const ext = fileName.split('.').pop() || 'mp4';
          const safeExt = ext.replace(/[^a-z0-9]/g, '').substring(0, 10);
          tempVideoPath = join(tempDir, `video-${randomId}.${safeExt}`);
          
          await writeFile(tempVideoPath, buffer, { mode: 0o600 }); // Owner read/write only
          
          await sendSSE(encoder, controller, { 
            status: 'Video uploaded, starting processing...', 
            progress: 5 
          });

          // Spawn Python process
          const pythonScript = join(process.cwd(), 'scripts', 'process_video.py');
          const pythonPath = process.env.PYTHON_PATH || 'python3';
          
          // Build PATH without hardcoded developer directory
          const systemPath = process.env.PATH || '/usr/local/bin:/usr/bin:/bin';
          const localBinPath = '/home/ubuntu/.local/bin';
          const finalPath = existsSync(localBinPath) ? `${systemPath}:${localBinPath}` : systemPath;
          
          const pythonProcess = spawn(pythonPath, [pythonScript, tempVideoPath], {
            env: {
              ...process.env,
              PATH: finalPath,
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
          // Decrement active processing counter (only if we incremented it)
          if (processingStarted) {
            activeProcessing = Math.max(0, activeProcessing - 1);
          }
          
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
    // Only decrement if we actually started processing
    if (processingStarted) {
      activeProcessing = Math.max(0, activeProcessing - 1);
    }
    
    console.error('Request handling error:', error);
    return Response.json(
      { error: error instanceof Error ? error.message : 'Failed to process video' },
      { status: 500 }
    );
  }
}
