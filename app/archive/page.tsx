'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import { ArchivedItem } from '@/lib/local-storage';
import { ProjectFile } from '@/data/mockProjects';

export default function ArchivePage() {
  const router = useRouter();
  const [archivedItems, setArchivedItems] = useState<ArchivedItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadArchivedItems();
  }, []);

  const loadArchivedItems = async () => {
    try {
      setIsLoading(true);
      const response = await fetch('/api/archive');
      if (response.ok) {
        const items = await response.json();
        setArchivedItems(items);
      } else {
        console.error('Failed to load archived items');
      }
    } catch (error) {
      console.error('Error loading archived items:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRestore = async (archiveId: string, fileName: string) => {
    if (!confirm(`Are you sure you want to restore "${fileName}"?`)) {
      return;
    }

    try {
      const response = await fetch('/api/archive/restore', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ archiveId }),
      });

      if (response.ok) {
        alert('File restored successfully');
        await loadArchivedItems();
      } else {
        const error = await response.json();
        alert(`Failed to restore: ${error.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error restoring file:', error);
      alert('Failed to restore file');
    }
  };

  const handlePermanentDelete = async (archiveId: string, fileName: string) => {
    if (!confirm(`Are you sure you want to permanently delete "${fileName}"? This action cannot be undone.`)) {
      return;
    }

    try {
      const response = await fetch(`/api/archive?id=${encodeURIComponent(archiveId)}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        alert('File permanently deleted');
        await loadArchivedItems();
      } else {
        const error = await response.json();
        alert(`Failed to delete: ${error.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error deleting file:', error);
      alert('Failed to delete file');
    }
  };

  const getFileIcon = (file: ProjectFile) => {
    if (file.type === 'folder') {
      return (
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8 text-white">
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12.75V12A2.25 2.25 0 014.5 9.75h15A2.25 2.25 0 0121.75 12v.75m-8.69-6.44l-2.12-2.12a1.5 1.5 0 00-1.061-.44H4.5A2.25 2.25 0 002.25 6v12a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9a2.25 2.25 0 00-2.25-2.25h-5.379a1.5 1.5 0 00-1.06.44z" />
        </svg>
      );
    }
    if (file.type === 'video') {
      return (
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8 text-white">
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.91 11.672a.375.375 0 010 .656l-5.603 3.113a.375.375 0 01-.557-.328V8.887c0-.286.307-.466.557-.327l5.603 3.112z" />
        </svg>
      );
    }
    return (
      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8 text-white">
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
      </svg>
    );
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (isLoading) {
    return (
      <div className="flex h-screen bg-[#0f0f0f]">
        <Sidebar />
        <SecondarySidebar />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-gray-400">Loading archive...</div>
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
        <div className="px-6 py-4 border-b border-[#1a1a1a] bg-[#0f0f0f]">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-semibold text-white">Archive</h1>
              <p className="text-sm text-gray-500 mt-1">
                {archivedItems.length} {archivedItems.length === 1 ? 'item' : 'items'} archived
              </p>
            </div>
          </div>
        </div>

        {/* Archive Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4 bg-[#0a0a0a]">
          {archivedItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
                className="w-16 h-16 text-gray-700 mb-4"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" />
              </svg>
              <h2 className="text-xl font-medium text-white mb-2">Archive is empty</h2>
              <p className="text-gray-500">Deleted files and folders will appear here</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {archivedItems.map((item) => (
                <div
                  key={item.id}
                  className="bg-[#0f0f0f] border border-[#1a1a1a] rounded-lg p-3 hover:border-[#2a2a2a] transition-colors"
                >
                  <div className="flex items-start gap-3 mb-3">
                    <div className="w-10 h-10 rounded bg-[#171717] border border-[#2a2a2a] flex items-center justify-center flex-shrink-0">
                      {getFileIcon(item.file)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-medium text-white mb-1 truncate">
                        {item.file.name}
                      </h3>
                      <p className="text-xs text-gray-500 truncate">
                        From: {item.projectName}
                      </p>
                    </div>
                  </div>

                  <div className="text-xs text-gray-600 mb-3 px-1">
                    Archived: {formatDate(item.archivedAt)}
                  </div>

                  {item.file.type === 'folder' && item.file.children && (
                    <div className="text-xs text-gray-500 mb-3 px-1">
                      Contains {item.file.children.length} {item.file.children.length === 1 ? 'item' : 'items'}
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-2 border-t border-[#1a1a1a]">
                    <button
                      onClick={() => handleRestore(item.id, item.file.name)}
                      className="flex-1 px-3 py-1.5 bg-[#1a1a1a] hover:bg-[#2a2a2a] text-white text-xs rounded transition-colors border border-[#2a2a2a]"
                    >
                      Restore
                    </button>
                    <button
                      onClick={() => handlePermanentDelete(item.id, item.file.name)}
                      className="px-3 py-1.5 bg-[#1a1a1a] hover:bg-red-900/30 text-red-400 text-xs rounded transition-colors border border-red-900/50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

