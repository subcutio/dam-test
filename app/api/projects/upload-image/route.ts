import { NextRequest, NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

// Local storage directory for project images
const LOCAL_STORAGE_DIR = process.env.LOCAL_STORAGE_DIR || join(process.cwd(), 'public', 'uploads', 'projects');

/**
 * POST /api/projects/upload-image
 * Upload a project image to local storage
 */
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const projectId = formData.get('projectId') as string;

    if (!file || !projectId) {
      return NextResponse.json(
        { error: 'file and projectId are required' },
        { status: 400 }
      );
    }

    // Validate file type
    if (!file.type.startsWith('image/')) {
      return NextResponse.json(
        { error: 'File must be an image' },
        { status: 400 }
      );
    }

    // Determine file extension
    const extension = file.name.split('.').pop() || 'jpg';
    const fileName = `image.${extension}`;
    const relativePath = `${projectId}/${fileName}`;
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

    console.log(`⏳ Saving project image to local storage: ${fullPath}...`);
    await writeFile(fullPath, buffer);
    console.log(`✅ Project image saved successfully`);

    // Return the public URL path
    return NextResponse.json({
      success: true,
      url: `/uploads/projects/${relativePath}`,
      localPath: fullPath,
    });
  } catch (error: any) {
    console.error('❌ Error uploading project image:', error);
    return NextResponse.json(
      { error: 'Failed to upload image', details: error.message },
      { status: 500 }
    );
  }
}

