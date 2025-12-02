'use client';

import { useState, useEffect } from 'react';
import { getUploadedContent, getClipsForContent } from '@/lib/uploadContent';
import { Movie } from '@/data/mockMovies';

export default function ContentDiagnostic() {
  const [diagnostics, setDiagnostics] = useState<any>(null);
  const [isOpen, setIsOpen] = useState(false);

  const runDiagnostics = () => {
    const results: any = {
      timestamp: new Date().toISOString(),
      localStorage: {},
      indexedDB: {},
      content: {},
      issues: [],
    };

    // Check localStorage
    try {
      const uploadedContent = getUploadedContent();
      results.localStorage = {
        hasData: uploadedContent.length > 0,
        count: uploadedContent.length,
        items: uploadedContent.map(m => ({
          id: m.id,
          title: m.title,
          type: m.type,
          hasVideoFile: m.hasVideoFile,
        })),
      };

      // Check clips
      const allClips: any[] = [];
      uploadedContent.forEach(movie => {
        const clips = getClipsForContent(movie.id);
        allClips.push(...clips.map(c => ({
          movieId: movie.id,
          movieTitle: movie.title,
          clipId: c.id,
          clipTitle: c.title,
        })));
      });
      results.localStorage.clips = {
        total: allClips.length,
        items: allClips,
      };
    } catch (e) {
      results.localStorage.error = String(e);
      results.issues.push('Error reading localStorage');
    }

    // Check IndexedDB
    if (typeof window !== 'undefined' && 'indexedDB' in window) {
      results.indexedDB = {
        available: true,
        note: 'Check browser console for IndexedDB details',
      };
    } else {
      results.indexedDB = {
        available: false,
      };
      results.issues.push('IndexedDB not available');
    }

    // Check if content should be visible
    if (results.localStorage.count > 0) {
      results.content = {
        shouldBeVisible: true,
        message: `${results.localStorage.count} movie(s) should appear in search`,
      };
    } else {
      results.content = {
        shouldBeVisible: false,
        message: 'No content in localStorage - nothing to display',
      };
      results.issues.push('No uploaded content found');
    }

    setDiagnostics(results);
  };

  useEffect(() => {
    if (isOpen) {
      runDiagnostics();
    }
  }, [isOpen]);

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-4 left-4 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg shadow-lg z-50"
      >
        🔍 Run Diagnostics
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 left-4 bg-[#171717] border border-[#2a2a2a] rounded-lg p-4 max-w-2xl max-h-[80vh] overflow-y-auto shadow-xl z-50">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-white font-semibold">Content Diagnostics</h3>
        <div className="flex gap-2">
          <button
            onClick={runDiagnostics}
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

      {diagnostics && (
        <div className="space-y-4 text-sm">
          {/* Issues */}
          {diagnostics.issues.length > 0 && (
            <div className="bg-red-900/20 border border-red-500 rounded p-3">
              <div className="text-red-400 font-semibold mb-2">⚠️ Issues Found:</div>
              <ul className="list-disc list-inside text-red-300 space-y-1">
                {diagnostics.issues.map((issue: string, idx: number) => (
                  <li key={idx}>{issue}</li>
                ))}
              </ul>
            </div>
          )}

          {/* localStorage Status */}
          <div className="bg-[#0f0f0f] p-3 rounded">
            <div className="text-white font-semibold mb-2">localStorage Status</div>
            <div className="text-gray-300 space-y-1">
              <div>Has Data: {diagnostics.localStorage.hasData ? '✅ Yes' : '❌ No'}</div>
              <div>Movies/Series: {diagnostics.localStorage.count || 0}</div>
              <div>Total Clips: {diagnostics.localStorage.clips?.total || 0}</div>
            </div>
            {diagnostics.localStorage.items && diagnostics.localStorage.items.length > 0 && (
              <div className="mt-2 space-y-1">
                <div className="text-gray-400 text-xs font-semibold">Content:</div>
                {diagnostics.localStorage.items.map((item: any, idx: number) => (
                  <div key={idx} className="text-gray-300 text-xs ml-2">
                    • {item.title} ({item.type}) - Video: {item.hasVideoFile ? 'Yes' : 'No'}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Content Visibility */}
          <div className="bg-[#0f0f0f] p-3 rounded">
            <div className="text-white font-semibold mb-2">Content Visibility</div>
            <div className="text-gray-300">
              {diagnostics.content.message}
            </div>
            {diagnostics.content.shouldBeVisible && (
              <div className="mt-2 text-yellow-400 text-xs">
                💡 Try searching for: "{diagnostics.localStorage.items?.[0]?.title || 'your movie title'}"
              </div>
            )}
          </div>

          {/* Quick Actions */}
          <div className="pt-2 border-t border-[#2a2a2a] space-y-2">
            <button
              onClick={() => {
                console.log('=== FULL DIAGNOSTIC REPORT ===');
                console.log(JSON.stringify(diagnostics, null, 2));
                console.log('localStorage uploaded_content:', localStorage.getItem('uploaded_content'));
                console.log('localStorage uploaded_clips:', localStorage.getItem('uploaded_clips'));
                alert('Full diagnostic report logged to console (F12 to view)');
              }}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded text-xs"
            >
              📋 Log Full Report to Console
            </button>
            <button
              onClick={() => {
                const content = getUploadedContent();
                if (content.length > 0) {
                  const searchTerm = content[0].title.split(' ')[0]; // First word of first title
                  window.location.href = `/?q=${encodeURIComponent(searchTerm)}`;
                } else {
                  alert('No content to search for. Please upload a movie first.');
                }
              }}
              className="w-full bg-green-600 hover:bg-green-700 text-white px-3 py-2 rounded text-xs"
            >
              🔍 Test Search for Your Content
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

