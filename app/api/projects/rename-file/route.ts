import { NextRequest, NextResponse } from 'next/server';
import { getProject, saveProject, ProjectItem } from '@/lib/local-storage';
import { ProjectFile } from '@/data/mockProjects';

/**
 * POST /api/projects/rename-file
 * Rename a file or folder in a project
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { projectId, fileId, newName } = body;

    if (!projectId || !fileId || !newName) {
      return NextResponse.json(
        { error: 'projectId, fileId, and newName are required' },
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

    // Helper function to find and rename a file/folder recursively
    const findAndRenameFile = (
      files: ProjectFile[],
      fileId: string,
      newName: string
    ): boolean => {
      for (const file of files) {
        if (file.id === fileId) {
          file.name = newName.trim();
          return true;
        }
        if (file.children) {
          if (findAndRenameFile(file.children, fileId, newName)) {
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

    // Find and rename the file/folder
    const renamed = findAndRenameFile(project.files, fileId, newName);
    
    if (!renamed) {
      return NextResponse.json(
        { error: 'File or folder not found' },
        { status: 404 }
      );
    }

    // Save the updated project
    await saveProject(project);

    return NextResponse.json({ 
      success: true,
      message: `Renamed to: ${newName.trim()}`
    });
  } catch (error: any) {
    console.error('Error renaming file:', error);
    return NextResponse.json(
      { error: 'Failed to rename file', details: error.message },
      { status: 500 }
    );
  }
}

