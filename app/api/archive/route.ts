import { NextRequest, NextResponse } from 'next/server';
import { getAllArchivedItems, restoreArchivedItem, permanentlyDeleteArchivedItem } from '@/lib/local-storage';
import { getProject, saveProject } from '@/lib/local-storage';
import { ProjectFile } from '@/data/mockProjects';

/**
 * GET /api/archive
 * Get all archived items
 */
export async function GET() {
  try {
    const archivedItems = await getAllArchivedItems();
    return NextResponse.json(archivedItems);
  } catch (error: any) {
    console.error('Error fetching archived items:', error);
    return NextResponse.json(
      { error: 'Failed to fetch archived items', details: error.message },
      { status: 500 }
    );
  }
}

/**
 * POST /api/archive/restore
 * Restore an archived item back to its project
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { archiveId } = body;

    if (!archiveId) {
      return NextResponse.json(
        { error: 'archiveId is required' },
        { status: 400 }
      );
    }

    const archivedItem = await restoreArchivedItem(archiveId);
    if (!archivedItem) {
      return NextResponse.json(
        { error: 'Archived item not found' },
        { status: 404 }
      );
    }

    // Restore the file to its project
    const project = await getProject(archivedItem.projectId);
    if (!project) {
      return NextResponse.json(
        { error: 'Project not found' },
        { status: 404 }
      );
    }

    if (!project.files) {
      project.files = [];
    }

    // Add the file back to the project's root
    project.files.push(archivedItem.file);
    await saveProject(project);

    return NextResponse.json({ 
      success: true,
      message: `Restored ${archivedItem.file.name} to ${archivedItem.projectName}`
    });
  } catch (error: any) {
    console.error('Error restoring archived item:', error);
    return NextResponse.json(
      { error: 'Failed to restore archived item', details: error.message },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/archive
 * Permanently delete an archived item
 */
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const archiveId = searchParams.get('id');

    if (!archiveId) {
      return NextResponse.json(
        { error: 'archiveId is required' },
        { status: 400 }
      );
    }

    await permanentlyDeleteArchivedItem(archiveId);

    return NextResponse.json({ 
      success: true,
      message: 'Archived item permanently deleted'
    });
  } catch (error: any) {
    console.error('Error permanently deleting archived item:', error);
    return NextResponse.json(
      { error: 'Failed to permanently delete archived item', details: error.message },
      { status: 500 }
    );
  }
}





