/**
 * API Route for uploading video files to S3
 * Handles direct file uploads from the client
 */

import { NextRequest, NextResponse } from 'next/server';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const s3Client = new S3Client({
  region: process.env.AWS_REGION || 'us-east-2',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

const BUCKET_NAME = process.env.AWS_S3_BUCKET_NAME || 'tfz-dam-bucket';

// Increase timeout for large file uploads
export const maxDuration = 1800; // 30 minutes (Vercel max is 300s for hobby, 900s for pro, but we set it high for other platforms)

/**
 * POST /api/aws/upload-video
 * Upload a video file to S3
 */
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const contentId = formData.get('contentId') as string;
    const fileName = formData.get('fileName') as string || file.name;

    if (!file || !contentId) {
      return NextResponse.json(
        { error: 'file and contentId are required' },
        { status: 400 }
      );
    }

    const fileSizeMB = (file.size / (1024 * 1024)).toFixed(2);
    const fileSizeGB = (file.size / (1024 * 1024 * 1024)).toFixed(2);
    console.log(`📤 Starting S3 upload: ${fileName} (${fileSizeMB} MB / ${fileSizeGB} GB)`);

    // Determine the S3 key based on content type
    // Format: videos/{contentId}/{fileName} or videos/{contentId}/episodes/{episodeNumber}/{fileName}
    let key = `videos/${contentId}/${fileName}`;
    
    // Check if this is an episode
    const episodeNumber = formData.get('episodeNumber');
    if (episodeNumber) {
      key = `videos/${contentId}/episodes/${episodeNumber}/${fileName}`;
    }

    // Check if this is a clip
    const clipId = formData.get('clipId');
    const aspectRatio = formData.get('aspectRatio');
    if (clipId) {
      if (aspectRatio) {
        key = `videos/${contentId}/clips/${clipId}/${aspectRatio}/${fileName}`;
      } else {
        key = `videos/${contentId}/clips/${clipId}/${fileName}`;
      }
    }

    // Convert File to Buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const command = new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
      Body: buffer,
      ContentType: file.type || 'video/mp4',
      Metadata: {
        originalName: file.name,
        uploadedAt: new Date().toISOString(),
        contentId: contentId,
      },
    });

    console.log(`⏳ Uploading to S3... (this may take several minutes for large files)`);
    await s3Client.send(command);
    
    const uploadTime = ((Date.now() - startTime) / 1000).toFixed(0);
    console.log(`✅ Upload completed in ${uploadTime} seconds`);

    // Return the S3 key (path) for reference
    return NextResponse.json({
      success: true,
      key: key,
      url: `s3://${BUCKET_NAME}/${key}`,
      uploadTime: uploadTime,
    });
  } catch (error: any) {
    const uploadTime = ((Date.now() - startTime) / 1000).toFixed(0);
    console.error(`❌ Error uploading video to S3 after ${uploadTime} seconds:`, error);
    return NextResponse.json(
      { error: 'Failed to upload video', details: error.message, uploadTime: uploadTime },
      { status: 500 }
    );
  }
}

