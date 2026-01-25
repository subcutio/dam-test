/**
 * API Route: /api/thumbnail/extract
 * 
 * Extracts a thumbnail frame from a video at a specific timestamp
 * 
 * POST body:
 * {
 *   videoFile: File (multipart/form-data)
 *   timestamp: number (seconds)
 * }
 */

import { NextRequest, NextResponse } from 'next/server';
import { spawn } from 'child_process';
import { writeFile, unlink } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';

export async function POST(request: NextRequest) {
  let inputPath: string | null = null;
  let outputPath: string | null = null;

  try {
    const formData = await request.formData();
    const videoFile = formData.get('videoFile') as File;
    const timestamp = parseFloat(formData.get('timestamp') as string || '0');

    if (!videoFile) {
      return NextResponse.json(
        { error: 'Missing video file' },
        { status: 400 }
      );
    }

    console.log(`Extracting thumbnail from: ${videoFile.name} at ${timestamp}s`);

    // Save uploaded file to temp directory
    const buffer = await videoFile.arrayBuffer();
    const fs = await import('fs/promises');
    const path = await import('path');
    const os = await import('os');

    const tmpDir = os.tmpdir();
    const timestampStr = Date.now();
    inputPath = path.join(tmpDir, `input_${timestampStr}.${videoFile.name.split('.').pop() || 'mp4'}`);
    outputPath = path.join(tmpDir, `thumbnail_${timestampStr}.jpg`);

    await fs.writeFile(inputPath, Buffer.from(buffer));

    // Extract frame using ffmpeg
    await new Promise<void>((resolve, reject) => {
      const ffmpeg = spawn('ffmpeg', [
        '-y',
        '-ss', timestamp.toString(),
        '-i', inputPath!,
        '-vframes', '1',
        '-q:v', '2', // High quality
        '-vf', 'scale=1920:-1', // Scale to max width 1920, maintain aspect ratio
        outputPath!,
      ]);

      let stderr = '';

      ffmpeg.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      ffmpeg.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(`FFmpeg exited with code ${code}: ${stderr.slice(-500)}`));
        } else {
          resolve();
        }
      });

      ffmpeg.on('error', (error) => {
        reject(new Error(`Failed to start ffmpeg: ${error.message}`));
      });
    });

    // Read the generated thumbnail
    const thumbnailBuffer = await fs.readFile(outputPath);
    const thumbnailBase64 = thumbnailBuffer.toString('base64');

    // Clean up temp files
    await fs.unlink(inputPath).catch(() => {});
    await fs.unlink(outputPath).catch(() => {});

    return NextResponse.json({
      success: true,
      thumbnail: `data:image/jpeg;base64,${thumbnailBase64}`,
    });
  } catch (error: any) {
    console.error('Error extracting thumbnail:', error);

    // Clean up temp files on error
    if (inputPath) {
      await unlink(inputPath).catch(() => {});
    }
    if (outputPath) {
      await unlink(outputPath).catch(() => {});
    }

    return NextResponse.json(
      { error: error.message || 'Failed to extract thumbnail' },
      { status: 500 }
    );
  }
}
