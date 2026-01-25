/**
 * API Route: /api/smart-resize
 * 
 * Intelligently resizes images with various options
 * 
 * POST body:
 * {
 *   imageFile: File (multipart/form-data)
 *   width?: number
 *   height?: number
 *   aspectRatio?: string (e.g., "16:9", "9:16", "1:1", "4:5")
 *   maintainAspectRatio?: boolean
 *   quality?: number (1-100)
 * }
 */

import { NextRequest, NextResponse } from 'next/server';
import { spawn } from 'child_process';
import { unlink } from 'fs/promises';

export async function POST(request: NextRequest) {
  let inputPath: string | null = null;
  let outputPath: string | null = null;

  try {
    const formData = await request.formData();
    const imageFile = formData.get('imageFile') as File;
    const width = formData.get('width') ? parseInt(formData.get('width') as string) : null;
    const height = formData.get('height') ? parseInt(formData.get('height') as string) : null;
    const aspectRatio = formData.get('aspectRatio') as string | null;
    const maintainAspectRatio = formData.get('maintainAspectRatio') === 'true';
    const quality = formData.get('quality') ? parseInt(formData.get('quality') as string) : 90;

    if (!imageFile) {
      return NextResponse.json(
        { error: 'Missing image file' },
        { status: 400 }
      );
    }

    if (!imageFile.type.startsWith('image/')) {
      return NextResponse.json(
        { error: 'File must be an image' },
        { status: 400 }
      );
    }

    console.log(`Resizing image: ${imageFile.name}`);

    // Save uploaded file to temp directory
    const buffer = await imageFile.arrayBuffer();
    const fs = await import('fs/promises');
    const path = await import('path');
    const os = await import('os');

    const tmpDir = os.tmpdir();
    const timestampStr = Date.now();
    const fileExtension = imageFile.name.split('.').pop() || 'jpg';
    inputPath = path.join(tmpDir, `input_${timestampStr}.${fileExtension}`);
    outputPath = path.join(tmpDir, `resized_${timestampStr}.${fileExtension}`);

    await fs.writeFile(inputPath, Buffer.from(buffer));

    // Build ffmpeg filter
    let scaleFilter = '';
    
    if (aspectRatio) {
      // Smart resize based on aspect ratio with smart cropping
      const [ratioW, ratioH] = aspectRatio.split(':').map(Number);
      const ratio = ratioW / ratioH;
      
      // Use scale and crop to maintain aspect ratio intelligently
      // Scale to cover the desired aspect ratio, then crop from center
      scaleFilter = `scale=iw*${ratio}:ih:force_original_aspect_ratio=decrease,crop=iw:iw/${ratio}:(iw-ow)/2:(ih-oh)/2`;
      
      // If width is provided, scale to that width
      if (width) {
        scaleFilter = `scale=${width}:${Math.round(width / ratio)}:force_original_aspect_ratio=decrease,crop=${width}:${Math.round(width / ratio)}:(iw-ow)/2:(ih-oh)/2`;
      } else if (height) {
        scaleFilter = `scale=${Math.round(height * ratio)}:${height}:force_original_aspect_ratio=decrease,crop=${Math.round(height * ratio)}:${height}:(iw-ow)/2:(ih-oh)/2`;
      }
    } else if (width && height) {
      if (maintainAspectRatio) {
        // Scale maintaining aspect ratio, pad if needed
        scaleFilter = `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black`;
      } else {
        // Scale to exact dimensions
        scaleFilter = `scale=${width}:${height}`;
      }
    } else if (width) {
      scaleFilter = `scale=${width}:-1`;
    } else if (height) {
      scaleFilter = `scale=-1:${height}`;
    } else {
      // No resize specified, just return original
      scaleFilter = 'null';
    }

    // Determine quality based on file type
    const qualityParam = fileExtension.toLowerCase() === 'png' ? '-q:v' : '-q:v';
    const qualityValue = fileExtension.toLowerCase() === 'png' 
      ? Math.max(0, Math.min(31, Math.round(31 * (100 - quality) / 100))) // PNG: 0-31 (lower is better)
      : Math.max(1, Math.min(31, Math.round(31 * (100 - quality) / 100))); // JPEG: 2-31 (lower is better)

    await new Promise<void>((resolve, reject) => {
      const ffmpegArgs = [
        '-y',
        '-i', inputPath!,
      ];

      if (scaleFilter !== 'null') {
        ffmpegArgs.push('-vf', scaleFilter);
      }

      ffmpegArgs.push(
        qualityParam, qualityValue.toString(),
        outputPath!,
      );

      const ffmpeg = spawn('ffmpeg', ffmpegArgs);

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

    // Read the resized image
    const resizedBuffer = await fs.readFile(outputPath);
    const resizedBase64 = resizedBuffer.toString('base64');
    const mimeType = imageFile.type || 'image/jpeg';

    // Clean up temp files
    await fs.unlink(inputPath).catch(() => {});
    await fs.unlink(outputPath).catch(() => {});

    return NextResponse.json({
      success: true,
      image: `data:${mimeType};base64,${resizedBase64}`,
    });
  } catch (error: any) {
    console.error('Error resizing image:', error);

    // Clean up temp files on error
    if (inputPath) {
      await unlink(inputPath).catch(() => {});
    }
    if (outputPath) {
      await unlink(outputPath).catch(() => {});
    }

    return NextResponse.json(
      { error: error.message || 'Failed to resize image' },
      { status: 500 }
    );
  }
}
