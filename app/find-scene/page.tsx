'use client';

import { useState, useRef, useCallback } from 'react';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import { getVideoFile, getUploadedContent, getClipsForContent } from '@/lib/uploadContent';

interface MatchResult {
  youtubeUrl: string;
  movieTitle: string;
  movieId: string;
  timestamp: string; // Format: "1:23:45"
  confidence: number; // 0-100
  startTime: number; // seconds
  endTime: number; // seconds
}

export default function FindScenePage() {
  const [link, setLink] = useState('');
  const [viewMode, setViewMode] = useState<'search' | 'upload' | 'results'>('search');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const movieVideoRef = useRef<HTMLVideoElement>(null);

  // Helper to convert seconds to time string (HH:MM:SS or MM:SS)
  const secondsToTimeString = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  const handleDownload = async () => {
    if (!matchResult) return;

    setIsDownloading(true);
    try {
      // Get video file from IndexedDB
      const videoFile = await getVideoFile(matchResult.movieId);
      
      if (!videoFile) {
        alert('Video file not found. Please ensure the movie is uploaded.');
        setIsDownloading(false);
        return;
      }

      // Convert times to string format
      const startTimeStr = secondsToTimeString(matchResult.startTime);
      const endTimeStr = secondsToTimeString(matchResult.endTime);

      // Prepare form data
      const formData = new FormData();
      formData.append('videoFile', videoFile, videoFile.name || 'video.mp4');
      formData.append('startTime', startTimeStr);
      formData.append('endTime', endTimeStr);
      formData.append('aspectRatio', '16:9'); // Default to 16:9

      // Call API to extract the clip
      const response = await fetch('/api/video/cut', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: 'Failed to extract clip' }));
        throw new Error(error.details || error.error || 'Failed to extract clip');
      }

      // Check if response is a video file
      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('video')) {
        const text = await response.text();
        throw new Error('Server did not return a video file');
      }

      // Download the file
      const blob = await response.blob();
      if (blob.size === 0) {
        throw new Error('Downloaded file is empty');
      }

      const fileName = `${matchResult.movieTitle.replace(/[^a-z0-9]/gi, '_')}_${startTimeStr.replace(/:/g, '-')}_to_${endTimeStr.replace(/:/g, '-')}.mp4`;
      
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Error downloading clip:', error);
      alert(error instanceof Error ? error.message : 'Error downloading clip. Please try again.');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (link.trim()) {
      setIsSearching(true);
      try {
        // Get all content and clips to send to API
        const allContent = getUploadedContent();
        const allClips: Record<string, any[]> = {};
        allContent.forEach(content => {
          allClips[content.id] = getClipsForContent(content.id);
        });

        const formData = new FormData();
        formData.append('youtubeUrl', link);
        formData.append('contentData', JSON.stringify(allContent));
        formData.append('clipsData', JSON.stringify(allClips));

        const response = await fetch('/api/find-scene', {
          method: 'POST',
          body: formData,
        });

        if (!response.ok) {
          const error = await response.json().catch(() => ({ error: 'Failed to find scene' }));
          throw new Error(error.error || 'Failed to find scene');
        }

        const result: MatchResult = await response.json();
        setMatchResult(result);
        setViewMode('results');
      } catch (error) {
        console.error('Error finding scene:', error);
        alert(error instanceof Error ? error.message : 'Failed to find scene. Please try again.');
      } finally {
        setIsSearching(false);
      }
    }
  };

  const handleFileSelect = useCallback(async (file: File) => {
    // Validate file type
    const validTypes = ['video/mp4', 'video/mpeg', 'video/quicktime', 'video/x-msvideo', 'video/webm'];
    if (!validTypes.includes(file.type)) {
      alert('Please upload a valid video file (MP4, MOV, AVI, etc.)');
      return;
    }

    setUploadedFile(file);
    setIsSearching(true);
    
    try {
      // Get all content and clips to send to API
      const allContent = getUploadedContent();
      const allClips: Record<string, any[]> = {};
      allContent.forEach(content => {
        allClips[content.id] = getClipsForContent(content.id);
      });

      const formData = new FormData();
      formData.append('videoFile', file);
      formData.append('contentData', JSON.stringify(allContent));
      formData.append('clipsData', JSON.stringify(allClips));

      const response = await fetch('/api/find-scene', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: 'Failed to find scene' }));
        throw new Error(error.error || 'Failed to find scene');
      }

      const result: MatchResult = await response.json();
      setMatchResult(result);
      setViewMode('results');
    } catch (error) {
      console.error('Error finding scene:', error);
      alert(error instanceof Error ? error.message : 'Failed to find scene. Please try again.');
    } finally {
      setIsSearching(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    
    const file = e.dataTransfer.files[0];
    if (file) {
      handleFileSelect(file);
    }
  }, [handleFileSelect]);

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleFileInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  }, [handleFileSelect]);

  const handleRemoveFile = useCallback(() => {
    setUploadedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar />
      <SecondarySidebar />
      <main className="flex-1 flex flex-col px-4 overflow-y-auto items-center justify-center">
        <div className="w-full max-w-3xl flex flex-col items-center">
          {isSearching ? (
            <div className="flex flex-col items-center gap-4">
              <div className="w-8 h-8 border-2 border-gray-600 border-t-white rounded-full animate-spin"></div>
              <p className="text-gray-400 text-sm">Analyzing clip and searching for match...</p>
            </div>
          ) : viewMode === 'results' && matchResult ? (
            <div className="w-full max-w-6xl space-y-6">
              {/* Header */}
              <div className="flex items-center justify-between">
                <button
                  onClick={() => {
                    setViewMode('search');
                    setMatchResult(null);
                    setLink('');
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
                  <span className="text-sm">Back</span>
                </button>
                <div className="text-sm text-gray-400">
                  <span className="text-white font-medium">{matchResult.confidence}%</span> match confidence
                </div>
              </div>

              {/* Results Header */}
              <div>
                <h2 className="text-2xl font-semibold text-white mb-2">Match Found</h2>
                <p className="text-gray-400">
                  Scene found in <span className="text-white">{matchResult.movieTitle}</span>
                </p>
              </div>

              {/* Video Comparison */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Source Clip */}
                <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg overflow-hidden hover:border-[#404040] transition-colors">
                  <div className="p-3 border-b border-[#2a2a2a]">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-300">Source Clip</span>
                      <span className="text-xs text-gray-500">YouTube</span>
                    </div>
                  </div>
                  <div className="relative w-full aspect-[16/9] bg-gradient-to-br from-[#2a2a2a] to-[#1a1a1a]">
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="text-center">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 24 24"
                          className="w-12 h-12 text-gray-600 mx-auto mb-2"
                        >
                          <path
                            fill="currentColor"
                            d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"
                          />
                        </svg>
                        <p className="text-xs text-gray-500">Low Quality</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Matched Scene */}
                <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg overflow-hidden hover:border-[#404040] transition-colors">
                  <div className="p-3 border-b border-[#2a2a2a]">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-300">Matched Scene</span>
                      <span className="text-xs text-gray-500">HD Quality</span>
                    </div>
                  </div>
                  <div className="relative w-full aspect-[16/9] bg-gradient-to-br from-[#2a2a2a] to-[#1a1a1a]">
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="text-center">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          className="w-12 h-12 text-gray-600 mx-auto mb-2"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.986V5.653z" />
                        </svg>
                        <p className="text-xs text-gray-500">{matchResult.movieTitle}</p>
                      </div>
                    </div>
                    <div className="absolute bottom-2 left-2 bg-black/70 px-2 py-1 rounded text-xs text-white">
                      {matchResult.timestamp}
                    </div>
                  </div>
                </div>
              </div>

              {/* Info */}
              <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-6 text-sm">
                    <div>
                      <span className="text-gray-400">Found at: </span>
                      <span className="text-white font-mono">{matchResult.timestamp}</span>
                    </div>
                    <div>
                      <span className="text-gray-400">Duration: </span>
                      <span className="text-white">{Math.round((matchResult.endTime - matchResult.startTime) / 60)} min</span>
                    </div>
                  </div>
                  <button
                    onClick={handleDownload}
                    disabled={isDownloading}
                    className="px-4 py-2 bg-white text-black rounded-md text-sm font-medium hover:bg-gray-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isDownloading ? 'Downloading...' : 'Download'}
                  </button>
                </div>
              </div>
            </div>
          ) : viewMode === 'search' ? (
            <>
              <h1 className="text-4xl font-semibold text-center mb-12 text-white">
                Search for a scene
              </h1>
              <div className="w-full space-y-4">
                <form onSubmit={handleSubmit} className="w-full">
                  <div className="relative">
                    <input
                      type="text"
                      value={link}
                      onChange={(e) => setLink(e.target.value)}
                      placeholder="Paste a link to find the scene"
                      className="w-full px-4 py-3.5 pl-12 pr-12 bg-[#171717] border border-[#2a2a2a] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#404040] focus:ring-1 focus:ring-[#404040] transition-colors"
                    />
                    <div className="absolute left-4 top-1/2 -translate-y-1/2">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={1.5}
                        stroke="currentColor"
                        className="w-5 h-5 text-gray-400"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
                        />
                      </svg>
                    </div>
                    {link && (
                      <button
                        type="submit"
                        className="absolute right-3 top-1/2 -translate-y-1/2 px-4 py-1.5 bg-white text-black rounded-md text-sm font-medium hover:bg-gray-100 transition-colors"
                      >
                        Search
                      </button>
                    )}
                  </div>
                </form>
                <div className="text-center">
                  <button
                    onClick={() => setViewMode('upload')}
                    className="text-gray-400 hover:text-white transition-colors text-sm underline"
                  >
                    Upload scene
                  </button>
                </div>
              </div>
            </>
          ) : viewMode === 'upload' ? (
            <>
              <button
                onClick={() => {
                  setViewMode('search');
                  setUploadedFile(null);
                  if (fileInputRef.current) {
                    fileInputRef.current.value = '';
                  }
                }}
                className="self-start mb-6 flex items-center gap-2 text-gray-400 hover:text-white transition-colors"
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
                <span className="text-sm">Back</span>
              </button>
              <h1 className="text-4xl font-semibold text-center mb-12 text-white">
                Upload scene
              </h1>
              <div className="w-full">
                {uploadedFile ? (
                  <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-blue-600/20 rounded-lg flex items-center justify-center">
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={1.5}
                            stroke="currentColor"
                            className="w-6 h-6 text-blue-400"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="m15.75 10.5 4.72-4.72a.75.75 0 0 1 1.28.53v11.38a.75.75 0 0 1-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 0 0 2.25-2.25V9a2.25 2.25 0 0 0-2.25-2.25h-9A2.25 2.25 0 0 0 2.25 9v7.5A2.25 2.25 0 0 0 4.5 18.75Z" />
                          </svg>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-white">{uploadedFile.name}</p>
                          <p className="text-xs text-gray-400">
                            {(uploadedFile.size / (1024 * 1024)).toFixed(2)} MB
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={handleRemoveFile}
                        className="text-gray-400 hover:text-white transition-colors"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          className="w-5 h-5"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                    <div className="text-sm text-gray-400">
                      Processing file to find matching scene...
                    </div>
                  </div>
                ) : (
                  <div
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    className={`border-2 border-dashed rounded-lg p-12 text-center transition-colors ${
                      isDragging
                        ? 'border-blue-500 bg-blue-500/10'
                        : 'border-[#2a2a2a] bg-[#171717] hover:border-[#404040]'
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
                      <div className="w-16 h-16 bg-[#2a2a2a] rounded-lg flex items-center justify-center">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          className="w-8 h-8 text-gray-400"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5m0 0l-4.5 4.5m4.5-4.5l4.5 4.5" />
                        </svg>
                      </div>
                      <div>
                        <p className="text-white font-medium mb-1">
                          Drag and drop your video file here
                        </p>
                        <p className="text-gray-400 text-sm mb-4">
                          or click to browse
                        </p>
                        <button
                          onClick={() => fileInputRef.current?.click()}
                          className="px-4 py-2 bg-white text-black rounded-md text-sm font-medium hover:bg-gray-100 transition-colors"
                        >
                          Choose File
                        </button>
                      </div>
                      <p className="text-xs text-gray-500 mt-2">
                        Supports MP4, MOV, AVI, WebM and other video formats
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </main>
    </div>
  );
}

