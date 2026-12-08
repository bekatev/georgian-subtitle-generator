# Georgian to English Video Subtitles Generator

A fully functional web application that automatically transcribes Georgian audio from videos and generates English subtitles using AI.

## ✨ Features

- 📹 **Upload any video format** (MP4, AVI, MOV, MKV, etc.)
- 🎤 **Automatic Georgian speech recognition** using OpenAI Whisper
- 🌍 **Georgian to English translation** using Google Translate
- 📝 **Generate SRT subtitle files** for both languages
- 🎨 **Modern, responsive UI** built with Next.js and shadcn/ui
- 📊 **Real-time processing progress** with live updates
- 🔒 **Fully local processing** - no API keys required
- 🚀 **Ready to use** - just upload and go!

## 🎯 How It Works

This application provides a complete pipeline:

1. **Audio Extraction**: FFmpeg extracts audio from your video
2. **Speech Recognition**: OpenAI Whisper transcribes Georgian speech to text
3. **Translation**: Google Translate converts Georgian to English
4. **Subtitle Generation**: Creates standard SRT files with proper timestamps
5. **Download**: Get both Georgian and English subtitle files

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- Python 3.8+
- FFmpeg installed

### Installation

1. **Clone or download this project**

2. **Install Node.js dependencies:**
```bash
npm install
```

3. **Install Python dependencies:**
```bash
pip3 install --user openai-whisper deep-translator
```

4. **Run the development server:**
```bash
npm run dev
```

5. **Open your browser:**
Navigate to [http://localhost:3000](http://localhost:3000)

That's it! Start uploading videos.

## 📖 Usage

1. Click the file input or drag a video file
2. Click "Process" to start
3. Wait for the processing to complete (progress shown in real-time)
4. Preview the generated subtitles
5. Download SRT files for both Georgian and English

### First Run

On the first video you process, Whisper will download its AI model (~140MB). This is a one-time download and subsequent videos will process much faster.

## 🛠️ Technical Stack

### Frontend
- **Next.js 16** - React framework with App Router
- **TypeScript** - Type-safe code
- **TailwindCSS 4** - Modern styling
- **shadcn/ui** - Beautiful UI components

### Backend
- **FFmpeg** - Audio/video processing
- **OpenAI Whisper** - State-of-the-art speech recognition
- **deep-translator** - Free translation library
- **Python 3** - Processing pipeline

## 📁 Project Structure

```
├── app/
│   ├── api/
│   │   └── process/
│   │       └── route.ts          # API endpoint (spawns Python)
│   ├── page.tsx                  # Main UI
│   └── globals.css               # Styles
├── scripts/
│   └── process_video.py          # Python processing script
├── components/
│   └── ui/                       # shadcn/ui components
├── lib/
│   └── utils.ts                  # Utilities
└── package.json
```

## ⚙️ Configuration

### Environment Variables (Optional)

Create a `.env.local` file if you need to customize:

```env
# Custom Python path (optional)
PYTHON_PATH=/usr/bin/python3

# Custom FFmpeg path (optional)
FFMPEG_PATH=/usr/bin/ffmpeg
```

### Whisper Model

The default model is `base` for speed. To improve accuracy, edit `scripts/process_video.py` and change:

```python
model = whisper.load_model("base")  # Options: tiny, base, small, medium, large
```

**Model comparison:**
- `tiny` - Fastest, least accurate (~39MB)
- `base` - Good balance (~74MB) **[DEFAULT]**
- `small` - Better accuracy (~244MB)
- `medium` - High accuracy (~769MB)
- `large` - Best accuracy (~1550MB)

## 🎬 Video Format Support

Supports all major video formats:
- MP4, AVI, MOV, MKV, WMV, FLV
- WEBM, OGV, 3GP, M4V
- Any format supported by FFmpeg

## 🌐 Language Support

**Current Implementation:**
- **Source**: Georgian (ka)
- **Target**: English (en)

**Easy to extend** - Edit `scripts/process_video.py`:

```python
# Change source language
transcription = transcribe_audio(audio_path, language='ka')  # Georgian
# Options: 'ka' (Georgian), 'en' (English), 'ru' (Russian), etc.

# Change target language
translator = GoogleTranslator(source='ka', target='en')
# Any language code supported by Google Translate
```

## 🚀 Deployment

### Production Build

```bash
npm run build
npm start
```

### Deploy to Vercel

```bash
vercel deploy
```

### Deploy to Any Node.js Host

Ensure the server has:
- Node.js 18+
- Python 3.8+
- FFmpeg installed
- Python packages installed (`openai-whisper`, `deep-translator`)

## 📝 SRT File Format

Generated files follow the standard SubRip format:

```
1
00:00:00,000 --> 00:00:03,500
Georgian text here

2
00:00:03,500 --> 00:00:07,000
More Georgian text
```

Compatible with:
- YouTube, Vimeo, Facebook
- VLC Media Player, MPV
- Adobe Premiere, Final Cut Pro
- Any video player or platform that supports SRT

## 🔧 Troubleshooting

### "FFmpeg not found"
Install FFmpeg:
```bash
# Ubuntu/Debian
sudo apt install ffmpeg

# macOS
brew install ffmpeg

# Windows
# Download from: https://ffmpeg.org/download.html
```

### "Python module not found"
Ensure packages are installed:
```bash
pip3 install --user openai-whisper deep-translator
```

### "Processing is slow"
- First run downloads the Whisper model (~140MB)
- Use a smaller model: Edit `process_video.py` and use `tiny` or `base`
- Ensure you have a GPU for faster processing (Whisper uses CUDA if available)

### "Translation failed"
- Check internet connection (Google Translate requires internet)
- If repeated failures, rate limiting may apply - wait a few minutes

## 🎯 Performance

**Processing Speed** (with `base` model):
- Short video (1-2 min): ~30-60 seconds
- Medium video (5-10 min): ~2-5 minutes
- Long video (30+ min): ~10-20 minutes

*Times vary based on:*
- Video length
- Audio quality
- CPU/GPU performance
- Number of speakers

## 🔐 Privacy

- **All processing is local** - no data sent to external services except translation
- **Google Translate** requires internet but doesn't store your data
- **Videos are deleted** immediately after processing
- **No data collection** or analytics

## 📄 License

MIT

## 🤝 Contributing

Contributions welcome! Areas for improvement:
- Support for more languages
- Better UI for subtitle editing
- Video player with subtitle preview
- Batch processing
- Speaker diarization
- Custom vocabulary/glossary

## 🙏 Credits

Built with:
- [OpenAI Whisper](https://github.com/openai/whisper) - Speech recognition
- [deep-translator](https://github.com/nidhaloff/deep-translator) - Translation
- [FFmpeg](https://ffmpeg.org/) - Media processing
- [Next.js](https://nextjs.org/) - Web framework
- [shadcn/ui](https://ui.shadcn.com/) - UI components

## 📞 Support

For issues or questions, please open an issue on the repository.

---

**Made with ❤️ for the Georgian community**
