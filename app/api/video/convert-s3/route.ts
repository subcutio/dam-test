/**
 * API Route for converting videos from S3 to web-compatible format
 * Downloads from S3, converts, and uploads back to S3
 */

import { NextRequest, NextResponse } from 'next/server';
import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { writeFile, unlink, readFile, stat } from 'fs/promises';
import { join } from 'path';
import { spawn } from 'child_process';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const s3Client = new S3Client({
  region: process.env.AWS_REGION || 'us-east-2',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

const BUCKET_NAME = process.env.AWS_S3_BUCKET_NAME || 'tfz-dam-bucket';

export async function POST(request: NextRequest) {
  let inputPath: string | null = null;
  let outputPath: string | null = null;

  try {
    const { s3Key } = await request.json();

    if (!s3Key) {
      return NextResponse.json(
        { error: 's3Key is required' },
        { status: 400 }
      );
    }

    console.log(`🔄 Converting video from S3: ${s3Key}`);

    // Download video from S3
    const getCommand = new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: s3Key,
    });

    const s3Response = await s3Client.send(getCommand);
    const chunks: Uint8Array[] = [];
    
    if (s3Response.Body) {
      for await (const chunk of s3Response.Body as any) {
        chunks.push(chunk);
      }
    }

    const buffer = Buffer.concat(chunks);
    console.log(`  Downloaded ${(buffer.length / (1024 * 1024)).toFixed(2)} MB from S3`);

    // Save to temp file
    const os = await import('os');
    const tmpDir = os.tmpdir();
    const timestamp = Date.now();
    inputPath = join(tmpDir, `convert_s3_input_${timestamp}.mp4`);
    outputPath = join(tmpDir, `convert_s3_output_${timestamp}.mp4`);

    await writeFile(inputPath, buffer);

    // Convert to H.264/AAC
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

    await new Promise<void>((resolve, reject) => {
      const ffmpeg = spawn('ffmpeg', ffmpegArgs);
      let stderr = '';
      
      ffmpeg.stderr.on('data', (data) => {
        stderr += data.toString();
      });
      
      ffmpeg.on('close', async (code) => {
        await new Promise(resolve => setTimeout(resolve, 200));
        
        if (!outputPath) {
          reject(new Error('Output path not set'));
          return;
        }
        
        try {
          const stats = await stat(outputPath);
          if (stats.size > 0) {
            console.log(`  ✅ Conversion completed: ${(stats.size / (1024 * 1024)).toFixed(2)} MB`);
            resolve();
          } else {
            reject(new Error('FFmpeg created empty output file'));
          }
        } catch (statError) {
          reject(new Error(`FFmpeg failed (exit code ${code}): ${stderr.slice(-500)}`));
        }
      });
      
      ffmpeg.on('error', (error) => {
        reject(new Error(`Failed to start ffmpeg: ${error.message}`));
      });
    });

    // Read converted file
    const convertedBuffer = await readFile(outputPath);
    console.log(`  Uploading converted video back to S3...`);

    // Upload converted video back to S3 (replace original)
    const putCommand = new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: s3Key,
      Body: convertedBuffer,
      ContentType: 'video/mp4',
      Metadata: {
        converted: 'true',
        convertedAt: new Date().toISOString(),
      },
    });

    await s3Client.send(putCommand);
    console.log(`  ✅ Converted video uploaded to S3: ${s3Key}`);

    // Clean up temp files
    try {
      await unlink(inputPath);
      await unlink(outputPath);
    } catch (cleanupError) {
      console.warn('Failed to cleanup temp files:', cleanupError);
    }

    return NextResponse.json({
      success: true,
      message: 'Video converted and uploaded successfully',
      s3Key: s3Key,
    });
  } catch (error: any) {
    console.error('Error converting video from S3:', error);

    // Clean up temp files on error
    if (inputPath) {
      try {
        await unlink(inputPath);
      } catch (e) {}
    }
    if (outputPath) {
      try {
        await unlink(outputPath);
      } catch (e) {}
    }

    return NextResponse.json(
      { error: 'Failed to convert video', details: error.message },
      { status: 500 }
    );
  }
}

