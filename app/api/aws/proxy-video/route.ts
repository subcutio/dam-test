/**
 * API Route for proxying video from S3
 * This bypasses CORS issues by serving the video through our server
 */

import { NextRequest, NextResponse } from 'next/server';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';

const s3Client = new S3Client({
  region: process.env.AWS_REGION || 'us-east-2',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

const BUCKET_NAME = process.env.AWS_S3_BUCKET_NAME || 'tfz-dam-bucket';

/**
 * GET /api/aws/proxy-video?key=xxx
 * Stream video from S3 to the client, bypassing CORS
 * Supports range requests for video seeking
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
    
    console.log(`📹 Proxying video from S3: ${key}`);
    
    // Check for Range header
    const rangeHeader = request.headers.get('range');
    let start = 0;
    let end: number | undefined = undefined;
    
    if (rangeHeader) {
      const matches = rangeHeader.match(/bytes=(\d+)-(\d*)/);
      if (matches) {
        start = parseInt(matches[1], 10);
        end = matches[2] ? parseInt(matches[2], 10) : undefined;
      }
    }
    
    const command = new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
      Range: rangeHeader || undefined,
    });
    
    const response = await s3Client.send(command);
    
    if (!response.Body) {
      return NextResponse.json(
        { error: 'Video not found' },
        { status: 404 }
      );
    }
    
    // Get content type from response or default to video/mp4
    const contentType = response.ContentType || 'video/mp4';
    const contentRange = response.ContentRange;
    // Extract content length from ContentRange if ContentLength is not available
    const contentLength = response.ContentLength || (contentRange ? (() => {
      const parts = contentRange.split('/');
      if (parts.length > 1) {
        const lengthStr = parts[1];
        const length = parseInt(lengthStr);
        return isNaN(length) ? undefined : length;
      }
      return undefined;
    })() : undefined);
    
    // Stream the video from S3
    const stream = response.Body as any;
    const chunks: Uint8Array[] = [];
    
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);
    
    const size = buffer.length;
    const actualEnd = end !== undefined ? end : (contentLength ? contentLength - 1 : size - 1);
    const actualStart = start;
    
    console.log(`✅ Video proxied successfully: ${(size / (1024 * 1024)).toFixed(2)} MB${rangeHeader ? ` (range: ${actualStart}-${actualEnd})` : ''}`);
    
    // Return the video with proper headers (including CORS)
    return new NextResponse(buffer, {
      status: rangeHeader ? 206 : 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': size.toString(),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=3600',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': 'Range',
        ...(rangeHeader && contentRange ? { 'Content-Range': contentRange } : {}),
      },
    });
  } catch (error: any) {
    console.error('Error proxying video from S3:', error);
    return NextResponse.json(
      { error: 'Failed to proxy video', details: error.message },
      { status: 500 }
    );
  }
}

/**
 * HEAD /api/aws/proxy-video?key=xxx
 * Get video metadata without downloading the full file
 */
export async function HEAD(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const key = searchParams.get('key');
    
    if (!key) {
      return new NextResponse(null, { status: 400 });
    }
    
    const command = new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
    });
    
    const response = await s3Client.send(command);
    
    if (!response.ContentLength) {
      return new NextResponse(null, { status: 404 });
    }
    
    return new NextResponse(null, {
      status: 200,
      headers: {
        'Content-Type': response.ContentType || 'video/mp4',
        'Content-Length': response.ContentLength.toString(),
        'Accept-Ranges': 'bytes',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': 'Range',
      },
    });
  } catch (error: any) {
    console.error('Error getting video metadata from S3:', error);
    return new NextResponse(null, { status: 500 });
  }
}

/**
 * OPTIONS /api/aws/proxy-video
 * Handle CORS preflight requests
 */
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Range',
    },
  });
}

