import { NextRequest } from 'next/server';
import { spawn } from 'child_process';
import { writeFile, unlink } from 'fs/promises';
import { join } from 'path';
import os from 'os';

interface SubtitleEntry {
  index: number;
  startTime: string;
  endTime: string;
  georgian: string;
  english: string;
}

async function sendSSE(encoder: TextEncoder, controller: ReadableStreamDefaultController, data: object) {
  const message = `data: ${JSON.stringify(data)}\n\n`;
  controller.enqueue(encoder.encode(message));
}

export async function POST(request: NextRequest) {
  const encoder = new TextEncoder();
  
  try {
    const formData = await request.formData();
    const file = formData.get('video') as File;
    
    if (!file) {
      return Response.json({ error: 'No video file provided' }, { status: 400 });
    }

    // Validate file type
    if (!file.type.startsWith('video/')) {
      return Response.json({ error: 'File must be a video' }, { status: 400 });
    }

    // Create a streaming response
    const stream = new ReadableStream({
      async start(controller) {
        let tempVideoPath: string | null = null;
        
        try {
          // Save uploaded file to temporary location
          const bytes = await file.arrayBuffer();
          const buffer = Buffer.from(bytes);
          
          // Create temp file with proper extension
          const ext = file.name.split('.').pop() || 'mp4';
          tempVideoPath = join(os.tmpdir(), `video-${Date.now()}.${ext}`);
          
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
              PATH: `/home/ubuntu/.local/bin:${process.env.PATH}`,
              PYTHONUNBUFFERED: '1'
            }
          });

          let outputBuffer = '';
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
                reject(new Error(`Python process exited with code ${code}: ${errorBuffer}`));
              }
            });

            pythonProcess.on('error', (err) => {
              reject(new Error(`Failed to start Python process: ${err.message}`));
            });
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
