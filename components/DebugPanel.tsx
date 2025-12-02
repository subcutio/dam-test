'use client';

import { useState, useEffect } from 'react';
import { getUploadedContent, getClipsForContent, listAllStoredFiles } from '@/lib/uploadContent';
import { Movie } from '@/data/mockMovies';

export default function DebugPanel() {
  const [movies, setMovies] = useState<Movie[]>([]);
  const [clipsData, setClipsData] = useState<Record<string, any[]>>({});
  const [storedFiles, setStoredFiles] = useState<string[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      const uploadedMovies = getUploadedContent();
      setMovies(uploadedMovies);
      
      const clips: Record<string, any[]> = {};
      uploadedMovies.forEach(movie => {
        const movieClips = getClipsForContent(movie.id);
        if (movieClips.length > 0) {
          clips[movie.id] = movieClips;
        }
      });
      setClipsData(clips);
      
      // Load IndexedDB files
      const files = await listAllStoredFiles();
      setStoredFiles(files);
    };

    loadData();
    
    // Reload on storage changes
    const handleStorage = () => loadData();
    window.addEventListener('storage', handleStorage);
    window.addEventListener('contentUpdated', handleStorage);
    
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('contentUpdated', handleStorage);
    };
  }, []);

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-4 right-4 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg shadow-lg z-50"
      >
        Debug Panel
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 bg-[#171717] border border-[#2a2a2a] rounded-lg p-4 max-w-md max-h-96 overflow-y-auto shadow-xl z-50">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-white font-semibold">Debug Panel</h3>
        <button
          onClick={() => setIsOpen(false)}
          className="text-gray-400 hover:text-white"
        >
          ✕
        </button>
      </div>
      
      <div className="space-y-4 text-sm">
        <div>
          <div className="text-gray-400 mb-2">Uploaded Movies/Series: {movies.length}</div>
          {movies.length === 0 ? (
            <div className="text-red-400 text-xs">No uploaded content found in localStorage</div>
          ) : (
            <div className="space-y-2">
              {movies.map(movie => (
                <div key={movie.id} className="bg-[#0f0f0f] p-2 rounded">
                  <div className="text-white font-medium">{movie.title}</div>
                  <div className="text-gray-500 text-xs">ID: {movie.id}</div>
                  <div className="text-gray-500 text-xs">Type: {movie.type}</div>
                  <div className="text-gray-500 text-xs">Has Video: {movie.hasVideoFile ? 'Yes' : 'No'}</div>
                  {clipsData[movie.id] && (
                    <div className="text-blue-400 text-xs mt-1">
                      Clips: {clipsData[movie.id].length}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        
        <div>
          <div className="text-gray-400 mb-2">Total Clips: {Object.values(clipsData).flat().length}</div>
          {Object.entries(clipsData).map(([movieId, clips]) => (
            <div key={movieId} className="bg-[#0f0f0f] p-2 rounded mt-2">
              <div className="text-gray-300 text-xs mb-1">Movie ID: {movieId}</div>
              {clips.map((clip, idx) => (
                <div key={idx} className="text-gray-400 text-xs ml-2">
                  - {clip.title || `Clip ${idx + 1}`}
                </div>
              ))}
            </div>
          ))}
        </div>
        
        <div>
          <div className="text-gray-400 mb-2">IndexedDB Files: {storedFiles.length}</div>
          {storedFiles.length === 0 ? (
            <div className="text-red-400 text-xs mb-2">⚠️ No video files in IndexedDB!</div>
          ) : (
            <div className="bg-[#0f0f0f] p-2 rounded max-h-32 overflow-y-auto">
              {storedFiles.map((file, idx) => (
                <div key={idx} className="text-gray-400 text-xs font-mono truncate">
                  {file}
                </div>
              ))}
            </div>
          )}
        </div>
        
        <div className="pt-2 border-t border-[#2a2a2a]">
          <button
            onClick={() => {
              console.log('=== DEBUG INFO ===');
              console.log('Movies:', movies);
              console.log('Clips Data:', clipsData);
              console.log('IndexedDB Files:', storedFiles);
              console.log('localStorage uploaded_content:', localStorage.getItem('uploaded_content'));
              console.log('localStorage uploaded_clips:', localStorage.getItem('uploaded_clips'));
            }}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded text-xs"
          >
            Log to Console
          </button>
        </div>
      </div>
    </div>
  );
}

