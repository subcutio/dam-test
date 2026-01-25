/**
 * API Route for uploading video files (saves locally)
 * Handles direct file uploads from the client
 */

import { NextRequest, NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

// Local storage directory
const LOCAL_STORAGE_DIR = process.env.LOCAL_STORAGE_DIR || join(process.cwd(), 'public', 'uploads', 'videos');

// Increase timeout for large file uploads
export const maxDuration = 1800; // 30 minutes

/**
 * POST /api/aws/upload-video
 * Upload a video file to local storage
 */
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const contentId = formData.get('contentId') as string;
    const fileName = formData.get('fileName') as string || file.name;

    if (!file || !contentId) {
      return NextResponse.json(
        { error: 'file and contentId are required' },
        { status: 400 }
      );
    }

    const fileSizeMB = (file.size / (1024 * 1024)).toFixed(2);
    const fileSizeGB = (file.size / (1024 * 1024 * 1024)).toFixed(2);
    console.log(`📤 Starting local upload: ${fileName} (${fileSizeMB} MB / ${fileSizeGB} GB)`);

    // Determine the local path based on content type
    // Format: videos/{contentId}/{fileName} or videos/{contentId}/episodes/{episodeNumber}/{fileName}
    let relativePath = `videos/${contentId}/${fileName}`;
    
    // Check if this is an episode
    const episodeNumber = formData.get('episodeNumber');
    if (episodeNumber) {
      relativePath = `videos/${contentId}/episodes/${episodeNumber}/${fileName}`;
    }

    // Check if this is a clip
    const clipId = formData.get('clipId');
    const aspectRatio = formData.get('aspectRatio');
    if (clipId) {
      if (aspectRatio) {
        relativePath = `videos/${contentId}/clips/${clipId}/${aspectRatio}/${fileName}`;
      } else {
        relativePath = `videos/${contentId}/clips/${clipId}/${fileName}`;
      }
    }

    // Create full local path
    const fullPath = join(LOCAL_STORAGE_DIR, relativePath);
    const dirPath = join(fullPath, '..');

    // Ensure directory exists
    if (!existsSync(dirPath)) {
      await mkdir(dirPath, { recursive: true });
      console.log(`📁 Created directory: ${dirPath}`);
    }

    // Convert File to Buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    console.log(`⏳ Saving to local storage: ${fullPath}...`);
    await writeFile(fullPath, buffer);
    
    const uploadTime = ((Date.now() - startTime) / 1000).toFixed(0);
    console.log(`✅ Upload completed in ${uploadTime} seconds`);

    // Return the local path (relative to storage dir) for reference
    // Use the same key format for compatibility with existing code
    return NextResponse.json({
      success: true,
      key: relativePath, // Keep same format for compatibility
      url: `/uploads/videos/${relativePath}`, // Public URL path
      localPath: fullPath, // Full local path
      uploadTime: uploadTime,
    });
  } catch (error: any) {
    const uploadTime = ((Date.now() - startTime) / 1000).toFixed(0);
    console.error(`❌ Error uploading video to local storage after ${uploadTime} seconds:`, error);
    return NextResponse.json(
      { error: 'Failed to upload video', details: error.message, uploadTime: uploadTime },
      { status: 500 }
    );
  }
}

