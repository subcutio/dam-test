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
 * Uses segments for accurate timestamps and creates TikTok/Instagram-style captions
 */
function generateSRT(transcriptData: any): string {
  // Use segments - this is the key requirement
  if (!transcriptData.segments || !Array.isArray(transcriptData.segments) || transcriptData.segments.length === 0) {
    console.warn('No segments found in transcript, falling back to text');
    // Fallback: if no segments, try to create from text
    const text = transcriptData.text || '';
    if (!text) {
      return '';
    }
    const wrappedText = wrapTextToLines(text, 32);
    const duration = transcriptData.duration || Math.max(3, Math.ceil(text.length / 10));
    const endTime = formatSRTTime(duration);
    return `1\n00:00:00,000 --> ${endTime}\n${wrappedText}\n\n`;
  }

  const segments = transcriptData.segments;
  console.log(`Generating SRT from ${segments.length} segments, total duration: ${transcriptData.duration || 'unknown'} seconds`);
  
  const srtEntries: string[] = [];
  const maxCharsPerLine = 32; // SRT standard: 32 characters per line
  const maxLines = 2; // Max 2 lines per subtitle
  const maxCharsPerSubtitle = maxCharsPerLine * maxLines; // 64 chars max per subtitle
  const minSubtitleDuration = 0.3; // Minimum 0.3 seconds per subtitle (reduced for faster pace)
  const maxSubtitleDuration = 3.5; // Max 3.5 seconds per subtitle (TikTok/Instagram style)
  const silenceThreshold = 0.3; // Trim silence longer than 0.3 seconds
  
  // Timing biasing for natural caption appearance
  const startDelay = 0.125; // 125ms delay - subtitle appears slightly after speech starts
  const endAdvance = 0.1; // 100ms early - subtitle ends slightly before speech ends
  const minSubtitleGap = 0.05; // Minimum 50ms gap between subtitles to prevent overlap

  let subtitleIndex = 1;

  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    const segmentStart = segment.start || 0;
    const segmentEnd = segment.end || 0;
    const segmentText = (segment.text || '').trim();
    
    if (!segmentText || segmentStart >= segmentEnd) {
      continue;
    }

    // Trim silence: adjust start/end times to remove leading/trailing silence
    // Whisper segments already account for this, but we can fine-tune
    let adjustedStart = segmentStart;
    let adjustedEnd = segmentEnd;

    // Split long segments into multiple subtitles
    const words = segmentText.split(/\s+/).filter((w: string) => w.length > 0);
    
    if (words.length === 0) continue;

    // If segment has word-level timestamps, use them for more accurate splitting
    const hasWordTimestamps = segment.words && Array.isArray(segment.words) && segment.words.length > 0;
    
    if (hasWordTimestamps && words.length === segment.words.length) {
      // Use word timestamps for precise subtitle creation
      let currentSubtitleWords: any[] = [];
      let currentSubtitleStart = segment.words[0].start;
      let currentSubtitleEnd = segment.words[0].end;
      let currentText = '';

      for (let j = 0; j < segment.words.length; j++) {
        const word = segment.words[j];
        const wordText = word.word.trim();
        if (!wordText) continue;

        const testText = currentText ? `${currentText} ${wordText}` : wordText;
        const wrappedTest = wrapTextToLines(testText, maxCharsPerLine);
        const wrappedLines = wrappedTest.split('\n');
        const duration = word.end - currentSubtitleStart;

        // Check if we should start a new subtitle
        const exceedsChars = testText.length > maxCharsPerSubtitle;
        const exceedsLines = wrappedLines.length > maxLines;
        const exceedsDuration = duration > maxSubtitleDuration;
        const hasGap = j > 0 && (word.start - segment.words[j - 1].end) > silenceThreshold;

        if ((exceedsChars || exceedsLines || exceedsDuration || hasGap) && currentSubtitleWords.length > 0) {
          // Save current subtitle with timing biasing
          const subtitleText = wrapTextToLines(
            currentSubtitleWords.map(w => w.word.trim()).join(' '),
            maxCharsPerLine
          );
          
          // Apply timing biasing: delay start, advance end
          let biasedStart = currentSubtitleStart + startDelay;
          let biasedEnd = currentSubtitleEnd - endAdvance;
          
          // Safety checks
          if (biasedEnd <= biasedStart) {
            // If biasing would create zero/negative duration, use minimum
            biasedEnd = biasedStart + minSubtitleDuration;
          }
          
          // Ensure minimum duration
          if (biasedEnd - biasedStart < minSubtitleDuration) {
            biasedEnd = biasedStart + minSubtitleDuration;
          }
          
          // Ensure subtitle doesn't start before segment start
          biasedStart = Math.max(biasedStart, segmentStart);
          // Ensure subtitle doesn't end after segment end
          biasedEnd = Math.min(biasedEnd, segmentEnd);

          srtEntries.push(
            `${subtitleIndex}\n${formatSRTTime(biasedStart)} --> ${formatSRTTime(biasedEnd)}\n${subtitleText}\n\n`
          );
          subtitleIndex++;

          // Start new subtitle - add delay to start time
          currentSubtitleWords = [word];
          currentSubtitleStart = word.start;
          currentSubtitleEnd = word.end;
          currentText = wordText;
        } else {
          // Add word to current subtitle
          currentSubtitleWords.push(word);
          currentSubtitleEnd = word.end;
          currentText = testText;
        }
      }

      // Add final subtitle from this segment with timing biasing
      if (currentSubtitleWords.length > 0) {
        const subtitleText = wrapTextToLines(
          currentSubtitleWords.map(w => w.word.trim()).join(' '),
          maxCharsPerLine
        );
        
        // Apply timing biasing: delay start, advance end
        let biasedStart = currentSubtitleStart + startDelay;
        let biasedEnd = currentSubtitleEnd - endAdvance;
        
        // Safety checks
        if (biasedEnd <= biasedStart) {
          biasedEnd = biasedStart + minSubtitleDuration;
        }
        
        if (biasedEnd - biasedStart < minSubtitleDuration) {
          biasedEnd = biasedStart + minSubtitleDuration;
        }
        
        // Ensure subtitle stays within segment bounds
        biasedStart = Math.max(biasedStart, segmentStart);
        biasedEnd = Math.min(biasedEnd, segmentEnd);

        srtEntries.push(
          `${subtitleIndex}\n${formatSRTTime(biasedStart)} --> ${formatSRTTime(biasedEnd)}\n${subtitleText}\n\n`
        );
        subtitleIndex++;
      }
    } else {
      // No word timestamps - split segment text intelligently
      const segmentDuration = adjustedEnd - adjustedStart;
      const avgCharsPerSecond = segmentText.length / segmentDuration;
      const estimatedCharsPerSubtitle = Math.min(maxCharsPerSubtitle, avgCharsPerSecond * maxSubtitleDuration);
      
      // Split text into chunks that fit subtitle constraints
      let currentChunk: string[] = [];
      let currentChunkStart = adjustedStart;
      let currentChunkText = '';

      for (let j = 0; j < words.length; j++) {
        const word = words[j];
        const testText = currentChunkText ? `${currentChunkText} ${word}` : word;
        const wrappedTest = wrapTextToLines(testText, maxCharsPerLine);
        const wrappedLines = wrappedTest.split('\n');
        
        // Estimate timing for this chunk
        const chunkProgress = j / words.length;
        const estimatedEnd = adjustedStart + (segmentDuration * chunkProgress);

        const exceedsChars = testText.length > maxCharsPerSubtitle;
        const exceedsLines = wrappedLines.length > maxLines;
        const exceedsDuration = (estimatedEnd - currentChunkStart) > maxSubtitleDuration;

        if ((exceedsChars || exceedsLines || exceedsDuration) && currentChunk.length > 0) {
          // Save current chunk as subtitle with timing biasing
          const subtitleText = wrapTextToLines(currentChunk.join(' '), maxCharsPerLine);
          const chunkEnd = adjustedStart + (segmentDuration * (j / words.length));
          
          // Apply timing biasing: delay start, advance end
          let chunkStart = currentChunkStart + startDelay;
          let finalChunkEnd = chunkEnd - endAdvance;
          
          // Safety checks
          if (finalChunkEnd <= chunkStart) {
            finalChunkEnd = chunkStart + minSubtitleDuration;
          }
          
          if (finalChunkEnd - chunkStart < minSubtitleDuration) {
            finalChunkEnd = chunkStart + minSubtitleDuration;
          }
          
          // Ensure subtitle stays within segment bounds
          chunkStart = Math.max(chunkStart, segmentStart);
          finalChunkEnd = Math.min(finalChunkEnd, segmentEnd);

          srtEntries.push(
            `${subtitleIndex}\n${formatSRTTime(chunkStart)} --> ${formatSRTTime(finalChunkEnd)}\n${subtitleText}\n\n`
          );
          subtitleIndex++;

          // Start new chunk
          currentChunk = [word];
          currentChunkStart = chunkEnd;
          currentChunkText = word;
        } else {
          currentChunk.push(word);
          currentChunkText = testText;
        }
      }

      // Add final chunk with timing biasing
      if (currentChunk.length > 0) {
        const subtitleText = wrapTextToLines(currentChunk.join(' '), maxCharsPerLine);
        const chunkEnd = adjustedEnd;
        
        // Apply timing biasing: delay start, advance end
        let chunkStart = currentChunkStart + startDelay;
        let finalChunkEnd = chunkEnd - endAdvance;
        
        // Safety checks
        if (finalChunkEnd <= chunkStart) {
          finalChunkEnd = chunkStart + minSubtitleDuration;
        }
        
        if (finalChunkEnd - chunkStart < minSubtitleDuration) {
          finalChunkEnd = chunkStart + minSubtitleDuration;
        }
        
        // Ensure subtitle stays within segment bounds
        chunkStart = Math.max(chunkStart, segmentStart);
        finalChunkEnd = Math.min(finalChunkEnd, segmentEnd);

        srtEntries.push(
          `${subtitleIndex}\n${formatSRTTime(chunkStart)} --> ${formatSRTTime(finalChunkEnd)}\n${subtitleText}\n\n`
        );
        subtitleIndex++;
      }
    }
  }

  console.log(`Generated ${srtEntries.length} SRT entries from ${segments.length} segments`);
  
  // Post-process: ensure no overlaps and proper gaps between subtitles
  const processedEntries: string[] = [];
  let lastEndTime = 0;
  
  for (let i = 0; i < srtEntries.length; i++) {
    const entry = srtEntries[i];
    const lines = entry.split('\n');
    if (lines.length < 3) continue;
    
    // Parse the timestamp line
    const timeLine = lines[1];
    const timeMatch = timeLine.match(/(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/);
    
    if (!timeMatch) {
      processedEntries.push(entry);
      continue;
    }
    
    // Parse times
    const startHours = parseInt(timeMatch[1]);
    const startMinutes = parseInt(timeMatch[2]);
    const startSecs = parseInt(timeMatch[3]);
    const startMs = parseInt(timeMatch[4]);
    let entryStart = startHours * 3600 + startMinutes * 60 + startSecs + startMs / 1000;
    
    const endHours = parseInt(timeMatch[5]);
    const endMinutes = parseInt(timeMatch[6]);
    const endSecs = parseInt(timeMatch[7]);
    const endMs = parseInt(timeMatch[8]);
    let entryEnd = endHours * 3600 + endMinutes * 60 + endSecs + endMs / 1000;
    
    // Ensure no overlap with previous subtitle
    if (entryStart < lastEndTime + minSubtitleGap) {
      entryStart = lastEndTime + minSubtitleGap;
    }
    
    // Ensure minimum duration
    if (entryEnd <= entryStart) {
      entryEnd = entryStart + minSubtitleDuration;
    }
    
    if (entryEnd - entryStart < minSubtitleDuration) {
      entryEnd = entryStart + minSubtitleDuration;
    }
    
    // Rebuild entry with adjusted times
    const text = lines.slice(2).join('\n');
    const newEntry = `${i + 1}\n${formatSRTTime(entryStart)} --> ${formatSRTTime(entryEnd)}\n${text}\n\n`;
    processedEntries.push(newEntry);
    
    lastEndTime = entryEnd;
  }
  
  const result = processedEntries.join('');
  console.log(`Post-processed ${processedEntries.length} SRT entries with timing biasing`);
  return result;
}

function formatSRTTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const milliseconds = Math.floor((seconds % 1) * 1000);
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')},${milliseconds.toString().padStart(3, '0')}`;
}


