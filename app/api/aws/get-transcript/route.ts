/**
 * API Route: /api/aws/get-transcript
 * 
 * Gets transcript JSON from S3 for a content item
 * 
 * Query params:
 * - contentId: The content ID
 */

import { NextRequest, NextResponse } from 'next/server';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';

const s3Client = new S3Client({
  region: process.env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const contentId = searchParams.get('contentId');

    if (!contentId) {
      return NextResponse.json(
        { error: 'contentId is required' },
        { status: 400 }
      );
    }

    // Get transcript JSON from S3
    const transcriptJsonKey = `transcripts/${contentId}.json`;
    
    try {
      const response = await s3Client.send(new GetObjectCommand({
        Bucket: process.env.AWS_S3_BUCKET_NAME,
        Key: transcriptJsonKey,
      }));

      if (!response.Body) {
        return NextResponse.json(
          { error: 'Transcript not found' },
          { status: 404 }
        );
      }

      // Convert stream to text
      const chunks: Uint8Array[] = [];
      for await (const chunk of response.Body as any) {
        chunks.push(chunk);
      }
      const transcriptText = Buffer.concat(chunks).toString('utf-8');
      const transcriptData = JSON.parse(transcriptText);

      return NextResponse.json({
        transcript: transcriptData,
        success: true,
      });
    } catch (s3Error: any) {
      if (s3Error.name === 'NoSuchKey' || s3Error.$metadata?.httpStatusCode === 404) {
        return NextResponse.json(
          { error: 'Transcript not found' },
          { status: 404 }
        );
      }
      throw s3Error;
    }
  } catch (error) {
    console.error('Error getting transcript:', error);
    return NextResponse.json(
      { error: 'Failed to get transcript' },
      { status: 500 }
    );
  }
}


