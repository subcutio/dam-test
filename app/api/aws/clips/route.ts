/**
 * API Route for clip operations
 */

import { NextRequest, NextResponse } from 'next/server';
import { saveClip, getClipsForContent } from '@/lib/local-storage';
import { ClipItem } from '@/lib/local-storage';

/**
 * GET /api/aws/clips?contentId=xxx
 * Get clips for a content ID
 */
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
    
    const clips = await getClipsForContent(contentId);
    return NextResponse.json(clips);
  } catch (error) {
    console.error('Error getting clips:', error);
    return NextResponse.json(
      { error: 'Failed to get clips' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/aws/clips
 * Save a clip
 */
export async function POST(request: NextRequest) {
  try {
    const clip: ClipItem = await request.json();
    
    if (!clip.id || !clip.contentId || !clip.title) {
      return NextResponse.json(
        { error: 'id, contentId, and title are required' },
        { status: 400 }
      );
    }
    
    await saveClip(clip);
    return NextResponse.json({ success: true, clip });
  } catch (error) {
    console.error('Error saving clip:', error);
    return NextResponse.json(
      { error: 'Failed to save clip' },
      { status: 500 }
    );
  }
}

