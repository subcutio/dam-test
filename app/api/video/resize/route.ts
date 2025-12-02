/**
 * API Route: /api/video/resize
 * 
 * Uses ffmpeg to resize a video to a different aspect ratio.
 * 
 * POST body:
 * {
 *   videoFile: File (multipart/form-data),
 *   aspectRatio: "16:9" | "9:16" | "1:1"
 * }
 */

import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const videoFile = formData.get('videoFile') as File;
    const aspectRatio = formData.get('aspectRatio') as '16:9' | '9:16' | '1:1';

    if (!videoFile || !aspectRatio) {
      return NextResponse.json(
        { error: 'Missing required parameters' },
        { status: 400 }
      );
    }

    // Calculate video dimensions based on aspect ratio
    let width = 1920;
    let height = 1080;
    let cropFilter = '';

    if (aspectRatio === '9:16') {
      // Vertical/Portrait: crop to center, maintain height
      width = 608; // 1080 * 9/16
      height = 1080;
      cropFilter = `crop=${width}:${height}:(iw-${width})/2:0`;
    } else if (aspectRatio === '1:1') {
      // Square: crop to center, use smaller dimension
      width = 1080;
      height = 1080;
      cropFilter = `crop=${width}:${height}:(iw-${width})/2:0`;
    } else {
      // 16:9: keep original or scale
      cropFilter = 'scale=1920:1080';
    }

    // Save uploaded file temporarily
    const buffer = await videoFile.arrayBuffer();
    const fs = await import('fs/promises');
    const path = await import('path');
    const os = await import('os');
    const { spawn } = await import('child_process');

    const tmpDir = os.tmpdir();
    const timestamp = Date.now();
    const inputPath = path.join(tmpDir, `input_${timestamp}.mp4`);
    const outputPath = path.join(tmpDir, `output_${timestamp}.mp4`);

    try {
      // Write input file
      await fs.writeFile(inputPath, Buffer.from(buffer));

      // Build ffmpeg arguments
      const ffmpegArgs = [
        '-y',
        '-i', inputPath,
        '-vf', cropFilter,
        '-c:v', 'libx264',
        '-c:a', 'copy',
        '-preset', 'fast',
        '-crf', '23',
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
          try {
            const stats = await fs.stat(outputPath);
            if (stats.size > 0) {
              // Success - file exists with content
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

      // Read output file
      const outputBuffer = await fs.readFile(outputPath);

      // Clean up temporary files
      await fs.unlink(inputPath).catch(() => {});
      await fs.unlink(outputPath).catch(() => {});

      // Return the processed video file
      return new NextResponse(outputBuffer, {
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Disposition': `attachment; filename="resized_${aspectRatio}.mp4"`,
        },
      });
    } catch (error) {
      // Clean up on error
      await fs.unlink(inputPath).catch(() => {});
      await fs.unlink(outputPath).catch(() => {});
      throw error;
    }
  } catch (error) {
    console.error('Error processing video resize:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    const errorDetails = error instanceof Error && 'stderr' in error ? (error as any).stderr : undefined;
    
    return NextResponse.json(
      { 
        error: 'Failed to process video resize', 
        details: errorMessage,
        stderr: errorDetails
      },
      { status: 500 }
    );
  }
}

