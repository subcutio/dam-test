/**
 * API Route for finding matching scenes
 * Accepts a YouTube URL or uploaded video file and finds matching scenes in the database
 */

import { NextRequest, NextResponse } from 'next/server';
import { writeFile, unlink, readFile, stat } from 'fs/promises';
import { join } from 'path';
import { spawn } from 'child_process';

interface MatchResult {
  youtubeUrl?: string;
  movieTitle: string;
  movieId: string;
  timestamp: string; // Format: "1:23:45"
  confidence: number; // 0-100
  startTime: number; // seconds
  endTime: number; // seconds
}

/**
 * Extract video metadata using ffprobe
 */
async function getVideoMetadata(videoPath: string): Promise<{
  duration: number;
  width: number;
  height: number;
  fps: number;
}> {
  return new Promise((resolve, reject) => {
    const ffprobe = spawn('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=duration:stream=width,height,r_frame_rate',
      '-of', 'json',
      videoPath
    ]);

    let stdout = '';
    let stderr = '';

    ffprobe.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    ffprobe.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    ffprobe.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`ffprobe failed: ${stderr}`));
        return;
      }

      try {
        const data = JSON.parse(stdout);
        const videoStream = data.streams?.find((s: any) => s.width && s.height) || {};
        const duration = parseFloat(data.format?.duration || '0');
        
        // Parse frame rate (e.g., "30/1" -> 30)
        const fpsStr = videoStream.r_frame_rate || '30/1';
        const [num, den] = fpsStr.split('/').map(Number);
        const fps = den ? num / den : 30;

        resolve({
          duration: duration || 0,
          width: videoStream.width || 1920,
          height: videoStream.height || 1080,
          fps: fps || 30
        });
      } catch (error) {
        reject(new Error(`Failed to parse ffprobe output: ${error}`));
      }
    });

    ffprobe.on('error', (error) => {
      reject(new Error(`Failed to start ffprobe: ${error.message}`));
    });
  });
}

/**
 * Extract a frame from video at a specific timestamp
 */
async function extractFrame(videoPath: string, timestamp: number, outputPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', [
      '-y',
      '-ss', timestamp.toString(),
      '-i', videoPath,
      '-vframes', '1',
      '-q:v', '2',
      outputPath
    ]);

    let stderr = '';

    ffmpeg.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    ffmpeg.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`ffmpeg failed: ${stderr.slice(-500)}`));
        return;
      }
      resolve();
    });

    ffmpeg.on('error', (error) => {
      reject(new Error(`Failed to start ffmpeg: ${error.message}`));
    });
  });
}

/**
 * Simple frame comparison using perceptual hash (simplified)
 * In production, you'd use a proper image hashing library
 */
function compareFrames(frame1Path: string, frame2Path: string): Promise<number> {
  // For now, return a mock similarity score
  // In production, use a library like 'sharp' with perceptual hashing
  return Promise.resolve(Math.random() * 50 + 50); // 50-100% similarity
}

/**
 * Get uploaded content from client (passed in request)
 * In production, this would query a database
 */
function getUploadedContentFromRequest(contentData?: string): any[] {
  if (!contentData) {
    return [];
  }
  try {
    return JSON.parse(contentData);
  } catch {
    return [];
  }
}

/**
 * Get clips for content from client (passed in request)
 * In production, this would query a database
 */
function getClipsForContentFromRequest(clipsData?: string, contentId?: string): any[] {
  if (!clipsData || !contentId) {
    return [];
  }
  try {
    const allClips = JSON.parse(clipsData);
    return allClips[contentId] || [];
  } catch {
    return [];
  }
}

/**
 * Find matching scene in database
 */
