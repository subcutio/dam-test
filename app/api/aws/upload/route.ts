/**
 * API Route for uploading videos to S3
 * Handles presigned URL generation for direct client uploads
 */

import { NextRequest, NextResponse } from 'next/server';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const s3Client = new S3Client({
  region: process.env.AWS_REGION || 'us-east-2',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

const BUCKET_NAME = process.env.AWS_S3_BUCKET_NAME || 'tfz-dam-bucket';

/**
 * POST /api/aws/upload
 * Generate presigned URL for direct client upload to S3
 */
export async function POST(request: NextRequest) {
  try {
    const { contentId, fileName, fileType } = await request.json();
    
    if (!contentId || !fileName) {
      return NextResponse.json(
        { error: 'contentId and fileName are required' },
        { status: 400 }
      );
    }
    
    const key = `videos/${contentId}/${fileName}`;
    
    const command = new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
      ContentType: fileType || 'video/mp4',
    });
    
    // Generate presigned URL valid for 1 hour
    const presignedUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });
    
    return NextResponse.json({
      uploadUrl: presignedUrl,
      key: key,
    });
  } catch (error) {
    console.error('Error generating presigned URL:', error);
    return NextResponse.json(
      { error: 'Failed to generate upload URL' },
      { status: 500 }
    );
  }
}

