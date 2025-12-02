'use client';

import { PersonSearchResult } from '@/data/personSearch';
import { Movie, getContentUrl } from '@/data/mockMovies';
import { mockClipsByMovie } from '@/data/mockClips';
import { useState, useEffect } from 'react';
import { getVideoFileUrl, getClipsForContent } from '@/lib/uploadContent';

interface PersonSearchResultsProps {
  personName: string;
  results: PersonSearchResult[];
  onMovieClick: (movie: Movie) => void;
}

export default function PersonSearchResults({ personName, results, onMovieClick }: PersonSearchResultsProps) {
  const [videoUrls, setVideoUrls] = useState<Record<string, string>>({});

  // Load video URLs for uploaded movies
  useEffect(() => {
    const loadVideoUrls = async () => {
      const urls: Record<string, string> = {};
      for (const result of results) {
        const movie = result.movie;
        if (movie.id.startsWith('uploaded-') && movie.hasVideoFile) {
          const url = await getVideoFileUrl(movie.id);
          if (url) {
            urls[movie.id] = url;
          }
        }
      }
      setVideoUrls(urls);
    };
    loadVideoUrls();

    // Cleanup object URLs on unmount
    return () => {
      Object.values(videoUrls).forEach(url => {
        if (url) URL.revokeObjectURL(url);
      });
    };
  }, [results]);
  // Helper function to get total clip count for a movie (all aspect ratios)
  const getClipCount = (movieId: string): number => {
    // Check for uploaded clips first
    if (movieId.startsWith('uploaded-')) {
      const uploadedClips = getClipsForContent(movieId);
      return uploadedClips.length;
    }
    // Fallback to mock clips
    const clips = mockClipsByMovie[movieId] || [];
    return clips.length;
  };

  // Helper function to get result type text
  const getResultTypeText = (): string => {
    const movieCount = results.filter(r => r.movie.type !== 'tv-series').length;
    const seriesCount = results.filter(r => r.movie.type === 'tv-series').length;
    
    if (movieCount > 0 && seriesCount > 0) {
      // Mixed results
      return `result${results.length !== 1 ? 's' : ''}`;
    } else if (seriesCount > 0) {
      // All series
      return `series`;
    } else {
      // All movies
      return `movie${results.length !== 1 ? 's' : ''}`;
    }
  };

  if (results.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-400 text-lg">
          No results found for &quot;{personName}&quot;
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="text-sm text-gray-400">
        Found {results.length} {getResultTypeText()} for &quot;{personName}&quot;
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3">
        {results.map((result) => (
          <a
            key={result.movie.id}
            href={getContentUrl(result.movie)}
            onClick={(e) => {
              e.preventDefault();
              onMovieClick(result.movie);
            }}
            className="bg-[#171717] border border-[#2a2a2a] rounded-lg overflow-hidden hover:border-[#404040] transition-all hover:shadow-lg text-left group block"
          >
            {/* Thumbnail */}
            <div className="relative w-full aspect-[16/9] bg-gradient-to-br from-[#2a2a2a] to-[#1a1a1a] overflow-hidden">
              {result.movie.id.startsWith('uploaded-') && result.movie.hasVideoFile ? (
                // For uploaded movies with video, only show video thumbnail (wait for it to load)
                videoUrls[result.movie.id] ? (
                  <video
                    src={videoUrls[result.movie.id]}
                    className="w-full h-full object-cover"
                    muted
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={(e) => {
                      const video = e.currentTarget;
                      const targetTime = result.movie.thumbnailTimestamp !== undefined 
                        ? result.movie.thumbnailTimestamp 
                        : video.duration / 2;
                      video.currentTime = Math.min(targetTime, video.duration - 0.1);
                    }}
                  />
                ) : (
                  // Show loading state while video URL is being fetched
                  <div className="w-full h-full flex items-center justify-center">
                    <div className="text-gray-600 text-xs">Loading...</div>
                  </div>
                )
              ) : videoUrls[result.movie.id] ? (
                // For other movies, show video if available
                <video
                  src={videoUrls[result.movie.id]}
                  className="w-full h-full object-cover"
                  muted
                  playsInline
                  preload="metadata"
                  onLoadedMetadata={(e) => {
                    const video = e.currentTarget;
                    const targetTime = result.movie.thumbnailTimestamp !== undefined 
                      ? result.movie.thumbnailTimestamp 
                      : video.duration / 2;
                    video.currentTime = Math.min(targetTime, video.duration - 0.1);
                  }}
                />
              ) : result.movie.thumbnail && result.movie.thumbnail !== '/api/placeholder/300/450' ? (
                // Show poster only if no video is available
                <img
                  src={result.movie.thumbnail}
                  alt={result.movie.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <div className="text-gray-600 text-xs">Thumbnail</div>
                </div>
              )}
              <div className="absolute top-1 right-1 bg-black/70 px-1 py-0.5 rounded text-[10px] text-white">
                {getClipCount(result.movie.id)} clip{getClipCount(result.movie.id) !== 1 ? 's' : ''}
              </div>
            </div>
            
            {/* Movie Info */}
            <div className="p-2.5">
              <h3 className="text-sm font-semibold text-white mb-1 group-hover:text-gray-200 transition-colors line-clamp-2">
                {result.movie.title}
              </h3>
              <div className="space-y-0.5 text-xs text-gray-400">
                <div className="flex items-center gap-1.5">
                  <span className="font-medium text-[11px]">{result.movie.director}</span>
                  <span className="text-[10px]">•</span>
                  <span className="text-[11px]">{result.movie.year}</span>
                </div>
                <div className="text-[11px] text-gray-500">
                  {result.movie.runtime}
                </div>
              </div>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}

