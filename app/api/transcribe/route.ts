/**
 * API Route: /api/transcribe
 * 
 * Uses OpenAI Whisper API to transcribe video files
 * 
 * POST body:
 * {
 *   videoFile: File (multipart/form-data)
 * }
 */

import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const videoFile = formData.get('videoFile') as File;

    if (!videoFile) {
      return NextResponse.json(
        { error: 'Missing video file' },
        { status: 400 }
      );
    }

    // Check if OpenAI API key is configured
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'OpenAI API key not configured. Please set OPENAI_API_KEY environment variable.' },
        { status: 500 }
      );
    }

    console.log(`Transcribing video: ${videoFile.name} (${videoFile.size} bytes)`);

    // Extract audio from video using ffmpeg to reduce file size
    // Whisper API has a 25MB limit, so we extract audio which is much smaller
    const buffer = await videoFile.arrayBuffer();
    const fs = await import('fs/promises');
    const path = await import('path');
    const os = await import('os');
    const { spawn } = await import('child_process');

    const tmpDir = os.tmpdir();
    const timestamp = Date.now();
    const inputPath = path.join(tmpDir, `input_${timestamp}.${videoFile.name.split('.').pop() || 'mp4'}`);
    const audioPath = path.join(tmpDir, `audio_${timestamp}.mp3`);

    try {
      // Write input video file
      await fs.writeFile(inputPath, Buffer.from(buffer));
      console.log(`Input video saved: ${inputPath}`);

      // Extract audio using ffmpeg (MP3 format, 64kbps to keep it small)
      await new Promise<void>((resolve, reject) => {
        const ffmpegArgs = [
          '-y',
          '-i', inputPath,
          '-vn', // No video
          '-acodec', 'libmp3lame', // MP3 codec
          '-ab', '64k', // 64kbps bitrate (low but sufficient for speech)
          '-ar', '16000', // 16kHz sample rate (sufficient for speech, reduces size)
          '-ac', '1', // Mono (reduces size, speech doesn't need stereo)
          audioPath
        ];

        console.log(`Extracting audio with ffmpeg: ${ffmpegArgs.join(' ')}`);
        const ffmpeg = spawn('ffmpeg', ffmpegArgs);
        let stderr = '';

        ffmpeg.stderr.on('data', (data) => {
          stderr += data.toString();
        });

        ffmpeg.on('close', async (code) => {
          await new Promise(resolve => setTimeout(resolve, 200));
          
          try {
            const stats = await fs.stat(audioPath);
            if (stats.size > 0) {
              console.log(`Audio extracted successfully: ${(stats.size / (1024 * 1024)).toFixed(2)} MB`);
              resolve();
            } else {
              reject(new Error('FFmpeg created empty audio file'));
            }
          } catch (statError) {
            reject(new Error(`FFmpeg failed (exit code ${code}): ${stderr.slice(-500)}`));
          }
        });

        ffmpeg.on('error', (error) => {
          reject(new Error(`Failed to start ffmpeg: ${error.message}`));
        });
      });

      // Read the extracted audio file
      const audioBuffer = await fs.readFile(audioPath);
      const audioBlob = new Blob([audioBuffer], { type: 'audio/mpeg' });
      
      console.log(`Audio file size: ${(audioBlob.size / (1024 * 1024)).toFixed(2)} MB (original video: ${(videoFile.size / (1024 * 1024)).toFixed(2)} MB)`);

      // Clean up input video file
      await fs.unlink(inputPath).catch(() => {});

      // Create FormData for OpenAI API - send audio file
      const openAIFormData = new FormData();
      openAIFormData.append('file', audioBlob, `audio_${timestamp}.mp3`);
      openAIFormData.append('model', 'whisper-1');
      openAIFormData.append('response_format', 'verbose_json'); // Get detailed JSON with timestamps
      openAIFormData.append('language', 'en'); // Optional: specify language for better accuracy

      // Call OpenAI Whisper API
      const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
        },
        body: openAIFormData,
      });

      // Clean up audio file
      await fs.unlink(audioPath).catch(() => {});

      if (!response.ok) {
        const error = await response.text();
        console.error('OpenAI API error:', error);
        return NextResponse.json(
          { error: `Transcription failed: ${error}` },
          { status: response.status }
        );
      }

      // Get the JSON transcript with timestamps
      const transcriptData = await response.json();
      
      // Generate SRT format from the JSON transcript
      const srtText = generateSRT(transcriptData);

      // Return both SRT and JSON formats
      return NextResponse.json({
        srt: srtText,
        transcript: transcriptData,
        success: true,
      });
    } catch (ffmpegError) {
      // Clean up files on error
      await fs.unlink(inputPath).catch(() => {});
      await fs.unlink(audioPath).catch(() => {});
      console.error('Error extracting audio:', ffmpegError);
      throw ffmpegError;
    }

  } catch (error) {
    console.error('Error transcribing video:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: `Failed to transcribe video: ${errorMessage}` },
      { status: 500 }
    );
  }
}