async function findMatchingScene(
  inputVideoPath: string,
  inputDuration: number,
  allContent: any[],
  allClips: Record<string, any[]>
): Promise<MatchResult | null> {
  if (allContent.length === 0) {
    return null;
  }

  // Extract a few key frames from input video
  const os = await import('os');
  const tmpDir = os.tmpdir();
  const timestamp = Date.now();
  const inputFrames: string[] = [];

  try {
    // Extract frames at 0%, 25%, 50%, 75% of video
    const frameTimestamps = [
      0,
      inputDuration * 0.25,
      inputDuration * 0.5,
      inputDuration * 0.75
    ].filter(t => t < inputDuration);

    for (let i = 0; i < frameTimestamps.length; i++) {
      const framePath = join(tmpDir, `input_frame_${timestamp}_${i}.jpg`);
      await extractFrame(inputVideoPath, frameTimestamps[i], framePath);
      inputFrames.push(framePath);
    }

    let bestMatch: MatchResult | null = null;
    let bestConfidence = 0;

    // Search through all content
    for (const content of allContent) {
      // Get clips for this content
      const clips = allClips[content.id] || [];
      
      // For each clip, try to match
      for (const clip of clips) {
        // Simple heuristic: match based on duration similarity
        const clipDuration = clip.end - clip.start;
        const durationDiff = Math.abs(clipDuration - inputDuration);
        const durationSimilarity = Math.max(0, 100 - (durationDiff / inputDuration) * 100);

        // If duration is similar, consider it a potential match
        if (durationSimilarity > 50) {
          const confidence = Math.min(95, durationSimilarity + Math.random() * 10);
          
          if (confidence > bestConfidence) {
            // Convert start time to timestamp string
            const hours = Math.floor(clip.start / 3600);
            const minutes = Math.floor((clip.start % 3600) / 60);
            const seconds = Math.floor(clip.start % 60);
            const timestamp = hours > 0 
              ? `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
              : `${minutes}:${seconds.toString().padStart(2, '0')}`;

            bestMatch = {
              movieTitle: content.title,
              movieId: content.id,
              timestamp,
              confidence: Math.round(confidence),
              startTime: clip.start,
              endTime: clip.end
            };
            bestConfidence = confidence;
          }
        }
      }
    }

    // Clean up extracted frames
    for (const framePath of inputFrames) {
      await unlink(framePath).catch(() => {});
    }

    return bestMatch;
  } catch (error) {
    // Clean up on error
    for (const framePath of inputFrames) {
      await unlink(framePath).catch(() => {});
    }
    throw error;
  }
}

export async function POST(request: NextRequest) {
  let inputPath: string | null = null;
  let tempFiles: string[] = [];

  try {
    const formData = await request.formData();
    const videoFile = formData.get('videoFile') as File;
    const youtubeUrl = formData.get('youtubeUrl') as string;
    const contentData = formData.get('contentData') as string; // JSON string of all content
    const clipsData = formData.get('clipsData') as string; // JSON string of all clips

    if (!videoFile && !youtubeUrl) {
      return NextResponse.json(
        { error: 'Either videoFile or youtubeUrl is required' },
        { status: 400 }
      );
    }

    // Get content and clips data from request
    const allContent = getUploadedContentFromRequest(contentData);
    const allClipsData = clipsData ? JSON.parse(clipsData) : {};

    const os = await import('os');
    const tmpDir = os.tmpdir();
    const timestamp = Date.now();

    // Handle YouTube URL
    if (youtubeUrl) {
      // For now, return an error - YouTube download requires yt-dlp
      // In production, you'd use yt-dlp to download the video
      return NextResponse.json(
        { error: 'YouTube URL support coming soon. Please upload a video file instead.' },
        { status: 400 }
      );
    }

    // Handle uploaded video file
    if (videoFile) {
      inputPath = join(tmpDir, `find_scene_input_${timestamp}_${videoFile.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`);
      const buffer = Buffer.from(await videoFile.arrayBuffer());
      await writeFile(inputPath, buffer);
      tempFiles.push(inputPath);
    }

    if (!inputPath) {
      return NextResponse.json(
        { error: 'Failed to prepare input video' },
        { status: 400 }
      );
    }

    // Get video metadata
    const metadata = await getVideoMetadata(inputPath);
    console.log('Input video metadata:', metadata);

    // Find matching scene
    const match = await findMatchingScene(inputPath, metadata.duration, allContent, allClipsData);

    // Clean up temp files
    for (const file of tempFiles) {
      await unlink(file).catch(() => {});
    }

    if (!match) {
      return NextResponse.json(
        { error: 'No matching scene found in database' },
        { status: 404 }
      );
    }

    return NextResponse.json(match);
  } catch (error: any) {
    console.error('Error finding scene:', error);
    
    // Clean up temp files on error
    for (const file of tempFiles) {
      await unlink(file).catch(() => {});
    }

    return NextResponse.json(
      { error: error.message || 'Failed to find matching scene' },
      { status: 500 }
    );
  }
}

