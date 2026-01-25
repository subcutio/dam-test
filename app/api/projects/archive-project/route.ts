import { NextRequest, NextResponse } from 'next/server';
import { getProject, deleteProject, archiveFile } from '@/lib/local-storage';
import { ProjectFile } from '@/data/mockProjects';

/**
 * POST /api/projects/archive-project
 * Archive an entire project (archives all files and then removes the project)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { projectId } = body;

    if (!projectId) {
      return NextResponse.json(
        { error: 'projectId is required' },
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

    // Archive all files in the project recursively
    const archiveAllFiles = async (files: ProjectFile[], projectName: string) => {
      for (const file of files) {
        // Archive the file/folder
        await archiveFile(projectId, projectName, file);
        
        // If it's a folder, recursively archive its children
        if (file.children && file.children.length > 0) {
          await archiveAllFiles(file.children, projectName);
        }
      }
    };

    if (project.files && project.files.length > 0) {
      await archiveAllFiles(project.files, project.name);
    }

    // Delete the project (files are already archived)
    await deleteProject(projectId);

    return NextResponse.json({ 
      success: true,
      message: `Archived project "${project.name}" and all its files`
    });
  } catch (error: any) {
    console.error('Error archiving project:', error);
    return NextResponse.json(
      { error: 'Failed to archive project', details: error.message },
      { status: 500 }
    );
  }
}





