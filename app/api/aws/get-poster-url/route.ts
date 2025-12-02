/**
 * API Route for getting poster URLs from S3
 * Returns presigned URLs that expire after 1 hour
 */

import { NextRequest, NextResponse } from 'next/server';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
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
 * GET /api/aws/get-poster-url?key=xxx
 * Get a presigned URL for a poster image in S3
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const key = searchParams.get('key');
    
    if (!key) {
      return NextResponse.json(
        { error: 'key parameter is required' },
        { status: 400 }
      );
    }
    
    const command = new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
    });
    
    // Generate presigned URL valid for 1 hour
    const url = await getSignedUrl(s3Client, command, { expiresIn: 3600 });
    
    return NextResponse.json({
      success: true,
      url: url,
      key: key,
    });
  } catch (error: any) {
    console.error('Error generating poster URL:', error);
    return NextResponse.json(
      { error: 'Failed to generate poster URL', details: error.message },
      { status: 500 }
    );
  }
}

