/**
 * API Route for episode operations
 */

import { NextRequest, NextResponse } from 'next/server';
import { saveEpisode, getEpisodesForContent } from '@/lib/local-storage';
import { EpisodeItem } from '@/lib/local-storage';

/**
 * GET /api/aws/episodes?contentId=xxx
 * Get episodes for a content ID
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
    
    const episodes = await getEpisodesForContent(contentId);
    return NextResponse.json(episodes);
  } catch (error) {
    console.error('Error getting episodes:', error);
    return NextResponse.json(
      { error: 'Failed to get episodes' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/aws/episodes
 * Save an episode
 */
export async function POST(request: NextRequest) {
  try {
    const episode: EpisodeItem = await request.json();
    
    if (!episode.id || !episode.contentId || !episode.title) {
      return NextResponse.json(
        { error: 'id, contentId, and title are required' },
        { status: 400 }
      );
    }
    
    await saveEpisode(episode);
    return NextResponse.json({ success: true, episode });
  } catch (error) {
    console.error('Error saving episode:', error);
    return NextResponse.json(
      { error: 'Failed to save episode' },
      { status: 500 }
    );
  }
}

