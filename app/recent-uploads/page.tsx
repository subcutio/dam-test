'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import { getAllContentFromAWS } from '@/lib/aws/client';
import { mockMoviesWithMetadata } from '@/data/mockMovies';

export default function RecentUploadsPage() {
  const router = useRouter();
  const [uploads, setUploads] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadRecentUploads = async () => {
      setIsLoading(true);
      const allUploads: any[] = [];

      // Add mock movies as recent uploads with recent dates
      const mockUploads = mockMoviesWithMetadata.slice(0, 5).map((movie, index) => ({
        id: movie.id,
        title: movie.title,
        type: movie.type || 'movie',
        createdAt: new Date(Date.now() - (index * 2 * 24 * 60 * 60 * 1000)).toISOString(), // Recent dates (today, 2 days ago, 4 days ago, etc.)
        updatedAt: new Date(Date.now() - (index * 2 * 24 * 60 * 60 * 1000)).toISOString(),
        director: movie.director,
        year: movie.year,
        thumbnail: movie.thumbnail,
      }));

      allUploads.push(...mockUploads);

      // Also load from AWS
      try {
        const awsContent = await getAllContentFromAWS();
        allUploads.push(...awsContent);
      } catch (error) {
        console.error('Error loading recent uploads from AWS:', error);
      }

      // Sort by creation date (most recent first)
      const sorted = allUploads.sort((a, b) => {
        const dateA = new Date(a.createdAt || a.updatedAt || 0).getTime();
        const dateB = new Date(b.createdAt || b.updatedAt || 0).getTime();
        return dateB - dateA;
      });

      setUploads(sorted.slice(0, 50)); // Show last 50 uploads
      setIsLoading(false);
    };

    loadRecentUploads();
  }, []);

  const handleTitleClick = (content: any) => {
    sessionStorage.setItem('previousPage', '/recent-uploads');
    const basePath = content.type === 'tv-series' ? '/series' : '/movie';
    router.push(`${basePath}/${content.id}`);
  };

  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar />
      <SecondarySidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#2a2a2a]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-2xl font-semibold text-white mb-1">Recent Uploads</h1>
              <p className="text-gray-400 text-sm">
                {uploads.length} {uploads.length === 1 ? 'upload' : 'uploads'}
              </p>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <div className="flex flex-col items-center gap-4">
                <div className="w-8 h-8 border-2 border-gray-600 border-t-white rounded-full animate-spin"></div>
                <p className="text-gray-400 text-sm">Loading recent uploads...</p>
              </div>
            </div>
          ) : uploads.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <p className="text-gray-400 text-lg mb-2">No recent uploads</p>
                <p className="text-gray-500 text-sm">Uploaded content will appear here</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {uploads.map((upload) => (
                <button
                  key={upload.id}
                  onClick={() => handleTitleClick(upload)}
                  className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-4 hover:border-[#404040] transition-colors text-left group"
                >
                  <h3 className="text-white font-medium text-sm mb-2 group-hover:text-gray-200 transition-colors line-clamp-2">
                    {upload.title}
                  </h3>
                  <div className="flex items-center justify-between text-xs text-gray-400">
                    <span className="capitalize">{upload.type === 'tv-series' ? 'Series' : 'Movie'}</span>
                    <span>{new Date(upload.createdAt || upload.updatedAt).toLocaleDateString()}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

