import { NextRequest, NextResponse } from 'next/server';
import { getProject, saveProject, ProjectItem } from '@/lib/local-storage';
import { ProjectFile } from '@/data/mockProjects';

/**
 * POST /api/projects/add-folder
 * Add a folder to a project (at root or inside another folder)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { projectId, folderName, parentFolderId } = body;

    if (!projectId || !folderName || !folderName.trim()) {
      return NextResponse.json(
        { error: 'projectId and folderName are required' },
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

    const newFolder: ProjectFile = {
      id: `folder-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name: folderName.trim(),
      type: 'folder',
      uploadedAt: new Date().toISOString(),
      uploadedBy: 'Current User', // TODO: Get from auth
      children: [],
    };

    // Helper function to add folder to a specific location in the tree
    const addFolderToLocation = (
      files: ProjectFile[],
      targetId: string | null,
      newFolder: ProjectFile
    ): boolean => {
      if (targetId === null) {
        // Add to root
        files.push(newFolder);
        return true;
      }

      // Search for the parent folder
      for (const file of files) {
        if (file.id === targetId && file.type === 'folder') {
          if (!file.children) {
            file.children = [];
          }
          file.children.push(newFolder);
          return true;
        }
        if (file.children) {
          if (addFolderToLocation(file.children, targetId, newFolder)) {
            return true;
          }
        }
      }
      return false;
    };

    // Add folder to the project
    if (!project.files) {
      project.files = [];
    }

    const added = addFolderToLocation(project.files, parentFolderId || null, newFolder);
    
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
      folder: newFolder,
      project: project,
    });
  } catch (error: any) {
    console.error('Error adding folder:', error);
    return NextResponse.json(
      { error: 'Failed to add folder', details: error.message },
      { status: 500 }
    );
  }
}

