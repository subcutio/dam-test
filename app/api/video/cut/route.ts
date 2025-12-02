/**
 * API Route: /api/video/cut
 * 
 * Uses ffmpeg to cut a video segment from a timestamp range
 * and export it in the specified aspect ratio.
 * 
 * POST body:
 * {
 *   videoFile: File (multipart/form-data),
 *   startTime: string (e.g., "0:05:30"),
 *   endTime: string (e.g., "0:06:45"),
 *   aspectRatio: "16:9" | "9:16" | "1:1"
 * }
 */

import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const videoFile = formData.get('videoFile') as File;
    const startTime = formData.get('startTime') as string;
    const endTime = formData.get('endTime') as string;
    const aspectRatio = formData.get('aspectRatio') as '16:9' | '9:16' | '1:1';

    if (!videoFile || !startTime || !endTime || !aspectRatio) {
      return NextResponse.json(
        { error: 'Missing required parameters' },
        { status: 400 }
      );
    }

    // Convert time strings to seconds for ffmpeg
    const startSeconds = timeToSeconds(startTime);
    const endSeconds = timeToSeconds(endTime);
    let duration = endSeconds - startSeconds;

    if (duration <= 0) {
      return NextResponse.json(
        { error: 'Invalid time range: end time must be after start time' },
        { status: 400 }
      );
    }

    // We'll calculate crop dimensions after we know the actual video dimensions
    // For now, just set up the aspect ratio logic
    let cropFilter = '';

    // Save uploaded file temporarily
    console.log(`Received video file: ${videoFile.name}, size: ${videoFile.size}, type: ${videoFile.type}`);
    const buffer = await videoFile.arrayBuffer();
    console.log(`Buffer size: ${buffer.byteLength} bytes`);
    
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
      
      // Verify input file was written
      const inputStats = await fs.stat(inputPath);
      if (inputStats.size === 0) {
        throw new Error('Input file is empty');
      }
      if (inputStats.size !== buffer.byteLength) {
        throw new Error(`Input file size mismatch: expected ${buffer.byteLength}, got ${inputStats.size}`);
      }
      console.log(`Input file written: ${inputPath} (${inputStats.size} bytes)`);
      console.log(`Time range: ${startTime} (${startSeconds}s) to ${endTime} (${endSeconds}s), duration: ${duration}s`);

      // First, probe the video to get its duration and validate it
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      // Probe the video to get its actual dimensions and duration
      let videoDuration: number | null = null;
      let videoWidth: number = 1920;
      let videoHeight: number = 1080;
      
      try {
        // Get video dimensions
        const dimensionResult = await execAsync(`ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of default=noprint_wrappers=1 "${inputPath}"`, {
          maxBuffer: 1024 * 1024
        });
        const dimensionMatch = dimensionResult.stdout.match(/width=(\d+)\s+height=(\d+)/);
        if (dimensionMatch) {
          videoWidth = parseInt(dimensionMatch[1]);
          videoHeight = parseInt(dimensionMatch[2]);
          console.log(`Video dimensions: ${videoWidth}x${videoHeight}`);
        }
        
        // Get video duration
        const durationResult = await execAsync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${inputPath}"`, {
          maxBuffer: 1024 * 1024
        });
        videoDuration = parseFloat(durationResult.stdout.trim());
        console.log(`Video duration: ${videoDuration} seconds`);
        
        if (isNaN(videoDuration) || videoDuration <= 0) {
          console.warn('Unable to determine video duration, proceeding anyway');
          videoDuration = null;
        } else {
          if (startSeconds >= videoDuration) {
            throw new Error(`Start time (${startSeconds}s) is beyond video duration (${videoDuration}s)`);
          }
          
          if (startSeconds + duration > videoDuration) {
            console.warn(`Requested duration extends beyond video end. Adjusting duration from ${duration}s to ${videoDuration - startSeconds}s`);
            duration = videoDuration - startSeconds;
          }
        }
      } catch (probeError: any) {
        console.error('Error probing video (will continue anyway):', probeError.message || probeError);
        // Continue anyway - the video might still be processable
        videoDuration = null;
      }
      
      // Calculate crop dimensions based on actual video size
      if (aspectRatio === '9:16') {
        // Vertical/Portrait: crop width to maintain 9:16 aspect ratio
        // Calculate width based on height: width = height * 9/16
        const targetWidth = Math.floor(videoHeight * 9 / 16);
        const targetHeight = videoHeight;
        // Make sure we don't exceed the video width
        const cropWidth = Math.min(targetWidth, videoWidth);
        const cropHeight = targetHeight;
        cropFilter = `crop=${cropWidth}:${cropHeight}:(iw-${cropWidth})/2:0`;
        console.log(`9:16 crop: ${cropWidth}x${cropHeight} from ${videoWidth}x${videoHeight}`);
      } else if (aspectRatio === '1:1') {
        // Square: crop to center, use smaller dimension
        const cropSize = Math.min(videoWidth, videoHeight);
        cropFilter = `crop=${cropSize}:${cropSize}:(iw-${cropSize})/2:(ih-${cropSize})/2`;
        console.log(`1:1 crop: ${cropSize}x${cropSize} from ${videoWidth}x${videoHeight}`);
      } else {
        // 16:9: scale to standard size or keep original
        cropFilter = `scale=${videoWidth}:${videoHeight}`;
        console.log(`16:9 scale: ${videoWidth}x${videoHeight}`);
      }

      // Build ffmpeg arguments
      // Always re-encode for reliability (stream copy can fail if start time isn't on keyframe)
      let ffmpegArgs: string[];
      
      if (aspectRatio === '16:9') {
        // Just cut, no resizing - lossless quality
        ffmpegArgs = [
          '-y',
          '-ss', startSeconds.toString(),
          '-i', inputPath,
          '-t', duration.toString(),
          '-c:v', 'libx264',
          '-crf', '0', // Lossless quality (CRF 0 = lossless)
          '-preset', 'slow', // Slower preset for better quality
          '-c:a', 'copy', // Copy audio without re-encoding to preserve quality
          '-movflags', '+faststart',
          outputPath
        ];
      } else {
        // Need to crop/resize, so re-encode with lossless quality
        ffmpegArgs = [
          '-y',
          '-ss', startSeconds.toString(),
          '-i', inputPath,
          '-t', duration.toString(),
          '-vf', cropFilter,
          '-c:v', 'libx264',
          '-crf', '0', // Lossless quality (CRF 0 = lossless)
          '-preset', 'slow', // Slower preset for better quality
          '-c:a', 'copy', // Copy audio without re-encoding to preserve quality
          '-movflags', '+faststart',
          outputPath
        ];
      }

      // Execute ffmpeg using spawn for better control
      await new Promise<void>((resolve, reject) => {
        console.log(`Executing ffmpeg with args: ${ffmpegArgs.join(' ')}`);
        const ffmpeg = spawn('ffmpeg', ffmpegArgs);
        let stderr = '';
        let stdout = '';
        
        ffmpeg.stderr.on('data', (data) => {
          const output = data.toString();
          stderr += output;
          // Log progress (ffmpeg writes progress to stderr)
          if (output.includes('time=')) {
            console.log(`FFmpeg progress: ${output.trim()}`);
          }
        });
        
        ffmpeg.stdout.on('data', (data) => {
          stdout += data.toString();
        });
        
        ffmpeg.on('close', async (code) => {
          console.log(`FFmpeg exited with code: ${code}`);
          console.log(`FFmpeg stderr (last 2000 chars): ${stderr.slice(-2000)}`);
          console.log(`FFmpeg stdout: ${stdout}`);
          
          // Wait longer for file to be written (especially for larger files)
          await new Promise(resolve => setTimeout(resolve, 2000));
          
          // Check if output file exists and has content
          try {
            const stats = await fs.stat(outputPath);
            console.log(`Output file size: ${stats.size} bytes`);
            if (stats.size > 0) {
              // Success - file exists with content
              resolve();
            } else {
              // Check if ffmpeg actually failed
              const errorOutput = stderr || stdout || 'No error output';
              console.error('FFmpeg full stderr:', stderr);
              console.error('FFmpeg full stdout:', stdout);
              // Check exit code - 0 means success, non-zero means error
              if (code !== 0) {
                // Extract the actual error message from stderr
                const errorLines = stderr.split('\n').filter(line => 
                  line.includes('Error') || 
                  line.includes('Invalid') || 
                  line.includes('failed') ||
                  line.includes('cannot')
                );
                const errorMsg = errorLines.length > 0 
                  ? errorLines.join('; ') 
                  : stderr.slice(-1000);
                reject(new Error(`FFmpeg failed with exit code ${code}. ${errorMsg}`));
              } else {
                reject(new Error(`FFmpeg completed but created empty output file. This might indicate an issue with the input video format or the specified time range.`));
              }
            }
          } catch (statError) {
            // File doesn't exist - error
            const errorOutput = stderr || stdout || 'No error output';
            console.error('FFmpeg full stderr:', stderr);
            console.error('FFmpeg full stdout:', stdout);
            const errorLines = stderr.split('\n').filter(line => 
              line.includes('Error') || 
              line.includes('Invalid') || 
              line.includes('failed') ||
              line.includes('cannot')
            );
            const errorMsg = errorLines.length > 0 
              ? errorLines.join('; ') 
              : stderr.slice(-1000);
            reject(new Error(`FFmpeg failed (exit code ${code}). Output file not found. ${errorMsg}`));
          }
        });
        
        ffmpeg.on('error', (error) => {
          console.error('FFmpeg spawn error:', error);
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
          'Content-Disposition': `attachment; filename="cut_${startTime.replace(/:/g, '-')}_to_${endTime.replace(/:/g, '-')}_${aspectRatio}.mp4"`,
        },
      });
    } catch (error) {
      // Clean up on error
      await fs.unlink(inputPath).catch(() => {});
      await fs.unlink(outputPath).catch(() => {});
      throw error;
    }

  } catch (error) {
    console.error('Error processing video cut:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    const errorDetails = error instanceof Error && 'stderr' in error ? (error as any).stderr : undefined;
    
    return NextResponse.json(
      { 
        error: 'Failed to process video cut', 
        details: errorMessage,
        stderr: errorDetails
      },
      { status: 500 }
    );
  }
}

function timeToSeconds(timeStr: string): number {
  // Handle formats like "1:30", "0:1:30", "1:30:45"
  const parts = timeStr.split(':').map(Number);
  if (parts.length === 2) {
    // MM:SS format
    return parts[0] * 60 + parts[1];
  } else if (parts.length === 3) {
    // HH:MM:SS format
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  } else if (parts.length === 1) {
    // Just seconds
    return parts[0];
  }
  console.warn(`Invalid time format: ${timeStr}, defaulting to 0`);
  return 0;
}

