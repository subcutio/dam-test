import { NextRequest, NextResponse } from 'next/server';
import { getProject, saveProject, ProjectItem } from '@/lib/local-storage';
import { ProjectFile } from '@/data/mockProjects';

/**
 * POST /api/projects/move-file
 * Move a file from one location to another (including into folders)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { projectId, fileId, targetFolderId } = body;

    if (!projectId || !fileId) {
      return NextResponse.json(
        { error: 'projectId and fileId are required' },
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

    // Helper function to find and remove a file from the tree
    const findAndRemoveFile = (
      files: ProjectFile[],
      fileId: string
    ): ProjectFile | null => {
      for (let i = 0; i < files.length; i++) {
        if (files[i].id === fileId) {
          return files.splice(i, 1)[0];
        }
        if (files[i].children) {
          const found = findAndRemoveFile(files[i].children!, fileId);
          if (found) return found;
        }
      }
      return null;
    };

    // Helper function to add file to a specific location in the tree
    const addFileToLocation = (
      files: ProjectFile[],
      targetId: string | null,
      file: ProjectFile
    ): boolean => {
      if (targetId === null) {
        // Add to root
        files.push(file);
        return true;
      }

      // Search for the target folder
      for (const f of files) {
        if (f.id === targetId && f.type === 'folder') {
          if (!f.children) {
            f.children = [];
          }
          f.children.push(file);
          return true;
        }
        if (f.children) {
          if (addFileToLocation(f.children, targetId, file)) {
            return true;
          }
        }
      }
      return false;
    };

    if (!project.files) {
      return NextResponse.json(
        { error: 'Project has no files' },
        { status: 404 }
      );
    }

    // Find and remove the file from its current location
    const fileToMove = findAndRemoveFile(project.files, fileId);
    
    if (!fileToMove) {
      return NextResponse.json(
        { error: 'File not found' },
        { status: 404 }
      );
    }

    // Add the file to the target location
    const added = addFileToLocation(project.files, targetFolderId || null, fileToMove);
    
    if (!added && targetFolderId) {
      // If we couldn't add it, put it back where it was
      project.files.push(fileToMove);
      return NextResponse.json(
        { error: 'Target folder not found' },
        { status: 404 }
      );
    }

    // Update project
    project.updatedAt = new Date().toISOString();
    await saveProject(project);

    return NextResponse.json({
      success: true,
      project: project,
    });
  } catch (error: any) {
    console.error('Error moving file:', error);
    return NextResponse.json(
      { error: 'Failed to move file', details: error.message },
      { status: 500 }
    );
  }
}