/**
 * Wrap text to multiple lines with max characters per line
 */
function wrapTextToLines(text: string, maxChars: number): string {
  const words = text.split(' ');
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    if (currentLine.length === 0) {
      currentLine = word;
    } else if ((currentLine + ' ' + word).length <= maxChars) {
      currentLine += ' ' + word;
    } else {
      // Current line is full, start a new one
      lines.push(currentLine);
      currentLine = word;
    }
  }

  if (currentLine.length > 0) {
    lines.push(currentLine);
  }

  return lines.join('\n');
}

/**
 * Generate SRT format from OpenAI Whisper verbose_json response
 */
function generateSRT(transcriptData: any): string {
  if (!transcriptData.words || !Array.isArray(transcriptData.words)) {
    // Fallback: if no word-level timestamps, create simple SRT from text
    const text = transcriptData.text || '';
    const wrappedText = wrapTextToLines(text, 32);
    // Use duration from transcript if available, otherwise estimate based on text length
    const duration = transcriptData.duration || Math.max(10, Math.ceil(text.length / 10)); // Estimate: ~10 chars per second
    const endTime = formatSRTTime(duration);
    return `1\n00:00:00,000 --> ${endTime}\n${wrappedText}\n\n`;
  }

  const words = transcriptData.words;
  console.log(`Generating SRT from ${words.length} words, total duration: ${transcriptData.duration || 'unknown'} seconds`);
  const srtEntries: string[] = [];
  let currentEntry = { index: 1, start: '', end: '', startSeconds: 0, endSeconds: 0, text: '' };
  let currentText: string[] = [];
  const maxCharsPerLine = 32; // SRT standard line length (32 characters per line)
  const maxDuration = 5; // Max 5 seconds per subtitle

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const startTime = formatSRTTime(word.start);
    const endTime = formatSRTTime(word.end);

    if (i === 0 || shouldStartNewEntry(currentEntry.startSeconds, word.start, currentText, maxCharsPerLine, maxDuration)) {
      if (i > 0 && currentText.length > 0) {
        // Save previous entry with wrapped text
        currentEntry.text = wrapTextToLines(currentText.join(' '), maxCharsPerLine);
        srtEntries.push(
          `${currentEntry.index}\n${currentEntry.start} --> ${currentEntry.end}\n${currentEntry.text}\n\n`
        );
        currentEntry.index++;
      }
      // Start new entry
      currentEntry.start = startTime;
      currentEntry.end = endTime;
      currentEntry.startSeconds = word.start;
      currentEntry.endSeconds = word.end;
      currentText = [word.word];
    } else {
      // Continue current entry
      currentText.push(word.word);
      currentEntry.end = endTime; // Update end time
      currentEntry.endSeconds = word.end; // Update end time in seconds
    }
  }

  // Add final entry
  if (currentText.length > 0) {
    currentEntry.text = wrapTextToLines(currentText.join(' '), maxCharsPerLine);
    srtEntries.push(
      `${currentEntry.index}\n${currentEntry.start} --> ${currentEntry.end}\n${currentEntry.text}\n\n`
    );
  }

  console.log(`Generated ${srtEntries.length} SRT entries from ${words.length} words`);
  const result = srtEntries.join('');
  return result;
}

function formatSRTTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const milliseconds = Math.floor((seconds % 1) * 1000);
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')},${milliseconds.toString().padStart(3, '0')}`;
}

function shouldStartNewEntry(
  entryStartSeconds: number,
  currentWordStartSeconds: number,
  currentText: string[],
  maxChars: number,
  maxDuration: number
): boolean {
  const textLength = currentText.join(' ').length;
  // Calculate duration from the start of the current entry to the current word
  const duration = currentWordStartSeconds - entryStartSeconds;
  return textLength >= maxChars || duration >= maxDuration;
}

