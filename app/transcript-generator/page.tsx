'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import { getAllContentFromAWS } from '@/lib/aws/client';
import { getVideoUrlFromS3 } from '@/lib/aws/client';

interface DAMContent {
  id: string;
  title: string;
  type: 'movie' | 'tv-series';
  year?: number;
  hasVideoFile?: boolean;
  videoS3Key?: string;
  videoUrl?: string;
  thumbnail?: string;
}

export default function TranscriptGeneratorPage() {
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [transcriptContent, setTranscriptContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showDAMModal, setShowDAMModal] = useState(false);
  const [damContent, setDamContent] = useState<DAMContent[]>([]);
  const [isLoadingDAM, setIsLoadingDAM] = useState(false);
  const [damSearchQuery, setDamSearchQuery] = useState('');
  const [selectedMovie, setSelectedMovie] = useState<DAMContent | null>(null);
  const [movieClips, setMovieClips] = useState<any[]>([]);
  const [isLoadingClips, setIsLoadingClips] = useState(false);
  const [selectedContentName, setSelectedContentName] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = useCallback((file: File) => {
    // Validate file type
    if (!file.type.startsWith('video/')) {
      setError('Please select a video file');
      return;
    }

    setVideoFile(file);
    setError(null);
    setTranscriptContent(null);

    // Create preview URL
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);

    const file = e.dataTransfer.files[0];
    if (file) {
      handleFileSelect(file);
    }
  }, [handleFileSelect]);

  const handleFileInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  }, [handleFileSelect]);

  const handleRemoveFile = useCallback(() => {
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
    }
    setVideoFile(null);
    setVideoUrl(null);
    setTranscriptContent(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [videoUrl]);

  const handleGenerateTranscript = async () => {
    if (!videoFile && !videoUrl) {
      setError('Please select a video file first');
      return;
    }

    // If we have a videoUrl but no videoFile (from DAM), we need to create a File
    let fileToUse = videoFile;
    if (!fileToUse && videoUrl) {
      try {
        const response = await fetch(videoUrl);
        const blob = await response.blob();
        fileToUse = new File([blob], `${selectedContentName || 'video'}.mp4`, { type: 'video/mp4' });
      } catch (err) {
        setError('Failed to prepare video file');
        return;
      }
    }

    setIsGenerating(true);
    setError(null);
    setTranscriptContent(null);

    try {
      const formData = new FormData();
      if (fileToUse) {
        formData.append('videoFile', fileToUse);
      } else {
        setError('No video file available');
        return;
      }

      const response = await fetch('/api/transcribe', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to generate transcript');
      }

      const data = await response.json();
      
      if (data.transcript) {
        // Extract plain text from transcript
        const transcriptText = data.transcript.text || '';
        setTranscriptContent(transcriptText);
      } else {
        throw new Error('No transcript content received from server');
      }
    } catch (err: any) {
      console.error('Error generating transcript:', err);
      setError(err.message || 'Failed to generate transcript. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadTranscript = () => {
    if (!transcriptContent) return;

    const fileName = videoFile 
      ? videoFile.name.replace(/\.[^/.]+$/, '')
      : selectedContentName || 'transcript';
    
    const blob = new Blob([transcriptContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName}_transcript.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Load DAM content when modal opens
  useEffect(() => {
    if (showDAMModal && damContent.length === 0) {
      loadDAMContent();
    }
  }, [showDAMModal]);

  // Load clips when a movie is selected
  useEffect(() => {
    if (selectedMovie) {
      loadClipsForMovie(selectedMovie.id);
    }
  }, [selectedMovie]);

  const loadDAMContent = async () => {
    setIsLoadingDAM(true);
    try {
      const allContent = await getAllContentFromAWS();
      // Load all content - we'll show clips for selected movies
      setDamContent(allContent);
    } catch (error) {
      console.error('Error loading DAM content:', error);
      setError('Failed to load content from DAM');
    } finally {
      setIsLoadingDAM(false);
    }
  };

  const loadClipsForMovie = async (contentId: string) => {
    setIsLoadingClips(true);
    try {
      const response = await fetch(`/api/aws/clips?contentId=${encodeURIComponent(contentId)}`);
      if (response.ok) {
        const clips = await response.json();
        setMovieClips(clips);
      } else {
        setMovieClips([]);
      }
    } catch (error) {
      console.error('Error loading clips:', error);
      setMovieClips([]);
    } finally {
      setIsLoadingClips(false);
    }
  };

  const handleSelectMovie = (content: DAMContent) => {
    setSelectedMovie(content);
    setDamSearchQuery('');
  };

  const handleBackToSearch = () => {
    setSelectedMovie(null);
    setMovieClips([]);
    setDamSearchQuery('');
  };

  const handleSelectClip = async (clip: any) => {
    try {
      setIsLoadingDAM(true);
      setError(null);

      // Get video URL from clip
      let videoUrlToUse: string | null = null;
      
      if (clip.videoS3Keys) {
        // Try to get video from S3 keys
        const primaryRatio = clip.aspectRatio || '16:9';
        const s3Key = clip.videoS3Keys[primaryRatio] || 
                     (clip.availableAspectRatios?.[0] && clip.videoS3Keys[clip.availableAspectRatios[0]]);
        
        if (s3Key) {
          videoUrlToUse = await getVideoUrlFromS3(s3Key);
        }
      }

      // If no clip video, try the main movie video
      if (!videoUrlToUse && selectedMovie?.videoS3Key) {
        videoUrlToUse = await getVideoUrlFromS3(selectedMovie.videoS3Key);
      }

      if (!videoUrlToUse) {
        setError('No video file found for this clip');
        setIsLoadingDAM(false);
        return;
      }

      // Download video to create File object
      const response = await fetch(videoUrlToUse);
      if (!response.ok) {
        throw new Error('Failed to download video');
      }

      const blob = await response.blob();
      const fileName = `${clip.title || selectedMovie?.title || 'clip'}.mp4`;
      const file = new File([blob], fileName, { type: 'video/mp4' });

      setVideoFile(file);
      setVideoUrl(videoUrlToUse);
      setSelectedContentName(clip.title || selectedMovie?.title || '');
      setShowDAMModal(false);
      setSelectedMovie(null);
      setMovieClips([]);
      setTranscriptContent(null);
    } catch (err: any) {
      console.error('Error selecting clip from DAM:', err);
      setError(err.message || 'Failed to load video from DAM');
    } finally {
      setIsLoadingDAM(false);
    }
  };

  const filteredDAMContent = damSearchQuery
    ? damContent.filter(content =>
        content.title.toLowerCase().includes(damSearchQuery.toLowerCase())
      )
    : [];

  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar />
      <SecondarySidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#2a2a2a]">
          <h1 className="text-2xl font-semibold text-white mb-1">Transcript Generator</h1>
          <p className="text-gray-400 text-sm">
            Upload a video file to automatically generate transcript files (.txt)
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 flex items-center justify-center">
          <div className="max-w-4xl w-full space-y-6">
            {/* Upload Section */}
            {!videoFile ? (
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-lg p-12 text-center transition-colors ${
                  isDragging
                    ? 'border-white bg-[#2a2a2a]'
                    : 'border-[#2a2a2a] hover:border-[#404040]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/*"
                  onChange={handleFileInputChange}
                  className="hidden"
                />
                <div className="flex flex-col items-center gap-4">
                  <div className="w-16 h-16 rounded-full bg-[#2a2a2a] flex items-center justify-center">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={1.5}
                      stroke="currentColor"
                      className="w-8 h-8 text-gray-400"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5m0 0l-4.5 4.5m4.5-4.5l4.5 4.5"
                      />
                    </svg>
                  </div>
                  <div>
                    <p className="text-white text-lg font-medium mb-1">
                      Drop your video here or click to browse
                    </p>
                    <p className="text-gray-400 text-sm">
                      Supports MP4, MOV, AVI, and other video formats
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="px-6 py-2.5 bg-[#2a2a2a] text-white rounded-lg hover:bg-[#404040] transition-colors text-sm font-medium border border-[#404040]"
                    >
                      Select Video File
                    </button>
                    <div className="text-gray-500 text-sm">or</div>
                    <button
                      onClick={() => setShowDAMModal(true)}
                      className="px-6 py-2.5 bg-[#2a2a2a] text-white rounded-lg hover:bg-[#404040] transition-colors text-sm font-medium border border-[#404040]"
                    >
                      Select from DAM
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Video Preview */}
                <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex-1 min-w-0">
                      <h3 className="text-white font-medium mb-1 truncate">
                        {selectedContentName || videoFile.name}
                      </h3>
                      {videoFile && (
                        <p className="text-gray-400 text-sm">
                          {(videoFile.size / (1024 * 1024)).toFixed(2)} MB
                        </p>
                      )}
                    </div>
                    <button
                      onClick={handleRemoveFile}
                      className="ml-4 px-3 py-1.5 text-red-400 hover:text-red-300 text-sm transition-colors"
                    >
                      Remove
                    </button>
                  </div>
                  {videoUrl && (
                    <div className="w-full rounded-lg overflow-hidden bg-black">
                      <video
                        src={videoUrl}
                        controls
                        className="w-full max-h-96"
                      />
                    </div>
                  )}
                </div>

                {/* Generate Button */}
                <div className="flex items-center gap-3">
                  <button
                    onClick={handleGenerateTranscript}
                    disabled={isGenerating}
                    className="flex-1 px-6 py-3 bg-[#2a2a2a] text-white rounded-lg hover:bg-[#404040] transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 border border-[#404040]"
                  >
                    {isGenerating ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        <span>Generating Transcript...</span>
                      </>
                    ) : (
                      <>
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={2}
                          stroke="currentColor"
                          className="w-5 h-5"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
                          />
                        </svg>
                        <span>Generate Transcript</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Error Message */}
                {error && (
                  <div className="p-4 bg-red-500/20 border border-red-500/30 rounded-lg text-red-400 text-sm">
                    {error}
                  </div>
                )}

                {/* Transcript Content Preview and Download */}
                {transcriptContent && (
                  <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-white font-medium">Generated Transcript</h3>
                      <button
                        onClick={handleDownloadTranscript}
                        className="px-4 py-2 bg-[#2a2a2a] text-white rounded-lg hover:bg-[#404040] transition-colors text-sm font-medium flex items-center gap-2 border border-[#404040]"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={2}
                          stroke="currentColor"
                          className="w-4 h-4"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5v-9"
                          />
                        </svg>
                        Download Transcript
                      </button>
                    </div>
                    <div className="bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg p-4 max-h-96 overflow-y-auto">
                      <pre className="text-sm text-gray-300 whitespace-pre-wrap font-sans">
                        {transcriptContent}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* DAM Selection Modal */}
            {showDAMModal && (
              <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg w-full max-w-4xl max-h-[80vh] flex flex-col">
                  <div className="px-6 py-4 border-b border-[#2a2a2a] flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {selectedMovie && (
                        <button
                          onClick={handleBackToSearch}
                          className="text-gray-400 hover:text-white transition-colors"
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={2}
                            stroke="currentColor"
                            className="w-5 h-5"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                          </svg>
                        </button>
                      )}
                      <h2 className="text-xl font-semibold text-white">
                        {selectedMovie ? selectedMovie.title : 'Select Video from DAM'}
                      </h2>
                    </div>
                    <button
                      onClick={() => {
                        setShowDAMModal(false);
                        setSelectedMovie(null);
                        setMovieClips([]);
                        setDamSearchQuery('');
                        setIsLoadingDAM(false);
                        setIsLoadingClips(false);
                      }}
                      className="text-gray-400 hover:text-white transition-colors"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={2}
                        stroke="currentColor"
                        className="w-6 h-6"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                  
                  {!selectedMovie ? (
                    <>
                      <div className="px-6 py-4 border-b border-[#2a2a2a]">
                        <input
                          type="text"
                          value={damSearchQuery}
                          onChange={(e) => setDamSearchQuery(e.target.value)}
                          placeholder="Search for a movie or series..."
                          className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#404040]"
                          autoFocus
                        />
                      </div>

                      <div className="flex-1 overflow-y-auto px-6 py-4">
                        {isLoadingDAM ? (
                          <div className="flex items-center justify-center py-12">
                            <div className="w-8 h-8 border-2 border-gray-600 border-t-white rounded-full animate-spin"></div>
                          </div>
                        ) : filteredDAMContent.length === 0 ? (
                          <div className="text-center py-12">
                            <p className="text-gray-400">
                              {damSearchQuery ? 'No videos found matching your search' : 'Start typing to search for a movie or series'}
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {filteredDAMContent.map((content) => (
                              <button
                                key={content.id}
                                onClick={() => handleSelectMovie(content)}
                                className="w-full bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg p-4 hover:border-[#404040] transition-colors text-left flex items-center gap-4"
                              >
                                {content.thumbnail ? (
                                  <img
                                    src={content.thumbnail}
                                    alt={content.title}
                                    className="w-16 h-16 object-cover rounded"
                                  />
                                ) : (
                                  <div className="w-16 h-16 bg-[#2a2a2a] rounded flex items-center justify-center flex-shrink-0">
                                    <svg
                                      xmlns="http://www.w3.org/2000/svg"
                                      fill="none"
                                      viewBox="0 0 24 24"
                                      strokeWidth={2}
                                      stroke="currentColor"
                                      className="w-6 h-6 text-gray-500"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z"
                                      />
                                    </svg>
                                  </div>
                                )}
                                <div className="flex-1 min-w-0">
                                  <h3 className="text-white font-medium mb-1 truncate">{content.title}</h3>
                                  <p className="text-gray-400 text-xs">
                                    {content.type === 'movie' ? 'Movie' : 'TV Series'}
                                    {content.year && ` • ${content.year}`}
                                  </p>
                                </div>
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  strokeWidth={2}
                                  stroke="currentColor"
                                  className="w-5 h-5 text-gray-400 flex-shrink-0"
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                                </svg>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="flex-1 overflow-y-auto px-6 py-4">
                      {isLoadingClips ? (
                        <div className="flex items-center justify-center py-12">
                          <div className="w-8 h-8 border-2 border-gray-600 border-t-white rounded-full animate-spin"></div>
                        </div>
                      ) : movieClips.length === 0 ? (
                        <div className="text-center py-12">
                          <p className="text-gray-400">No clips available for this movie</p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {movieClips.map((clip) => (
                            <button
                              key={clip.id}
                              onClick={() => handleSelectClip(clip)}
                              className="w-full bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg p-4 hover:border-[#404040] transition-colors text-left"
                            >
                              <h3 className="text-white font-medium mb-1">{clip.title}</h3>
                              {clip.description && (
                                <p className="text-gray-400 text-sm mb-2">{clip.description}</p>
                              )}
                              <div className="flex items-center gap-4 text-xs text-gray-500">
                                {clip.startTime && clip.endTime && (
                                  <span>{clip.startTime} - {clip.endTime}</span>
                                )}
                                {clip.size && (
                                  <span className="px-2 py-1 bg-[#2a2a2a] rounded">{clip.size}</span>
                                )}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
