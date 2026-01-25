import { NextRequest, NextResponse } from 'next/server';
import { getProject, saveProject } from '@/lib/local-storage';
import { saveClip, ClipItem } from '@/lib/local-storage';
import { ProjectFile } from '@/data/mockProjects';

/**
 * POST /api/projects/link-to-movie
 * Link a project file to a movie/series and create a clip entry
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      fileId,
      projectId,
      movieId,
      movieTitle,
      movieType,
      fileName,
      fileUrl,
      clipName,
      size,
      description,
      actorsInScene,
      tags,
    } = body;

    if (!fileId || !projectId || !movieId || !fileName) {
      return NextResponse.json(
        { error: 'fileId, projectId, movieId, and fileName are required' },
        { status: 400 }
      );
    }

    // Get the project to find the file
    const project = await getProject(projectId);
    if (!project) {
      return NextResponse.json(
        { error: 'Project not found' },
        { status: 404 }
      );
    }

    // Helper function to find a file recursively
    const findFile = (files: ProjectFile[], targetId: string): ProjectFile | null => {
      for (const file of files) {
        if (file.id === targetId) {
          return file;
        }
        if (file.children) {
          const found = findFile(file.children, targetId);
          if (found) return found;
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

    // Find the file
    const file = findFile(project.files, fileId);
    if (!file) {
      return NextResponse.json(
        { error: 'File not found in project' },
        { status: 404 }
      );
    }

    // Determine aspect ratio from size or default to 16:9
    let aspectRatio: '16:9' | '9:16' | '1:1' = '16:9';
    if (size) {
      const sizeLower = size.toLowerCase();
      if (sizeLower.includes('9:16') || sizeLower.includes('vertical')) {
        aspectRatio = '9:16';
      } else if (sizeLower.includes('1:1') || sizeLower.includes('square')) {
        aspectRatio = '1:1';
      } else if (sizeLower.includes('16:9') || sizeLower.includes('horizontal')) {
        aspectRatio = '16:9';
      }
    }

    // Create clip entry
    const clipId = `clip-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
    const clip: ClipItem = {
      id: clipId,
      contentId: movieId,
      title: clipName || fileName,
      description: description || undefined,
      aspectRatio: aspectRatio,
      tags: tags && tags.length > 0 ? tags : undefined,
      actorsInScene: actorsInScene && actorsInScene.length > 0 ? actorsInScene : undefined,
      videoS3Keys: fileUrl ? { [aspectRatio]: fileUrl } : undefined,
      hasVideoFile: !!fileUrl,
      createdAt: new Date().toISOString(),
    };

    // Save the clip
    await saveClip(clip);

    // Optionally, add metadata to the file in the project to track the link
    // This allows us to see which files are linked to movies
    if (file) {
      if (!file.metadata) {
        file.metadata = {};
      }
      file.metadata.linkedToMovie = movieId;
      file.metadata.linkedToMovieTitle = movieTitle;
      file.metadata.linkedAt = new Date().toISOString();
      
      // Update the project
      await saveProject(project);
    }

    return NextResponse.json({
      success: true,
      message: `Successfully linked "${fileName}" to "${movieTitle}"`,
      clip: clip,
    });
  } catch (error: any) {
    console.error('Error linking file to movie:', error);
    return NextResponse.json(
      { error: 'Failed to link file to movie', details: error.message },
      { status: 500 }
    );
  }
}

