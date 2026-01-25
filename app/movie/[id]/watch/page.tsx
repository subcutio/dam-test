'use client';

/**
 * Movie Player Page
 * 
 * Route: /movie/[id]/watch
 * 
 * Displays the full movie player with video editing tools.
 * This page is specifically for movies (not TV series).
 * 
 * Differences from Series Player Page:
 * - No season/episode selectors
 * - No URL parameters for season/episode
 * - Shows single movie runtime instead of season/episode info
 * - Different URL structure (/movie/[id]/watch vs /series/[id]/watch)
 */
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState, useRef } from 'react';
import { Movie, getContentUrl } from '@/data/mockMovies';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import ShareModal from '@/components/ShareModal';
import VideoToolsPanel from '@/components/VideoToolsPanel';
import { getContentFromAWS, getVideoUrlFromS3 } from '@/lib/aws/client';

export default function MoviePlayerPage() {
  const params = useParams();
  const router = useRouter();
  const movieId = params.id as string;
  const [movie, setMovie] = useState<Movie | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [selectedAspectRatio, setSelectedAspectRatio] = useState<'16:9' | '9:16' | '1:1'>('16:9');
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
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [isVideoReady, setIsVideoReady] = useState(false);
  const [showPlayButton, setShowPlayButton] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Helper function to convert time string to seconds
  const timeToSeconds = (timeStr: string): number => {
    const parts = timeStr.split(':').map(Number);
    if (parts.length === 2) {
      // MM:SS format
      return parts[0] * 60 + parts[1];
    } else if (parts.length === 3) {
      // HH:MM:SS format
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    return 0;
  };

  // Helper function to format seconds to MM:SS or HH:MM:SS
  const formatTime = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  // Handle preview cut changes - seek video to start time
  useEffect(() => {
    if (previewCut && videoRef.current && videoUrl) {
      const startSeconds = timeToSeconds(previewCut.start);
      videoRef.current.currentTime = startSeconds;
    }
  }, [previewCut, videoUrl]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!movieId) {
      setIsLoading(false);
      return;
    }
    
    setIsLoading(true);
    // Load from mock data or AWS
    (async () => {
      try {
        const { getMovieById } = await import('@/data/mockMovies');
        const movieData = await getMovieById(movieId);
        if (movieData && movieData.type !== 'tv-series') {
          console.log('Found movie:', movieData.title, 'hasVideoFile:', movieData.hasVideoFile, 'videoS3Key:', movieData.videoS3Key);
          setMovie(movieData);
        } else {
          console.warn('Movie not found:', movieId);
          setMovie(null);
        }
      } catch (error) {
        console.error('Error loading movie:', error);
        setMovie(null);
      } finally {
        setIsLoading(false);
      }
    })();
  }, [movieId]);

  // Reset video state when movie changes
  useEffect(() => {
    setVideoUrl(null);
    setIsVideoReady(false);
    setShowPlayButton(true);
    if (videoRef.current) {
      videoRef.current.load();
    }
  }, [movie?.id]);


  // Load video URL from S3 if this is uploaded content
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!movie) {
      setVideoUrl(null);
      setIsVideoReady(false);
      return;
    }
    
    console.log('🎬 Loading video for movie:', movie.title, {
      id: movie.id,
      hasVideoFile: movie.hasVideoFile,
      videoS3Key: (movie as any).videoS3Key,
      startsWithUploaded: movie.id.startsWith('uploaded-')
    });
    
    if (movie.id.startsWith('uploaded-') && movie.hasVideoFile) {
      // Always fetch from AWS to get the latest videoS3Key
      console.log('📡 Fetching latest content from AWS to get videoS3Key...');
      getContentFromAWS(movie.id).then(awsContent => {
        if (!awsContent) {
          console.warn('⚠️ Content not found in AWS:', movie.id);
          setVideoUrl(null);
          setIsVideoReady(false);
          return;
        }
        
        const s3Key = (awsContent as any).videoS3Key;
        console.log('🔑 Got videoS3Key from AWS:', s3Key);
        
        if (!s3Key) {
          console.error('❌ No videoS3Key found in AWS content for movie:', movie.id);
          console.log('   Full AWS content:', JSON.stringify(awsContent, null, 2));
          setVideoUrl(null);
          setIsVideoReady(false);
          return;
        }
        
        console.log('🌐 Getting presigned URL for S3 key:', s3Key);
        getVideoUrlFromS3(s3Key).then(url => {
          if (!url) {
            console.error('❌ Failed to get presigned URL from S3');
            setVideoUrl(null);
            setIsVideoReady(false);
            return;
          }
          
          console.log('✅ Video URL loaded from S3 successfully');
          console.log('   URL length:', url.length);
          console.log('   URL starts with:', url.substring(0, 80));
          console.log('   S3 key:', s3Key);
          
          // Set the URL immediately
          setVideoUrl(url);
          setIsVideoReady(false);
          setShowPlayButton(true);
          
          // Test if the URL is accessible
          fetch(url, { method: 'HEAD' })
            .then(response => {
              console.log('✅ Video URL is accessible:', response.status, response.statusText);
              console.log('   Content-Type:', response.headers.get('content-type'));
              console.log('   Content-Length:', response.headers.get('content-length'));
              
              if (!response.ok) {
                console.error('❌ Video URL returned error status:', response.status);
              }
            })
            .catch(fetchError => {
              console.error('❌ Video URL is not accessible:', fetchError);
            });
        }).catch(error => {
          console.error('❌ Error getting video URL from S3:', error);
          setVideoUrl(null);
          setIsVideoReady(false);
        });
      }).catch(error => {
        console.error('❌ Error loading content from AWS:', error);
        setVideoUrl(null);
        setIsVideoReady(false);
      });
    } else {
      console.log('ℹ️ Movie does not have video file or is not uploaded content');
      setVideoUrl(null);
      setIsVideoReady(false);
    }
  }, [movie?.id, movie?.hasVideoFile]);

  // Force video to load when URL changes
  useEffect(() => {
    if (videoUrl && videoRef.current) {
      console.log('🔄 Video URL changed, forcing video element to load...');
      // Small delay to ensure the src attribute is set
      setTimeout(() => {
        if (videoRef.current && videoRef.current.src !== videoUrl) {
          console.log('⚠️ Video src mismatch, reloading...');
          videoRef.current.load();
        } else if (videoRef.current) {
          console.log('✅ Video src matches, calling load()');
          videoRef.current.load();
        }
      }, 100);
    }
  }, [videoUrl]);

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

  if (!movie) {
    return (
      <div className="flex h-screen bg-[#0f0f0f]">
        <Sidebar />
        <SecondarySidebar />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <p className="text-gray-400 text-lg">Movie not found</p>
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
                onClick={() => {
                  if (movie) {
                    router.push(getContentUrl(movie));
                  }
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
                <span className="text-sm">Back to Details</span>
              </button>
              <div>
                <h1 className="text-xl font-semibold text-white">{movie.title}</h1>
                <p className="text-sm text-gray-400 mt-1">
                  {movie.director} • {movie.year} • {movie.runtime}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button 
                onClick={() => setIsShareModalOpen(true)}
                className="px-4 py-2 bg-[#171717] border border-[#2a2a2a] hover:border-[#404040] hover:bg-[#2a2a2a] text-white text-sm rounded-lg transition-colors"
              >
                Share
              </button>
              <button 
                onClick={async () => {
                  if (!movie) {
                    alert('No movie data available');
                    return;
                  }

                  if (movie.id.startsWith('uploaded-') && movie.hasVideoFile && videoUrl) {
                    try {
                      // Download from S3 presigned URL
                      const response = await fetch(videoUrl);
                      if (!response.ok) {
                        throw new Error(`Failed to fetch video: ${response.statusText}`);
                      }
                      
                      const blob = await response.blob();
                      const url = window.URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = movie.videoFileName || `${movie.title.replace(/[^a-z0-9]/gi, '_')}.mp4`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      window.URL.revokeObjectURL(url);
                    } catch (error) {
                      console.error('Error downloading video:', error);
                      alert('Error downloading video. Please try again.');
                    }
                  } else {
                    alert('No video file available for download');
                  }
                }}
                disabled={!movie?.hasVideoFile || !movie?.id.startsWith('uploaded-') || !videoUrl}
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
              previewCut 
                ? previewCut.aspectRatio === '9:16' ? '!aspect-[9/16] !max-w-md' :
                  previewCut.aspectRatio === '1:1' ? '!aspect-[1/1] !max-w-2xl' :
                  ''
                : ''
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
                    key={`video-${movie.id}-${videoUrl ? 'has-url' : 'no-url'}`}
                    ref={videoRef}
                    src={videoUrl || undefined}
                    controls
                    className="w-full h-full object-contain bg-black"
                    style={{ maxHeight: '100%', backgroundColor: '#000000' }}
                    preload="auto"
                    playsInline
                    autoPlay={false}
                    muted={false}
                    crossOrigin="anonymous"
                    onLoadStart={() => {
                      console.log('📹 Video element loadStart event fired');
                      console.log('   video.src:', videoRef.current?.src?.substring(0, 100));
                      console.log('   videoUrl state:', videoUrl?.substring(0, 100));
                    }}
                    onLoadedMetadata={() => {
                      console.log('✅ Video metadata loaded, ready to play');
                      if (videoRef.current) {
                        console.log('Video metadata:', {
                          duration: videoRef.current.duration,
                          videoWidth: videoRef.current.videoWidth,
                          videoHeight: videoRef.current.videoHeight,
                          readyState: videoRef.current.readyState,
                          networkState: videoRef.current.networkState
                        });
                        setIsVideoReady(true);
                      }
                    }}
                    onCanPlay={() => {
                      console.log('✅ Video can play');
                      setIsVideoReady(true);
                    }}
                    onCanPlayThrough={() => {
                      console.log('✅ Video can play through');
                      setIsVideoReady(true);
                    }}
                    onPlay={() => {
                      console.log('▶️ Video started playing');
                      setShowPlayButton(false);
                    }}
                    onPause={() => {
                      console.log('⏸️ Video paused');
                      // Only show play button if video is ready and paused
                      if (isVideoReady) {
                        setShowPlayButton(true);
                      }
                    }}
                    onLoadedData={() => {
                      console.log('✅ Video data loaded successfully');
                      setIsVideoReady(true);
                    }}
                    onWaiting={() => {
                      console.log('⏳ Video waiting for data');
                    }}
                    onStalled={() => {
                      console.log('⚠️ Video stalled');
                    }}
                    onProgress={() => {
                      if (videoRef.current) {
                        const buffered = videoRef.current.buffered;
                        if (buffered.length > 0) {
                          const loaded = (buffered.end(buffered.length - 1) / videoRef.current.duration) * 100;
                          console.log(`📊 Video buffered: ${loaded.toFixed(1)}%`);
                        }
                      }
                    }}
                    onError={async (e) => {
                      const video = e.target as HTMLVideoElement;
                      const error = video.error;
                      console.error('❌ Video error:', {
                        code: error?.code,
                        message: error?.message,
                        videoUrl: videoUrl?.substring(0, 100) + '...',
                        videoSrc: video.src?.substring(0, 100) + '...',
                        fileName: movie.videoFileName,
                        fileExtension: movie.videoFileName?.split('.').pop(),
                        networkState: video.networkState,
                        readyState: video.readyState
                      });
                      
                      // Check error codes
                      if (error) {
                        // For codec/format issues (codes 3 and 4), try to auto-convert
                        if ((error.code === 3 || error.code === 4) && movie.id.startsWith('uploaded-')) {
                          console.log('🔄 Attempting to auto-convert video to web-compatible format...');
                          
                          try {
                            // Get the S3 key from AWS
                            const awsContent = await getContentFromAWS(movie.id);
                            const s3Key = (awsContent as any)?.videoS3Key;
                            
                            if (s3Key) {
                              // Convert the video
                              console.log('  Converting video:', s3Key);
                              const convertResponse = await fetch('/api/video/convert-s3', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ s3Key: s3Key }),
                              });
                              
                              if (convertResponse.ok) {
                                console.log('✅ Video converted successfully, reloading...');
                                // Reload the video URL (it will get a new presigned URL)
                                const newUrl = await getVideoUrlFromS3(s3Key);
                                if (newUrl) {
                                  setVideoUrl(newUrl);
                                  setIsVideoReady(false);
                                  setShowPlayButton(true);
                                  // Force video to reload
                                  setTimeout(() => {
                                    if (videoRef.current) {
                                      videoRef.current.load();
                                      // Wait for video to be ready
                                      const checkReady = () => {
                                        if (videoRef.current && videoRef.current.readyState >= 2) {
                                          setIsVideoReady(true);
                                        } else {
                                          setTimeout(checkReady, 500);
                                        }
                                      };
                                      checkReady();
                                    }
                                  }, 1000);
                                  return; // Don't show error, video should work now
                                }
                              } else {
                                const errorText = await convertResponse.text();
                                console.error('❌ Conversion failed:', errorText);
                              }
                            }
                          } catch (convertError) {
                            console.error('❌ Error during auto-conversion:', convertError);
                          }
                        }
                        
                        let errorMessage = '';
                        switch (error.code) {
                          case 1: // MEDIA_ERR_ABORTED
                            errorMessage = 'Video loading was aborted.';
                            break;
                          case 2: // MEDIA_ERR_NETWORK
                            errorMessage = 'Network error while loading video. Please check your connection.';
                            break;
                          case 3: // MEDIA_ERR_DECODE
                            errorMessage = `Video decode error. The file "${movie.videoFileName}" may be corrupted or use an unsupported codec.`;
                            break;
                          case 4: // MEDIA_ERR_SRC_NOT_SUPPORTED
                            errorMessage = `Video format not supported. The file "${movie.videoFileName}" needs to be converted to MP4 with H.264 video codec and AAC audio codec for web playback.`;
                            break;
                          default:
                            errorMessage = `Video error: ${error.message || 'Unknown error'}`;
                        }
                        
                        // Only show alert for codec/format issues (codes 3 and 4) if conversion didn't work
                        if (error.code === 3 || error.code === 4) {
                          // Wait a bit to see if conversion worked
                          setTimeout(() => {
                            if (video.error && (video.error.code === 3 || video.error.code === 4)) {
                              alert(errorMessage + '\n\nAttempting automatic conversion... Please refresh the page in a moment.');
                            }
                          }, 3000);
                        } else {
                          console.error('Video error (not showing alert):', errorMessage);
                        }
                      }
                    }}
                    onTimeUpdate={() => {
                      // If previewing a cut, loop within the preview range
                      if (previewCut && videoRef.current) {
                        const startSeconds = timeToSeconds(previewCut.start);
                        const endSeconds = timeToSeconds(previewCut.end);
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
                  <p className="text-xs text-gray-600 mt-1">{movie.title}</p>
                </div>
              )}
              
              {/* Auto Subtitles Overlay */}
              {subtitleSettings?.enabled && (
                <div 
                  className={`absolute left-0 right-0 px-4 py-2 pointer-events-none ${
                    subtitleSettings.position === 'top' ? 'top-4' :
                    subtitleSettings.position === 'center' ? 'top-1/2 -translate-y-1/2' :
                    `bottom-${subtitleSettings.height}`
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
            type="movie" 
            contentId={movie?.id}
            videoRef={videoRef}
            onPreviewChange={(preview) => {
              setPreviewCut(preview);
              // Seek video to start time when preview changes
              if (preview && videoRef.current) {
                const startSeconds = timeToSeconds(preview.start);
                videoRef.current.currentTime = startSeconds;
                // Auto-play the preview
                videoRef.current.play().catch(() => {});
              } else if (!preview && videoRef.current) {
                // Stop video when preview is cleared
                videoRef.current.pause();
              }
            }}
            onSubtitlesChange={setSubtitleSettings}
            tags={movie?.tags}
            description={movie?.synopsis}
          />
        </div>
      </main>
      
      {/* Share Modal */}
      {movie && (
        <ShareModal
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
          title={movie.title}
          type="movie"
        />
      )}
    </div>
  );
}

