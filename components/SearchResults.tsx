'use client';

import { Movie, getContentUrl, SearchClipResult } from '@/data/mockMovies';
import { useState, useEffect } from 'react';
import { getVideoFileUrl, getClipsForContent } from '@/lib/uploadContent';
import { getPosterUrlFromS3, getVideoUrlFromS3 } from '@/lib/aws/client';
import { mockClipsByMovie } from '@/data/mockClips';

interface SearchResultsProps {
  query: string;
  results: Movie[];
  clipResults?: SearchClipResult[];
  onMovieClick: (movie: Movie) => void;
}

export default function SearchResults({ query, results, clipResults = [], onMovieClick }: SearchResultsProps) {
  const [videoUrls, setVideoUrls] = useState<Record<string, string>>({});
  const [clipVideoUrls, setClipVideoUrls] = useState<Record<string, string>>({});
  const [posterUrls, setPosterUrls] = useState<Record<string, string>>({});
  const [loadingPosters, setLoadingPosters] = useState<Set<string>>(new Set());

  // Load video URLs and poster URLs for uploaded movies
  useEffect(() => {
    const loadUrls = async () => {
      const videoUrlsMap: Record<string, string> = {};
      const posterUrlsMap: Record<string, string> = {};
      
      // Load URLs for all movies in parallel
      const promises = results.map(async (movie) => {
        try {
          // First, check if thumbnail from search results is already an S3 key (works for both mock and uploaded)
          if (movie.thumbnail && movie.thumbnail.startsWith('posters/')) {
            // Thumbnail is already an S3 key, load poster URL directly
            try {
              const posterUrl = await getPosterUrlFromS3(movie.thumbnail);
              if (posterUrl) {
                posterUrlsMap[movie.id] = posterUrl;
                console.log(`✅ Loaded poster URL for ${movie.title} from search thumbnail`);
                return; // Poster loaded, no need to check AWS
              } else {
                console.warn(`❌ Failed to get poster URL for ${movie.title}, thumbnail:`, movie.thumbnail);
              }
            } catch (e) {
              console.error(`Error getting poster URL for ${movie.id}:`, e);
            }
          }
          
          // For uploaded content, fetch from AWS to get video info and verify thumbnail
          if (movie.id.startsWith('uploaded-')) {
            const contentResponse = await fetch(`/api/aws/content?id=${encodeURIComponent(movie.id)}`);
            if (contentResponse.ok) {
              const contentData = await contentResponse.json();
              
              // Load poster URL if not already loaded and thumbnail is an S3 key
              if (!posterUrlsMap[movie.id]) {
                const thumbnail = contentData.thumbnail;
                if (thumbnail && thumbnail.startsWith('posters/')) {
                  try {
                    const posterUrl = await getPosterUrlFromS3(thumbnail);
                    if (posterUrl) {
                      posterUrlsMap[movie.id] = posterUrl;
                      console.log(`✅ Loaded poster URL for ${movie.title} from AWS`);
                    }
                  } catch (e) {
                    console.error(`Error getting poster URL for ${movie.id}:`, e);
                  }
                } else if (thumbnail && thumbnail !== '/api/placeholder/300/450') {
                  // It's already a URL, use it directly
                  posterUrlsMap[movie.id] = thumbnail;
                  console.log(`✅ Using direct thumbnail URL for ${movie.title}`);
                }
              }
              
              // Load video URL if available
              if (movie.hasVideoFile && contentData.videoS3Key) {
                try {
                  const videoUrl = await getVideoUrlFromS3(contentData.videoS3Key);
                  if (videoUrl) {
                    videoUrlsMap[movie.id] = videoUrl;
                  }
                } catch (e) {
                  console.error(`Error loading video URL for ${movie.id}:`, e);
                }
              }
            }
          } else {
            // For mock movies, check if they have a poster in AWS (in case one was uploaded)
            try {
              const contentResponse = await fetch(`/api/aws/content?id=${encodeURIComponent(movie.id)}`);
              if (contentResponse.ok) {
                const contentData = await contentResponse.json();
                const thumbnail = contentData.thumbnail;
                if (thumbnail && thumbnail.startsWith('posters/') && !posterUrlsMap[movie.id]) {
                  try {
                    const posterUrl = await getPosterUrlFromS3(thumbnail);
                    if (posterUrl) {
                      posterUrlsMap[movie.id] = posterUrl;
                      console.log(`✅ Loaded poster URL for mock movie ${movie.title} from AWS`);
                    }
                  } catch (e) {
                    console.error(`Error getting poster URL for mock movie ${movie.id}:`, e);
                  }
                }
              }
            } catch (e) {
              // Mock movie might not exist in AWS, that's fine
            }
          }
        } catch (e) {
          console.error(`Error loading content for ${movie.id}:`, e);
        }
      });
      
      // Wait for all URLs to load
      await Promise.all(promises);
      
      console.log(`📊 Loaded ${Object.keys(posterUrlsMap).length} poster URLs and ${Object.keys(videoUrlsMap).length} video URLs`);
      setVideoUrls(videoUrlsMap);
      setPosterUrls(posterUrlsMap);
    };
    
    if (results.length > 0) {
      loadUrls();
    }

    // Cleanup object URLs on unmount
    return () => {
      Object.values(videoUrls).forEach(url => {
        if (url) URL.revokeObjectURL(url);
      });
    };
  }, [results]);

  // Load video URLs for clips
  useEffect(() => {
    const loadClipVideoUrls = async () => {
      const urls: Record<string, string> = {};
      for (const clip of clipResults) {
        // Try to get clip data from AWS to get S3 key
        try {
          const clipsResponse = await fetch(`/api/aws/clips?contentId=${encodeURIComponent(clip.contentId)}`);
          if (clipsResponse.ok) {
            const clips = await clipsResponse.json();
            const clipData = clips.find((c: any) => c.id === clip.id);
            if (clipData && clipData.videoS3Keys) {
              // Try primary aspect ratio
              const primaryRatio = clip.aspectRatio || '16:9';
              const s3Key = clipData.videoS3Keys[primaryRatio];
              if (s3Key) {
                const url = await getVideoUrlFromS3(s3Key);
                if (url) {
                  urls[clip.id] = url;
                  continue;
                }
              }
              // Try other ratios
              if (clip.availableAspectRatios) {
                for (const ratio of clip.availableAspectRatios) {
                  const s3Key = clipData.videoS3Keys[ratio];
                  if (s3Key) {
                    const url = await getVideoUrlFromS3(s3Key);
                    if (url) {
                      urls[clip.id] = url;
                      break;
                    }
                  }
                }
              }
            }
          }
        } catch (e) {
          console.error('❌ Error loading clip from AWS:', e);
          // AWS is the only source - no fallback
        }
        
        // Note: No IndexedDB fallback - S3 is the only source of truth
      }
      setClipVideoUrls(urls);
    };
    if (clipResults.length > 0) {
      loadClipVideoUrls();
    }

    // Cleanup object URLs on unmount
    return () => {
      Object.values(clipVideoUrls).forEach(url => {
        if (url) URL.revokeObjectURL(url);
      });
    };
  }, [clipResults]);
  // Helper function to get total clip count for a movie (all aspect ratios)
  // Note: This is synchronous and uses localStorage fallback for now
  // In the future, we could make this async and load from AWS
  const getClipCount = (movieId: string): number => {
    // For uploaded content, check localStorage
    if (movieId.startsWith('uploaded-')) {
      const uploadedClips = getClipsForContent(movieId);
      return uploadedClips.length;
    }
    // For mock movies, check mockClipsByMovie
    const mockClips = mockClipsByMovie[movieId] || [];
    return mockClips.length;
  };

  // Helper function to get result type text
  const getResultTypeText = (): string => {
    const movieCount = results.filter(m => m.type !== 'tv-series').length;
    const seriesCount = results.filter(m => m.type === 'tv-series').length;
    const clipCount = clipResults.length;
    const totalCount = results.length + clipCount;
    
    if (totalCount === 0) return '';
    
    const parts: string[] = [];
    if (movieCount > 0) parts.push(`${movieCount} movie${movieCount !== 1 ? 's' : ''}`);
    if (seriesCount > 0) parts.push(`${seriesCount} series`);
    if (clipCount > 0) parts.push(`${clipCount} clip${clipCount !== 1 ? 's' : ''}`);
    
    return parts.join(', ');
  };

  if (results.length === 0 && clipResults.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-400 text-lg">
          No results found for &quot;{query}&quot;
        </p>
        <p className="text-gray-500 text-sm mt-2">
          Try searching for a movie title, dialogue, scene description, tag, or clip metadata
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="text-sm text-gray-400">
        Found {getResultTypeText()} for &quot;{query}&quot;
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3">
        {results.map((movie) => (
          <a
            key={movie.id}
            href={getContentUrl(movie)}
            onClick={(e) => {
              e.preventDefault();
              onMovieClick(movie);
            }}
            className="bg-[#171717] border border-[#2a2a2a] rounded-lg overflow-hidden hover:border-[#404040] transition-all hover:shadow-lg text-left group block"
          >
            {/* Thumbnail - Use poster for search results (original 16:9 aspect ratio) */}
            <div className="relative w-full aspect-[16/9] bg-gradient-to-br from-[#2a2a2a] to-[#1a1a1a] overflow-hidden">
              {posterUrls[movie.id] ? (
                // Priority 1: Use presigned poster URL if loaded
                <img
                  src={posterUrls[movie.id]}
                  alt={movie.title}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/api/placeholder/300/450';
                  }}
                />
              ) : (movie.thumbnail && movie.thumbnail !== '/api/placeholder/300/450' && !movie.thumbnail.startsWith('posters/')) ? (
                // Priority 2: Use thumbnail if it's already a URL (not an S3 key)
                <img
                  src={movie.thumbnail}
                  alt={movie.title}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/api/placeholder/300/450';
                  }}
                />
              ) : (
                // Show placeholder (no video thumbnail in search results - use poster only)
                <div className="w-full h-full flex items-center justify-center">
                  <div className="text-gray-600 text-xs">
                    {movie.thumbnail && movie.thumbnail.startsWith('posters/') ? 'Loading...' : 'Thumbnail'}
                  </div>
                </div>
              )}
              <div className="absolute top-1 right-1 bg-black/70 px-1 py-0.5 rounded text-[10px] text-white">
                {getClipCount(movie.id)} clip{getClipCount(movie.id) !== 1 ? 's' : ''}
              </div>
            </div>
            
            {/* Movie Info */}
            <div className="p-2.5">
              <h3 className="text-sm font-semibold text-white mb-1 group-hover:text-gray-200 transition-colors line-clamp-2">
                {movie.title}
              </h3>
              <div className="space-y-0.5 text-xs text-gray-400">
                <div className="flex items-center gap-1.5">
                  <span className="font-medium text-[11px]">{movie.director}</span>
                  <span className="text-[10px]">•</span>
                  <span className="text-[11px]">{movie.year}</span>
                </div>
                <div className="text-[11px] text-gray-500">
                  {movie.runtime}
                </div>
                {movie.matchReason && (
                  <div className="text-[10px] text-blue-400 mt-1 pt-1 border-t border-[#2a2a2a] line-clamp-1">
                    {movie.matchReason}
                  </div>
                )}
              </div>
              
              {/* Tags */}
              <div className="flex flex-wrap gap-1 mt-1.5">
                {movie.tags.slice(0, 2).map((tag, index) => (
                  <span
                    key={index}
                    className="px-1 py-0.5 bg-[#2a2a2a] text-[10px] text-gray-400 rounded"
                  >
                    {tag.charAt(0).toUpperCase() + tag.slice(1)}
                  </span>
                ))}
                {movie.tags.length > 2 && (
                  <span className="px-1 py-0.5 text-[10px] text-gray-500">
                    +{movie.tags.length - 2}
                  </span>
                )}
              </div>
            </div>
          </a>
        ))}
      </div>

      {/* Clips Section */}
      {clipResults.length > 0 && (
        <div className="space-y-4">
          <div className="text-sm text-gray-400 font-medium">
            Clips ({clipResults.length})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {clipResults.map((clip) => (
              <a
                key={clip.id}
                href={`/clip/${clip.id}`}
                className="bg-[#171717] border border-[#2a2a2a] rounded-lg overflow-hidden hover:border-[#404040] transition-all hover:shadow-lg text-left group block"
              >
                {/* Clip Thumbnail - Use clip thumbnail property instead of video */}
                <div className="relative w-full aspect-[16/9] bg-gradient-to-br from-[#2a2a2a] to-[#1a1a1a] overflow-hidden">
                  {clip.thumbnail && clip.thumbnail !== '/api/placeholder/300/169' ? (
                    <img
                      src={clip.thumbnail}
                      alt={clip.title}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        // Fall back to video if thumbnail fails to load
                        if (clipVideoUrls[clip.id]) {
                          const video = document.createElement('video');
                          video.src = clipVideoUrls[clip.id];
                          video.className = 'w-full h-full object-cover';
                          video.muted = true;
                          video.playsInline = true;
                          video.preload = 'metadata';
                          video.onloadedmetadata = () => {
                            video.currentTime = Math.min(video.duration / 2, video.duration - 0.1);
                          };
                          e.currentTarget.parentElement?.replaceChild(video, e.currentTarget);
                        } else {
                          (e.target as HTMLImageElement).src = '/api/placeholder/300/169';
                        }
                      }}
                    />
                  ) : clipVideoUrls[clip.id] ? (
                    // Fall back to video only if no thumbnail available
                    <video
                      src={clipVideoUrls[clip.id]}
                      className="w-full h-full object-cover"
                      muted
                      playsInline
                      preload="metadata"
                      onLoadedMetadata={(e) => {
                        const video = e.currentTarget;
                        video.currentTime = Math.min(video.duration / 2, video.duration - 0.1);
                      }}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <div className="text-gray-600 text-xs">Clip</div>
                    </div>
                  )}
                  <div className="absolute top-1 right-1 bg-black/70 px-1 py-0.5 rounded text-[10px] text-white">
                    {clip.aspectRatio}
                  </div>
                </div>
                
                {/* Clip Info */}
                <div className="p-2.5">
                  <h3 className="text-sm font-semibold text-white mb-1 group-hover:text-gray-200 transition-colors line-clamp-2">
                    {clip.title}
                  </h3>
                  <div className="space-y-0.5 text-xs text-gray-400">
                    <div className="text-[11px] text-gray-500">
                      From: {clip.contentTitle}
                    </div>
                    {clip.season && clip.episode && (
                      <div className="text-[11px] text-gray-500">
                        S{clip.season}E{clip.episode}
                        {clip.episodeTitle && `: ${clip.episodeTitle}`}
                      </div>
                    )}
                    {clip.description && (
                      <div className="text-[10px] text-gray-500 line-clamp-2 mt-1">
                        {clip.description}
                      </div>
                    )}
                    {clip.matchReason && (
                      <div className="text-[10px] text-blue-400 mt-1 pt-1 border-t border-[#2a2a2a] line-clamp-1">
                        {clip.matchReason}
                      </div>
                    )}
                  </div>
                  
                  {/* Tags */}
                  {clip.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {clip.tags.slice(0, 2).map((tag, index) => (
                        <span
                          key={index}
                          className="px-1 py-0.5 bg-[#2a2a2a] text-[10px] text-gray-400 rounded"
                        >
                          {tag.charAt(0).toUpperCase() + tag.slice(1)}
                        </span>
                      ))}
                      {clip.tags.length > 2 && (
                        <span className="px-1 py-0.5 text-[10px] text-gray-500">
                          +{clip.tags.length - 2}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

