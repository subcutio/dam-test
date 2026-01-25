/**
 * API Route: /api/sharpen
 * 
 * Sharpens an image using ffmpeg's unsharp filter
 * 
 * POST body:
 * {
 *   imageFile: File (multipart/form-data)
 *   intensity: number (optional, default: 1.0)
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
    const intensity = parseFloat(formData.get('intensity') as string || '1.0');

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

    console.log(`Sharpening image: ${imageFile.name} with intensity: ${intensity}`);

    // Save uploaded file to temp directory
    const buffer = await imageFile.arrayBuffer();
    const fs = await import('fs/promises');
    const path = await import('path');
    const os = await import('os');

    const tmpDir = os.tmpdir();
    const timestampStr = Date.now();
    const fileExtension = imageFile.name.split('.').pop() || 'jpg';
    inputPath = path.join(tmpDir, `input_${timestampStr}.${fileExtension}`);
    outputPath = path.join(tmpDir, `sharpened_${timestampStr}.${fileExtension}`);

    await fs.writeFile(inputPath, Buffer.from(buffer));

    // Sharpen image using ffmpeg unsharp filter
    // unsharp=5:5:1.0:5:5:0.0
    // luma_msize_x:luma_msize_y:luma_amount:chroma_msize_x:chroma_msize_y:chroma_amount
    // Using intensity to control the luma_amount (sharpening strength)
    const unsharpValue = `${Math.max(1, Math.min(10, Math.round(intensity * 5)))}:${Math.max(1, Math.min(10, Math.round(intensity * 5)))}:${intensity}:${Math.max(1, Math.min(10, Math.round(intensity * 5)))}:${Math.max(1, Math.min(10, Math.round(intensity * 5)))}:0.0`;

    await new Promise<void>((resolve, reject) => {
      const ffmpeg = spawn('ffmpeg', [
        '-y',
        '-i', inputPath!,
        '-vf', `unsharp=${unsharpValue}`,
        '-q:v', '2', // High quality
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

    // Read the sharpened image
    const sharpenedBuffer = await fs.readFile(outputPath);
    const sharpenedBase64 = sharpenedBuffer.toString('base64');
    const mimeType = imageFile.type || 'image/jpeg';

    // Clean up temp files
    await fs.unlink(inputPath).catch(() => {});
    await fs.unlink(outputPath).catch(() => {});

    return NextResponse.json({
      success: true,
      image: `data:${mimeType};base64,${sharpenedBase64}`,
    });
  } catch (error: any) {
    console.error('Error sharpening image:', error);

    // Clean up temp files on error
    if (inputPath) {
      await unlink(inputPath).catch(() => {});
    }
    if (outputPath) {
      await unlink(outputPath).catch(() => {});
    }

    return NextResponse.json(
      { error: error.message || 'Failed to sharpen image' },
      { status: 500 }
    );
  }
}
