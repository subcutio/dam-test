'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import { getAllContentFromAWS } from '@/lib/aws/client';
import { getPosterUrlFromS3 } from '@/lib/aws/client';

interface DAMContent {
  id: string;
  title: string;
  type: 'movie' | 'tv-series';
  year?: number;
  thumbnail?: string;
}

type ResizeMode = 'aspect-ratio' | 'dimensions' | 'custom';

export default function SmartResizerPage() {
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [resizeMode, setResizeMode] = useState<ResizeMode>('aspect-ratio');
  const [aspectRatio, setAspectRatio] = useState<string>('16:9');
  const [width, setWidth] = useState<string>('');
  const [height, setHeight] = useState<string>('');
  const [maintainAspectRatio, setMaintainAspectRatio] = useState<boolean>(true);
  const [quality, setQuality] = useState<number>(90);
  const [isResizing, setIsResizing] = useState(false);
  const [resizedUrl, setResizedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showDAMModal, setShowDAMModal] = useState(false);
  const [damContent, setDamContent] = useState<DAMContent[]>([]);
  const [isLoadingDAM, setIsLoadingDAM] = useState(false);
  const [damSearchQuery, setDamSearchQuery] = useState('');
  const [selectedContentName, setSelectedContentName] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = useCallback((file: File) => {
    // Validate file type
    if (!file.type.startsWith('image/')) {
      setError('Please select an image file');
      return;
    }

    setImageFile(file);
    setError(null);
    setResizedUrl(null);

    // Create preview URL
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setSelectedContentName(file.name);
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
    if (imageUrl) {
      URL.revokeObjectURL(imageUrl);
    }
    setImageFile(null);
    setImageUrl(null);
    setResizedUrl(null);
    setError(null);
    setSelectedContentName('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [imageUrl]);

  const handleResize = async () => {
    if (!imageFile) {
      setError('Please select an image file first');
      return;
    }

    // Validate inputs based on mode
    if (resizeMode === 'dimensions') {
      if (!width && !height) {
        setError('Please enter at least width or height');
        return;
      }
      if (width && parseInt(width) <= 0) {
        setError('Width must be greater than 0');
        return;
      }
      if (height && parseInt(height) <= 0) {
        setError('Height must be greater than 0');
        return;
      }
    }

    setIsResizing(true);
    setError(null);
    setResizedUrl(null);

    try {
      const formData = new FormData();
      formData.append('imageFile', imageFile);
      
      if (resizeMode === 'aspect-ratio') {
        formData.append('aspectRatio', aspectRatio);
        if (width) {
          formData.append('width', width);
        }
      } else if (resizeMode === 'dimensions') {
        if (width) formData.append('width', width);
        if (height) formData.append('height', height);
        formData.append('maintainAspectRatio', maintainAspectRatio.toString());
      }
      
      formData.append('quality', quality.toString());

      const response = await fetch('/api/smart-resize', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to resize image');
      }

      const data = await response.json();
      
      if (data.image) {
        setResizedUrl(data.image);
      } else {
        throw new Error('No resized image received from server');
      }
    } catch (err: any) {
      console.error('Error resizing image:', err);
      setError(err.message || 'Failed to resize image. Please try again.');
    } finally {
      setIsResizing(false);
    }
  };

  const handleDownloadResized = () => {
    if (!resizedUrl || !imageFile) return;

    const fileName = imageFile.name.replace(/\.[^/.]+$/, '');
    const extension = imageFile.name.split('.').pop() || 'jpg';
    
    // Convert data URL to blob
    fetch(resizedUrl)
      .then(res => res.blob())
      .then(blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${fileName}_resized.${extension}`;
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

  const handleSelectFromDAM = async (content: DAMContent) => {
    try {
      setIsLoadingDAM(true);
      setError(null);

      if (!content.thumbnail) {
        setError('No thumbnail available for this content');
        setIsLoadingDAM(false);
        return;
      }

      // Get poster URL from S3 if it's an S3 key
      let imageUrlToUse: string | null = null;
      
      if (content.thumbnail.startsWith('posters/')) {
        imageUrlToUse = await getPosterUrlFromS3(content.thumbnail);
      } else {
        imageUrlToUse = content.thumbnail;
      }

      if (!imageUrlToUse) {
        setError('Failed to load image from DAM');
        setIsLoadingDAM(false);
        return;
      }

      // Download image to create File object
      const response = await fetch(imageUrlToUse);
      if (!response.ok) {
        throw new Error('Failed to download image');
      }

      const blob = await response.blob();
      const fileName = `${content.title}_poster.jpg`;
      const file = new File([blob], fileName, { type: 'image/jpeg' });

      setImageFile(file);
      setImageUrl(imageUrlToUse);
      setSelectedContentName(content.title);
      setShowDAMModal(false);
      setResizedUrl(null);
    } catch (err: any) {
      console.error('Error selecting image from DAM:', err);
      setError(err.message || 'Failed to load image from DAM');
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
          <h1 className="text-2xl font-semibold text-white mb-1">Smart Resizer</h1>
          <p className="text-gray-400 text-sm">
            Intelligently resize images with aspect ratio preservation and smart cropping
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 flex items-center justify-center">
          <div className="max-w-4xl w-full space-y-6">
            {/* Upload Section */}
            {!imageFile ? (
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
                  accept="image/*"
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
                      Drop your image here or click to browse
                    </p>
                    <p className="text-gray-400 text-sm">
                      Supports JPG, PNG, and other image formats
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="px-6 py-2.5 bg-[#2a2a2a] text-white rounded-lg hover:bg-[#404040] transition-colors text-sm font-medium border border-[#404040]"
                    >
                      Select Image File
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
                {/* Image Preview */}
                <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex-1 min-w-0">
                      <h3 className="text-white font-medium mb-1 truncate">
                        {selectedContentName || imageFile.name}
                      </h3>
                      {imageFile && (
                        <p className="text-gray-400 text-sm">
                          {(imageFile.size / (1024 * 1024)).toFixed(2)} MB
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
                  {imageUrl && (
                    <div className="w-full rounded-lg overflow-hidden bg-black mb-4 flex items-center justify-center">
                      <img
                        src={imageUrl}
                        alt="Preview"
                        className="max-w-full max-h-96 rounded-lg"
                      />
                    </div>
                  )}

                  {/* Resize Options */}
                  <div className="space-y-4">
                    {/* Resize Mode Selection */}
                    <div>
                      <label className="block text-white text-sm font-medium mb-2">
                        Resize Mode
                      </label>
                      <div className="flex gap-3">
                        <button
                          onClick={() => setResizeMode('aspect-ratio')}
                          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                            resizeMode === 'aspect-ratio'
                              ? 'bg-[#2a2a2a] text-white border border-[#404040]'
                              : 'bg-[#0f0f0f] text-gray-400 border border-[#2a2a2a] hover:border-[#404040]'
                          }`}
                        >
                          Aspect Ratio
                        </button>
                        <button
                          onClick={() => setResizeMode('dimensions')}
                          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                            resizeMode === 'dimensions'
                              ? 'bg-[#2a2a2a] text-white border border-[#404040]'
                              : 'bg-[#0f0f0f] text-gray-400 border border-[#2a2a2a] hover:border-[#404040]'
                          }`}
                        >
                          Custom Dimensions
                        </button>
                      </div>
                    </div>

                    {/* Aspect Ratio Options */}
                    {resizeMode === 'aspect-ratio' && (
                      <div className="space-y-3">
                        <div>
                          <label className="block text-white text-sm font-medium mb-2">
                            Aspect Ratio
                          </label>
                          <select
                            value={aspectRatio}
                            onChange={(e) => setAspectRatio(e.target.value)}
                            className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
                          >
                            <option value="16:9">16:9 (Landscape)</option>
                            <option value="9:16">9:16 (Portrait)</option>
                            <option value="1:1">1:1 (Square)</option>
                            <option value="4:5">4:5 (Portrait)</option>
                            <option value="4:3">4:3 (Classic)</option>
                            <option value="21:9">21:9 (Ultrawide)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-white text-sm font-medium mb-2">
                            Target Width (optional)
                          </label>
                          <input
                            type="number"
                            value={width}
                            onChange={(e) => setWidth(e.target.value)}
                            placeholder="e.g., 1920"
                            className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#404040]"
                          />
                        </div>
                      </div>
                    )}

                    {/* Custom Dimensions */}
                    {resizeMode === 'dimensions' && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-white text-sm font-medium mb-2">
                              Width (px)
                            </label>
                            <input
                              type="number"
                              value={width}
                              onChange={(e) => setWidth(e.target.value)}
                              placeholder="e.g., 1920"
                              className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#404040]"
                            />
                          </div>
                          <div>
                            <label className="block text-white text-sm font-medium mb-2">
                              Height (px)
                            </label>
                            <input
                              type="number"
                              value={height}
                              onChange={(e) => setHeight(e.target.value)}
                              placeholder="e.g., 1080"
                              className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#404040]"
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            id="maintainAspect"
                            checked={maintainAspectRatio}
                            onChange={(e) => setMaintainAspectRatio(e.target.checked)}
                            className="w-4 h-4 rounded bg-[#0f0f0f] border-[#2a2a2a] text-white focus:ring-0"
                          />
                          <label htmlFor="maintainAspect" className="text-white text-sm">
                            Maintain aspect ratio (pad if needed)
                          </label>
                        </div>
                      </div>
                    )}

                    {/* Quality Slider */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="text-white text-sm font-medium">
                          Quality
                        </label>
                        <span className="text-gray-400 text-sm">
                          {quality}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="50"
                        max="100"
                        step="5"
                        value={quality}
                        onChange={(e) => setQuality(parseInt(e.target.value))}
                        className="w-full h-2 bg-[#2a2a2a] rounded-lg appearance-none cursor-pointer accent-white"
                      />
                      <div className="flex items-center justify-between text-xs text-gray-500">
                        <span>Lower (50%)</span>
                        <span>Higher (100%)</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Resize Button */}
                <div className="flex items-center gap-3">
                  <button
                    onClick={handleResize}
                    disabled={isResizing}
                    className="flex-1 px-6 py-3 bg-[#2a2a2a] text-white rounded-lg hover:bg-[#404040] transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 border border-[#404040]"
                  >
                    {isResizing ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        <span>Resizing Image...</span>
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
                            d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15"
                          />
                        </svg>
                        <span>Resize Image</span>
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

                {/* Resized Image Preview and Download */}
                {resizedUrl && (
                  <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-white font-medium">Resized Image</h3>
                      <button
                        onClick={handleDownloadResized}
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
                        Download Resized Image
                      </button>
                    </div>
                    <div className="bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg p-4 flex items-center justify-center">
                      <img
                        src={resizedUrl}
                        alt="Resized image"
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
                    <h2 className="text-xl font-semibold text-white">
                      Select Image from DAM
                    </h2>
                    <button
                      onClick={() => {
                        setShowDAMModal(false);
                        setDamSearchQuery('');
                        setIsLoadingDAM(false);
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
                          {damSearchQuery ? 'No content found matching your search' : 'Start typing to search for a movie or series'}
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                        {filteredDAMContent.map((content) => (
                          <button
                            key={content.id}
                            onClick={() => handleSelectFromDAM(content)}
                            className="bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg p-4 hover:border-[#404040] transition-colors text-left"
                          >
                            {content.thumbnail ? (
                              <img
                                src={content.thumbnail}
                                alt={content.title}
                                className="w-full h-32 object-cover rounded mb-2"
                              />
                            ) : (
                              <div className="w-full h-32 bg-[#2a2a2a] rounded mb-2 flex items-center justify-center">
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  strokeWidth={2}
                                  stroke="currentColor"
                                  className="w-8 h-8 text-gray-500"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-6.364-6.364l2.909-2.909m0 0l2.909 2.909-2.909 2.909M6.75 12.75l-2.909 2.909m0 0l2.909 2.909 2.909-2.909"
                                  />
                                </svg>
                              </div>
                            )}
                            <h3 className="text-white font-medium text-sm mb-1 truncate">{content.title}</h3>
                            <p className="text-gray-400 text-xs">
                              {content.type === 'movie' ? 'Movie' : 'TV Series'}
                              {content.year && ` • ${content.year}`}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
