import { NextRequest, NextResponse } from 'next/server';
import { getProject, ProjectItem } from '@/lib/local-storage';
import { ProjectFile } from '@/data/mockProjects';
import fs from 'fs/promises';
import path from 'path';
import archiver from 'archiver';
import { Readable } from 'stream';

/**
 * POST /api/projects/download-folder
 * Download all files in a folder as a zip
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { projectId, folderId } = body;

    if (!projectId || !folderId) {
      return NextResponse.json(
        { error: 'projectId and folderId are required' },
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

    // Helper function to find a folder
    const findFolder = (files: ProjectFile[], folderId: string): ProjectFile | null => {
      for (const file of files) {
        if (file.id === folderId && file.type === 'folder') {
          return file;
        }
        if (file.children) {
          const found = findFolder(file.children, folderId);
          if (found) return found;
        }
      }
      return null;
    };

    // Helper function to collect all files recursively
    const collectFiles = (folder: ProjectFile, basePath: string = ''): Array<{ file: ProjectFile; path: string }> => {
      const files: Array<{ file: ProjectFile; path: string }> = [];
      
      if (folder.children) {
        for (const child of folder.children) {
          // Use forward slashes for zip paths (cross-platform)
          const childPath = basePath ? `${basePath}/${child.name}` : child.name;
          if (child.type === 'folder') {
            files.push(...collectFiles(child, childPath));
          } else if (child.url) {
            files.push({ file: child, path: childPath });
          }
        }
      }
      
      return files;
    };

    if (!project.files) {
      return NextResponse.json(
        { error: 'Project has no files' },
        { status: 404 }
      );
    }

    // Find the folder
    const folder = findFolder(project.files, folderId);
    if (!folder) {
      return NextResponse.json(
        { error: 'Folder not found' },
        { status: 404 }
      );
    }

    // Collect all files in the folder
    const filesToZip = collectFiles(folder, folder.name);

    if (filesToZip.length === 0) {
      return NextResponse.json(
        { error: 'Folder is empty' },
        { status: 400 }
      );
    }

    // Create a zip archive
    return new Promise<NextResponse>((resolve, reject) => {
      const archive = archiver('zip', { zlib: { level: 9 } });
      const chunks: Buffer[] = [];

      archive.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
      });

      archive.on('error', (err) => {
        console.error('Archive error:', err);
        reject(err);
      });

      archive.on('end', () => {
        try {
          const zipBuffer = Buffer.concat(chunks);
          const zipBase64 = zipBuffer.toString('base64');

          resolve(NextResponse.json({ 
            success: true,
            zipData: zipBase64,
            fileName: `${folder.name}.zip`,
            fileCount: filesToZip.length
          }));
        } catch (error: any) {
          reject(error);
        }
      });

      // Add files to the archive asynchronously
      (async () => {
        try {
          for (const { file, path: filePath } of filesToZip) {
            if (file.url) {
              try {
                const fileSystemPath = file.url.startsWith('/uploads/')
                  ? path.join(process.cwd(), 'public', file.url)
                  : path.join(process.cwd(), 'public', 'uploads', file.url);
                
                const fileExists = await fs.access(fileSystemPath).then(() => true).catch(() => false);
                if (fileExists) {
                  const fileContent = await fs.readFile(fileSystemPath);
                  archive.append(fileContent, { name: filePath });
                }
              } catch (error: any) {
                console.warn(`Could not add file ${file.name} to zip: ${error.message}`);
              }
            }
          }
          await archive.finalize();
        } catch (error) {
          reject(error);
        }
      })();
    });
  } catch (error: any) {
    console.error('Error downloading folder:', error);
    return NextResponse.json(
      { error: 'Failed to download folder', details: error.message },
      { status: 500 }
    );
  }
}

