import { NextRequest, NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

// Local storage directory for project files
const LOCAL_STORAGE_DIR = process.env.LOCAL_STORAGE_DIR || join(process.cwd(), 'public', 'uploads', 'projects');

// Increase timeout for large file uploads
export const maxDuration = 1800; // 30 minutes

/**
 * POST /api/projects/upload-file
 * Upload a file to local storage for a project
 */
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const projectId = formData.get('projectId') as string;
    const folderPath = formData.get('folderPath') as string; // Optional: folder path within project

    if (!file || !projectId) {
      return NextResponse.json(
        { error: 'file and projectId are required' },
        { status: 400 }
      );
    }

    const fileSizeMB = (file.size / (1024 * 1024)).toFixed(2);
    console.log(`📤 Starting file upload: ${file.name} (${fileSizeMB} MB)`);

    // Build path: projects/{projectId}/files/{folderPath}/{fileName}
    const fileName = file.name;
    let relativePath = `${projectId}/files`;
    if (folderPath) {
      relativePath += `/${folderPath}`;
    }
    relativePath += `/${fileName}`;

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

    console.log(`⏳ Saving file to local storage: ${fullPath}...`);
    await writeFile(fullPath, buffer);
    console.log(`✅ File saved successfully`);

    // Determine file type
    let fileType: 'video' | 'image' | 'document' = 'document';
    if (file.type.startsWith('video/')) {
      fileType = 'video';
    } else if (file.type.startsWith('image/')) {
      fileType = 'image';
    }

    // Return the public URL path
    return NextResponse.json({
      success: true,
      url: `/uploads/projects/${relativePath}`,
      localPath: fullPath,
      fileName: fileName,
      fileType: fileType,
      fileSize: file.size,
      mimeType: file.type,
    });
  } catch (error: any) {
    console.error('❌ Error uploading file:', error);
    return NextResponse.json(
      { error: 'Failed to upload file', details: error.message },
      { status: 500 }
    );
  }
}

