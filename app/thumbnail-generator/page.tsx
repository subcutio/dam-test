'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import { getAllContentFromAWS, getClipsFromAWS, getVideoUrlFromS3 } from '@/lib/aws/client';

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

export default function ThumbnailGeneratorPage() {
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [selectedTimestamp, setSelectedTimestamp] = useState<number>(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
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
  const videoRef = useRef<HTMLVideoElement>(null);

  const handleFileSelect = useCallback((file: File) => {
    // Validate file type
    if (!file.type.startsWith('video/')) {
      setError('Please select a video file');
      return;
    }

    setVideoFile(file);
    setError(null);
    setThumbnailUrl(null);
    setSelectedTimestamp(0);

    // Create preview URL
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
  }, []);

  const handleVideoLoadedMetadata = useCallback(() => {
    if (videoRef.current) {
      const duration = videoRef.current.duration;
      setVideoDuration(duration);
      // Set initial timestamp to middle of video
      setSelectedTimestamp(duration / 2);
      videoRef.current.currentTime = duration / 2;
    }
  }, []);

  const handleVideoTimeUpdate = useCallback(() => {
    if (videoRef.current) {
      setSelectedTimestamp(videoRef.current.currentTime);
    }
  }, []);

  const handleSeekToTime = useCallback((time: number) => {
    if (videoRef.current) {
      const clampedTime = Math.max(0, Math.min(time, videoDuration));
      videoRef.current.currentTime = clampedTime;
      setSelectedTimestamp(clampedTime);
    }
  }, [videoDuration]);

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
    setThumbnailUrl(null);
    setVideoDuration(0);
    setSelectedTimestamp(0);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [videoUrl]);

  const handleGenerateThumbnail = async () => {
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
    setThumbnailUrl(null);

    try {
      const formData = new FormData();
      if (fileToUse) {
        formData.append('videoFile', fileToUse);
      } else {
        setError('No video file available');
        return;
      }
      formData.append('timestamp', selectedTimestamp.toString());

      const response = await fetch('/api/thumbnail/extract', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to generate thumbnail');
      }

      const data = await response.json();
      
      if (data.thumbnail) {
        setThumbnailUrl(data.thumbnail);
      } else {
        throw new Error('No thumbnail received from server');
      }
    } catch (err: any) {
      console.error('Error generating thumbnail:', err);
      setError(err.message || 'Failed to generate thumbnail. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadThumbnail = () => {
    if (!thumbnailUrl) return;

    const fileName = videoFile 
      ? videoFile.name.replace(/\.[^/.]+$/, '')
      : selectedContentName || 'thumbnail';
    
    // Convert data URL to blob
    fetch(thumbnailUrl)
      .then(res => res.blob())
      .then(blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${fileName}_thumbnail.jpg`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      });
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
      const clips = await getClipsFromAWS(contentId);
      setMovieClips(clips);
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
      setThumbnailUrl(null);
    } catch (err: any) {
      console.error('Error selecting clip from DAM:', err);
      setError(err.message || 'Failed to load video from DAM');
    } finally {
      setIsLoadingDAM(false);
    }
  };

  const formatTime = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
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
          <h1 className="text-2xl font-semibold text-white mb-1">Thumbnail Generator</h1>
          <p className="text-gray-400 text-sm">
            Upload a video file to extract thumbnail images at specific timestamps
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
                          {videoDuration > 0 && ` • ${formatTime(videoDuration)}`}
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
                    <div className="w-full rounded-lg overflow-hidden bg-black mb-4">
                      <video
                        ref={videoRef}
                        src={videoUrl}
                        controls
                        className="w-full max-h-96"
                        onLoadedMetadata={handleVideoLoadedMetadata}
                        onTimeUpdate={handleVideoTimeUpdate}
                      />
                    </div>
                  )}

                  {/* Timestamp Selector */}
                  {videoDuration > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="text-white text-sm font-medium">
                          Select Timestamp
                        </label>
                        <span className="text-gray-400 text-sm">
                          {formatTime(selectedTimestamp)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max={videoDuration}
                        step="0.1"
                        value={selectedTimestamp}
                        onChange={(e) => handleSeekToTime(parseFloat(e.target.value))}
                        className="w-full h-2 bg-[#2a2a2a] rounded-lg appearance-none cursor-pointer accent-white"
                      />
                      <div className="flex items-center justify-between text-xs text-gray-500">
                        <span>{formatTime(0)}</span>
                        <span>{formatTime(videoDuration)}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Generate Button */}
                <div className="flex items-center gap-3">
                  <button
                    onClick={handleGenerateThumbnail}
                    disabled={isGenerating || videoDuration === 0}
                    className="flex-1 px-6 py-3 bg-[#2a2a2a] text-white rounded-lg hover:bg-[#404040] transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 border border-[#404040]"
                  >
                    {isGenerating ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        <span>Generating Thumbnail...</span>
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
                            d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z"
                          />
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z"
                          />
                        </svg>
                        <span>Generate Thumbnail</span>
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

                {/* Thumbnail Preview and Download */}
                {thumbnailUrl && (
                  <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-white font-medium">Generated Thumbnail</h3>
                      <button
                        onClick={handleDownloadThumbnail}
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
                        Download Thumbnail
                      </button>
                    </div>
                    <div className="bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg p-4 flex items-center justify-center">
                      <img
                        src={thumbnailUrl}
                        alt="Generated thumbnail"
                        className="max-w-full max-h-96 rounded-lg"
                      />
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
                                <p className="text-gray-400 text-sm mb-2 line-clamp-2">{clip.description}</p>
                              )}
                              <div className="flex items-center gap-2 text-xs text-gray-500">
                                {clip.startTime && clip.endTime && (
                                  <span>{clip.startTime} - {clip.endTime}</span>
                                )}
                                {clip.aspectRatio && (
                                  <span className="bg-[#2a2a2a] px-2 py-0.5 rounded-full text-xs text-gray-300">
                                    {clip.aspectRatio}
                                  </span>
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
