'use client';

import { Movie, getContentUrl } from '@/data/mockMovies';
import { Clip } from '@/data/mockClips';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import TrailerModal from './TrailerModal';
import UploadForm from './UploadForm';
import { getUploadedContent, saveUploadedContent, deleteUploadedContent, getVideoFileUrl, getClipsForContent, getEpisodesForContent } from '@/lib/uploadContent';
import { getClipsForMovie } from '@/data/mockClips';
import { getContentFromAWS, getClipsFromAWS, getVideoUrlFromS3, getPosterUrlFromS3 } from '@/lib/aws/client';

interface MovieDetailProps {
  movie: Movie;
  onBack: () => void;
  onPersonClick?: (personName: string) => void;
}

export default function MovieDetail({ movie: initialMovie, onBack, onPersonClick }: MovieDetailProps) {
  const router = useRouter();
  const [cameFromAllTitles] = useState(() => {
    if (typeof window !== 'undefined') {
      return sessionStorage.getItem('previousPage') === '/all-titles';
    }
    return false;
  });
  const [movie, setMovie] = useState<Movie>(initialMovie);
  const [isFavorited, setIsFavorited] = useState(false);
  const [clips, setClips] = useState<Clip[]>([]);
  const [images, setImages] = useState<Array<{ id: string; title: string; url: string; thumbnail?: string }>>([]);
  const [extras, setExtras] = useState<Array<{ id: string; title: string; description?: string; type: string; duration?: string }>>([]);
  const [episodes, setEpisodes] = useState<any[]>([]); // Episodes for series
  const [firstEpisode, setFirstEpisode] = useState<any | null>(null); // First episode to display
  const [selectedClip, setSelectedClip] = useState<Clip | null>(null);
  const [isTrailerModalOpen, setIsTrailerModalOpen] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState<number | null>(null);
  const [selectedEpisode, setSelectedEpisode] = useState<number | null>(null);
  const [showAllClips, setShowAllClips] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<number | null>(null);
  const [thumbnailTime, setThumbnailTime] = useState<number>(initialMovie.thumbnailTimestamp || 0);
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [clipVideoUrls, setClipVideoUrls] = useState<Map<string, string>>(new Map()); // Map clip ID to video URL
  const clipVideoUrlsRef = useRef<Map<string, string>>(new Map()); // Ref to track URLs for cleanup
  const [editMovie, setEditMovie] = useState<Movie | null>(null);
  const [isLoadingEditMovie, setIsLoadingEditMovie] = useState(false);
  const wasInEditModeRef = useRef(false); // Track if we were in edit mode to prevent unnecessary reloads on cancel
  const skipClipReloadRef = useRef(false); // Track if we should skip clip reload (e.g., after metadata-only save)
  
  // Check if this is uploaded content (not mock data)
  const isUploadedContent = movie.id.startsWith('uploaded-');
  
  // Load favorite status
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const favorites = JSON.parse(localStorage.getItem('favorites') || '[]');
      setIsFavorited(favorites.includes(movie.id));
    }
  }, [movie.id]);

  // Toggle favorite
  const handleToggleFavorite = () => {
    if (typeof window === 'undefined') return;
    
    const favorites = JSON.parse(localStorage.getItem('favorites') || '[]');
    const newFavorited = !isFavorited;
    
    if (newFavorited) {
      // Add to favorites
      if (!favorites.includes(movie.id)) {
        favorites.push(movie.id);
      }
    } else {
      // Remove from favorites
      const index = favorites.indexOf(movie.id);
      if (index > -1) {
        favorites.splice(index, 1);
      }
    }
    
    localStorage.setItem('favorites', JSON.stringify(favorites));
    setIsFavorited(newFavorited);
  };
  
  // Load edit movie data when entering edit mode (AWS disabled - use mock data only)
  useEffect(() => {
    if (isEditMode) {
      setEditMovie(movie);
      setIsLoadingEditMovie(false);
      wasInEditModeRef.current = true;
    } else if (!isEditMode && wasInEditModeRef.current) {
      // Clear edit movie when exiting edit mode
      setEditMovie(null);
      setIsLoadingEditMovie(false);
      // Reset the ref after a short delay to allow other effects to check it
      setTimeout(() => {
        wasInEditModeRef.current = false;
      }, 100);
    }
  }, [isEditMode, movie]);

  // Reload movie data when initialMovie changes
  useEffect(() => {
    const loadMovie = async () => {
      // For uploaded content, load from AWS
      if (isUploadedContent) {
        console.log('🔄 Loading movie from AWS on mount/update:', initialMovie.id);
        try {
          const awsContent = await getContentFromAWS(initialMovie.id);
          if (awsContent) {
            const loadedMovie: Movie = {
              id: awsContent.id,
              title: awsContent.title,
              director: awsContent.director || 'Unknown',
              year: awsContent.year || new Date().getFullYear(),
              cast: awsContent.cast || [],
              tags: awsContent.tags || [],
              genre: awsContent.genre || [],
              synopsis: awsContent.synopsis,
              rating: awsContent.rating,
              runtime: awsContent.runtime || 'Unknown',
              trailerYoutubeId: awsContent.trailerYoutubeId,
              type: awsContent.type || 'movie',
              seasons: awsContent.seasons,
              episodes: awsContent.episodes,
              thumbnail: awsContent.thumbnail || '/api/placeholder/300/450',
              thumbnailTimestamp: awsContent.thumbnailTimestamp || 0,
              videoS3Key: (awsContent as any).videoS3Key,
              hasVideoFile: awsContent.hasVideoFile || false,
              videoFileName: awsContent.videoFileName,
              clipCount: 0, // Will be updated when clips are loaded
            };
            setMovie(loadedMovie);
            setThumbnailTime(loadedMovie.thumbnailTimestamp || 0);
            console.log('✅ Loaded movie from AWS:', loadedMovie.title, 'videoS3Key:', loadedMovie.videoS3Key);
            
            // Load poster URL from S3 if available
            if (awsContent.thumbnail && awsContent.thumbnail.startsWith('posters/')) {
              getPosterUrlFromS3(awsContent.thumbnail).then(url => {
                if (url) setPosterUrl(url);
              });
            }
          } else {
            // Fallback to initialMovie if AWS load fails
            setMovie(initialMovie);
            setThumbnailTime(initialMovie.thumbnailTimestamp || 0);
          }
        } catch (error) {
          console.error('❌ Error loading movie from AWS:', error);
          // Fallback to initialMovie on error
          setMovie(initialMovie);
          setThumbnailTime(initialMovie.thumbnailTimestamp || 0);
        }
      } else {
        // For mock data, use initialMovie directly
        setMovie(initialMovie);
        setThumbnailTime(initialMovie.thumbnailTimestamp || 0);
        setPosterUrl(null);
      }
    };
    
    loadMovie();
  }, [initialMovie.id, initialMovie, isUploadedContent]);

  // Convert ClipItem from AWS to Clip format
  const convertClipItemToClip = (clipItem: any): Clip => {
    // Calculate duration from startTime and endTime if available
    let duration = '';
    if (clipItem.startTime && clipItem.endTime) {
      try {
        const start = parseTimeToSeconds(clipItem.startTime);
        const end = parseTimeToSeconds(clipItem.endTime);
        const durationSeconds = end - start;
        duration = formatDuration(durationSeconds);
      } catch (e) {
        // If parsing fails, use empty string
      }
    }
    
    return {
      id: clipItem.id,
      title: clipItem.title || 'Untitled Clip',
      startTime: clipItem.startTime || '',
      endTime: clipItem.endTime || '',
      duration: duration,
      thumbnail: clipItem.thumbnail || '/api/placeholder/300/169',
      aspectRatio: clipItem.aspectRatio || '16:9',
      createdAt: clipItem.createdAt || new Date().toISOString(),
      availableAspectRatios: clipItem.availableAspectRatios || [clipItem.aspectRatio || '16:9'],
      tags: clipItem.tags || [],
      actorsInScene: clipItem.actorsInScene || [],
      description: clipItem.description || '',
      season: clipItem.season,
      episode: clipItem.episode,
      episodeTitle: clipItem.episodeTitle,
    };
  };
  
  // Helper to parse time string (e.g., "00:01:23" or "1:23") to seconds
  const parseTimeToSeconds = (timeStr: string): number => {
    const parts = timeStr.split(':').map(Number);
    if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    } else if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    }
    return 0;
  };
  
  // Helper to format seconds to duration string (e.g., "1:23")
  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Load clips and episodes
  const loadClipsAndEpisodes = useCallback(async () => {
    console.log(`Loading clips for ${movie.title} (${movie.id})`);
    
    let uploadedClips: any[] = [];
    let uploadedEpisodes: any[] = [];
    
    // Always try to load from local storage first (for all content)
    try {
      const localClips = await getClipsFromAWS(movie.id);
      console.log(`📦 Found ${localClips.length} clips from local storage for ${movie.title}`);
      if (localClips.length > 0) {
        uploadedClips = localClips.map(convertClipItemToClip);
        console.log(`✅ Converted ${uploadedClips.length} clips to Clip format`);
      }
    } catch (localError) {
      console.error('❌ Error loading clips from local storage:', localError);
    }
    
    // If no clips found in local storage, try mock data (for mock content only)
    if (uploadedClips.length === 0 && !isUploadedContent) {
      try {
        const mockClips = await getClipsForMovie(movie.id);
        console.log(`✅ Found ${mockClips.length} clips from mock data for ${movie.title}`);
        uploadedClips = mockClips;
      } catch (mockError) {
        console.error('❌ Error loading clips from mock data:', mockError);
      }
    }
    
    // Always update clips - even if empty, we want to show what's available
    console.log(`🔄 Setting clips state with ${uploadedClips.length} clips`);
    setClips(uploadedClips);
    console.log(`✅ Clips state updated: ${uploadedClips.length} clips`);
    
    // Load episodes for series (always check local storage)
    if (movie.type === 'tv-series') {
      try {
        const response = await fetch(`/api/aws/episodes?contentId=${encodeURIComponent(movie.id)}`);
        if (response.ok) {
          const localEpisodes = await response.json();
          uploadedEpisodes = Array.isArray(localEpisodes) ? localEpisodes : [];
          console.log(`📦 Found ${uploadedEpisodes.length} episodes from local storage for ${movie.title}`);
        }
      } catch (error) {
        console.error('❌ Error loading episodes from local storage:', error);
      }
      setEpisodes(uploadedEpisodes);
      
      // Set first episode if available
      if (uploadedEpisodes.length > 0) {
        setFirstEpisode(uploadedEpisodes[0]);
      }
    }
      
    // Video URLs for clips disabled (AWS/S3 disabled - mock clips don't have video files)
  }, [movie.id, movie.title, movie.type, isUploadedContent, convertClipItemToClip]);

  useEffect(() => {
    // Skip reloading if we just saved metadata-only changes
    if (skipClipReloadRef.current) {
      console.log('Skipping clip reload - metadata-only update');
      skipClipReloadRef.current = false; // Reset flag
      return;
    }
    
    // Always load clips when movie.id changes (initial load or movie change)
    console.log('MovieDetail: Loading clips and episodes, movie:', movie.id, movie.title);
    loadClipsAndEpisodes();
  }, [loadClipsAndEpisodes, movie.id]);

  // Listen for content updates to reload clips (AWS disabled - using mock data only)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    const handleContentUpdate = () => {
      console.log('Content updated event received, reloading clips...');
      // Reload clips from mock data
      loadClipsAndEpisodes();
    };
    
    window.addEventListener('contentUpdated', handleContentUpdate);
    
    return () => {
      window.removeEventListener('contentUpdated', handleContentUpdate);
    };
  }, [loadClipsAndEpisodes]);

  // Load mock images
  useEffect(() => {
    // Mock images data - in production, this would come from AWS or a database
    const mockImages = Array.from({ length: 12 }, (_, i) => ({
      id: `img-${i + 1}`,
      title: '',
      url: '',
      thumbnail: ''
    }));
    
    setImages(mockImages);
  }, [movie.id]);

  // Load mock extras
  useEffect(() => {
    // Mock extras data - in production, this would come from AWS or a database
    const mockExtras = [
      {
        id: 'extra-1',
        title: 'Behind the Scenes',
        description: 'Go behind the scenes with the cast and crew',
        type: 'Behind the Scenes',
        duration: '5:23'
      },
      {
        id: 'extra-2',
        title: 'Making of Featurette',
        description: 'See how the magic was created',
        type: 'Featurette',
        duration: '8:45'
      },
      {
        id: 'extra-3',
        title: 'Deleted Scenes',
        description: 'Scenes that didn\'t make the final cut',
        type: 'Deleted Scenes',
        duration: '12:15'
      },
      {
        id: 'extra-4',
        title: 'Director\'s Commentary',
        description: 'Hear from the director about the creative process',
        type: 'Commentary',
        duration: '15:30'
      },
      {
        id: 'extra-5',
        title: 'Cast Interviews',
        description: 'Exclusive interviews with the cast',
        type: 'Interviews',
        duration: '10:20'
      },
      {
        id: 'extra-6',
        title: 'Visual Effects Breakdown',
        description: 'See how the VFX were created',
        type: 'Featurette',
        duration: '6:50'
      }
    ];
    
    setExtras(mockExtras);
  }, [movie.id]);

  // Load video URL from S3
  useEffect(() => {
    // Skip loading if in edit mode (will reload after save)
    if (isEditMode) return;
    
    const loadVideoUrl = async () => {
      if (!isUploadedContent) {
        // Mock data doesn't have video files
        setVideoUrl(null);
        return;
      }
      
      // For uploaded content, load video from S3
      if (movie.videoS3Key) {
        const url = await getVideoUrlFromS3(movie.videoS3Key);
        if (url) {
          setVideoUrl(url);
          console.log('✅ Video file loaded from S3 for:', movie.title);
        } else {
          console.warn('⚠️ Failed to get video URL from S3 for:', movie.title);
        }
      } else if (movie.type === 'tv-series' && firstEpisode) {
        // For series, load the first episode
        if (firstEpisode.videoS3Key) {
          const url = await getVideoUrlFromS3(firstEpisode.videoS3Key);
          if (url) {
            setVideoUrl(url);
            console.log(`First episode (S${firstEpisode.season || 1} E${firstEpisode.episodeNumber}) video loaded from S3 for:`, movie.title);
          }
        }
      } else {
        // Fallback: reload movie data to get S3 key
        const awsContent = await getContentFromAWS(movie.id);
        if (awsContent && (awsContent as any).videoS3Key) {
          const url = await getVideoUrlFromS3((awsContent as any).videoS3Key);
          if (url) {
            setVideoUrl(url);
            setMovie({ ...movie, videoS3Key: (awsContent as any).videoS3Key });
            console.log('✅ Video file loaded from S3 (found by reloading)');
          }
        }
      }
    };
    
    loadVideoUrl();
  }, [isEditMode, movie.id, movie.videoS3Key, movie.type, isUploadedContent, firstEpisode]);

  // Cleanup clip video URLs when component unmounts
  useEffect(() => {
    return () => {
      // Cleanup all clip video URLs on unmount
      clipVideoUrlsRef.current.forEach(url => {
        URL.revokeObjectURL(url);
      });
      clipVideoUrlsRef.current = new Map();
    };
  }, []); // Only cleanup on unmount

  // Update thumbnail time when movie changes
  useEffect(() => {
    if (movie.thumbnailTimestamp !== undefined) {
      setThumbnailTime(movie.thumbnailTimestamp);
    } else {
      // Default: use middle of video (50% of duration)
      setThumbnailTime(videoDuration ? videoDuration / 2 : 0);
    }
  }, [movie.thumbnailTimestamp, videoDuration]);
  
  const isTVSeries = movie.type === 'tv-series';
  
  // Get unique seasons from clips
  const availableSeasons = isTVSeries 
    ? Array.from(new Set(clips.filter(c => c.season).map(c => c.season!))).sort((a, b) => a - b)
    : [];
  
  // Get unique episodes for selected season
  const availableEpisodes = isTVSeries && selectedSeason !== null
    ? Array.from(new Set(
        clips
          .filter(c => c.season === selectedSeason && c.episode)
          .map(c => c.episode!)
      )).sort((a, b) => a - b)
    : [];
  
  // Filter clips by selected season and episode
  let filteredClips = clips;
  if (isTVSeries) {
    if (selectedSeason !== null && selectedEpisode !== null) {
      filteredClips = clips.filter(clip => clip.season === selectedSeason && clip.episode === selectedEpisode);
    } else if (selectedSeason !== null) {
      filteredClips = clips.filter(clip => clip.season === selectedSeason);
    }
  }
  
  // Display all clips regardless of aspect ratio (show the primary aspect ratio for each clip)
  const displayClips = filteredClips;
  const initialClipLimit = 3; // Show first 3 clips initially
  // Group clips by title to show size variations
  const groupedClips = displayClips.reduce((acc, clip) => {
    const title = clip.title || 'Untitled';
    if (!acc[title]) {
      acc[title] = {
        title,
        clips: [],
        sizeCount: 0,
        uniqueSizes: new Set<string>()
      };
    }
    acc[title].clips.push(clip);
    // Count unique aspect ratios
    if (clip.aspectRatio) {
      acc[title].uniqueSizes.add(clip.aspectRatio);
    }
    if (clip.availableAspectRatios && clip.availableAspectRatios.length > 0) {
      clip.availableAspectRatios.forEach(ratio => acc[title].uniqueSizes.add(ratio));
    }
    acc[title].sizeCount = acc[title].uniqueSizes.size;
    return acc;
  }, {} as Record<string, { title: string; clips: Clip[]; sizeCount: number; uniqueSizes: Set<string> }>);

  // Convert grouped clips to array, using the first clip as the representative
  const groupedClipsArray = Object.values(groupedClips).map(group => ({
    ...group.clips[0], // Use first clip as base
    sizeCount: group.sizeCount,
    allClips: group.clips, // Keep reference to all clips for navigation
    uniqueSizes: Array.from(group.uniqueSizes)
  }));

  const clipsToShow = showAllClips ? groupedClipsArray : groupedClipsArray.slice(0, initialClipLimit);
  const hasMoreClips = displayClips.length > initialClipLimit;
  
  // Always show "See All" button if there are any clips (even if less than limit)
  const shouldShowSeeAllButton = displayClips.length > 0;
  
  // Debug logging
  console.log('🎬 Clip display state:');
  console.log('   clips.length:', clips.length);
  console.log('   filteredClips.length:', filteredClips.length);
  console.log('   displayClips.length:', displayClips.length);
  console.log('   clipsToShow.length:', clipsToShow.length);
  console.log('   clips:', clips);
  console.log('   displayClips:', displayClips);
  console.log('   clipsToShow:', clipsToShow);
  
  // Force clips to display even if empty (for debugging)
  if (clips.length > 0 && displayClips.length === 0) {
    console.error('❌ CLIPS IN STATE BUT NOT DISPLAYING!', {
      clips,
      filteredClips,
      isTVSeries,
      selectedSeason,
      selectedEpisode
    });
  }

  const handleDelete = async () => {
    if (isUploadedContent) {
      try {
        console.log(`🗑️ Deleting content: ${movie.title} (${movie.id})`);
        
        // Delete from AWS (S3 and DynamoDB)
        const response = await fetch(`/api/aws/content?id=${encodeURIComponent(movie.id)}`, {
          method: 'DELETE',
        });
        
        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || 'Failed to delete content');
        }
        
        const result = await response.json();
        console.log('✅ Content deleted successfully:', result);
        
        // Also delete from localStorage (legacy cleanup)
        deleteUploadedContent(movie.id);
        
        // Navigate back to home
        router.push('/');
      } catch (error) {
        console.error('❌ Error deleting content:', error);
        alert(`Failed to delete content: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }
  };

  // If in edit mode, show the upload form with pre-filled data
  if (isEditMode && isUploadedContent) {
    if (isLoadingEditMovie) {
      return (
        <div className="w-full max-w-7xl">
          <div className="flex items-center justify-center py-12">
            <div className="flex flex-col items-center gap-4">
              <div className="w-8 h-8 border-2 border-gray-600 border-t-white rounded-full animate-spin"></div>
              <p className="text-gray-400 text-sm">Loading movie data...</p>
            </div>
          </div>
        </div>
      );
    }
    
    return (
      <div className="w-full max-w-7xl">
        <div className="mb-6 flex items-center justify-between">
          <button
            onClick={() => {
              // Just exit edit mode - don't reload, preserve existing data
              wasInEditModeRef.current = true; // Mark that we're canceling
              setIsEditMode(false);
              setEditMovie(null);
            }}
            className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              className="w-5 h-5"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
            </svg>
            <span className="text-sm">Cancel Edit</span>
          </button>
          <h2 className="text-xl font-semibold text-white">Edit Content</h2>
        </div>
        <UploadForm 
          uploadedFile={undefined}
          editingMovie={editMovie || movie}
          onSave={async () => {
            setIsEditMode(false);
            wasInEditModeRef.current = false;
            
            // PRESERVE existing data BEFORE doing anything
            const preservedMovie = { ...movie };
            const preservedClips = [...clips];
            const preservedClipUrls = new Map(clipVideoUrls);
            const preservedVideoUrl = videoUrl;
            const preservedPosterUrl = posterUrl;
            
            console.log('💾 Preserved existing data:', {
              movie: preservedMovie.title,
              clips: preservedClips.length,
              clipUrls: preservedClipUrls.size,
              hasVideoUrl: !!preservedVideoUrl
            });
            
            if (isUploadedContent) {
              try {
                const currentMovieId = movie.id;
                console.log('🔄 Reloading movie metadata after save for:', currentMovieId);
                
                // Set flag to skip clip reload
                skipClipReloadRef.current = true;
                
                // Wait for DynamoDB
                await new Promise(resolve => setTimeout(resolve, 1000));
                
                // Reload movie metadata
                const awsContent = await getContentFromAWS(currentMovieId);
                if (awsContent) {
                  // Update movie metadata but preserve all video/clip data
                  const updatedMovie: Movie = {
                    ...preservedMovie, // Start with preserved movie
                    title: awsContent.title,
                    director: awsContent.director || 'Unknown',
                    year: awsContent.year || new Date().getFullYear(),
                    cast: awsContent.cast || [],
                    tags: awsContent.tags || [],
                    genre: awsContent.genre || [],
                    runtime: awsContent.runtime || 'Unknown',
                    synopsis: awsContent.synopsis,
                    rating: awsContent.rating,
                    trailerYoutubeId: awsContent.trailerYoutubeId,
                    type: awsContent.type || 'movie',
                    seasons: awsContent.seasons,
                    episodes: awsContent.episodes,
                    thumbnail: awsContent.thumbnail || '/api/placeholder/300/450',
                    thumbnailTimestamp: awsContent.thumbnailTimestamp,
                    // PRESERVE video-related fields from preserved movie
                    videoS3Key: preservedMovie.videoS3Key || (awsContent as any).videoS3Key,
                    hasVideoFile: preservedMovie.hasVideoFile || awsContent.hasVideoFile || false,
                    videoFileName: preservedMovie.videoFileName || awsContent.videoFileName,
                  };
                  
                  // Update movie state
                  setMovie(updatedMovie);
                  setThumbnailTime(updatedMovie.thumbnailTimestamp || 0);
                  
                  // RESTORE clips immediately (in case useEffect cleared them)
                  if (preservedClips.length > 0) {
                    setClips(preservedClips);
                    setClipVideoUrls(preservedClipUrls);
                    clipVideoUrlsRef.current = preservedClipUrls;
                    console.log('✅ Restored preserved clips:', preservedClips.length);
                  }
                  
                  // RESTORE video URL
                  if (preservedVideoUrl) {
                    setVideoUrl(preservedVideoUrl);
                  }
                  
                  // RESTORE poster URL
                  if (preservedPosterUrl) {
                    setPosterUrl(preservedPosterUrl);
                  }
                  
                  // Check for new clips
                  try {
                    const awsClips = await getClipsFromAWS(currentMovieId);
                    if (awsClips.length > preservedClips.length) {
                      console.log(`🔄 New clips found (${awsClips.length} vs ${preservedClips.length}), adding them...`);
                      const newClips = awsClips.map(convertClipItemToClip);
                      // Merge: keep existing + add new
                      const mergedClips = [...preservedClips];
                      const existingIds = new Set(preservedClips.map(c => c.id));
                      for (const newClip of newClips) {
                        if (!existingIds.has(newClip.id)) {
                          mergedClips.push(newClip);
                        }
                      }
                      setClips(mergedClips);
                      
                      // Load URLs for new clips
                      const mergedUrls = new Map(preservedClipUrls);
                      const awsClipsForUrls = await getClipsFromAWS(currentMovieId);
                      const clipMap = new Map(awsClipsForUrls.map((c: any) => [c.id, c]));
                      
                      for (const clip of mergedClips) {
                        if (!mergedUrls.has(clip.id)) {
                          const clipItem = clipMap.get(clip.id);
                          if (clipItem?.videoS3Keys) {
                            const primaryRatio = clipItem.aspectRatio || '16:9';
                            const s3Key = clipItem.videoS3Keys[primaryRatio];
                            if (s3Key) {
                              const url = await getVideoUrlFromS3(s3Key);
                              if (url) mergedUrls.set(clip.id, url);
                            }
                          }
                        }
                      }
                      setClipVideoUrls(mergedUrls);
                      clipVideoUrlsRef.current = mergedUrls;
                    }
                  } catch (clipError) {
                    console.error('❌ Error checking for new clips:', clipError);
                    // Clips already restored above
                  }
                  
                  // Update poster if thumbnail changed
                  if (awsContent.thumbnail && awsContent.thumbnail.startsWith('posters/')) {
                    getPosterUrlFromS3(awsContent.thumbnail).then(url => {
                      if (url) setPosterUrl(url);
                    });
                  }
                  
                  console.log('✅ Updated movie metadata, preserved all clips and videos');
                } else {
                  console.warn('⚠️ Could not reload metadata, restoring preserved data');
                  // Restore everything
                  setMovie(preservedMovie);
                  setClips(preservedClips);
                  setClipVideoUrls(preservedClipUrls);
                  if (preservedVideoUrl) setVideoUrl(preservedVideoUrl);
                  if (preservedPosterUrl) setPosterUrl(preservedPosterUrl);
                }
              } catch (error) {
                console.error('❌ Error reloading metadata, restoring preserved data:', error);
                // Restore everything on error
                setMovie(preservedMovie);
                setClips(preservedClips);
                setClipVideoUrls(preservedClipUrls);
                if (preservedVideoUrl) setVideoUrl(preservedVideoUrl);
                if (preservedPosterUrl) setPosterUrl(preservedPosterUrl);
              }
            }
            
            setEditMovie(null);
          }}
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl">
      {/* Back Button and Edit/Delete buttons */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              className="w-5 h-5"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
            </svg>
            <span className="text-sm">{cameFromAllTitles ? 'Back to titles' : 'Back to search'}</span>
          </button>
          
          {/* Favorite Button */}
          <button
            onClick={handleToggleFavorite}
            className={`p-2 rounded-lg transition-colors ${
              isFavorited
                ? 'text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20'
                : 'text-gray-400 hover:text-white hover:bg-[#2a2a2a]'
            }`}
            title={isFavorited ? 'Remove from favorites' : 'Add to favorites'}
          >
            {isFavorited ? (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="currentColor"
                className="w-5 h-5"
              >
                <path d="M11.645 20.91l-.007-.003-.022-.012a15.247 15.247 0 01-.383-.218 25.18 25.18 0 01-4.244-3.17C4.688 15.36 2.25 12.174 2.25 8.25 2.25 5.322 4.714 3 7.688 3A5.5 5.5 0 0112 5.052 5.5 5.5 0 0116.313 3c2.973 0 5.437 2.322 5.437 5.25 0 3.925-2.438 7.111-4.739 9.256a25.175 25.175 0 01-4.244 3.17 15.247 15.247 0 01-.383.219l-.022.012-.007.004-.003.001a.752.752 0 01-.704 0l-.003-.001z" />
              </svg>
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                className="w-5 h-5"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />
              </svg>
            )}
          </button>
        </div>
        
        {isUploadedContent && (
          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="px-3 py-1.5 bg-[#171717] border border-[#2a2a2a] hover:border-red-600 rounded-lg flex items-center gap-2 transition-colors text-sm text-gray-400 hover:text-red-400"
            title="Delete"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              className="w-4 h-4"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
            </svg>
            <span>Delete</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Movie Details */}
        <div className="lg:col-span-1 space-y-6">
          {/* Poster */}
          <div className="relative w-32 aspect-[2/3] bg-gradient-to-br from-[#2a2a2a] to-[#1a1a1a] rounded-lg overflow-hidden flex items-center justify-center">
            {movie.thumbnail && movie.thumbnail !== '/api/placeholder/300/450' ? (
              <img
                src={posterUrl || movie.thumbnail}
                alt={`${movie.title} poster`}
                className="w-full h-full object-cover"
                onError={(e) => {
                  // Fallback to placeholder if image fails to load
                  (e.target as HTMLImageElement).src = '/api/placeholder/300/450';
                }}
              />
            ) : (
              <div className="text-gray-600 text-xs">Poster</div>
            )}
            {/* Favorite icon */}
            {isFavorited && (
              <div className="absolute top-1 right-1 bg-black/80 p-1.5 rounded-full">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="w-4 h-4 text-red-500"
                >
                  <path d="M11.645 20.91l-.007-.003-.022-.012a15.247 15.247 0 01-.383-.218 25.18 25.18 0 01-4.244-3.17C4.688 15.36 2.25 12.174 2.25 8.25 2.25 5.322 4.714 3 7.688 3A5.5 5.5 0 0112 5.052 5.5 5.5 0 0116.313 3c2.973 0 5.437 2.322 5.437 5.25 0 3.925-2.438 7.111-4.739 9.256a25.175 25.175 0 01-4.244 3.17 15.247 15.247 0 01-.383.219l-.022.012-.007.004-.003.001a.752.752 0 01-.704 0l-.003-.001z" />
                </svg>
              </div>
            )}
          </div>

          {/* Trailer Button */}
          {movie.trailerYoutubeId ? (
            <button
              onClick={() => setIsTrailerModalOpen(true)}
              className="w-32 flex items-center justify-center gap-1.5 px-2.5 py-1.5 bg-[#171717] border border-[#2a2a2a] rounded hover:border-[#404040] hover:bg-[#2a2a2a] transition-colors text-xs text-white group"
            >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              className="w-3 h-3 text-gray-400 group-hover:text-white transition-colors"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.986V5.653z" />
            </svg>
            <span>Trailer</span>
          </button>
          ) : (
            <a
              href={getContentUrl(movie, '/watch?t=trailer')}
              className="w-32 flex items-center justify-center gap-1.5 px-2.5 py-1.5 bg-[#171717] border border-[#2a2a2a] rounded hover:border-[#404040] hover:bg-[#2a2a2a] transition-colors text-xs text-white group"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
                className="w-3 h-3 text-gray-400 group-hover:text-white transition-colors"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.986V5.653z" />
              </svg>
              <span>Trailer</span>
            </a>
          )}

          {/* Movie Info */}
          <div className="space-y-4">
            <div>
              <h1 className="text-2xl font-bold text-white mb-2">{movie.title}</h1>
              <div className="flex items-center gap-3 text-sm text-gray-400">
                <span>{movie.year}</span>
                <span>•</span>
                {isTVSeries ? (
                  <>
                    <span>{movie.seasons} season{movie.seasons !== 1 ? 's' : ''}</span>
                    <span>•</span>
                    <span>{movie.episodes} episode{movie.episodes !== 1 ? 's' : ''}</span>
                  </>
                ) : (
                  <span>{movie.runtime}</span>
                )}
                {movie.rating && (
                  <>
                    <span>•</span>
                    <span className="px-2 py-0.5 border border-gray-600 rounded text-xs">{movie.rating}</span>
                  </>
                )}
              </div>
            </div>

            {/* Genre */}
            {movie.genre && (
              <div className="flex flex-wrap gap-2">
                {movie.genre.map((g, i) => (
                  <span
                    key={i}
                    className="px-2 py-1 bg-[#2a2a2a] text-xs text-gray-300 rounded"
                  >
                    {g}
                  </span>
                ))}
              </div>
            )}

            {/* Director */}
            <div>
              <span className="text-xs text-gray-500">Director</span>
              <div className="mt-1">
                {onPersonClick ? (
                  <button
                    onClick={() => onPersonClick(movie.director)}
                    className="text-sm text-white hover:text-gray-300 transition-colors"
                  >
                    {movie.director}
                  </button>
                ) : (
                  <span className="text-sm text-white">{movie.director}</span>
                )}
              </div>
            </div>

            {/* Cast */}
            <div>
              <span className="text-xs text-gray-500">Cast</span>
              <div className="flex flex-wrap gap-2 mt-1">
                {movie.cast.map((actor, i) => (
                  <span key={i} className="text-sm">
                    {onPersonClick ? (
                      <button
                        onClick={() => onPersonClick(actor)}
                        className="text-white hover:text-gray-300 transition-colors"
                      >
                        {actor}
                      </button>
                    ) : (
                      <span className="text-gray-400">{actor}</span>
                    )}
                    {i < movie.cast.length - 1 && <span className="mx-1 text-gray-400">•</span>}
                  </span>
                ))}
              </div>
            </div>

            {/* Synopsis */}
            {movie.synopsis && (
              <div>
                <span className="text-xs text-gray-500">Synopsis</span>
                <p className="text-sm text-gray-300 mt-1 leading-relaxed">{movie.synopsis}</p>
              </div>
            )}

            {/* Tags */}
            <div>
              <span className="text-xs text-gray-500">Tags</span>
              <div className="flex flex-wrap gap-1.5 mt-1">
                {movie.tags.map((tag, i) => (
                  <span
                    key={i}
                    className="px-2 py-0.5 bg-[#2a2a2a] text-xs text-gray-400 rounded"
                  >
                    {tag.charAt(0).toUpperCase() + tag.slice(1)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column - Video Player & Clips */}
        <div className="lg:col-span-2 space-y-6">
          {/* Full Movie/Series Player */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">
                {isTVSeries && firstEpisode ? (
                  `Season ${firstEpisode.season || 1} Episode ${firstEpisode.episodeNumber}`
                ) : isTVSeries ? (
                  'Full Series'
                ) : (
                  'Full Movie'
                )}
              </h2>
              <span className="text-xs text-gray-400">
                {isTVSeries ? `${movie.seasons} seasons, ${movie.episodes} episodes` : movie.runtime}
              </span>
            </div>
            <a
              href={isTVSeries && firstEpisode 
                ? `${getContentUrl(movie, '/watch')}?season=${firstEpisode.season || 1}&episode=${firstEpisode.episodeNumber}`
                : getContentUrl(movie, '/watch')
              }
              className="block aspect-video bg-gradient-to-br from-[#2a2a2a] to-[#1a1a1a] rounded-lg overflow-hidden border border-[#2a2a2a] hover:border-[#404040] transition-colors group cursor-pointer relative"
            >
              {videoUrl ? (
                <>
                  <video
                    src={videoUrl}
                    className="w-full h-full object-cover"
                    muted
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={(e) => {
                      const video = e.currentTarget;
                      const duration = video.duration;
                      if (isFinite(duration) && duration > 0) {
                        setVideoDuration(duration);
                        // Seek to the thumbnail timestamp (or default to middle of video - 50%)
                        const targetTime = movie.thumbnailTimestamp !== undefined 
                          ? movie.thumbnailTimestamp 
                          : duration / 2;
                        video.currentTime = Math.min(targetTime, duration - 0.1);
                      }
                    }}
                    onMouseEnter={(e) => {
                      const video = e.currentTarget;
                      const duration = video.duration;
                      if (video.paused && isFinite(duration) && duration > 0) {
                        // Start playing from the thumbnail time (default to middle - 50%)
                        const targetTime = movie.thumbnailTimestamp !== undefined 
                          ? movie.thumbnailTimestamp 
                          : duration / 2;
                        video.currentTime = Math.min(targetTime, duration - 0.1);
                        video.play().catch(() => {}); // Auto-play on hover
                      }
                    }}
                    onMouseLeave={(e) => {
                      const video = e.currentTarget;
                      const duration = video.duration;
                      video.pause();
                      // Return to thumbnail frame (default to middle - 50%)
                      if (isFinite(duration) && duration > 0) {
                        const targetTime = movie.thumbnailTimestamp !== undefined 
                          ? movie.thumbnailTimestamp 
                          : duration / 2;
                        video.currentTime = Math.min(targetTime, duration - 0.1);
                      }
                    }}
                  />
                  {/* Play button overlay */}
                  <div className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/10 transition-colors pointer-events-none">
                    <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center group-hover:bg-white/30 transition-colors">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={2}
                        stroke="currentColor"
                        className="w-8 h-8 text-white ml-1"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.986V5.653z" />
                      </svg>
                    </div>
                  </div>
                </>
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <div className="text-center">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={1.5}
                      stroke="currentColor"
                      className="w-12 h-12 text-gray-600 mx-auto mb-2 group-hover:text-gray-400 transition-colors"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.986V5.653z" />
                    </svg>
                    <p className="text-sm text-gray-500 group-hover:text-gray-400 transition-colors">Click to play</p>
                  </div>
                </div>
              )}
            </a>
          </div>

          {/* Clips Section */}
          <div>
            <div className="mb-4 flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold text-white">
                  Clips ({displayClips.length})
                </h2>
                {shouldShowSeeAllButton && (
                  <button
                    onClick={() => setShowAllClips(!showAllClips)}
                    className="text-xs text-gray-400 hover:text-white transition-colors flex items-center gap-1"
                  >
                    {showAllClips ? (
                      <>
                        <span>Show Less</span>
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          className="w-3 h-3"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 15.75l7.5-7.5 7.5 7.5" />
                        </svg>
                      </>
                    ) : (
                      <>
                        <span>See All</span>
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          className="w-3 h-3"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                        </svg>
                      </>
                    )}
                  </button>
                )}
              </div>
              {isTVSeries && availableSeasons.length > 0 && (
                <div className="flex items-center gap-2">
                  <select
                    value={selectedSeason || ''}
                    onChange={(e) => {
                      const season = e.target.value ? Number(e.target.value) : null;
                      setSelectedSeason(season);
                      setSelectedEpisode(null); // Reset episode when season changes
                      setShowAllClips(false); // Reset to show first 3 when changing season
                    }}
                    className="px-3 py-2 bg-[#171717] border border-[#2a2a2a] hover:border-[#404040] text-white text-sm rounded-lg transition-colors focus:outline-none focus:border-[#404040]"
                  >
                    <option value="">All Seasons</option>
                    {availableSeasons.map((season) => (
                      <option key={season} value={season}>
                        Season {season}
                      </option>
                    ))}
                  </select>
                  {selectedSeason !== null && availableEpisodes.length > 0 && (
                    <select
                      value={selectedEpisode || ''}
                      onChange={(e) => {
                        const episode = e.target.value ? Number(e.target.value) : null;
                        setSelectedEpisode(episode);
                        setShowAllClips(false); // Reset to show first 3 when changing episode
                      }}
                      className="px-3 py-2 bg-[#171717] border border-[#2a2a2a] hover:border-[#404040] text-white text-sm rounded-lg transition-colors focus:outline-none focus:border-[#404040]"
                    >
                      <option value="">All Episodes</option>
                      {availableEpisodes.map((episode) => (
                        <option key={episode} value={episode}>
                          Episode {episode}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>
            {clips.length > 0 ? (
              <>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {clipsToShow.map((clip) => {
                    console.log('🎬 Rendering clip:', clip.id, clip.title);
                    return (
                  <a
                    key={clip.id}
                    href={`/clip/${clip.id}`}
                    className={`bg-[#171717] border rounded-lg overflow-hidden hover:border-[#404040] transition-all text-left group block ${
                      selectedClip?.id === clip.id ? 'border-blue-500' : 'border-[#2a2a2a]'
                    }`}
                  >
                    {/* Clip Thumbnail */}
                    <div className="relative aspect-video bg-gradient-to-br from-[#2a2a2a] to-[#1a1a1a] overflow-hidden">
                      {clipVideoUrls.has(clip.id) ? (
                        <>
                          <video
                            src={clipVideoUrls.get(clip.id) || undefined}
                            className="w-full h-full object-cover"
                            muted
                            playsInline
                            preload="metadata"
                            crossOrigin="anonymous"
                            onLoadedMetadata={(e) => {
                              const video = e.currentTarget;
                              const duration = video.duration;
                              if (isFinite(duration) && duration > 0) {
                                // Seek to middle of video for thumbnail
                                video.currentTime = Math.min(duration / 2, duration - 0.1);
                              }
                            }}
                            onError={(e) => {
                              console.error('❌ Error loading clip thumbnail video:', clip.id, clip.title);
                              console.error('   Video URL:', clipVideoUrls.get(clip.id));
                            }}
                            onMouseEnter={(e) => {
                              const video = e.currentTarget;
                              const duration = video.duration;
                              if (video.paused && isFinite(duration) && duration > 0) {
                                video.currentTime = Math.min(duration / 2, duration - 0.1);
                                video.play().catch(() => {}); // Auto-play on hover
                              }
                            }}
                            onMouseLeave={(e) => {
                              const video = e.currentTarget;
                              video.pause();
                              const duration = video.duration;
                              if (isFinite(duration) && duration > 0) {
                                video.currentTime = Math.min(duration / 2, duration - 0.1);
                              }
                            }}
                          />
                          {/* Play button overlay */}
                          <div className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/10 transition-colors pointer-events-none">
                            <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center group-hover:bg-white/30 transition-colors">
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                                strokeWidth={2}
                                stroke="currentColor"
                                className="w-6 h-6 text-white ml-0.5"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.986V5.653z" />
                              </svg>
                            </div>
                          </div>
                        </>
                      ) : clip.thumbnail && clip.thumbnail !== '/api/placeholder/300/169' ? (
                        <img
                          src={clip.thumbnail}
                          alt={clip.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <div className="text-gray-600 text-xs">Clip</div>
                        </div>
                      )}
                      <div className="absolute bottom-1 right-1 bg-black/70 px-1.5 py-0.5 rounded text-[10px] text-white">
                        {clip.duration || ''}
                      </div>
                      {/* Available Aspect Ratios */}
                      <div className="absolute top-1 left-1 flex items-center gap-1">
                        {(clip as any).uniqueSizes && (clip as any).uniqueSizes.length > 0 ? (
                          <div className="flex items-center gap-1 flex-wrap">
                            {(clip as any).uniqueSizes.map((ratio: string) => (
                              <div
                                key={ratio}
                                className="bg-black/70 px-1.5 py-0.5 rounded text-[10px] font-medium text-gray-300"
                                title={`Available in ${ratio}`}
                              >
                                {ratio}
                              </div>
                            ))}
                          </div>
                        ) : clip.availableAspectRatios && clip.availableAspectRatios.length > 0 ? (
                          <div className="flex items-center gap-1 flex-wrap">
                            {clip.availableAspectRatios.map((ratio) => (
                              <div
                                key={ratio}
                                className="bg-black/70 px-1.5 py-0.5 rounded text-[10px] font-medium text-gray-300"
                                title={`Available in ${ratio}`}
                              >
                                {ratio}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="bg-black/70 px-1.5 py-0.5 rounded text-[10px] text-white">
                            {clip.aspectRatio}
                          </div>
                        )}
                      </div>
                    </div>
                    {/* Clip Info */}
                    <div className="p-2.5">
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <h3 className="text-xs font-medium text-white line-clamp-2 flex-1">
                          {clip.title}
                        </h3>
                        {(clip as any).sizeCount > 1 && (
                          <span className="text-[10px] text-blue-400 font-medium whitespace-nowrap">
                            {(clip as any).sizeCount} sizes
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-gray-400 space-y-0.5">
                        {isTVSeries && clip.season && clip.episode && (
                          <div className="text-blue-400 font-medium">
                            S{clip.season}E{clip.episode}
                            {clip.episodeTitle && `: ${clip.episodeTitle}`}
                          </div>
                        )}
                        {clip.description ? (
                          <div className="line-clamp-2">
                            {clip.description}
                          </div>
                        ) : clip.startTime || clip.endTime ? (
                          <div>
                            {clip.startTime} - {clip.endTime}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </a>
                  );
                  })}
                </div>
              </>
            ) : (
              <div className="text-center py-8 bg-[#171717] border border-[#2a2a2a] rounded-lg">
                <p className="text-gray-400 text-sm">No clips yet</p>
                <p className="text-gray-500 text-xs mt-1">Create clips from this movie</p>
              </div>
            )}
          </div>

          {/* Images Section */}
          <div className="mt-8">
            <div className="mb-4 flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold text-white">
                  Images ({images.length})
                </h2>
              </div>
            </div>
            {images.length > 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {images.map((image) => (
                  <div
                    key={image.id}
                    className="bg-[#171717] border border-[#2a2a2a] rounded-lg overflow-hidden hover:border-[#404040] transition-all group cursor-pointer"
                  >
                    {/* Image Thumbnail */}
                    <div className="relative aspect-video bg-gradient-to-br from-[#2a2a2a] to-[#1a1a1a] overflow-hidden flex items-center justify-center">
                      <div className="text-gray-600 text-sm">jpg</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 bg-[#171717] border border-[#2a2a2a] rounded-lg">
                <p className="text-gray-400 text-sm">No images yet</p>
                <p className="text-gray-500 text-xs mt-1">Upload images for this content</p>
              </div>
            )}
          </div>

          {/* Extras Section */}
          <div className="mt-8">
            <div className="mb-4 flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold text-white">
                  Extras ({extras.length})
                </h2>
              </div>
            </div>
            {extras.length > 0 ? (
              <>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {extras.map((extra) => {
                    return (
                  <a
                    key={extra.id}
                    href={`/clip/${extra.id}`}
                    className="bg-[#171717] border border-[#2a2a2a] rounded-lg overflow-hidden hover:border-[#404040] transition-all text-left group block"
                  >
                    {/* Extra Thumbnail */}
                    <div className="relative aspect-video bg-gradient-to-br from-[#2a2a2a] to-[#1a1a1a] overflow-hidden">
                      <div className="w-full h-full flex items-center justify-center">
                        <div className="text-gray-600 text-xs">Clip</div>
                      </div>
                      <div className="absolute bottom-1 right-1 bg-black/70 px-1.5 py-0.5 rounded text-[10px] text-white">
                        {extra.duration || ''}
                      </div>
                      {/* Available Aspect Ratios */}
                      <div className="absolute top-1 left-1 flex items-center gap-1">
                        <div className="bg-black/70 px-1.5 py-0.5 rounded text-[10px] text-white">
                          16:9
                        </div>
                      </div>
                    </div>
                    {/* Extra Info */}
                    <div className="p-2.5">
                      <h3 className="text-xs font-medium text-white mb-1 line-clamp-2">
                        {extra.title}
                      </h3>
                      <div className="text-[10px] text-gray-400 space-y-0.5">
                        {extra.description ? (
                          <div className="line-clamp-2">
                            {extra.description}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </a>
                  );
                  })}
                </div>
              </>
            ) : (
              <div className="text-center py-8 bg-[#171717] border border-[#2a2a2a] rounded-lg">
                <p className="text-gray-400 text-sm">No extras yet</p>
                <p className="text-gray-500 text-xs mt-1">Create extras from this movie</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Trailer Modal */}
      {movie.trailerYoutubeId && (
        <TrailerModal
          isOpen={isTrailerModalOpen}
          onClose={() => setIsTrailerModalOpen(false)}
          youtubeId={movie.trailerYoutubeId}
          title={`${movie.title} - Trailer`}
        />
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowDeleteConfirm(false)}>
          <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6 max-w-md w-full mx-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-white mb-2">Delete Content</h3>
            <p className="text-sm text-gray-400 mb-6">
              Are you sure you want to delete "<strong className="text-white">{movie.title}</strong>"? This action cannot be undone and will permanently delete the content from AWS S3 and DynamoDB.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] hover:border-[#404040] text-white rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  handleDelete();
                  setShowDeleteConfirm(false);
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

