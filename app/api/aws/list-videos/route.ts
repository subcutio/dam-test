/**
 * API Route for listing videos in S3 for a content ID
 */

import { NextRequest, NextResponse } from 'next/server';
import { S3Client, ListObjectsV2Command } from '@aws-sdk/client-s3';

const s3Client = new S3Client({
  region: process.env.AWS_REGION || 'us-east-2',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

const BUCKET_NAME = process.env.AWS_S3_BUCKET_NAME || 'tfz-dam-bucket';

/**
 * GET /api/aws/list-videos?contentId=xxx
 * List all video files in S3 for a content ID
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const contentId = searchParams.get('contentId');
    
    if (!contentId) {
      return NextResponse.json(
        { error: 'contentId parameter is required' },
        { status: 400 }
      );
    }
    
    const prefix = `videos/${contentId}/`;
    
    const command = new ListObjectsV2Command({
      Bucket: BUCKET_NAME,
      Prefix: prefix,
    });
    
    const response = await s3Client.send(command);
    const keys = response.Contents?.map(obj => obj.Key || '').filter(Boolean) || [];
    
    // Filter out clip videos (they have different structure)
    const mainVideos = keys.filter(key => {
      // Main videos are directly under videos/{contentId}/
      // Clips are under videos/{contentId}/clips/ or have clip ID in the path
      const relativePath = key.replace(prefix, '');
      return !relativePath.includes('clips/') && !relativePath.match(/clip-/);
    });
    
    return NextResponse.json({
      success: true,
      contentId,
      videos: mainVideos,
      allKeys: keys,
    });
  } catch (error: any) {
    console.error('Error listing videos from S3:', error);
    return NextResponse.json(
      { error: 'Failed to list videos', details: error.message },
      { status: 500 }
    );
  }
}

