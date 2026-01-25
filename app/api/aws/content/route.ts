/**
 * API Route for content operations (CRUD)
 */

import { NextRequest, NextResponse } from 'next/server';
import { saveContent, getContent, getAllContent, deleteContent, getClipsForContent, getEpisodesForContent } from '@/lib/local-storage';
import { ContentItem } from '@/lib/local-storage';

/**
 * GET /api/aws/content
 * Get all content or specific content by ID
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const contentId = searchParams.get('id');
    
    if (contentId) {
      const content = await getContent(contentId);
      if (!content) {
        return NextResponse.json(
          { error: 'Content not found' },
          { status: 404 }
        );
      }
      return NextResponse.json(content);
    }
    
    const allContent = await getAllContent();
    return NextResponse.json(allContent);
  } catch (error) {
    console.error('Error getting content:', error);
    return NextResponse.json(
      { error: 'Failed to get content' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/aws/content
 * Create or update content
 */
export async function POST(request: NextRequest) {
  try {
    const content: ContentItem = await request.json();
    
    if (!content.id || !content.title) {
      return NextResponse.json(
        { error: 'id and title are required' },
        { status: 400 }
      );
    }
    
    await saveContent(content);
    return NextResponse.json({ success: true, content });
  } catch (error: any) {
    console.error('Error saving content:', error);
    
    return NextResponse.json(
      { 
        error: 'Failed to save content',
        details: error.message || 'Unknown error',
        fullError: process.env.NODE_ENV === 'development' ? error.stack : undefined
      },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/aws/content
 * Delete content by ID and all associated files from S3
 */
export async function DELETE(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const contentId = searchParams.get('id');
    
    if (!contentId) {
      return NextResponse.json(
        { error: 'id is required' },
        { status: 400 }
      );
    }
    
    console.log(`🗑️ Starting deletion of content: ${contentId}`);
    
    // First, get the content to log what we're deleting
    const content = await getContent(contentId);
    if (content) {
      console.log(`  Deleting: ${content.title} (${content.type})`);
    }
    
    // Get all clips and episodes to log them
    const clips = await getClipsForContent(contentId);
    const episodes = await getEpisodesForContent(contentId);
    console.log(`  Found ${clips.length} clips and ${episodes.length} episodes to delete`);
    
    // Delete from local storage (this also deletes clips and episodes)
    await deleteContent(contentId);
    console.log(`  ✅ Content deleted locally: ${contentId}`);
    
    return NextResponse.json({ 
      success: true,
      message: `Deleted content "${content?.title || contentId}" and all associated files`
    });
  } catch (error) {
    console.error('Error deleting content:', error);
    return NextResponse.json(
      { error: 'Failed to delete content', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

