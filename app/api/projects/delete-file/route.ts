import { NextRequest, NextResponse } from 'next/server';
import { getProject, saveProject, archiveFile, ProjectItem } from '@/lib/local-storage';
import { ProjectFile } from '@/data/mockProjects';
import fs from 'fs/promises';
import path from 'path';

/**
 * POST /api/projects/delete-file
 * Delete a file or folder from a project
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { projectId, fileId } = body;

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

    // Helper function to find and remove a file/folder from the tree recursively
    const findAndRemoveFile = (
      files: ProjectFile[],
      fileId: string
    ): { removed: ProjectFile | null; parentFiles: ProjectFile[] } => {
      for (let i = 0; i < files.length; i++) {
        if (files[i].id === fileId) {
          const removed = files.splice(i, 1)[0];
          return { removed, parentFiles: files };
        }
        if (files[i].children) {
          const result = findAndRemoveFile(files[i].children!, fileId);
          if (result.removed) {
            return result;
          }
        }
      }
      return { removed: null, parentFiles: files };
    };

    if (!project.files) {
      return NextResponse.json(
        { error: 'Project has no files' },
        { status: 404 }
      );
    }

    // Find and remove the file/folder
    const { removed } = findAndRemoveFile(project.files, fileId);
    
    if (!removed) {
      return NextResponse.json(
        { error: 'File or folder not found' },
        { status: 404 }
      );
    }

    // Archive the file/folder instead of deleting (files stay on filesystem)
    await archiveFile(project.id, project.name, removed);

    // Save the updated project (file is removed from project)
    await saveProject(project);

    return NextResponse.json({ 
      success: true,
      message: `Archived ${removed.type === 'folder' ? 'folder' : 'file'}: ${removed.name}`
    });
  } catch (error: any) {
    console.error('Error deleting file:', error);
    return NextResponse.json(
      { error: 'Failed to delete file', details: error.message },
      { status: 500 }
    );
  }
}

