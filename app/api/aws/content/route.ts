/**
 * API Route for content operations (CRUD)
 */

import { NextRequest, NextResponse } from 'next/server';
import { saveContent, getContent, getAllContent, deleteContent, getClipsForContent, getEpisodesForContent } from '@/lib/aws/dynamodb';
import { deleteAllContentFiles } from '@/lib/aws/storage';
import { ContentItem } from '@/lib/aws/dynamodb';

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
    // Check AWS credentials first
    const hasAccessKey = !!process.env.AWS_ACCESS_KEY_ID;
    const hasSecretKey = !!process.env.AWS_SECRET_ACCESS_KEY;
    const hasRegion = !!process.env.AWS_REGION;
    
    if (!hasAccessKey || !hasSecretKey || !hasRegion) {
      return NextResponse.json(
        { 
          error: 'AWS credentials not configured',
          details: 'Please set AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, and AWS_REGION in your .env.local file'
        },
        { status: 500 }
      );
    }
    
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
    
    // Provide more specific error messages
    let errorMessage = 'Failed to save content';
    let errorDetails = error.message || 'Unknown error';
    
    if (error.name === 'UnrecognizedClientException' || error.message?.includes('security token')) {
      errorMessage = 'AWS credentials are invalid or expired';
      errorDetails = 'Please check your AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY in .env.local';
    } else if (error.name === 'ResourceNotFoundException' || error.message?.includes('does not exist')) {
      errorMessage = 'DynamoDB table does not exist';
      errorDetails = `Table "${process.env.AWS_DYNAMODB_CONTENT_TABLE || 'dam-content'}" not found. Please create it in AWS DynamoDB.`;
    } else if (error.message) {
      errorDetails = error.message;
    }
    
    return NextResponse.json(
      { 
        error: errorMessage,
        details: errorDetails,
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
    
    // Delete all files from S3 first
    try {
      await deleteAllContentFiles(contentId);
      console.log(`  ✅ All S3 files deleted for content: ${contentId}`);
    } catch (s3Error) {
      console.error(`  ⚠️ Error deleting S3 files (continuing with DynamoDB deletion):`, s3Error);
      // Continue with DynamoDB deletion even if S3 deletion fails
    }
    
    // Then delete from DynamoDB (this also deletes clips and episodes)
    await deleteContent(contentId);
    console.log(`  ✅ Content deleted from DynamoDB: ${contentId}`);
    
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

