'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import { mockMoviesWithMetadata, Movie } from '@/data/mockMovies';
import { mockClipsByMovie } from '@/data/mockClips';
import { getAllContentFromAWS } from '@/lib/aws/client';

interface TitleRow {
  id: string;
  title: string;
  type: 'movie' | 'tv-series';
  year: number;
  director: string;
  clipsCount: number;
  hasTranscript: boolean;
  hasVideoFile: boolean;
  runtime?: string;
  isUploaded: boolean;
}

export default function AllTitlesPage() {
  const router = useRouter();
  const [titles, setTitles] = useState<TitleRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const loadAllTitles = async () => {
      setIsLoading(true);
      const allTitles: TitleRow[] = [];

      // Load mock movies
      for (const movie of mockMoviesWithMetadata) {
        const clips = mockClipsByMovie[movie.id] || [];
        allTitles.push({
          id: movie.id,
          title: movie.title,
          type: movie.type || 'movie',
          year: movie.year,
          director: movie.director,
          clipsCount: clips.length,
          hasTranscript: movie.hasTranscript || false,
          hasVideoFile: movie.hasVideoFile || false,
          runtime: movie.runtime,
          isUploaded: false,
        });
      }

      // Load AWS movies
      try {
        const awsContent = await getAllContentFromAWS();
        for (const content of awsContent) {
          // Check if we already have this title (by ID)
          const existingIndex = allTitles.findIndex(t => t.id === content.id);
          if (existingIndex === -1) {
            // Get clips count for AWS content
            let clipsCount = 0;
            try {
              const clipsResponse = await fetch(`/api/aws/clips?contentId=${encodeURIComponent(content.id)}`);
              if (clipsResponse.ok) {
                const clipsData = await clipsResponse.json();
                clipsCount = clipsData.length || 0;
              }
            } catch (e) {
              console.error(`Error loading clips for ${content.id}:`, e);
            }

            allTitles.push({
              id: content.id,
              title: content.title,
              type: content.type === 'tv-series' ? 'tv-series' : 'movie',
              year: content.year || new Date().getFullYear(),
              director: content.director || 'Unknown',
              clipsCount,
              hasTranscript: content.hasTranscript || false,
              hasVideoFile: content.hasVideoFile || false,
              runtime: content.runtime,
              isUploaded: true,
            });
          }
        }
      } catch (error) {
        console.error('Error loading AWS content:', error);
      }

      // Sort by title
      allTitles.sort((a, b) => a.title.localeCompare(b.title));
      setTitles(allTitles);
      setIsLoading(false);
    };

    loadAllTitles();
  }, []);

  const handleTitleClick = (title: TitleRow) => {
    // Store that we're coming from all-titles page
    sessionStorage.setItem('previousPage', '/all-titles');
    const basePath = title.type === 'tv-series' ? '/series' : '/movie';
    router.push(`${basePath}/${title.id}`);
  };

  const filteredTitles = titles.filter(title => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      title.title.toLowerCase().includes(query) ||
      title.director.toLowerCase().includes(query) ||
      title.year.toString().includes(query)
    );
  });

  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar />
      <SecondarySidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#2a2a2a]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-2xl font-semibold text-white mb-1">All Titles</h1>
              <p className="text-gray-400 text-sm">
                {filteredTitles.length} {filteredTitles.length === 1 ? 'title' : 'titles'}
              </p>
            </div>
            <div className="flex items-center gap-4">
              {/* Search */}
              <div className="relative">
                <input
                  type="text"
                  placeholder="Search titles..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-64 px-4 py-2 bg-[#171717] border border-[#2a2a2a] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#404040]"
                />
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                  className="w-5 h-5 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <div className="flex flex-col items-center gap-4">
                <div className="w-8 h-8 border-2 border-gray-600 border-t-white rounded-full animate-spin"></div>
                <p className="text-gray-400 text-sm">Loading titles...</p>
              </div>
            </div>
          ) : filteredTitles.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-gray-400">No titles found</p>
            </div>
          ) : (
            <div className="px-6 py-4">
              <table className="w-full">
                <thead className="sticky top-0 bg-[#0f0f0f] z-10">
                  <tr className="border-b border-[#2a2a2a]">
                    <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase tracking-wider">Title</th>
                    <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase tracking-wider">Type</th>
                    <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase tracking-wider">Year</th>
                    <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase tracking-wider">Director</th>
                    <th className="text-center py-3 px-4 text-xs font-medium text-gray-400 uppercase tracking-wider">Clips</th>
                    <th className="text-center py-3 px-4 text-xs font-medium text-gray-400 uppercase tracking-wider">.srt</th>
                    <th className="text-center py-3 px-4 text-xs font-medium text-gray-400 uppercase tracking-wider">Video</th>
                    <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase tracking-wider">Runtime</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTitles.map((title) => (
                    <tr
                      key={title.id}
                      onClick={() => handleTitleClick(title)}
                      className="border-b border-[#2a2a2a] hover:bg-[#171717] cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="text-white font-medium">{title.title}</span>
                          {title.isUploaded && (
                            <span className="text-xs px-1.5 py-0.5 bg-blue-500/20 text-blue-400 rounded">Uploaded</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-gray-300 text-sm capitalize">{title.type === 'tv-series' ? 'Series' : 'Movie'}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-gray-400 text-sm">{title.year}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-gray-400 text-sm">{title.director}</span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="text-gray-300 text-sm">{title.clipsCount}</span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {title.hasTranscript ? (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-green-500/20 text-green-400">
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              fill="none"
                              viewBox="0 0 24 24"
                              strokeWidth={2}
                              stroke="currentColor"
                              className="w-4 h-4"
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                            </svg>
                          </span>
                        ) : (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-500/20 text-gray-500">
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              fill="none"
                              viewBox="0 0 24 24"
                              strokeWidth={2}
                              stroke="currentColor"
                              className="w-4 h-4"
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {title.hasVideoFile ? (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-green-500/20 text-green-400">
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              fill="none"
                              viewBox="0 0 24 24"
                              strokeWidth={2}
                              stroke="currentColor"
                              className="w-4 h-4"
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                            </svg>
                          </span>
                        ) : (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-500/20 text-gray-500">
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              fill="none"
                              viewBox="0 0 24 24"
                              strokeWidth={2}
                              stroke="currentColor"
                              className="w-4 h-4"
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-gray-400 text-sm">{title.runtime || '—'}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

