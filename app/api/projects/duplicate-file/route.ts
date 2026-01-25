import { NextRequest, NextResponse } from 'next/server';
import { getProject, saveProject, ProjectItem } from '@/lib/local-storage';
import { ProjectFile } from '@/data/mockProjects';

/**
 * POST /api/projects/duplicate-file
 * Duplicate a file or folder in a project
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

    // Helper function to deep clone a file/folder
    const deepCloneFile = (file: ProjectFile): ProjectFile => {
      const cloned: ProjectFile = {
        ...file,
        id: `${file.type}-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
        name: `${file.name} (Copy)`,
        uploadedAt: new Date().toISOString(),
      };
      
      if (file.children) {
        cloned.children = file.children.map(child => deepCloneFile(child));
      }
      
      return cloned;
    };

    // Helper function to find a file/folder and duplicate it
    const findAndDuplicateFile = (
      files: ProjectFile[],
      fileId: string,
      parentFiles: ProjectFile[]
    ): ProjectFile | null => {
      for (let i = 0; i < files.length; i++) {
        if (files[i].id === fileId) {
          const duplicated = deepCloneFile(files[i]);
          // Insert after the original
          files.splice(i + 1, 0, duplicated);
          return duplicated;
        }
        if (files[i].children) {
          const result = findAndDuplicateFile(files[i].children!, fileId, files);
          if (result) return result;
        }
      }
      return null;
    };

    if (!project.files) {
      return NextResponse.json(
        { error: 'Project has no files' },
        { status: 404 }
      );
    }

    // Find and duplicate the file/folder
    const duplicated = findAndDuplicateFile(project.files, fileId, project.files);
    
    if (!duplicated) {
      return NextResponse.json(
        { error: 'File or folder not found' },
        { status: 404 }
      );
    }

    // Save the updated project
    await saveProject(project);

    return NextResponse.json({ 
      success: true,
      message: `Duplicated: ${duplicated.name}`,
      duplicatedFile: duplicated
    });
  } catch (error: any) {
    console.error('Error duplicating file:', error);
    return NextResponse.json(
      { error: 'Failed to duplicate file', details: error.message },
      { status: 500 }
    );
  }
}

