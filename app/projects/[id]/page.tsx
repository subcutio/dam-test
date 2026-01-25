'use client';

import { useParams, useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import ShareModal from '@/components/ShareModal';
import LinkToMovieModal from '@/components/LinkToMovieModal';
import { Project, ProjectFile } from '@/data/mockProjects';

export default function ProjectDetailPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params?.id as string;
  const [project, setProject] = useState<Project | null>(null);
  const [currentPath, setCurrentPath] = useState<string[]>([]);
  const [currentFiles, setCurrentFiles] = useState<ProjectFile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showNewFolderModal, setShowNewFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'linear'>('grid');
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [draggedFileId, setDraggedFileId] = useState<string | null>(null);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [shareItemId, setShareItemId] = useState<string | null>(null);
  const [shareItemName, setShareItemName] = useState<string>('');
  const [shareItemType, setShareItemType] = useState<'project' | 'folder'>('project');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [renameItemId, setRenameItemId] = useState<string | null>(null);
  const [renameItemName, setRenameItemName] = useState<string>('');
  const [isRenaming, setIsRenaming] = useState(false);
  const [linkToMovieModalOpen, setLinkToMovieModalOpen] = useState(false);
  const [linkToMovieFile, setLinkToMovieFile] = useState<ProjectFile | null>(null);

  useEffect(() => {
    console.log('ProjectDetailPage mounted, projectId:', projectId);
    if (projectId) {
      loadProject();
    } else {
      console.error('No projectId in params');
      router.push('/projects');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (openMenuId) {
        setOpenMenuId(null);
      }
    };
    
    if (openMenuId) {
      document.addEventListener('click', handleClickOutside);
      return () => {
        document.removeEventListener('click', handleClickOutside);
      };
    }
  }, [openMenuId]);

  const loadProject = async () => {
    if (!projectId) {
      console.error('No project ID provided');
      setIsLoading(false);
      return;
    }
    try {
      console.log('Loading project:', projectId);
      setIsLoading(true);
      const response = await fetch(`/api/projects?id=${encodeURIComponent(projectId)}`);
      console.log('Project API response status:', response.status);
      if (response.ok) {
        const projectData = await response.json();
        console.log('Project data received:', projectData ? 'Yes' : 'No', projectData?.name);
        if (projectData) {
          setProject(projectData);
          setCurrentFiles(projectData.files || []);
          console.log('Project loaded successfully');
        } else {
          console.error('Project data is null');
          setProject(null);
        }
      } else {
        const errorData = await response.json().catch(() => ({}));
        console.error('Failed to load project:', response.status, response.statusText, errorData);
        setProject(null);
      }
    } catch (error) {
      console.error('Error loading project:', error);
      setProject(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileClick = (file: ProjectFile) => {
    if (file.type === 'folder') {
      setCurrentPath((prev) => [...prev, file.id]);
      setCurrentFiles(file.children || []);
    } else if (file.type === 'video') {
      // Navigate to video player
      router.push(`/projects/${projectId}/file/${file.id}`);
    } else {
      // Handle other file types (e.g., preview, download)
      console.log('File clicked:', file);
    }
  };

  const handleBack = () => {
    if (currentPath.length > 0) {
      const newPath = currentPath.slice(0, -1);
      setCurrentPath(newPath);
      
      // Navigate back through folder structure
      let files = project?.files || [];
      for (const folderId of newPath) {
        const folder = files.find(f => f.id === folderId);
        if (folder && folder.children) {
          files = folder.children;
        }
      }
      setCurrentFiles(files);
    } else {
      router.push('/projects');
    }
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return 'Unknown size';
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(1)} MB`;
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  // Get current folder path for breadcrumbs
  const getFolderPath = (): Array<{ id: string; name: string }> => {
    const path: Array<{ id: string; name: string }> = [];
    if (!project) return path;

    let files = project.files || [];
    for (const folderId of currentPath) {
      const folder = files.find(f => f.id === folderId);
      if (folder) {
        path.push({ id: folder.id, name: folder.name });
        files = folder.children || [];
      }
    }
    return path;
  };

  const getLinearFiles = (): Array<ProjectFile & { fullPath: string[] }> => {
    if (!project) return [];
    
    // Get current folder's files
    let files = project.files || [];
    if (currentPath.length > 0) {
      for (const folderId of currentPath) {
        const folder = files.find(f => f.id === folderId);
        if (folder && folder.children) {
          files = folder.children;
        } else {
          return [];
        }
      }
    }
    
    // Only show direct children, not recursively nested files
    const basePath = currentPath.length > 0 ? currentPath : [];
    return files.map(file => ({
      ...file,
      fullPath: [...basePath, file.id]
    }));
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim() || !project) {
      return;
    }

    try {
      setIsCreatingFolder(true);
      const parentFolderId = currentPath.length > 0 ? currentPath[currentPath.length - 1] : null;

      const response = await fetch('/api/projects/add-folder', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          projectId: project.id,
          folderName: newFolderName.trim(),
          parentFolderId: parentFolderId,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        // Reload project to get updated structure
        await loadProject();
        
        // Restore current path after reload
        if (currentPath.length > 0) {
          const updatedProject = await fetch(`/api/projects?id=${encodeURIComponent(project.id)}`).then(r => r.json());
          setProject(updatedProject);
          
          let files = updatedProject.files || [];
          for (const folderId of currentPath) {
            const folder = files.find((f: ProjectFile) => f.id === folderId);
            if (folder && folder.children) {
              files = folder.children;
            }
          }
          setCurrentFiles(files);
        }
        
        setShowNewFolderModal(false);
        setNewFolderName('');
      } else {
        const error = await response.json();
        alert(`Failed to create folder: ${error.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error creating folder:', error);
      alert('Failed to create folder');
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const handleBreadcrumbClick = (index: number) => {
    if (index === -1) {
      // Root level
      setCurrentPath([]);
      setCurrentFiles(project?.files || []);
    } else {
      // Navigate to specific folder
      const newPath = currentPath.slice(0, index + 1);
      setCurrentPath(newPath);
      
      let files = project?.files || [];
      for (const folderId of newPath) {
        const folder = files.find(f => f.id === folderId);
        if (folder && folder.children) {
          files = folder.children;
        }
      }
      setCurrentFiles(files);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = e.dataTransfer.files;
    if (!files || files.length === 0 || !project) return;

    await uploadFiles(Array.from(files));
  };

  const uploadFiles = async (files: File[]) => {
    if (!project) return;

    try {
      setIsUploadingFile(true);
      const parentFolderId = currentPath.length > 0 ? currentPath[currentPath.length - 1] : null;

      // Upload each file
      for (const file of files) {
        // First, upload the file to storage
        const uploadFormData = new FormData();
        uploadFormData.append('file', file);
        uploadFormData.append('projectId', project.id);
        if (parentFolderId) {
          // Build folder path string from currentPath
          const folderPath = currentPath.join('/');
          uploadFormData.append('folderPath', folderPath);
        }

        const uploadResponse = await fetch('/api/projects/upload-file', {
          method: 'POST',
          body: uploadFormData,
        });

        if (!uploadResponse.ok) {
          const error = await uploadResponse.json();
          console.error('Failed to upload file:', error);
          alert(`Failed to upload ${file.name}: ${error.error || 'Unknown error'}`);
          continue;
        }

        const uploadData = await uploadResponse.json();

        // Then, add the file to the project structure
        const addFileResponse = await fetch('/api/projects/add-file', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            projectId: project.id,
            fileName: file.name,
            fileUrl: uploadData.url,
            fileType: uploadData.fileType,
            fileSize: uploadData.fileSize,
            parentFolderId: parentFolderId,
            mimeType: uploadData.mimeType,
          }),
        });

        if (!addFileResponse.ok) {
          const error = await addFileResponse.json();
          console.error('Failed to add file to project:', error);
          alert(`Failed to add ${file.name} to project: ${error.error || 'Unknown error'}`);
          continue;
        }
      }

      // Reload project to get updated structure
      await loadProject();
      
      // Restore current path after reload
      if (currentPath.length > 0) {
        const updatedProject = await fetch(`/api/projects?id=${encodeURIComponent(project.id)}`).then(r => r.json());
        setProject(updatedProject);
        
        let files = updatedProject.files || [];
        for (const folderId of currentPath) {
          const folder = files.find((f: ProjectFile) => f.id === folderId);
          if (folder && folder.children) {
            files = folder.children;
          }
        }
        setCurrentFiles(files);
      }
    } catch (error) {
      console.error('Error uploading file:', error);
      alert('Failed to upload file');
    } finally {
      setIsUploadingFile(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !project) return;

    await uploadFiles(Array.from(files));

    // Reset file input
    e.target.value = '';
  };

  const handleMoveFile = async (fileId: string, targetFolderId: string) => {
    if (!project) return;

    try {
      const response = await fetch('/api/projects/move-file', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          projectId: project.id,
          fileId: fileId,
          targetFolderId: targetFolderId,
        }),
      });

      if (response.ok) {
        // Reload project to get updated structure
        await loadProject();
        
        // Restore current path after reload
        if (currentPath.length > 0) {
          const updatedProject = await fetch(`/api/projects?id=${encodeURIComponent(project.id)}`).then(r => r.json());
          setProject(updatedProject);
          
          let files = updatedProject.files || [];
          for (const folderId of currentPath) {
            const folder = files.find((f: ProjectFile) => f.id === folderId);
            if (folder && folder.children) {
              files = folder.children;
            }
          }
          setCurrentFiles(files);
        }
      } else {
        const error = await response.json();
        alert(`Failed to move file: ${error.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error moving file:', error);
      alert('Failed to move file');
    }
  };

  const handleDeleteFile = async (fileId: string, fileName: string, isFolder: boolean) => {
    if (!project) return;

    // Confirm deletion
    const confirmMessage = isFolder 
      ? `Are you sure you want to delete the folder "${fileName}" and all its contents? This action cannot be undone.`
      : `Are you sure you want to delete "${fileName}"? This action cannot be undone.`;
    
    if (!confirm(confirmMessage)) {
      return;
    }

    try {
      // Use archive endpoint instead of delete (files are archived, not permanently deleted)
      const response = await fetch('/api/projects/archive-file', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          projectId: project.id,
          fileId: fileId,
        }),
      });

      if (response.ok) {
        // Reload project to get updated structure
        await loadProject();
        
        // Restore current path after reload
        if (currentPath.length > 0) {
          const updatedProject = await fetch(`/api/projects?id=${encodeURIComponent(project.id)}`).then(r => r.json());
          setProject(updatedProject);
          
          let files = updatedProject.files || [];
          for (const folderId of currentPath) {
            const folder = files.find((f: ProjectFile) => f.id === folderId);
            if (folder && folder.children) {
              files = folder.children;
            }
          }
          setCurrentFiles(files);
        } else {
          const updatedProject = await fetch(`/api/projects?id=${encodeURIComponent(project.id)}`).then(r => r.json());
          setProject(updatedProject);
          setCurrentFiles(updatedProject.files || []);
        }
      } else {
        const error = await response.json();
        alert(`Failed to delete: ${error.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error deleting file:', error);
      alert('Failed to delete file');
    }
  };

  const handleRenameFile = async (fileId: string, newName: string) => {
    if (!project || !newName.trim()) return;

    try {
      setIsRenaming(true);
      const response = await fetch('/api/projects/rename-file', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          projectId: project.id,
          fileId: fileId,
          newName: newName.trim(),
        }),
      });

      if (response.ok) {
        setRenameModalOpen(false);
        setRenameItemId(null);
        setRenameItemName('');
        
        // Reload project to get updated structure
        await loadProject();
        
        // Restore current path after reload
        if (currentPath.length > 0) {
          const updatedProject = await fetch(`/api/projects?id=${encodeURIComponent(project.id)}`).then(r => r.json());
          setProject(updatedProject);
          
          let files = updatedProject.files || [];
          for (const folderId of currentPath) {
            const folder = files.find((f: ProjectFile) => f.id === folderId);
            if (folder && folder.children) {
              files = folder.children;
            }
          }
          setCurrentFiles(files);
        } else {
          const updatedProject = await fetch(`/api/projects?id=${encodeURIComponent(project.id)}`).then(r => r.json());
          setProject(updatedProject);
          setCurrentFiles(updatedProject.files || []);
        }
      } else {
        const error = await response.json();
        alert(`Failed to rename: ${error.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error renaming file:', error);
      alert('Failed to rename file');
    } finally {
      setIsRenaming(false);
    }
  };

  const handleDuplicateFile = async (fileId: string) => {
    if (!project) return;

    try {
      const response = await fetch('/api/projects/duplicate-file', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          projectId: project.id,
          fileId: fileId,
        }),
      });

      if (response.ok) {
        // Reload project to get updated structure
        await loadProject();
        
        // Restore current path after reload
        if (currentPath.length > 0) {
          const updatedProject = await fetch(`/api/projects?id=${encodeURIComponent(project.id)}`).then(r => r.json());
          setProject(updatedProject);
          
          let files = updatedProject.files || [];
          for (const folderId of currentPath) {
            const folder = files.find((f: ProjectFile) => f.id === folderId);
            if (folder && folder.children) {
              files = folder.children;
            }
          }
          setCurrentFiles(files);
        } else {
          const updatedProject = await fetch(`/api/projects?id=${encodeURIComponent(project.id)}`).then(r => r.json());
          setProject(updatedProject);
          setCurrentFiles(updatedProject.files || []);
        }
      } else {
        const error = await response.json();
        alert(`Failed to duplicate: ${error.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error duplicating file:', error);
      alert('Failed to duplicate file');
    }
  };

  const handleDownloadFolder = async (folderId: string, folderName: string) => {
    if (!project) return;

    try {
      const response = await fetch('/api/projects/download-folder', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          projectId: project.id,
          folderId: folderId,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        
        // Convert base64 to blob
        const zipData = atob(data.zipData);
        const zipBytes = new Uint8Array(zipData.length);
        for (let i = 0; i < zipData.length; i++) {
          zipBytes[i] = zipData.charCodeAt(i);
        }
        
        const blob = new Blob([zipBytes], { type: 'application/zip' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = data.fileName || `${folderName}.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      } else {
        const error = await response.json();
        alert(`Failed to download folder: ${error.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error downloading folder:', error);
      alert('Failed to download folder');
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-screen bg-[#0f0f0f]">
        <Sidebar />
        <SecondarySidebar />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-gray-600 border-t-white rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-gray-400 text-lg">Loading project...</p>
          </div>
        </main>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex h-screen bg-[#0f0f0f]">
        <Sidebar />
        <SecondarySidebar />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <p className="text-gray-400 text-lg">Project not found</p>
            <button
              onClick={() => router.push('/projects')}
              className="mt-4 text-white hover:text-gray-300"
            >
              Back to projects
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar />
      <SecondarySidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#2a2a2a]">
          <div className="flex items-center gap-4 mb-2">
            <button
              onClick={handleBack}
              className="text-gray-400 hover:text-white transition-colors"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                className="w-5 h-5"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
              </svg>
            </button>
            {project.imageUrl ? (
              <img
                src={project.imageUrl}
                alt={project.name}
                className="w-8 h-8 rounded-lg object-cover"
                onError={(e) => {
                  // Fallback to colored circle if image fails to load
                  const target = e.target as HTMLImageElement;
                  target.style.display = 'none';
                  const fallback = target.nextElementSibling as HTMLElement;
                  if (fallback) fallback.style.display = 'flex';
                }}
              />
            ) : null}
            <div 
              className={`w-8 h-8 rounded-lg ${project.color || 'bg-blue-500'} flex items-center justify-center text-white font-semibold text-sm ${project.imageUrl ? 'hidden' : ''}`}
            >
              {project.name.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1">
              <h1 className="text-xl font-semibold text-white">{project.name}</h1>
            </div>
            <div className="flex items-center gap-3">
              <button 
                onClick={() => setIsShareModalOpen(true)}
                className="px-4 py-2 bg-[#171717] border border-[#2a2a2a] hover:border-[#404040] hover:bg-[#2a2a2a] text-white text-sm rounded-lg transition-colors"
              >
                Share
              </button>
              <button 
                onClick={async () => {
                  if (!project) return;
                  
                  try {
                    // Create a zip file or download all project files
                    // For now, we'll just show a message that this feature is coming
                    // In a full implementation, you'd create a zip of all files
                    alert('Download feature: This will download all project files as a zip. Coming soon!');
                  } catch (error) {
                    console.error('Error downloading project:', error);
                    alert('Error downloading project. Please try again.');
                  }
                }}
                className="px-4 py-2 bg-[#171717] border border-[#2a2a2a] hover:border-[#404040] hover:bg-[#2a2a2a] text-white text-sm rounded-lg transition-colors"
              >
                Download
              </button>
            </div>
          </div>
          {project.description && (
            <p className="text-gray-400 text-sm ml-12">{project.description}</p>
          )}
        </div>

        {/* Breadcrumbs */}
        <div className="px-6 py-2 border-b border-[#2a2a2a] flex items-center gap-2 text-sm">
          <button
            onClick={() => handleBreadcrumbClick(-1)}
            className="text-gray-400 hover:text-white transition-colors"
          >
            {project.name}
          </button>
          {getFolderPath().map((folder, index) => (
            <span key={folder.id} className="flex items-center gap-2">
              <span className="text-gray-600">/</span>
              <button
                onClick={() => handleBreadcrumbClick(index)}
                className="text-gray-400 hover:text-white transition-colors"
              >
                {folder.name}
              </button>
            </span>
          ))}
        </div>

        {/* Toolbar */}
        <div className="px-6 py-3 border-b border-[#2a2a2a] flex items-center justify-between">
          <div className="flex items-center gap-4">
            <label className="px-4 py-1.5 bg-white text-black rounded text-sm font-medium hover:bg-gray-200 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
              <input
                type="file"
                multiple
                onChange={handleFileUpload}
                className="hidden"
                disabled={isUploadingFile}
              />
              {isUploadingFile ? 'Uploading...' : 'Upload'}
            </label>
            <button
              onClick={() => setShowNewFolderModal(true)}
              className="px-4 py-1.5 bg-[#2a2a2a] text-white rounded text-sm font-medium hover:bg-[#404040] transition-colors"
            >
              New Folder
            </button>
            <div className="flex items-center gap-1 bg-[#2a2a2a] rounded p-0.5">
              <button
                onClick={() => setViewMode('grid')}
                className={`px-3 py-1 rounded text-sm font-medium transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-[#404040] text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
                title="Grid View"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="w-4 h-4"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
                </svg>
              </button>
              <button
                onClick={() => setViewMode('linear')}
                className={`px-3 py-1 rounded text-sm font-medium transition-colors ${
                  viewMode === 'linear'
                    ? 'bg-[#404040] text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
                title="Linear View"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="w-4 h-4"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
                </svg>
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2 text-sm text-gray-400">
            <span>{viewMode === 'grid' ? currentFiles.length : getLinearFiles().length} {(viewMode === 'grid' ? currentFiles.length : getLinearFiles().length) === 1 ? 'item' : 'items'}</span>
          </div>
        </div>

        {/* Files Display */}
        <div 
          className={`flex-1 overflow-y-auto px-6 py-4 transition-colors relative ${
            isDragging && !draggedFileId ? 'bg-[#1a1a1a] border-2 border-dashed border-white/30' : ''
          }`}
          onDragOver={(e) => {
            // Only show upload drop zone if we're not dragging an existing file
            if (!draggedFileId) {
              e.preventDefault();
              e.stopPropagation();
              setIsDragging(true);
            }
          }}
          onDragLeave={(e) => {
            // Only handle if we're not dragging an existing file
            if (!draggedFileId) {
              e.preventDefault();
              e.stopPropagation();
              // Only set dragging to false if we're leaving the drop zone entirely
              const rect = e.currentTarget.getBoundingClientRect();
              const x = e.clientX;
              const y = e.clientY;
              if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
                setIsDragging(false);
              }
            }
          }}
          onDrop={(e) => {
            // Only handle file uploads if we're not dragging an existing file
            if (!draggedFileId) {
              handleDrop(e);
            }
          }}
        >
          {isDragging && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50 z-10 pointer-events-none">
              <div className="bg-[#171717] border-2 border-dashed border-white/50 rounded-lg p-8 text-center">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="w-12 h-12 text-white mx-auto mb-4"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5m0 0l-4.5-4.5m4.5 4.5l4.5-4.5" />
                </svg>
                <p className="text-white text-lg font-medium">Drop files here to upload</p>
              </div>
            </div>
          )}
          {viewMode === 'grid' ? (
            currentFiles.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <div className="w-16 h-16 bg-[#2a2a2a] rounded-full flex items-center justify-center mb-4">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="w-8 h-8 text-gray-400"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12.75V12A2.25 2.25 0 014.5 9.75h15A2.25 2.25 0 0121.75 12v.75m-8.69-6.44l-2.12-2.12a1.5 1.5 0 00-1.061-.44H4.5A2.25 2.25 0 002.25 6v12a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9a2.25 2.25 0 00-2.25-2.25h-5.379a1.5 1.5 0 00-1.06.44z" />
                </svg>
              </div>
              <p className="text-gray-400 text-lg mb-2">This folder is empty</p>
              <p className="text-gray-500 text-sm">Upload files or create a folder to get started</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
              {currentFiles.map((file) => (
                <div
                  key={file.id}
                  draggable={file.type !== 'folder'}
                  onDragStart={(e) => {
                    if (file.type !== 'folder') {
                      setDraggedFileId(file.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }
                  }}
                  onDragEnd={() => {
                    setDraggedFileId(null);
                    setDragOverFolderId(null);
                  }}
                  className={`bg-[#171717] border rounded-lg p-2 hover:border-[#404040] transition-colors text-left group relative ${
                    file.type === 'folder' && dragOverFolderId === file.id
                      ? 'border-blue-500 border-2 bg-[#1a1a2a]'
                      : 'border-[#2a2a2a]'
                  } ${draggedFileId === file.id ? 'opacity-50' : ''}`}
                  onDragOver={(e) => {
                    // Only allow drag over folders, and only if we're dragging a file (not a folder)
                    if (file.type === 'folder' && draggedFileId && draggedFileId !== file.id) {
                      e.preventDefault();
                      e.stopPropagation();
                      setDragOverFolderId(file.id);
                    }
                  }}
                  onDragLeave={(e) => {
                    // Only handle drag leave for folders
                    if (file.type === 'folder' && draggedFileId) {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const x = e.clientX;
                      const y = e.clientY;
                      // Only clear if we're actually leaving the folder element
                      if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
                        setDragOverFolderId(null);
                      }
                    }
                  }}
                  onDrop={async (e) => {
                    // Only allow drop on folders
                    if (file.type === 'folder' && draggedFileId && draggedFileId !== file.id) {
                      e.preventDefault();
                      e.stopPropagation();
                      await handleMoveFile(draggedFileId, file.id);
                      setDraggedFileId(null);
                      setDragOverFolderId(null);
                    }
                  }}
                >
                  {/* Three dots menu button */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenMenuId(openMenuId === file.id ? null : file.id);
                    }}
                    className="absolute top-2 right-2 z-30 p-1.5 rounded hover:bg-[#2a2a2a] opacity-30 group-hover:opacity-100 transition-opacity"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={1.5}
                      stroke="currentColor"
                      className="w-5 h-5 text-gray-400"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.75a.75.75 0 110-1.5.75.75 0 010 1.5zM12 12.75a.75.75 0 110-1.5.75.75 0 010 1.5zM12 18.75a.75.75 0 110-1.5.75.75 0 010 1.5z" />
                    </svg>
                  </button>
                  
                  {/* Menu dropdown */}
                  {openMenuId === file.id && (
                    <div className="absolute top-10 right-2 z-20 bg-[#171717] border border-[#2a2a2a] rounded-lg shadow-lg min-w-[180px] py-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleFileClick(file);
                          setOpenMenuId(null);
                        }}
                        className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                        </svg>
                        {file.type === 'video' ? 'Play' : 'Open'}
                      </button>
                      {file.type === 'folder' ? (
                        <>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setRenameItemId(file.id);
                              setRenameItemName(file.name);
                              setRenameModalOpen(true);
                              setOpenMenuId(null);
                            }}
                            className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125" />
                            </svg>
                            Rename Folder
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setShareItemId(file.id);
                              setShareItemName(file.name);
                              setShareItemType('folder');
                              setIsShareModalOpen(true);
                              setOpenMenuId(null);
                            }}
                            className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.935-2.186 2.25 2.25 0 00-3.935 2.186z" />
                            </svg>
                            Share
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDuplicateFile(file.id);
                              setOpenMenuId(null);
                            }}
                            className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 011.5-.124m7.5 10.375h-3.375c-.621 0-1.125.504-1.125 1.125v3.375m0 0h-3.375m3.375 0h3.375" />
                            </svg>
                            Duplicate
                          </button>
                          <div className="border-t border-[#2a2a2a] my-1"></div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDownloadFolder(file.id, file.name);
                              setOpenMenuId(null);
                            }}
                            className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                            </svg>
                            Download Folder
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              // TODO: Implement move (for moving between folders)
                              setOpenMenuId(null);
                            }}
                            className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
                            </svg>
                            Move to Folder
                          </button>
                        </>
                      ) : (
                        <>
                          {file.type === 'video' && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                router.push(`/projects/${projectId}/file/${file.id}`);
                                setOpenMenuId(null);
                              }}
                              className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
                              </svg>
                              Edit
                            </button>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              // TODO: Implement rename
                              setOpenMenuId(null);
                            }}
                            className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125" />
                            </svg>
                            Rename
                          </button>
                          <button
                            onClick={async (e) => {
                              e.stopPropagation();
                              if (!file.url) {
                                alert('File URL not available');
                                setOpenMenuId(null);
                                return;
                              }
                              try {
                                const response = await fetch(file.url);
                                if (!response.ok) throw new Error('Failed to fetch file');
                                const blob = await response.blob();
                                const url = window.URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = file.name;
                                document.body.appendChild(a);
                                a.click();
                                document.body.removeChild(a);
                                window.URL.revokeObjectURL(url);
                              } catch (error) {
                                console.error('Error downloading file:', error);
                                alert('Failed to download file');
                              }
                              setOpenMenuId(null);
                            }}
                            className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                            </svg>
                            Download
                          </button>
                        </>
                      )}
                      {file.type !== 'folder' && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setShareItemId(file.id);
                            setShareItemName(file.name);
                            setShareItemType('project');
                            setIsShareModalOpen(true);
                            setOpenMenuId(null);
                          }}
                          className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.935-2.186 2.25 2.25 0 00-3.935 2.186z" />
                          </svg>
                          Share
                        </button>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDuplicateFile(file.id);
                          setOpenMenuId(null);
                        }}
                        className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 011.5-.124m7.5 10.375h-3.375c-.621 0-1.125.504-1.125 1.125v3.375m0 0h-3.375m3.375 0h3.375" />
                        </svg>
                        Duplicate
                      </button>
                          <div className="border-t border-[#2a2a2a] my-1"></div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setLinkToMovieFile(file);
                              setLinkToMovieModalOpen(true);
                              setOpenMenuId(null);
                            }}
                            className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.35-.622l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-4.5 4.5a4.5 4.5 0 001.242 7.244" />
                            </svg>
                            Link to Movie/Series
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteFile(file.id, file.name, file.type === 'folder');
                              setOpenMenuId(null);
                            }}
                            className="w-full px-4 py-2 text-left text-sm text-red-400 hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                          >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                        </svg>
                        {file.type === 'folder' ? 'Delete Folder' : 'Delete'}
                      </button>
                    </div>
                  )}
                  
                  <button
                    onClick={() => handleFileClick(file)}
                    className="w-full text-left"
                  >
                  {/* File Icon/Thumbnail */}
                  <div className="mb-2 aspect-[3/4] bg-[#2a2a2a] rounded flex items-center justify-center overflow-hidden">
                    {file.type === 'folder' ? (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={1.5}
                        stroke="currentColor"
                        className="w-10 h-10 text-white"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12.75V12A2.25 2.25 0 014.5 9.75h15A2.25 2.25 0 0121.75 12v.75m-8.69-6.44l-2.12-2.12a1.5 1.5 0 00-1.061-.44H4.5A2.25 2.25 0 002.25 6v12a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9a2.25 2.25 0 00-2.25-2.25h-5.379a1.5 1.5 0 00-1.06.44z" />
                      </svg>
                    ) : file.type === 'video' ? (
                      <div className="relative w-full h-full">
                        {file.url ? (
                          <video
                            src={file.url}
                            className="w-full h-full object-cover"
                            muted
                            playsInline
                            preload="metadata"
                            onLoadedMetadata={(e) => {
                              const video = e.currentTarget;
                              video.currentTime = Math.min(video.duration / 2, video.duration - 0.1);
                            }}
                          />
                        ) : file.thumbnailUrl ? (
                          <img src={file.thumbnailUrl} alt={file.name} className="w-full h-full object-cover" />
                        ) : (
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={1.5}
                            stroke="currentColor"
                            className="w-10 h-10 text-gray-400"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.91 11.672l.447.247A4.5 4.5 0 0019.5 15.75V18a.75.75 0 01-.75.75h-4.5A.75.75 0 0114.25 18v-2.25a4.5 4.5 0 00-1.336-3.181l-.447-.247m-5.306 0l.447.247A4.5 4.5 0 0010.5 15.75V18a.75.75 0 01-.75.75H5.25a.75.75 0 01-.75-.75v-2.25a4.5 4.5 0 001.336-3.181l.447-.247m5.306 0l-.447-.247A4.5 4.5 0 0010.5 8.25V6a.75.75 0 01.75-.75h4.5A.75.75 0 0120.25 6v2.25a4.5 4.5 0 00-1.336 3.181l.447.247M6 10.5a.75.75 0 01.75-.75h.008a.75.75 0 01.75.75v.008a.75.75 0 01-.75.75H6.75a.75.75 0 01-.75-.75v-.008z" />
                          </svg>
                        )}
                        <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity">
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={2}
                            stroke="currentColor"
                            className="w-8 h-8 text-white"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.986V5.653z" />
                          </svg>
                        </div>
                      </div>
                    ) : file.type === 'image' ? (
                      file.url ? (
                        <img src={file.url} alt={file.name} className="w-full h-full object-cover" />
                      ) : file.thumbnailUrl ? (
                        <img src={file.thumbnailUrl} alt={file.name} className="w-full h-full object-cover" />
                      ) : (
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          className="w-10 h-10 text-gray-400"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
                        </svg>
                      )
                    ) : (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={1.5}
                        stroke="currentColor"
                        className="w-10 h-10 text-gray-400"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                      </svg>
                    )}
                  </div>

                  {/* File Name */}
                  <p className="text-white text-sm font-medium truncate group-hover:text-gray-200 transition-colors mb-1">
                    {file.name}
                  </p>

                  {/* File Metadata */}
                  <div className="flex items-center justify-between text-xs text-gray-400">
                    <span>{file.type === 'folder' ? `${file.children?.length || 0} items` : formatFileSize(file.size)}</span>
                    <span>{formatDate(file.uploadedAt)}</span>
                  </div>
                  </button>
                </div>
              ))}
            </div>
          )
        ) : (
          getLinearFiles().length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <div className="w-16 h-16 bg-[#2a2a2a] rounded-full flex items-center justify-center mb-4">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={1.5}
                    stroke="currentColor"
                    className="w-8 h-8 text-gray-400"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12.75V12A2.25 2.25 0 014.5 9.75h15A2.25 2.25 0 0121.75 12v.75m-8.69-6.44l-2.12-2.12a1.5 1.5 0 00-1.061-.44H4.5A2.25 2.25 0 002.25 6v12a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9a2.25 2.25 0 00-2.25-2.25h-5.379a1.5 1.5 0 00-1.06.44z" />
                  </svg>
                </div>
                <p className="text-gray-400 text-lg mb-2">No files found</p>
                <p className="text-gray-500 text-sm">Upload files or create a folder to get started</p>
              </div>
            ) : (
              <div className="space-y-1">
                {getLinearFiles().map((file) => {
                  // All items are at the same depth (direct children)
                  const depth = 0;
                  return (
                    <div
                      key={file.id}
                      draggable={file.type !== 'folder'}
                      onDragStart={(e) => {
                        if (file.type !== 'folder') {
                          setDraggedFileId(file.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }
                      }}
                      onDragEnd={() => {
                        setDraggedFileId(null);
                        setDragOverFolderId(null);
                      }}
                      className={`w-full bg-[#171717] border rounded-lg p-2 hover:border-[#404040] transition-colors text-left group flex items-center gap-3 relative ${
                        file.type === 'folder' && dragOverFolderId === file.id
                          ? 'border-blue-500 border-2 bg-[#1a1a2a]'
                          : 'border-[#2a2a2a]'
                      } ${draggedFileId === file.id ? 'opacity-50' : ''}`}
                      onDragOver={(e) => {
                        // Only allow drag over folders, and only if we're dragging a file (not a folder)
                        if (file.type === 'folder' && draggedFileId && draggedFileId !== file.id) {
                          e.preventDefault();
                          e.stopPropagation();
                          setDragOverFolderId(file.id);
                        }
                      }}
                      onDragLeave={(e) => {
                        // Only handle drag leave for folders
                        if (file.type === 'folder' && draggedFileId) {
                          const rect = e.currentTarget.getBoundingClientRect();
                          const x = e.clientX;
                          const y = e.clientY;
                          // Only clear if we're actually leaving the folder element
                          if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
                            setDragOverFolderId(null);
                          }
                        }
                      }}
                      onDrop={async (e) => {
                        // Only allow drop on folders
                        if (file.type === 'folder' && draggedFileId && draggedFileId !== file.id) {
                          e.preventDefault();
                          e.stopPropagation();
                          await handleMoveFile(draggedFileId, file.id);
                          setDraggedFileId(null);
                          setDragOverFolderId(null);
                        }
                      }}
                    >
                      {/* Three dots menu button */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId(openMenuId === file.id ? null : file.id);
                        }}
                        className="absolute top-2 right-2 z-30 p-1.5 rounded hover:bg-[#2a2a2a] opacity-30 group-hover:opacity-100 transition-opacity"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          className="w-5 h-5 text-gray-400"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.75a.75.75 0 110-1.5.75.75 0 010 1.5zM12 12.75a.75.75 0 110-1.5.75.75 0 010 1.5zM12 18.75a.75.75 0 110-1.5.75.75 0 010 1.5z" />
                        </svg>
                      </button>
                      
                      {/* Menu dropdown */}
                      {openMenuId === file.id && (
                        <div className="absolute top-10 right-2 z-20 bg-[#171717] border border-[#2a2a2a] rounded-lg shadow-lg min-w-[180px] py-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (file.type === 'folder') {
                                const folderIndex = currentPath.length > 0 
                                  ? file.fullPath.findIndex((id, idx) => idx >= currentPath.length && id === file.id)
                                  : file.fullPath.findIndex(id => id === file.id);
                                if (folderIndex >= 0) {
                                  const newPath = file.fullPath.slice(0, folderIndex + 1);
                                  setCurrentPath(newPath);
                                  
                                  let files = project?.files || [];
                                  for (const folderId of newPath) {
                                    const folder = files.find(f => f.id === folderId);
                                    if (folder && folder.children) {
                                      files = folder.children;
                                    }
                                  }
                                  setCurrentFiles(files);
                                }
                              } else {
                                handleFileClick(file);
                              }
                              setOpenMenuId(null);
                            }}
                            className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                            </svg>
                            {file.type === 'video' ? 'Play' : 'Open'}
                          </button>
                          {file.type === 'folder' ? (
                            <>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setRenameItemId(file.id);
                                  setRenameItemName(file.name);
                                  setRenameModalOpen(true);
                                  setOpenMenuId(null);
                                }}
                                className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125" />
                                </svg>
                                Rename Folder
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setShareItemId(file.id);
                                  setShareItemName(file.name);
                                  setShareItemType('folder');
                                  setIsShareModalOpen(true);
                                  setOpenMenuId(null);
                                }}
                                className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.935-2.186 2.25 2.25 0 00-3.935 2.186z" />
                                </svg>
                                Share
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDuplicateFile(file.id);
                                  setOpenMenuId(null);
                                }}
                                className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 011.5-.124m7.5 10.375h-3.375c-.621 0-1.125.504-1.125 1.125v3.375m0 0h-3.375m3.375 0h3.375" />
                                </svg>
                                Duplicate
                              </button>
                              <div className="border-t border-[#2a2a2a] my-1"></div>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownloadFolder(file.id, file.name);
                                  setOpenMenuId(null);
                                }}
                                className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                                </svg>
                                Download Folder
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  // TODO: Implement move
                                  setOpenMenuId(null);
                                }}
                                className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
                                </svg>
                                Move
                              </button>
                            </>
                          ) : (
                            <>
                              {file.type === 'video' && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    router.push(`/projects/${projectId}/file/${file.id}`);
                                    setOpenMenuId(null);
                                  }}
                                  className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                                >
                                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
                                  </svg>
                                  Edit
                                </button>
                              )}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  // TODO: Implement rename
                                  setOpenMenuId(null);
                                }}
                                className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125" />
                                </svg>
                                Rename
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  // TODO: Implement download
                                  setOpenMenuId(null);
                                }}
                                className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                                </svg>
                                Download
                              </button>
                            </>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setIsShareModalOpen(true);
                              setOpenMenuId(null);
                            }}
                            className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.935-2.186 2.25 2.25 0 00-3.935 2.186z" />
                            </svg>
                            Share
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              // TODO: Implement duplicate
                              setOpenMenuId(null);
                            }}
                            className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 011.5-.124m7.5 10.375h-3.375c-.621 0-1.125.504-1.125 1.125v3.375m0 0h-3.375m3.375 0h3.375" />
                            </svg>
                            Duplicate
                          </button>
                          <div className="border-t border-[#2a2a2a] my-1"></div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setLinkToMovieFile(file);
                              setLinkToMovieModalOpen(true);
                              setOpenMenuId(null);
                            }}
                            className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.35-.622l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-4.5 4.5a4.5 4.5 0 001.242 7.244" />
                            </svg>
                            Link to Movie/Series
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteFile(file.id, file.name, file.type === 'folder');
                              setOpenMenuId(null);
                            }}
                            className="w-full px-4 py-2 text-left text-sm text-red-400 hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                            </svg>
                            {file.type === 'folder' ? 'Delete Folder' : 'Delete'}
                          </button>
                        </div>
                      )}
                      
                      <button
                        onClick={() => {
                          if (file.type === 'folder') {
                            // Navigate to folder in linear view
                            const folderIndex = currentPath.length > 0 
                              ? file.fullPath.findIndex((id, idx) => idx >= currentPath.length && id === file.id)
                              : file.fullPath.findIndex(id => id === file.id);
                            if (folderIndex >= 0) {
                              const newPath = file.fullPath.slice(0, folderIndex + 1);
                              setCurrentPath(newPath);
                              
                              let files = project?.files || [];
                              for (const folderId of newPath) {
                                const folder = files.find(f => f.id === folderId);
                                if (folder && folder.children) {
                                  files = folder.children;
                                }
                              }
                              setCurrentFiles(files);
                            }
                          } else if (file.type === 'video') {
                            // Navigate to video player
                            router.push(`/projects/${projectId}/file/${file.id}`);
                          } else {
                            // Handle other file types
                            console.log('File clicked:', file);
                          }
                        }}
                        className="flex-1 flex items-center gap-3 w-full text-left"
                      >
                      {/* Indentation for nested items */}
                      <div style={{ width: `${depth * 20}px` }} className="flex-shrink-0" />
                      
                      {/* File Icon */}
                      <div className="flex-shrink-0 w-8 h-8 flex items-center justify-center">
                        {file.type === 'folder' ? (
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={1.5}
                            stroke="currentColor"
                            className="w-6 h-6 text-white"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12.75V12A2.25 2.25 0 014.5 9.75h15A2.25 2.25 0 0121.75 12v.75m-8.69-6.44l-2.12-2.12a1.5 1.5 0 00-1.061-.44H4.5A2.25 2.25 0 002.25 6v12a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9a2.25 2.25 0 00-2.25-2.25h-5.379a1.5 1.5 0 00-1.06.44z" />
                          </svg>
                        ) : file.type === 'video' ? (
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={1.5}
                            stroke="currentColor"
                            className="w-6 h-6 text-gray-400"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.986V5.653z" />
                          </svg>
                        ) : file.type === 'image' ? (
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={1.5}
                            stroke="currentColor"
                            className="w-6 h-6 text-gray-400"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
                          </svg>
                        ) : (
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={1.5}
                            stroke="currentColor"
                            className="w-6 h-6 text-gray-400"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                          </svg>
                        )}
                      </div>

                      {/* File Info */}
                      <div className="flex-1 min-w-0">
                        <p className="text-white text-sm font-medium truncate group-hover:text-gray-200 transition-colors">
                          {file.name}
                        </p>
                        <div className="flex items-center gap-3 text-xs text-gray-400 mt-0.5">
                          <span>{file.type === 'folder' ? `${file.children?.length || 0} items` : formatFileSize(file.size)}</span>
                          <span>•</span>
                          <span>{formatDate(file.uploadedAt)}</span>
                        </div>
                      </div>
                    </button>
                    </div>
                  );
                })}
              </div>
            )
        )}
        </div>

        {/* New Folder Modal */}
        {showNewFolderModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowNewFolderModal(false)}>
            <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
              <h2 className="text-xl font-semibold text-white mb-4">Create New Folder</h2>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Folder Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newFolderName.trim()) {
                        handleCreateFolder();
                      }
                    }}
                    placeholder="Enter folder name"
                    className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-md text-white placeholder-gray-500 focus:outline-none focus:border-[#404040] focus:ring-1 focus:ring-[#404040] transition-colors"
                    autoFocus
                  />
                </div>
                {currentPath.length > 0 && (
                  <div className="text-xs text-gray-400">
                    Creating in: {getFolderPath().map(f => f.name).join(' / ')}
                  </div>
                )}
              </div>

              <div className="flex gap-3 mt-6">
                <button
                  onClick={handleCreateFolder}
                  disabled={!newFolderName.trim() || isCreatingFolder}
                  className="flex-1 px-4 py-2 bg-white text-black rounded-lg hover:bg-gray-200 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isCreatingFolder ? 'Creating...' : 'Create Folder'}
                </button>
                <button
                  onClick={() => {
                    setShowNewFolderModal(false);
                    setNewFolderName('');
                  }}
                  className="px-4 py-2 bg-[#2a2a2a] text-white rounded-lg hover:bg-[#404040] transition-colors text-sm font-medium"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Share Modal */}
        {project && (
          <ShareModal
            isOpen={isShareModalOpen}
            onClose={() => {
              setIsShareModalOpen(false);
              setShareItemId(null);
              setShareItemName('');
              setShareItemType('project');
            }}
            title={shareItemId ? shareItemName : (project?.name || '')}
            type="project"
          />
        )}

        {/* Rename Modal */}
        {renameModalOpen && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => {
            setRenameModalOpen(false);
            setRenameItemId(null);
            setRenameItemName('');
          }}>
            <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
              <h2 className="text-xl font-semibold text-white mb-4">Rename</h2>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={renameItemName}
                    onChange={(e) => setRenameItemName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && renameItemName.trim() && renameItemId) {
                        handleRenameFile(renameItemId, renameItemName);
                      }
                      if (e.key === 'Escape') {
                        setRenameModalOpen(false);
                        setRenameItemId(null);
                        setRenameItemName('');
                      }
                    }}
                    className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-white placeholder-gray-500 focus:outline-none focus:border-[#404040]"
                    placeholder="Enter name"
                    autoFocus
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 mt-6">
                <button
                  onClick={() => {
                    setRenameModalOpen(false);
                    setRenameItemId(null);
                    setRenameItemName('');
                  }}
                  className="px-4 py-2 text-gray-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    if (renameItemName.trim() && renameItemId) {
                      handleRenameFile(renameItemId, renameItemName);
                    }
                  }}
                  disabled={!renameItemName.trim() || isRenaming}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm rounded-lg transition-colors"
                >
                  {isRenaming ? 'Renaming...' : 'Rename'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Link to Movie/Series Modal */}
        {linkToMovieFile && project && (
          <LinkToMovieModal
            isOpen={linkToMovieModalOpen}
            onClose={() => {
              setLinkToMovieModalOpen(false);
              setLinkToMovieFile(null);
            }}
            fileName={linkToMovieFile.name}
            fileId={linkToMovieFile.id}
            projectId={project.id}
            fileUrl={linkToMovieFile.url}
            onSuccess={async () => {
              // Reload project to get updated metadata
              await loadProject();
            }}
          />
        )}
      </main>
    </div>
  );
}



