/**
 * API Route for converting videos to web-compatible format (H.264 + AAC)
 * Converts any video format to MP4 with H.264 video codec and AAC audio codec
 */

import { NextRequest, NextResponse } from 'next/server';
import { writeFile, unlink, readFile, stat } from 'fs/promises';
import { join } from 'path';
import { spawn } from 'child_process';

export async function POST(request: NextRequest) {
  let inputPath: string | null = null;
  let outputPath: string | null = null;

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      );
    }

    // Save uploaded file temporarily
    const buffer = Buffer.from(await file.arrayBuffer());
    const os = await import('os');
    const tmpDir = os.tmpdir();
    const timestamp = Date.now();
    inputPath = join(tmpDir, `convert_input_${timestamp}_${file.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`);
    outputPath = join(tmpDir, `convert_output_${timestamp}.mp4`);

    await writeFile(inputPath, buffer);

    console.log(`🔄 Converting video: ${file.name} to H.264/AAC format...`);

    // Convert to MP4 with H.264 video codec and AAC audio codec
    // -c:v libx264: Use H.264 video codec
    // -preset medium: Balance between speed and compression
    // -crf 23: Good quality (lower = better quality, 18-28 is typical range)
    // -c:a aac: Use AAC audio codec
    // -b:a 192k: Audio bitrate
    // -movflags +faststart: Enable fast start for web playback
    // -pix_fmt yuv420p: Ensure compatibility with all browsers
    const ffmpegArgs = [
      '-y',
      '-i', inputPath,
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '23',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-movflags', '+faststart',
      '-pix_fmt', 'yuv420p',
      outputPath
    ];

    // Execute ffmpeg using spawn for better control
    await new Promise<void>((resolve, reject) => {
      const ffmpeg = spawn('ffmpeg', ffmpegArgs);
      let stderr = '';
      
      ffmpeg.stderr.on('data', (data) => {
        stderr += data.toString();
      });
      
      ffmpeg.on('close', async (code) => {
        // Wait a moment for file to be written
        await new Promise(resolve => setTimeout(resolve, 200));
        
        // Check if output file exists and has content
        if (!outputPath) {
          reject(new Error('Output path not set'));
          return;
        }
        
        try {
          const stats = await stat(outputPath);
          if (stats.size > 0) {
            // Success - file exists with content
            console.log('✅ Video conversion completed');
            resolve();
          } else {
            reject(new Error('FFmpeg created empty output file'));
          }
        } catch (statError) {
          // File doesn't exist - error
          reject(new Error(`FFmpeg failed (exit code ${code}): ${stderr.slice(-500)}`));
        }
      });
      
      ffmpeg.on('error', (error) => {
        reject(new Error(`Failed to start ffmpeg: ${error.message}`));
      });
    });

    // Read the converted file
    const convertedBuffer = await readFile(outputPath);
    const convertedFile = new File([convertedBuffer], file.name.replace(/\.[^/.]+$/, '.mp4'), {
      type: 'video/mp4',
    });

    // Clean up temp files
    try {
      await unlink(inputPath);
      await unlink(outputPath);
    } catch (cleanupError) {
      console.warn('Failed to cleanup temp files:', cleanupError);
    }

    // Return the converted file as a blob
    return new NextResponse(convertedFile, {
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Disposition': `attachment; filename="${convertedFile.name}"`,
      },
    });
  } catch (error: any) {
    console.error('Error converting video:', error);

    // Clean up temp files on error
    if (inputPath) {
      try {
        await unlink(inputPath);
      } catch (e) {
        // Ignore cleanup errors
      }
    }
    if (outputPath) {
      try {
        await unlink(outputPath);
      } catch (e) {
        // Ignore cleanup errors
      }
    }

    return NextResponse.json(
      { error: 'Failed to convert video', details: error.message },
      { status: 500 }
    );
  }
}

