/**
 * API Route for proxying video from local storage
 * This bypasses CORS issues by serving the video through our server
 */

import { NextRequest, NextResponse } from 'next/server';
import { readFile, stat } from 'fs/promises';
import { join } from 'path';
import { createReadStream } from 'fs';

/**
 * GET /api/aws/proxy-video?key=xxx
 * Stream video from local storage to the client, bypassing CORS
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
    
    // Videos are stored locally in public/uploads/videos/
    // The key format is: videos/{contentId}/{fileName}
    // Convert to local path: public/uploads/videos/{contentId}/{fileName}
    const filePath = join(process.cwd(), 'public', 'uploads', key);
    
    console.log(`📹 Proxying video from local storage: ${key}`);
    
    // Check if file exists
    try {
      const fileStats = await stat(filePath);
      if (!fileStats.isFile()) {
        return NextResponse.json(
          { error: 'Video not found' },
          { status: 404 }
        );
      }
    } catch (statError) {
      console.error('Video file not found:', filePath);
      return NextResponse.json(
        { error: 'Video not found' },
        { status: 404 }
      );
    }
    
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
    
    const fileStats = await stat(filePath);
    const fileSize = fileStats.size;
    const actualEnd = end !== undefined ? Math.min(end, fileSize - 1) : fileSize - 1;
    const actualStart = start;
    const contentLength = actualEnd - actualStart + 1;
    
    // Read the requested range
    const stream = createReadStream(filePath, { start: actualStart, end: actualEnd });
    const chunks: Uint8Array[] = [];
    
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);
    
    console.log(`✅ Video proxied successfully: ${(buffer.length / (1024 * 1024)).toFixed(2)} MB${rangeHeader ? ` (range: ${actualStart}-${actualEnd})` : ''}`);
    
    // Build Content-Range header
    const contentRange = rangeHeader ? `bytes ${actualStart}-${actualEnd}/${fileSize}` : undefined;
    
    // Return the video with proper headers (including CORS)
    return new NextResponse(buffer, {
      status: rangeHeader ? 206 : 200,
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': contentLength.toString(),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=3600',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': 'Range',
        ...(contentRange ? { 'Content-Range': contentRange } : {}),
      },
    });
  } catch (error: any) {
    console.error('Error proxying video from local storage:', error);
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
    
    // Videos are stored locally in public/uploads/videos/
    const filePath = join(process.cwd(), 'public', 'uploads', key);
    
    try {
      const fileStats = await stat(filePath);
      if (!fileStats.isFile()) {
        return new NextResponse(null, { status: 404 });
      }
      
      return new NextResponse(null, {
        status: 200,
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Length': fileStats.size.toString(),
          'Accept-Ranges': 'bytes',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
          'Access-Control-Allow-Headers': 'Range',
        },
      });
    } catch (statError) {
      return new NextResponse(null, { status: 404 });
    }
  } catch (error: any) {
    console.error('Error getting video metadata from local storage:', error);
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

