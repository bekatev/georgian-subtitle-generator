# Georgian to English Video Subtitles Generator

A modern web application that automatically transcribes Georgian audio from videos and generates English subtitles.

## Features

- 📹 Upload video files in any format (MP4, AVI, MOV, etc.)
- 🎤 Automatic speech recognition for Georgian audio
- 🌍 Translation from Georgian to English
- 📝 Generate SRT subtitle files for both languages
- 🎨 Modern, responsive UI built with Next.js and shadcn/ui
- 📊 Real-time processing progress updates

## Getting Started

### Prerequisites

- Node.js 18+ installed
- npm or yarn package manager

### Installation

1. Install dependencies:
```bash
npm install
```

2. Run the development server:
```bash
npm run dev
```

3. Open [http://localhost:3000](http://localhost:3000) in your browser

## How It Works

The application follows these steps:

1. **Upload**: User uploads a video file with Georgian audio
2. **Audio Extraction**: Extract audio track from the video
3. **Speech Recognition**: Transcribe Georgian audio to text
4. **Translation**: Translate Georgian text to English
5. **Subtitle Generation**: Create SRT files with timestamps

## Demo vs Production

### Current Demo Implementation

The current version uses **mock data** to demonstrate the workflow. It:
- Accepts video uploads
- Simulates processing steps with progress updates
- Generates sample Georgian-English subtitle pairs
- Allows downloading SRT files

### Production Implementation

For a production-ready application, you'll need to integrate real services:

#### Option 1: Google Cloud APIs (Recommended)

**Google Cloud Speech-to-Text** supports Georgian language:

```bash
npm install @google-cloud/speech @google-cloud/translate
```

Configure your API credentials:
```bash
export GOOGLE_APPLICATION_CREDENTIALS="path/to/service-account-key.json"
```

Update `app/api/process/route.ts` to use real APIs:

```typescript
import speech from '@google-cloud/speech';
import { Translate } from '@google-cloud/translate/v2';

const speechClient = new speech.SpeechClient();
const translateClient = new Translate();

// Transcribe Georgian audio
const [response] = await speechClient.recognize({
  config: {
    encoding: 'LINEAR16',
    languageCode: 'ka-GE', // Georgian
    enableAutomaticPunctuation: true,
  },
  audio: { content: audioBuffer },
});

// Translate to English
const [translation] = await translateClient.translate(georgianText, 'en');
```

#### Option 2: OpenAI Whisper

For local processing without API costs:

```bash
npm install openai
```

Whisper supports Georgian transcription, though accuracy may vary:

```typescript
import OpenAI from 'openai';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const transcription = await openai.audio.transcriptions.create({
  file: audioFile,
  model: 'whisper-1',
  language: 'ka', // Georgian
});
```

#### Option 3: Local Whisper.cpp

For fully offline processing:

1. Install whisper.cpp
2. Download Georgian language model
3. Use Node.js child process to call whisper binary

### Audio Extraction

Use ffmpeg to extract audio from video:

```typescript
import ffmpeg from 'fluent-ffmpeg';

ffmpeg(videoPath)
  .output(audioPath)
  .audioCodec('pcm_s16le')
  .audioChannels(1)
  .audioFrequency(16000)
  .on('end', () => console.log('Audio extracted'))
  .run();
```

## File Structure

```
├── app/
│   ├── api/
│   │   └── process/
│   │       └── route.ts          # API endpoint for video processing
│   ├── page.tsx                  # Main UI page
│   └── globals.css               # Global styles
├── components/
│   └── ui/                       # shadcn/ui components
├── lib/
│   └── utils.ts                  # Utility functions
├── public/                       # Static assets
└── package.json
```

## SRT File Format

The application generates standard SRT (SubRip) subtitle files:

```
1
00:00:00,000 --> 00:00:03,500
Georgian text here

2
00:00:03,500 --> 00:00:07,000
More Georgian text
```

## Supported Languages

**Current**: Georgian (ka) → English (en)

**Extensible to**:
- Any language supported by your chosen speech-to-text service
- Multiple target languages for translation

## Environment Variables

For production, create a `.env.local` file:

```env
# Google Cloud
GOOGLE_APPLICATION_CREDENTIALS=/path/to/credentials.json

# OpenAI (for Whisper)
OPENAI_API_KEY=sk-...

# Or other API keys as needed
```

## Deployment

Build for production:

```bash
npm run build
npm start
```

Deploy to Vercel, Netlify, or any Node.js hosting platform.

## Technical Stack

- **Framework**: Next.js 16 with App Router
- **UI**: React 19, TailwindCSS 4, shadcn/ui
- **Language**: TypeScript
- **Icons**: Lucide React

## Limitations

- Maximum file size depends on hosting environment
- Processing time varies with video length and audio quality
- Georgian speech recognition accuracy depends on audio clarity and dialect

## Future Enhancements

- [ ] Real-time transcription preview
- [ ] Multiple language pairs
- [ ] Subtitle timing adjustment UI
- [ ] Video player with subtitle preview
- [ ] Batch processing multiple files
- [ ] Support for existing SRT editing
- [ ] Export to other formats (VTT, ASS, etc.)

## License

MIT

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.
