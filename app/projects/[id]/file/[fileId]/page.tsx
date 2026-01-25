'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState, useRef } from 'react';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import ShareModal from '@/components/ShareModal';
import VideoToolsPanel from '@/components/VideoToolsPanel';
import { ProjectFile } from '@/data/mockProjects';

export default function ProjectFilePlayerPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params?.id as string;
  const fileId = params?.fileId as string;
  const [file, setFile] = useState<ProjectFile | null>(null);
  const [project, setProject] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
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

  // Helper function to find file in project structure
  const findFileInProject = (files: ProjectFile[], targetId: string): ProjectFile | null => {
    for (const f of files) {
      if (f.id === targetId) {
        return f;
      }
      if (f.children) {
        const found = findFileInProject(f.children, targetId);
        if (found) return found;
      }
    }
    return null;
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!projectId || !fileId) {
      setIsLoading(false);
      return;
    }
    
    setIsLoading(true);
    
    const loadFile = async () => {
      try {
        // Load project
        const projectResponse = await fetch(`/api/projects?id=${encodeURIComponent(projectId)}`);
        if (!projectResponse.ok) {
          console.error('Failed to load project');
          setIsLoading(false);
          return;
        }
        
        const projectData = await projectResponse.json();
        setProject(projectData);
        
        // Find the file in the project structure
        const foundFile = findFileInProject(projectData.files || [], fileId);
        
        if (!foundFile) {
          console.error('File not found in project');
          setIsLoading(false);
          return;
        }
        
        if (foundFile.type !== 'video') {
          alert('This file is not a video');
          router.push(`/projects/${projectId}`);
          return;
        }
        
        setFile(foundFile);
        
        // Set video URL
        if (foundFile.url) {
          setVideoUrl(foundFile.url);
        }
        
        setIsLoading(false);
      } catch (error) {
        console.error('Error loading file:', error);
        setIsLoading(false);
      }
    };
    
    loadFile();
  }, [projectId, fileId, router]);

  // Handle subtitle display
  useEffect(() => {
    if (!subtitleSettings || !subtitleSettings.enabled || !videoRef.current) {
      setCurrentSubtitle('');
      return;
    }

    const video = videoRef.current;
    const updateSubtitle = () => {
      // This would normally check subtitle entries, but for now we'll keep it simple
      // The VideoToolsPanel handles subtitle generation and display
    };

    video.addEventListener('timeupdate', updateSubtitle);
    return () => video.removeEventListener('timeupdate', updateSubtitle);
  }, [subtitleSettings]);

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

  if (!file || !project) {
    return (
      <div className="flex h-screen bg-[#0f0f0f]">
        <Sidebar />
        <SecondarySidebar />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <p className="text-gray-400 text-lg">File not found</p>
            <button
              onClick={() => router.push(`/projects/${projectId}`)}
              className="mt-4 text-blue-400 hover:text-blue-300"
            >
              Back to project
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
                onClick={() => router.push(`/projects/${projectId}`)}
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
                <span className="text-sm">Back to {project.name}</span>
              </button>
              <div>
                <h1 className="text-xl font-semibold text-white">{file.name}</h1>
                <p className="text-sm text-gray-400 mt-1">
                  From <button onClick={() => router.push(`/projects/${projectId}`)} className="text-blue-400 hover:text-blue-300">{project.name}</button>
                  {file.size && (
                    <> • {formatFileSize(file.size)}</>
                  )}
                  {file.uploadedAt && (
                    <> • {formatDate(file.uploadedAt)}</>
                  )}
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
                  if (!file || !videoUrl) {
                    alert('No video file available');
                    return;
                  }

                  try {
                    const response = await fetch(videoUrl);
                    if (!response.ok) {
                      throw new Error(`Failed to fetch video: ${response.statusText}`);
                    }
                    
                    const blob = await response.blob();
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = file.name || 'video.mp4';
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    window.URL.revokeObjectURL(url);
                  } catch (error) {
                    console.error('Error downloading video:', error);
                    alert('Error downloading video. Please try again.');
                  }
                }}
                disabled={!videoUrl}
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
            <div className="w-full bg-gradient-to-br from-[#2a2a2a] to-[#1a1a1a] rounded-lg overflow-hidden flex items-center justify-center border border-[#2a2a2a] mx-6 aspect-[16/9] max-w-7xl relative">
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
                            } catch (error) {
                              console.error('Error playing video:', error);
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
                      key={`file-${file.id}-${videoUrl ? 'has-url' : 'no-url'}`}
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
                      onLoadedMetadata={(e) => {
                        const video = e.currentTarget;
                        setIsVideoReady(true);
                        if (previewCut) {
                          const startSeconds = parseTimeToSeconds(previewCut.start);
                          if (isFinite(startSeconds) && startSeconds >= 0) {
                            video.currentTime = startSeconds;
                          }
                        }
                      }}
                      onCanPlay={() => {
                        setIsVideoReady(true);
                      }}
                      onPlay={() => {
                        setShowPlayButton(false);
                      }}
                      onPause={() => {
                        // Don't show play button on pause, let native controls handle it
                      }}
                    />
                    {/* Subtitle Overlay */}
                    {currentSubtitle && subtitleSettings && subtitleSettings.enabled && (
                      <div
                        className="absolute z-10 pointer-events-none"
                        style={{
                          left: '50%',
                          transform: 'translateX(-50%)',
                          bottom: subtitleSettings.position === 'bottom' ? `${subtitleSettings.height}%` : 
                                  subtitleSettings.position === 'top' ? 'auto' : '50%',
                          top: subtitleSettings.position === 'top' ? `${subtitleSettings.height}%` : 
                               subtitleSettings.position === 'center' ? '50%' : 'auto',
                          width: '90%',
                          textAlign: 'center',
                          color: subtitleSettings.textColor,
                          fontSize: subtitleSettings.fontSize === 'small' ? '14px' : 
                                   subtitleSettings.fontSize === 'large' ? '24px' : '18px',
                          fontFamily: subtitleSettings.fontFamily === 'sans' ? 'sans-serif' :
                                     subtitleSettings.fontFamily === 'serif' ? 'serif' :
                                     subtitleSettings.fontFamily === 'mono' ? 'monospace' : 'inherit',
                          fontWeight: subtitleSettings.style === 'bold' ? 'bold' : 'normal',
                          textShadow: subtitleSettings.style === 'outline' ? 
                            `-${subtitleSettings.strokeWidth}px -${subtitleSettings.strokeWidth}px 0 ${subtitleSettings.strokeColor},
                             ${subtitleSettings.strokeWidth}px -${subtitleSettings.strokeWidth}px 0 ${subtitleSettings.strokeColor},
                             -${subtitleSettings.strokeWidth}px ${subtitleSettings.strokeWidth}px 0 ${subtitleSettings.strokeColor},
                             ${subtitleSettings.strokeWidth}px ${subtitleSettings.strokeWidth}px 0 ${subtitleSettings.strokeColor}` : 'none',
                          backgroundColor: subtitleSettings.backgroundColor && subtitleSettings.backgroundOpacity > 0 ?
                            `${subtitleSettings.backgroundColor}${Math.round(subtitleSettings.backgroundOpacity * 255 / 100).toString(16).padStart(2, '0')}` : 'transparent',
                          padding: '8px 16px',
                          borderRadius: '4px',
                        }}
                      >
                        {currentSubtitle}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-gray-400">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={1.5}
                    stroke="currentColor"
                    className="w-16 h-16 mb-4"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z" />
                  </svg>
                  <p>Video not available</p>
                </div>
              )}
            </div>
          </div>
          
          {/* Video Tools Panel */}
          <VideoToolsPanel
            type="movie"
            onPreviewChange={setPreviewCut}
            onSubtitlesChange={setSubtitleSettings}
            videoRef={videoRef}
            contentId={file.id}
          />
        </div>

        {/* Share Modal */}
        <ShareModal
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
          title={file.name}
          type="project"
        />
      </main>
    </div>
  );
}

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

function formatFileSize(bytes?: number) {
  if (!bytes) return 'Unknown size';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

function formatDate(dateString: string) {
  return new Date(dateString).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

