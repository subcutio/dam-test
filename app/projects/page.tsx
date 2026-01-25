'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import { Project } from '@/data/mockProjects';

export default function ProjectsPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectDescription, setNewProjectDescription] = useState('');
  const [newProjectColor, setNewProjectColor] = useState('bg-blue-500');
  const [newProjectImage, setNewProjectImage] = useState<File | null>(null);
  const [newProjectImagePreview, setNewProjectImagePreview] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [editProjectModalOpen, setEditProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [editProjectName, setEditProjectName] = useState('');
  const [editProjectDescription, setEditProjectDescription] = useState('');
  const [editProjectColor, setEditProjectColor] = useState('bg-blue-500');
  const [editProjectImage, setEditProjectImage] = useState<File | null>(null);
  const [editProjectImagePreview, setEditProjectImagePreview] = useState<string | null>(null);
  const [isUpdatingProject, setIsUpdatingProject] = useState(false);

  useEffect(() => {
    loadProjects();
  }, []);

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

  const loadProjects = async () => {
    try {
      setIsLoading(true);
      console.log('Loading projects...');
      const response = await fetch('/api/projects');
      console.log('Projects API response status:', response.status);
      if (response.ok) {
        const data = await response.json();
        console.log('Projects loaded:', data.length);
        setProjects(data || []);
      } else {
        const errorData = await response.json().catch(() => ({}));
        console.error('Failed to load projects:', response.status, errorData);
        setProjects([]);
      }
    } catch (error) {
      console.error('Error loading projects:', error);
      setProjects([]);
    } finally {
      setIsLoading(false);
      console.log('Loading complete');
    }
  };

  const handleProjectClick = (projectId: string) => {
    router.push(`/projects/${projectId}`);
  };

  const handleNewProject = () => {
    setShowNewProjectModal(true);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setNewProjectImage(file);
      // Create preview
      const reader = new FileReader();
      reader.onloadend = () => {
        setNewProjectImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCreateProject = async () => {
    if (!newProjectName.trim()) {
      alert('Project name is required');
      return;
    }

    try {
      setIsUploadingImage(true);
      
      // Create project first to get the project ID
      const response = await fetch('/api/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: newProjectName.trim(),
          description: newProjectDescription.trim() || undefined,
          createdBy: 'Current User', // TODO: Get from auth
          color: newProjectColor,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        alert(`Failed to create project: ${error.error || 'Unknown error'}`);
        setIsUploadingImage(false);
        return;
      }

      const newProject = await response.json();
      let imageUrl: string | undefined;
      
      // Upload image with the actual project ID if provided
      if (newProjectImage) {
        const imageFormData = new FormData();
        imageFormData.append('file', newProjectImage);
        imageFormData.append('projectId', newProject.id);

        const imageResponse = await fetch('/api/projects/upload-image', {
          method: 'POST',
          body: imageFormData,
        });

        if (imageResponse.ok) {
          const imageData = await imageResponse.json();
          imageUrl = imageData.url;
          
          // Update project with image URL
          await fetch('/api/projects', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              id: newProject.id,
              imageUrl: imageUrl,
            }),
          });
          
          newProject.imageUrl = imageUrl;
        } else {
          console.warn('Failed to upload image, but project was created');
        }
      }
      
      setProjects([...projects, newProject]);
      setShowNewProjectModal(false);
      setNewProjectName('');
      setNewProjectDescription('');
      setNewProjectColor('bg-blue-500');
      setNewProjectImage(null);
      setNewProjectImagePreview(null);
      setIsUploadingImage(false);
      // Navigate to the new project
      router.push(`/projects/${newProject.id}`);
    } catch (error) {
      console.error('Error creating project:', error);
      alert('Failed to create project');
      setIsUploadingImage(false);
    }
  };

  const handleEditProject = (project: Project) => {
    setEditingProject(project);
    setEditProjectName(project.name);
    setEditProjectDescription(project.description || '');
    setEditProjectColor(project.color || 'bg-blue-500');
    setEditProjectImagePreview(project.imageUrl || null);
    setEditProjectImage(null);
    setEditProjectModalOpen(true);
    setOpenMenuId(null);
  };

  const handleEditImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setEditProjectImage(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setEditProjectImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleUpdateProject = async () => {
    if (!editingProject || !editProjectName.trim()) {
      alert('Project name is required');
      return;
    }

    try {
      setIsUpdatingProject(true);
      
      let imageUrl = editingProject.imageUrl;
      
      // Upload new image if provided
      if (editProjectImage) {
        const imageFormData = new FormData();
        imageFormData.append('file', editProjectImage);
        imageFormData.append('projectId', editingProject.id);

        const imageResponse = await fetch('/api/projects/upload-image', {
          method: 'POST',
          body: imageFormData,
        });

        if (imageResponse.ok) {
          const imageData = await imageResponse.json();
          imageUrl = imageData.url;
        } else {
          console.warn('Failed to upload image');
        }
      }
      
      // Update project
      const response = await fetch('/api/projects', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id: editingProject.id,
          name: editProjectName.trim(),
          description: editProjectDescription.trim() || undefined,
          color: editProjectColor,
          imageUrl: imageUrl,
        }),
      });

      if (response.ok) {
        await loadProjects();
        setEditProjectModalOpen(false);
        setEditingProject(null);
        setEditProjectName('');
        setEditProjectDescription('');
        setEditProjectColor('bg-blue-500');
        setEditProjectImage(null);
        setEditProjectImagePreview(null);
      } else {
        const error = await response.json();
        alert(`Failed to update project: ${error.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error updating project:', error);
      alert('Failed to update project');
    } finally {
      setIsUpdatingProject(false);
    }
  };

  const handleArchiveProject = async (project: Project) => {
    if (!confirm(`Are you sure you want to archive "${project.name}"? The project and all its files will be moved to the archive.`)) {
      return;
    }

    try {
      const response = await fetch('/api/projects/archive-project', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          projectId: project.id,
        }),
      });

      if (response.ok) {
        alert('Project archived successfully');
        await loadProjects();
      } else {
        const error = await response.json();
        alert(`Failed to archive project: ${error.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error archiving project:', error);
      alert('Failed to archive project');
    }
  };

  const handleDeleteProject = async (project: Project) => {
    if (!confirm(`Are you sure you want to permanently delete "${project.name}"? This action cannot be undone.`)) {
      return;
    }

    try {
      const response = await fetch(`/api/projects?id=${encodeURIComponent(project.id)}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        alert('Project deleted successfully');
        await loadProjects();
      } else {
        const error = await response.json();
        alert(`Failed to delete project: ${error.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error deleting project:', error);
      alert('Failed to delete project');
    }
  };

  const colorOptions = [
    'bg-blue-500',
    'bg-red-500',
    'bg-green-500',
    'bg-yellow-500',
    'bg-purple-500',
    'bg-pink-500',
    'bg-indigo-500',
    'bg-gray-500',
  ];

  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar />
      <SecondarySidebar />
      <main className="flex-1 flex flex-col px-6 py-8 overflow-y-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-2">
            <h1 className="text-3xl font-semibold text-white">Projects</h1>
            <button
              onClick={handleNewProject}
              className="px-4 py-2 bg-white text-black rounded-lg hover:bg-gray-200 transition-colors text-sm font-medium flex items-center gap-2"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                className="w-4 h-4"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              New Project
            </button>
          </div>
          <p className="text-gray-400 text-sm">
            Organize and share custom content with clients
          </p>
        </div>

        {/* Projects Grid */}
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-gray-400">Loading projects...</div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {projects.map((project) => (
            <div
              key={project.id}
              className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-4 hover:border-[#404040] transition-colors group relative"
            >
              <button
                onClick={() => handleProjectClick(project.id)}
                className="w-full text-left"
              >
                {/* Project Icon/Color */}
                <div className="flex items-center gap-3 mb-3">
                  {project.imageUrl ? (
                    <img
                      src={project.imageUrl}
                      alt={project.name}
                      className="w-10 h-10 rounded-lg object-cover"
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
                    className={`w-10 h-10 rounded-lg ${project.color || 'bg-blue-500'} flex items-center justify-center text-white font-semibold text-sm ${project.imageUrl ? 'hidden' : ''}`}
                  >
                    {project.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-white font-medium text-sm truncate group-hover:text-gray-200 transition-colors">
                      {project.name}
                    </h3>
                  </div>
                </div>

                {/* Project Info */}
                {project.description && (
                  <p className="text-gray-400 text-xs mb-3 line-clamp-2">{project.description}</p>
                )}

                {/* Project Stats */}
                <div className="flex items-center justify-between text-xs text-gray-500 pt-3 border-t border-[#2a2a2a]">
                  <span>{project.files.length} {project.files.length === 1 ? 'item' : 'items'}</span>
                  <span>{new Date(project.updatedAt).toLocaleDateString()}</span>
                </div>
              </button>

              {/* Three-dot menu */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenMenuId(openMenuId === project.id ? null : project.id);
                }}
                className="absolute top-2 right-2 w-6 h-6 rounded flex items-center justify-center text-gray-400 hover:text-white hover:bg-[#2a2a2a] transition-colors opacity-30 group-hover:opacity-100 z-30"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="w-5 h-5"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.75a.75.75 0 110-1.5.75.75 0 010 1.5zM12 12.75a.75.75 0 110-1.5.75.75 0 010 1.5zM12 18.75a.75.75 0 110-1.5.75.75 0 010 1.5z" />
                </svg>
              </button>

              {/* Menu Dropdown */}
              {openMenuId === project.id && (
                <div className="absolute top-8 right-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg shadow-lg z-40 min-w-[150px]">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleEditProject(project);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2 rounded-t-lg"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125" />
                    </svg>
                    Edit
                  </button>
                  <div className="border-t border-[#2a2a2a] my-1"></div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleArchiveProject(project);
                      setOpenMenuId(null);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" />
                    </svg>
                    Archive
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteProject(project);
                      setOpenMenuId(null);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-red-400 hover:bg-[#2a2a2a] transition-colors flex items-center gap-2 rounded-b-lg"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                    </svg>
                    Delete
                  </button>
                </div>
              )}
            </div>
          ))}

          {/* New Project Card */}
          <button
            onClick={handleNewProject}
            className="bg-[#171717] border-2 border-dashed border-[#2a2a2a] rounded-lg p-4 hover:border-[#404040] transition-colors flex flex-col items-center justify-center min-h-[140px] text-gray-400 hover:text-white group"
          >
            <div className="w-10 h-10 rounded-lg bg-[#2a2a2a] flex items-center justify-center mb-3 group-hover:bg-[#404040] transition-colors">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                className="w-5 h-5"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
            </div>
            <span className="text-sm font-medium">New Project</span>
          </button>
          </div>
        )}

        {/* Edit Project Modal */}
        {editProjectModalOpen && editingProject && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setEditProjectModalOpen(false)}>
            <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
              <h2 className="text-xl font-semibold text-white mb-4">Edit Project</h2>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Project Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={editProjectName}
                    onChange={(e) => setEditProjectName(e.target.value)}
                    placeholder="Enter project name"
                    className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-md text-white placeholder-gray-500 focus:outline-none focus:border-[#404040] focus:ring-1 focus:ring-[#404040] transition-colors"
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Description
                  </label>
                  <textarea
                    value={editProjectDescription}
                    onChange={(e) => setEditProjectDescription(e.target.value)}
                    placeholder="Enter project description (optional)"
                    rows={3}
                    className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-md text-white placeholder-gray-500 focus:outline-none focus:border-[#404040] focus:ring-1 focus:ring-[#404040] transition-colors resize-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Project Image
                  </label>
                  <div className="space-y-2">
                    {editProjectImagePreview ? (
                      <div className="relative">
                        <img
                          src={editProjectImagePreview}
                          alt="Preview"
                          className="w-full h-32 object-cover rounded-md border border-[#2a2a2a]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setEditProjectImage(null);
                            setEditProjectImagePreview(editingProject.imageUrl || null);
                          }}
                          className="absolute top-2 right-2 p-1 bg-black/70 rounded-full hover:bg-black/90 transition-colors"
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={2}
                            stroke="currentColor"
                            className="w-4 h-4 text-white"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      </div>
                    ) : (
                      <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-[#2a2a2a] rounded-md cursor-pointer hover:border-[#404040] transition-colors">
                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={1.5}
                            stroke="currentColor"
                            className="w-8 h-8 text-gray-400 mb-2"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
                          </svg>
                          <p className="text-xs text-gray-400 mt-2">Click to upload image</p>
                          <p className="text-xs text-gray-500">PNG, JPG, GIF up to 10MB</p>
                        </div>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleEditImageChange}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Color (fallback if no image)
                  </label>
                  <div className="flex gap-2 flex-wrap">
                    {colorOptions.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setEditProjectColor(color)}
                        className={`w-8 h-8 rounded ${color} ${editProjectColor === color ? 'ring-2 ring-white ring-offset-2 ring-offset-[#171717]' : ''} transition-all`}
                        title={color}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex gap-3 mt-6">
                <button
                  onClick={handleUpdateProject}
                  disabled={isUpdatingProject}
                  className="flex-1 px-4 py-2 bg-white text-black rounded-lg hover:bg-gray-200 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isUpdatingProject ? 'Updating...' : 'Update Project'}
                </button>
                <button
                  onClick={() => {
                    setEditProjectModalOpen(false);
                    setEditingProject(null);
                    setEditProjectName('');
                    setEditProjectDescription('');
                    setEditProjectColor('bg-blue-500');
                    setEditProjectImage(null);
                    setEditProjectImagePreview(null);
                  }}
                  className="px-4 py-2 bg-[#2a2a2a] text-white rounded-lg hover:bg-[#404040] transition-colors text-sm font-medium"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* New Project Modal */}
        {showNewProjectModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowNewProjectModal(false)}>
            <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
              <h2 className="text-xl font-semibold text-white mb-4">Create New Project</h2>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Project Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={newProjectName}
                    onChange={(e) => setNewProjectName(e.target.value)}
                    placeholder="Enter project name"
                    className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-md text-white placeholder-gray-500 focus:outline-none focus:border-[#404040] focus:ring-1 focus:ring-[#404040] transition-colors"
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Description
                  </label>
                  <textarea
                    value={newProjectDescription}
                    onChange={(e) => setNewProjectDescription(e.target.value)}
                    placeholder="Enter project description (optional)"
                    rows={3}
                    className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-md text-white placeholder-gray-500 focus:outline-none focus:border-[#404040] focus:ring-1 focus:ring-[#404040] transition-colors resize-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Project Image
                  </label>
                  <div className="space-y-2">
                    {newProjectImagePreview ? (
                      <div className="relative">
                        <img
                          src={newProjectImagePreview}
                          alt="Preview"
                          className="w-full h-32 object-cover rounded-md border border-[#2a2a2a]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setNewProjectImage(null);
                            setNewProjectImagePreview(null);
                          }}
                          className="absolute top-2 right-2 p-1 bg-black/70 rounded-full hover:bg-black/90 transition-colors"
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={2}
                            stroke="currentColor"
                            className="w-4 h-4 text-white"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      </div>
                    ) : (
                      <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-[#2a2a2a] rounded-md cursor-pointer hover:border-[#404040] transition-colors">
                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={1.5}
                            stroke="currentColor"
                            className="w-8 h-8 text-gray-400 mb-2"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
                          </svg>
                          <p className="text-xs text-gray-400 mt-2">Click to upload image</p>
                          <p className="text-xs text-gray-500">PNG, JPG, GIF up to 10MB</p>
                        </div>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageChange}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Color (fallback if no image)
                  </label>
                  <div className="flex gap-2 flex-wrap">
                    {colorOptions.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setNewProjectColor(color)}
                        className={`w-8 h-8 rounded ${color} ${newProjectColor === color ? 'ring-2 ring-white ring-offset-2 ring-offset-[#171717]' : ''} transition-all`}
                        title={color}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex gap-3 mt-6">
                <button
                  onClick={handleCreateProject}
                  disabled={isUploadingImage}
                  className="flex-1 px-4 py-2 bg-white text-black rounded-lg hover:bg-gray-200 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isUploadingImage ? 'Creating...' : 'Create Project'}
                </button>
                <button
                  onClick={() => {
                    setShowNewProjectModal(false);
                    setNewProjectName('');
                    setNewProjectDescription('');
                    setNewProjectColor('bg-blue-500');
                    setNewProjectImage(null);
                    setNewProjectImagePreview(null);
                  }}
                  className="px-4 py-2 bg-[#2a2a2a] text-white rounded-lg hover:bg-[#404040] transition-colors text-sm font-medium"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}



