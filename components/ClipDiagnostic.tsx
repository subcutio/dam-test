'use client';

import { useState } from 'react';
import { getUploadedContent, getClipsForContent, listAllStoredFiles } from '@/lib/uploadContent';

export default function ClipDiagnostic() {
  const [results, setResults] = useState<any>(null);
  const [isOpen, setIsOpen] = useState(false);

  const checkClips = async () => {
    const movies = getUploadedContent();
    const allStoredFiles = await listAllStoredFiles();
    const diagnostic: any = {
      movies: [],
      summary: {
        totalMovies: movies.length,
        totalClips: 0,
        clipsWithFiles: 0,
        clipsWithoutFiles: 0,
      }
    };

    for (const movie of movies) {
      const clips = getClipsForContent(movie.id);
      const movieInfo: any = {
        id: movie.id,
        title: movie.title,
        clips: [],
      };

      for (const clip of clips) {
        const clipInfo: any = {
          id: clip.id,
          title: clip.title,
          aspectRatio: clip.aspectRatio,
          hasVideoFileFlag: clip.hasVideoFile,
          possibleKeys: [],
          foundInIndexedDB: false,
        };

        // Generate all possible keys for this clip
        const possibleKeys = [
          `${movie.id}-${clip.id}-${clip.aspectRatio}`,
          `${movie.id}-${clip.id}`,
          clip.id,
        ];

        // Add keys for all available aspect ratios
        if (clip.availableAspectRatios && Array.isArray(clip.availableAspectRatios)) {
          clip.availableAspectRatios.forEach((ratio: string) => {
            possibleKeys.push(`${movie.id}-${clip.id}-${ratio}`);
          });
        }

        clipInfo.possibleKeys = possibleKeys;

        // Check if any of these keys exist in IndexedDB
        const found = possibleKeys.some(key => allStoredFiles.includes(key));
        clipInfo.foundInIndexedDB = found;
        if (found) {
          diagnostic.summary.clipsWithFiles++;
        } else {
          diagnostic.summary.clipsWithoutFiles++;
        }

        movieInfo.clips.push(clipInfo);
        diagnostic.summary.totalClips++;
      }

      diagnostic.movies.push(movieInfo);
    }

    setResults(diagnostic);
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => {
          setIsOpen(true);
          checkClips();
        }}
        className="fixed bottom-20 left-4 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg shadow-lg z-50"
      >
        🔍 Check Clips
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 left-4 bg-[#171717] border border-[#2a2a2a] rounded-lg p-4 max-w-2xl max-h-[80vh] overflow-y-auto shadow-xl z-50">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-white font-semibold">Clip Video Diagnostic</h3>
        <div className="flex gap-2">
          <button
            onClick={checkClips}
            className="text-blue-400 hover:text-blue-300 text-sm"
          >
            🔄 Refresh
          </button>
          <button
            onClick={() => setIsOpen(false)}
            className="text-gray-400 hover:text-white"
          >
            ✕
          </button>
        </div>
      </div>

      {results && (
        <div className="space-y-4 text-sm">
          {/* Summary */}
          <div className="bg-[#0f0f0f] p-3 rounded">
            <div className="text-white font-semibold mb-2">Summary</div>
            <div className="text-gray-300 space-y-1">
              <div>Total Movies: {results.summary.totalMovies}</div>
              <div>Total Clips: {results.summary.totalClips}</div>
              <div className="text-green-400">Clips with Videos: {results.summary.clipsWithFiles}</div>
              <div className="text-red-400">Clips Missing Videos: {results.summary.clipsWithoutFiles}</div>
            </div>
          </div>

          {/* Movie Details */}
          {results.movies.map((movie: any) => (
            <div key={movie.id} className="bg-[#0f0f0f] p-3 rounded">
              <div className="text-white font-semibold mb-2">{movie.title}</div>
              {movie.clips.length === 0 ? (
                <div className="text-gray-400 text-xs">No clips</div>
              ) : (
                <div className="space-y-2">
                  {movie.clips.map((clip: any) => (
                    <div key={clip.id} className="border-l-2 pl-2" style={{ borderColor: clip.foundInIndexedDB ? '#10b981' : '#ef4444' }}>
                      <div className="text-gray-300 text-xs font-medium">{clip.title}</div>
                      <div className="text-gray-500 text-xs mt-1">
                        Status: {clip.foundInIndexedDB ? '✅ Video found' : '❌ Video missing'}
                      </div>
                      {!clip.foundInIndexedDB && (
                        <div className="text-gray-500 text-xs mt-1">
                          <div>Looking for keys:</div>
                          <div className="font-mono text-[10px] ml-2">
                            {clip.possibleKeys.slice(0, 3).map((key: string) => (
                              <div key={key}>• {key}</div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          {/* Action */}
          {results.summary.clipsWithoutFiles > 0 && (
            <div className="bg-yellow-900/20 border border-yellow-500 rounded p-3">
              <div className="text-yellow-400 font-semibold mb-2">⚠️ Action Required</div>
              <div className="text-yellow-300 text-xs">
                {results.summary.clipsWithoutFiles} clip(s) are missing video files. You may need to:
                <ul className="list-disc list-inside mt-2 space-y-1">
                  <li>Re-upload the clips with video files attached</li>
                  <li>Check the browser console during upload for errors</li>
                  <li>Verify video files were selected during upload</li>
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

