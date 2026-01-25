'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState, useRef } from 'react';
import { Clip, getClipById } from '@/data/mockClips';
import { Movie, getContentUrl, getMovieById } from '@/data/mockMovies';
import { getClipsFromAWS, getContentFromAWS, getVideoUrlFromS3 } from '@/lib/aws/client';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import ShareModal from '@/components/ShareModal';
import VideoToolsPanel from '@/components/VideoToolsPanel';

// Helper function to parse time string (HH:MM:SS or MM:SS) to seconds
function parseTimeToSeconds(timeStr: string): number {
  if (!timeStr) return 0;
  const parts = timeStr.split(':').map(Number);
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  } else if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return 0;
}

// Parse SRT format to subtitle entries
function parseSRT(srtText: string): Array<{ start: number; end: number; text: string }> {
  const entries: Array<{ start: number; end: number; text: string }> = [];
  const blocks = srtText.trim().split(/\n\s*\n/);
  
  for (const block of blocks) {
    const lines = block.trim().split('\n');
    if (lines.length < 3) continue;
    
    // Parse timecode (format: HH:MM:SS,mmm --> HH:MM:SS,mmm)
    const timecode = lines[1];
    const match = timecode.match(/(\d{2}):(\d{2}):(\d{2}),(\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2}),(\d{3})/);
    if (!match) continue;
    
    const startTime = 
      parseInt(match[1]) * 3600 + 
      parseInt(match[2]) * 60 + 
      parseInt(match[3]) + 
      parseInt(match[4]) / 1000;
    
    const endTime = 
      parseInt(match[5]) * 3600 + 
      parseInt(match[6]) * 60 + 
      parseInt(match[7]) + 
      parseInt(match[8]) / 1000;
    
    // Get subtitle text (lines 2 onwards)
    const text = lines.slice(2).join(' ').trim();
    
    if (text) {
      entries.push({ start: startTime, end: endTime, text });
    }
  }
  
  return entries;
}

// Convert SRT time format (HH:MM:SS,mmm) to seconds
function srtTimeToSeconds(srtTime: string): number {
  const match = srtTime.match(/(\d{2}):(\d{2}):(\d{2}),(\d{3})/);
  if (!match) return 0;
  return parseInt(match[1]) * 3600 + parseInt(match[2]) * 60 + parseInt(match[3]) + parseInt(match[4]) / 1000;
}

