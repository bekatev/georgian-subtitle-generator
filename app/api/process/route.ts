import { NextRequest } from 'next/server';

interface SubtitleEntry {
  index: number;
  startTime: string;
  endTime: string;
  georgian: string;
  english: string;
}

// Sample Georgian phrases with English translations for demonstration
const SAMPLE_SUBTITLES: Array<{ georgian: string; english: string }> = [
  { georgian: 'გამარჯობა, როგორ ხარ?', english: 'Hello, how are you?' },
  { georgian: 'მე კარგად ვარ, გმადლობთ.', english: 'I am fine, thank you.' },
  { georgian: 'რა არის შენი სახელი?', english: 'What is your name?' },
  { georgian: 'სადაა რესტორანი?', english: 'Where is the restaurant?' },
  { georgian: 'რას აკეთებ?', english: 'What are you doing?' },
  { georgian: 'მე მიყვარს საქართველო.', english: 'I love Georgia.' },
  { georgian: 'დღეს ძალიან ცხელა.', english: 'It is very hot today.' },
  { georgian: 'შეიძლება დახმარება?', english: 'Can you help me?' },
  { georgian: 'რა ღირს ეს?', english: 'How much does this cost?' },
  { georgian: 'გმადლობთ ყველაფრისთვის.', english: 'Thank you for everything.' },
];

function formatTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function generateSubtitles(durationSeconds: number = 60): SubtitleEntry[] {
  const subtitles: SubtitleEntry[] = [];
  const averageSubtitleDuration = 4; // seconds
  const numSubtitles = Math.floor(durationSeconds / averageSubtitleDuration);
  
  for (let i = 0; i < numSubtitles; i++) {
    const startTime = i * averageSubtitleDuration;
    const endTime = startTime + averageSubtitleDuration - 0.5;
    
    const sample = SAMPLE_SUBTITLES[i % SAMPLE_SUBTITLES.length];
    
    subtitles.push({
      index: i + 1,
      startTime: formatTime(startTime),
      endTime: formatTime(endTime),
      georgian: sample.georgian,
      english: sample.english,
    });
  }
  
  return subtitles;
}

async function sendSSE(encoder: TextEncoder, controller: ReadableStreamDefaultController, data: object) {
  const message = `data: ${JSON.stringify(data)}\n\n`;
  controller.enqueue(encoder.encode(message));
}

async function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function POST(request: NextRequest) {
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
    const encoder = new TextEncoder();
    
    const stream = new ReadableStream({
      async start(controller) {
        try {
          // Step 1: Extracting audio
          await sendSSE(encoder, controller, { 
            status: 'Extracting audio from video...', 
            progress: 10 
          });
          await sleep(1500);

          // Step 2: Preparing audio for processing
          await sendSSE(encoder, controller, { 
            status: 'Preparing audio for speech recognition...', 
            progress: 25 
          });
          await sleep(1000);

          // Step 3: Transcribing Georgian audio
          await sendSSE(encoder, controller, { 
            status: 'Transcribing Georgian audio to text...', 
            progress: 40 
          });
          await sleep(2000);

          // Step 4: Processing transcription
          await sendSSE(encoder, controller, { 
            status: 'Processing Georgian transcription...', 
            progress: 60 
          });
          await sleep(1500);

          // Step 5: Translating to English
          await sendSSE(encoder, controller, { 
            status: 'Translating Georgian text to English...', 
            progress: 75 
          });
          await sleep(2000);

          // Step 6: Generating subtitles
          await sendSSE(encoder, controller, { 
            status: 'Generating subtitle files...', 
            progress: 90 
          });
          await sleep(1000);

          // Generate sample subtitles
          const subtitles = generateSubtitles();

          // Step 7: Complete
          await sendSSE(encoder, controller, { 
            status: 'Processing complete!', 
            progress: 100,
            subtitles: subtitles
          });

          controller.close();
        } catch (error) {
          await sendSSE(encoder, controller, { 
            error: error instanceof Error ? error.message : 'Processing failed',
            progress: 0
          });
          controller.close();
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
    console.error('Processing error:', error);
    return Response.json(
      { error: error instanceof Error ? error.message : 'Failed to process video' },
      { status: 500 }
    );
  }
}
