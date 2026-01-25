import { NextRequest, NextResponse } from 'next/server';
import { getProject, saveProject, ProjectItem } from '@/lib/local-storage';
import { ProjectFile } from '@/data/mockProjects';

/**
 * POST /api/projects/add-file
 * Add a file to a project (at root or inside a folder)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { projectId, fileName, fileUrl, fileType, fileSize, parentFolderId, mimeType } = body;

    if (!projectId || !fileName || !fileUrl) {
      return NextResponse.json(
        { error: 'projectId, fileName, and fileUrl are required' },
        { status: 400 }
      );
    }

    const project = await getProject(projectId);
    if (!project) {
      return NextResponse.json(
        { error: 'Project not found' },
        { status: 404 }
      );
    }

    const newFile: ProjectFile = {
      id: `file-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name: fileName,
      type: fileType || 'document',
      size: fileSize,
      uploadedAt: new Date().toISOString(),
      uploadedBy: 'Current User', // TODO: Get from auth
      url: fileUrl,
      thumbnailUrl: fileType === 'image' ? fileUrl : undefined,
    };

    // Helper function to add file to a specific location in the tree
    const addFileToLocation = (
      files: ProjectFile[],
      targetId: string | null,
      newFile: ProjectFile
    ): boolean => {
      if (targetId === null) {
        // Add to root
        files.push(newFile);
        return true;
      }

      // Search for the parent folder
      for (const file of files) {
        if (file.id === targetId && file.type === 'folder') {
          if (!file.children) {
            file.children = [];
          }
          file.children.push(newFile);
          return true;
        }
        if (file.children) {
          if (addFileToLocation(file.children, targetId, newFile)) {
            return true;
          }
        }
      }
      return false;
    };

    // Add file to the project
    if (!project.files) {
      project.files = [];
    }

    const added = addFileToLocation(project.files, parentFolderId || null, newFile);
    
    if (!added && parentFolderId) {
      return NextResponse.json(
        { error: 'Parent folder not found' },
        { status: 404 }
      );
    }

    // Update project
    project.updatedAt = new Date().toISOString();
    await saveProject(project);

    return NextResponse.json({
      success: true,
      file: newFile,
      project: project,
    });
  } catch (error: any) {
    console.error('Error adding file:', error);
    return NextResponse.json(
      { error: 'Failed to add file', details: error.message },
      { status: 500 }
    );
  }
}