export default function ClipPlayerPage() {
  const params = useParams();
  const router = useRouter();
  const clipId = params.id as string;
  const [clip, setClip] = useState<Clip | null>(null);
  const [movie, setMovie] = useState<Movie | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [selectedAspectRatio, setSelectedAspectRatio] = useState<'16:9' | '9:16' | '1:1'>('16:9');
  const [isVideoReady, setIsVideoReady] = useState(false);
  const [showPlayButton, setShowPlayButton] = useState(true);
  const [previewCut, setPreviewCut] = useState<{ start: string; end: string; aspectRatio: '16:9' | '9:16' | '1:1' } | null>(null);
  const [subtitleSettings, setSubtitleSettings] = useState<{
    enabled: boolean;
    position: 'bottom' | 'top' | 'center';
    style: 'default' | 'bold' | 'outline';
    fontSize: 'small' | 'medium' | 'large';
    animation: 'none' | 'fade' | 'slide' | 'typewriter';
    fontFamily: 'default' | 'sans' | 'serif' | 'mono';
    height: number;
    strokeWidth: number;
    strokeColor: string;
    textColor: string;
    backgroundColor: string;
    backgroundOpacity: number;
  } | null>(null);
  const [currentSubtitle, setCurrentSubtitle] = useState<string>('');
  const [subtitleEntries, setSubtitleEntries] = useState<Array<{ start: number; end: number; text: string }>>([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!clipId) {
      setIsLoading(false);
      return;
    }
    
    setIsLoading(true);
    console.log('Loading clip with ID:', clipId);
    
    // Load clip from mock data or AWS
    const loadClip = async () => {
      try {
        // First, try to find clip in mock data
        const mockClipData = await getClipById(clipId);
        if (mockClipData) {
          console.log('Found clip in mock data:', mockClipData.clip.title, 'from movie ID:', mockClipData.movieId);
          setClip(mockClipData.clip);
          
          // Load the movie data
          const movieData = await getMovieById(mockClipData.movieId);
          if (movieData) {
            setMovie(movieData);
          } else {
            console.error('Movie not found for clip:', mockClipData.movieId);
            setIsLoading(false);
            return;
          }
          
          // Set initial aspect ratio
          const initialAspectRatio = mockClipData.clip.aspectRatio || '16:9';
          setSelectedAspectRatio(initialAspectRatio);
          
          setIsLoading(false);
          return;
        }
        
        // If not in mock data, try AWS
        const allContentResponse = await fetch('/api/aws/content');
        if (!allContentResponse.ok) {
          console.error('Failed to load content from AWS');
          setIsLoading(false);
          return;
        }
        
        const allContent = await allContentResponse.json();
        
        // Search through all content to find the clip
        for (const content of allContent) {
          try {
            const clips = await getClipsFromAWS(content.id);
            const foundClip = clips.find((c: any) => c.id === clipId);
            if (foundClip) {
              console.log('Found clip in AWS:', foundClip.title, 'from content:', content.title);
              setClip(foundClip);
              
              // Convert content to Movie format
              const movieData: Movie = {
                id: content.id,
                title: content.title,
                director: content.director || 'Unknown',
                year: content.year || new Date().getFullYear(),
                cast: content.cast || [],
                tags: content.tags || [],
                genre: content.genre || [],
                runtime: content.runtime || 'Unknown',
                thumbnail: content.thumbnail || '/api/placeholder/300/450',
                clipCount: 0,
                synopsis: content.synopsis,
                rating: content.rating,
                trailerYoutubeId: content.trailerYoutubeId,
                type: content.type || 'movie',
                seasons: content.seasons,
                episodes: content.episodes,
              };
              setMovie(movieData);
              
              // Set initial aspect ratio
              const initialAspectRatio = foundClip.aspectRatio || '16:9';
              setSelectedAspectRatio(initialAspectRatio);
              
              setIsLoading(false);
              return;
            }
          } catch (clipError) {
            console.error('Error loading clips for content:', content.id, clipError);
          }
        }
        
        // Clip not found
        console.warn('Clip not found in mock data or AWS:', clipId);
        setIsLoading(false);
      } catch (error) {
        console.error('Error loading clip:', error);
        setIsLoading(false);
      }
    };
    
    loadClip();
  }, [clipId]);

  // Load video URL from S3 when aspect ratio changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!clip || !movie) {
      setVideoUrl(null);
      return;
    }
    
    if (movie.id.startsWith('uploaded-')) {
      const loadVideoForRatio = async (ratio: '16:9' | '9:16' | '1:1') => {
        try {
          console.log('🎬 Loading video from S3 for clip:', clip.id, `"${clip.title}"`, 'with aspect ratio:', ratio);
          console.log('   Movie ID:', movie.id);
          
          // Reload clip from AWS to get videoS3Keys
          const clips = await getClipsFromAWS(movie.id);
          console.log(`   Found ${clips.length} clips from AWS for movie:`, movie.id);
          
          const clipData = clips.find((c: any) => c.id === clip.id);
          
          if (!clipData) {
            console.error('❌ Clip not found in AWS clips:', clip.id);
            console.log('   Available clip IDs:', clips.map((c: any) => c.id));
            setVideoUrl(null);
            return;
          }
          
          console.log('✅ Found clip data in AWS:', {
            id: clipData.id,
            title: clipData.title,
            hasVideoS3Keys: !!clipData.videoS3Keys,
            videoS3Keys: clipData.videoS3Keys,
            availableAspectRatios: clipData.availableAspectRatios,
            aspectRatio: clipData.aspectRatio
          });
          
          if (clipData && clipData.videoS3Keys && typeof clipData.videoS3Keys === 'object') {
            // Try selected aspect ratio first
            const s3Key = clipData.videoS3Keys[ratio];
            console.log(`   Trying aspect ratio "${ratio}":`, s3Key || 'NOT FOUND');
            if (s3Key) {
              console.log('   Getting video URL for S3 key:', s3Key);
              const url = await getVideoUrlFromS3(s3Key);
              if (url) {
                console.log('✅ Video loaded from S3 with aspect ratio:', ratio);
                console.log('   URL:', url.substring(0, 100) + '...');
                setVideoUrl(url);
                return;
              } else {
                console.warn('   Failed to get URL for S3 key:', s3Key);
              }
            }
            
            // Try clip's default aspect ratio if different
            if (clip.aspectRatio && clip.aspectRatio !== ratio) {
              const defaultS3Key = clipData.videoS3Keys[clip.aspectRatio];
              console.log(`   Trying clip default aspect ratio "${clip.aspectRatio}":`, defaultS3Key || 'NOT FOUND');
              if (defaultS3Key) {
                const url = await getVideoUrlFromS3(defaultS3Key);
                if (url) {
                  console.log('✅ Video loaded from S3 with clip default aspect ratio:', clip.aspectRatio);
                  setVideoUrl(url);
                  return;
                }
              }
            }
            
            // Try any available aspect ratio
            if (clipData.availableAspectRatios && Array.isArray(clipData.availableAspectRatios)) {
              console.log('   Trying available aspect ratios:', clipData.availableAspectRatios);
              for (const availableRatio of clipData.availableAspectRatios) {
                const availableS3Key = clipData.videoS3Keys[availableRatio];
                if (availableS3Key) {
                  console.log(`   Trying available ratio "${availableRatio}":`, availableS3Key);
                  const url = await getVideoUrlFromS3(availableS3Key);
                  if (url) {
                    console.log('✅ Video loaded from S3 with available aspect ratio:', availableRatio);
                    setVideoUrl(url);
                    return;
                  }
                }
              }
            }
          } else {
            console.warn('❌ Clip data found but no videoS3Keys - searching S3...');
            
            // Fallback: Search S3 for clip videos
            try {
              const listResponse = await fetch(`/api/aws/list-videos?contentId=${encodeURIComponent(movie.id)}`);
              if (listResponse.ok) {
                const listData = await listResponse.json();
                const allKeys = listData.allKeys || [];
                
                // Look for clip videos: videos/{contentId}/clips/{clipId}/...
                const clipKeys = allKeys.filter((key: string) => {
                  return key.includes(`clips/${clip.id}/`) || key.includes(`clips/${clip.id}-`);
                });
                
                if (clipKeys.length > 0) {
                  console.log(`✅ Found ${clipKeys.length} clip video(s) in S3:`, clipKeys);
                  // Use the first video found
                  const foundKey = clipKeys[0];
                  const foundUrl = await getVideoUrlFromS3(foundKey);
                  if (foundUrl) {
                    console.log(`✅ Loaded clip video from S3 fallback:`, foundKey);
                    setVideoUrl(foundUrl);
                    
                    // Update DynamoDB with the found videoS3Keys
                    const aspectRatio = clip.aspectRatio || ratio;
                    const videoS3Keys = { [aspectRatio]: foundKey };
                    try {
                      await fetch('/api/aws/clips', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          ...clipData,
                          videoS3Keys,
                          hasVideoFile: true,
                        }),
                      });
                      console.log(`✅ Updated DynamoDB with found videoS3Keys`);
                    } catch (updateError) {
                      console.error('❌ Failed to update DynamoDB:', updateError);
                    }
                    return;
                  }
                } else {
                  console.warn(`⚠️ No clip videos found in S3 for clip ${clip.id}`);
                }
              }
            } catch (s3Error) {
              console.error(`❌ Error searching S3 for clip videos:`, s3Error);
            }
          }
          
          console.warn('❌ No videoS3Key found for clip:', clip.id, `"${clip.title}"`);
          setVideoUrl(null);
        } catch (error) {
          console.error('❌ Error loading video from S3:', error);
          console.error('   Error details:', error instanceof Error ? error.message : String(error));
          setVideoUrl(null);
        }
      };
      loadVideoForRatio(selectedAspectRatio);
    } else {
      // No video for non-uploaded content
      setVideoUrl(null);
    }
  }, [clip?.id, movie?.id, selectedAspectRatio]);

  // Seek video when preview cut changes
  useEffect(() => {
    if (previewCut && videoRef.current && videoUrl) {
      const startSeconds = parseTimeToSeconds(previewCut.start);
      if (isFinite(startSeconds) && startSeconds >= 0) {
        videoRef.current.currentTime = startSeconds;
      }
    }
  }, [previewCut, videoUrl]);

  if (isLoading) {
    return (
      <div className="flex h-screen bg-[#0f0f0f]">
        <Sidebar />
        <SecondarySidebar />
        <main className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center gap-4">
            <div className="w-8 h-8 border-2 border-gray-600 border-t-white rounded-full animate-spin"></div>
            <p className="text-gray-400 text-sm">Loading...</p>
          </div>
        </main>
      </div>
    );
  }

  if (!clip || !movie) {
    return (
      <div className="flex h-screen bg-[#0f0f0f]">
        <Sidebar />
        <SecondarySidebar />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <p className="text-gray-400 text-lg">Clip not found</p>
            <button
              onClick={() => router.push('/')}
              className="mt-4 text-blue-400 hover:text-blue-300"
            >
              Back to home
            </button>
          </div>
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
        <div className="px-6 py-4 border-b border-[#2a2a2a]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={() => router.push(getContentUrl(movie))}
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
                <span className="text-sm">Back to {movie.title}</span>
              </button>
                    <div>
                      <h1 className="text-xl font-semibold text-white">{clip.title}</h1>
                      <p className="text-sm text-gray-400 mt-1">
                        From <button onClick={() => router.push(getContentUrl(movie))} className="text-blue-400 hover:text-blue-300">{movie.title}</button>
                        {clip.season && clip.episode && (
                          <> • S{clip.season}E{clip.episode}{clip.episodeTitle && `: ${clip.episodeTitle}`}</>
                        )}
                        {clip.startTime && clip.endTime && (
                          <> • {clip.startTime} - {clip.endTime}</>
                        )}
                        {clip.duration && (
                          <> • {clip.duration}</>
                        )}
                      </p>
                    </div>
            </div>
            <div className="flex items-center gap-3">
              <button 
                onClick={() => {
                  // Store clip data in sessionStorage for editor to load
                  if (clip && movie) {
                    sessionStorage.setItem('openClipInEditor', JSON.stringify({
                      clipId: clip.id,
                      contentId: movie.id,
                      movieTitle: movie.title,
                      clipTitle: clip.title,
                      startTime: clip.startTime,
                      endTime: clip.endTime,
                      aspectRatio: selectedAspectRatio,
                      videoS3Keys: (clip as any).videoS3Keys
                    }));
                    router.push('/add-subtitles');
                  }
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded-lg transition-colors font-medium"
              >
                Open In Editor
              </button>
              <button 
                onClick={() => setIsShareModalOpen(true)}
                className="px-4 py-2 bg-[#171717] border border-[#2a2a2a] hover:border-[#404040] hover:bg-[#2a2a2a] text-white text-sm rounded-lg transition-colors"
              >
                Share
              </button>
              <button 
                onClick={async () => {
                  if (!clip || !movie) {
                    alert('No clip data available');
                    return;
                  }

                  if (movie.id.startsWith('uploaded-')) {
                    try {
                      // Get the video URL for the currently selected aspect ratio
                      let downloadUrl = videoUrl;
                      
                      // Always fetch the URL for the selected aspect ratio to ensure we get the right version
                      try {
                        const clips = await getClipsFromAWS(movie.id);
                        const clipData = clips.find((c: any) => c.id === clip.id);
                        
                        if (clipData && clipData.videoS3Keys && typeof clipData.videoS3Keys === 'object') {
                          // Try to get the S3 key for the selected aspect ratio
                          const s3Key = clipData.videoS3Keys[selectedAspectRatio];
                          if (s3Key) {
                            const url = await getVideoUrlFromS3(s3Key);
                            if (url) {
                              downloadUrl = url;
                            } else {
                              console.warn('Could not get URL for selected aspect ratio, using current video URL');
                            }
                          } else {
                            console.warn(`No S3 key found for aspect ratio ${selectedAspectRatio}, using current video URL`);
                          }
                        } else if (!videoUrl) {
                          throw new Error('No video URL available and could not fetch from AWS');
                        }
                      } catch (error) {
                        console.warn('Could not fetch specific aspect ratio, using current video URL:', error);
                        if (!videoUrl) {
                          alert('No video file available for download');
                          return;
                        }
                      }

                      // Download the video
                      if (!downloadUrl) {
                        throw new Error('No video URL available for download');
                      }
                      const response = await fetch(downloadUrl);
                      if (!response.ok) {
                        throw new Error(`Failed to fetch video: ${response.statusText}`);
                      }
                      
                      const blob = await response.blob();
                      const url = window.URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      
                      // Create filename with aspect ratio
                      const clipTitle = clip.title.replace(/[^a-z0-9]/gi, '_');
                      const aspectRatioSuffix = selectedAspectRatio.replace(':', '-');
                      a.download = `${clipTitle}_${aspectRatioSuffix}.mp4`;
                      
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      window.URL.revokeObjectURL(url);
                    } catch (error) {
                      console.error('Error downloading clip:', error);
                      alert('Error downloading clip. Please try again.');
                    }
                  } else {
                    alert('No video file available for download');
                  }
                }}
                disabled={!movie?.id.startsWith('uploaded-') || !videoUrl}
                className="px-4 py-2 bg-[#171717] border border-[#2a2a2a] hover:border-[#404040] hover:bg-[#2a2a2a] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm rounded-lg transition-colors"
              >
                Download
              </button>
            </div>
          </div>
        </div>

        {/* Video Player with Tools */}
        <div className="flex-1 flex bg-black overflow-hidden">
          <div className="flex-1 flex items-center justify-center min-h-0">
            <div className={`w-full bg-gradient-to-br from-[#2a2a2a] to-[#1a1a1a] rounded-lg overflow-hidden flex items-center justify-center border border-[#2a2a2a] mx-6 aspect-[16/9] max-w-7xl relative ${
              selectedAspectRatio === '9:16' ? '!aspect-[9/16] !max-w-md' :
              selectedAspectRatio === '1:1' ? '!aspect-[1/1] !max-w-2xl' :
              ''
            }`}>
              {videoUrl ? (
                <>
                  {previewCut && (
                    <div className="absolute top-4 left-4 z-10 px-4 py-2 bg-blue-600/20 border border-blue-600/50 rounded text-xs text-blue-300">
                      Preview: {previewCut.start} - {previewCut.end} ({previewCut.aspectRatio})
                    </div>
                  )}
                  <div className="relative w-full h-full">
                  {/* Manual Play Button Overlay */}
                  {showPlayButton && isVideoReady && (
                    <button
                      onClick={async () => {
                        if (videoRef.current) {
                          try {
                            await videoRef.current.play();
                            setShowPlayButton(false);
                            console.log('▶️ Manual play triggered');
                          } catch (error) {
                            console.error('❌ Error playing video:', error);
                            alert('Unable to play video. Please check the console for details.');
                          }
                        }
                      }}
                      className="absolute inset-0 z-20 flex items-center justify-center bg-black/30 hover:bg-black/50 transition-colors cursor-pointer group"
                      aria-label="Play video"
                    >
                      <div className="w-20 h-20 bg-white/90 hover:bg-white rounded-full flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="currentColor"
                          viewBox="0 0 24 24"
                          className="w-10 h-10 text-black ml-1"
                        >
                          <path d="M8 5v14l11-7z" />
                        </svg>
                      </div>
                    </button>
                  )}
                  <video
                    key={`clip-${clip.id}-${selectedAspectRatio}-${videoUrl ? 'has-url' : 'no-url'}`}
                    ref={videoRef}
                    src={videoUrl}
                    controls
                    className="w-full h-full object-contain bg-black"
                    style={{ backgroundColor: '#000000' }}
                    preload="auto"
                    playsInline
                    autoPlay={false}
                    muted={false}
                    crossOrigin="anonymous"
                    onLoadStart={() => {
                      console.log('📹 Clip video element loadStart event fired');
                      console.log('   video.src:', videoRef.current?.src?.substring(0, 100));
                      console.log('   videoUrl state:', videoUrl?.substring(0, 100));
                    }}
                    onLoadedMetadata={(e) => {
                      const video = e.currentTarget;
                      console.log('✅ Clip video metadata loaded');
                      if (videoRef.current) {
                        console.log('   Duration:', videoRef.current.duration);
                        console.log('   Ready state:', videoRef.current.readyState);
                        setIsVideoReady(true);
                      }
                      // Handle preview cut seeking
                      if (previewCut) {
                        const startSeconds = parseTimeToSeconds(previewCut.start);
                        if (isFinite(startSeconds) && startSeconds >= 0) {
                          video.currentTime = startSeconds;
                        }
                      }
                    }}
                    onCanPlay={() => {
                      console.log('✅ Clip video can play');
                      setIsVideoReady(true);
                    }}
                    onCanPlayThrough={() => {
                      console.log('✅ Clip video can play through');
                      setIsVideoReady(true);
                    }}
                    onPlay={() => {
                      console.log('▶️ Clip video started playing');
                      setShowPlayButton(false);
                    }}
                    onPause={() => {
                      console.log('⏸️ Clip video paused');
                      if (isVideoReady) {
                        setShowPlayButton(true);
                      }
                    }}
                    onLoadedData={() => {
                      console.log('✅ Clip video data loaded successfully');
                      setIsVideoReady(true);
                    }}
                  onError={async (e) => {
                    const video = e.target as HTMLVideoElement;
                    const error = video.error;
                    console.error('❌ Clip video error:', {
                      code: error?.code,
                      message: error?.message,
                      clipId: clip.id,
                      fileName: clip.title
                    });
                    
                    // For codec/format issues, try to auto-convert
                    if ((error?.code === 3 || error?.code === 4) && movie && movie.id.startsWith('uploaded-')) {
                      console.log('🔄 Attempting to auto-convert clip video to web-compatible format...');
                      
                      try {
                        // Get clip data from AWS to get S3 key
                        const clips = await getClipsFromAWS(movie.id);
                        const clipData = clips.find((c: any) => c.id === clip.id);
                        
                        if (clipData && clipData.videoS3Keys && typeof clipData.videoS3Keys === 'object') {
                          // Try to convert the video for the selected aspect ratio
                          const s3Key = clipData.videoS3Keys[selectedAspectRatio];
                          if (s3Key) {
                            console.log('  Converting clip video:', s3Key);
                            const convertResponse = await fetch('/api/video/convert-s3', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ s3Key: s3Key }),
                            });
                            
                            if (convertResponse.ok) {
                              console.log('✅ Clip video converted successfully, reloading...');
                              // Reload the video URL
                              const newUrl = await getVideoUrlFromS3(s3Key);
                              if (newUrl) {
                                setVideoUrl(newUrl);
                                setTimeout(() => {
                                  if (videoRef.current) {
                                    videoRef.current.load();
                                  }
                                }, 1000);
                                return;
                              }
                            }
                          }
                        }
                      } catch (convertError) {
                        console.error('❌ Error during clip auto-conversion:', convertError);
                      }
                    }
                    
                    // Show error if conversion didn't work
                    if (error?.code === 3 || error?.code === 4) {
                      setTimeout(() => {
                        if (video.error && (video.error.code === 3 || video.error.code === 4)) {
                          alert(`Video format not supported. The clip "${clip.title}" needs to be converted. Please refresh the page.`);
                        }
                      }, 3000);
                    }
                  }}
                  onTimeUpdate={() => {
                      // If previewing a cut, loop within the preview range
                      if (previewCut && videoRef.current) {
                        const startSeconds = parseTimeToSeconds(previewCut.start);
                        const endSeconds = parseTimeToSeconds(previewCut.end);
                        const currentTime = videoRef.current.currentTime;
                        
                        // If we've passed the end time, loop back to start
                        if (currentTime >= endSeconds) {
                          videoRef.current.currentTime = startSeconds;
                        }
                      }
                    }}
                  />
                  </div>
                </>
              ) : (
                <div className="text-center w-full">
                  {previewCut && (
                    <div className="mb-3 px-4 py-2 bg-blue-600/20 border border-blue-600/50 rounded text-xs text-blue-300">
                      Preview: {previewCut.start} - {previewCut.end} ({previewCut.aspectRatio})
                    </div>
                  )}
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={1.5}
                    stroke="currentColor"
                    className="w-16 h-16 text-gray-600 mx-auto mb-3"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.986V5.653z" />
                  </svg>
                  <p className="text-sm text-gray-500">Video Player</p>
                  <p className="text-xs text-gray-600 mt-1">{clip.title}</p>
                </div>
              )}
              
              {/* Auto Subtitles Overlay */}
              {subtitleSettings?.enabled && (
                <div 
                  className={`absolute left-0 right-0 px-4 py-2 pointer-events-none ${
                    subtitleSettings.position === 'top' ? 'top-4' :
                    subtitleSettings.position === 'center' ? 'top-1/2 -translate-y-1/2' :
                    ''
                  }`}
                  style={{
                    bottom: subtitleSettings.position === 'bottom' ? `${subtitleSettings.height}%` : undefined,
                    top: subtitleSettings.position === 'top' ? `${100 - subtitleSettings.height}%` : undefined,
                  }}
                >
                  <div
                    className="text-center mx-auto max-w-4xl"
                    style={{
                      color: subtitleSettings.textColor,
                      fontSize: subtitleSettings.fontSize === 'small' ? '14px' : subtitleSettings.fontSize === 'medium' ? '18px' : '24px',
                      fontFamily: subtitleSettings.fontFamily === 'sans' ? 'sans-serif' : subtitleSettings.fontFamily === 'serif' ? 'serif' : subtitleSettings.fontFamily === 'mono' ? 'monospace' : 'inherit',
                      fontWeight: subtitleSettings.style === 'bold' ? 'bold' : 'normal',
                      textShadow: subtitleSettings.strokeWidth > 0 ? `
                        -${subtitleSettings.strokeWidth}px -${subtitleSettings.strokeWidth}px 0 ${subtitleSettings.strokeColor},
                        ${subtitleSettings.strokeWidth}px -${subtitleSettings.strokeWidth}px 0 ${subtitleSettings.strokeColor},
                        -${subtitleSettings.strokeWidth}px ${subtitleSettings.strokeWidth}px 0 ${subtitleSettings.strokeColor},
                        ${subtitleSettings.strokeWidth}px ${subtitleSettings.strokeWidth}px 0 ${subtitleSettings.strokeColor}
                      ` : 'none',
                      backgroundColor: subtitleSettings.backgroundOpacity > 0 ? `${subtitleSettings.backgroundColor}${Math.round(subtitleSettings.backgroundOpacity * 255 / 100).toString(16).padStart(2, '0')}` : 'transparent',
                      padding: subtitleSettings.backgroundOpacity > 0 ? '8px 12px' : '0',
                      borderRadius: subtitleSettings.backgroundOpacity > 0 ? '4px' : '0',
                    }}
                  >
                    {/* Mock subtitle text - in real implementation, this would come from transcript/SRT */}
                    <span>This is a sample subtitle from the transcript</span>
                  </div>
                </div>
              )}
            </div>
          </div>
          <VideoToolsPanel 
            type="clip" 
            availableAspectRatios={clip.availableAspectRatios || ['16:9']}
            selectedAspectRatio={selectedAspectRatio}
            onAspectRatioChange={setSelectedAspectRatio}
            onPreviewChange={setPreviewCut}
            onSubtitlesChange={setSubtitleSettings}
            tags={clip.tags || []}
            description={clip.description || ''}
            contentId={movie && movie.id.startsWith('uploaded-') ? `${movie.id}-${clip.id}-${selectedAspectRatio}` : undefined}
          />
        </div>
      </main>
      
      {/* Share Modal */}
      {clip && (
        <ShareModal
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
          title={`${clip.title} (${selectedAspectRatio})`}
          type="clip"
        />
      )}
    </div>
  );
}

