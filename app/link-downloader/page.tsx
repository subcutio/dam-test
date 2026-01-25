'use client';

import { useState, useRef, useCallback } from 'react';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';

export default function LinkDownloaderPage() {
  const [url, setUrl] = useState<string>('');
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewType, setPreviewType] = useState<'image' | 'video' | null>(null);
  const urlInputRef = useRef<HTMLInputElement>(null);

  const handleUrlChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const newUrl = e.target.value;
    setUrl(newUrl);
    setError(null);
    setSuccess(null);
    setPreviewUrl(null);
    setPreviewType(null);

    // Try to preview if it's an image or video URL
    if (newUrl) {
      try {
        const urlObj = new URL(newUrl);
        const pathname = urlObj.pathname.toLowerCase();
        const isImage = /\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(pathname);
        const isVideo = /\.(mp4|webm|ogg|mov|avi)$/i.test(pathname);
        
        if (isImage) {
          setPreviewType('image');
          setPreviewUrl(newUrl);
        } else if (isVideo) {
          setPreviewType('video');
          setPreviewUrl(newUrl);
        }
      } catch {
        // Invalid URL, ignore preview
      }
    }
  }, []);

  const handleDownload = async () => {
    if (!url.trim()) {
      setError('Please enter a URL');
      return;
    }

    // Validate URL format
    try {
      new URL(url);
    } catch {
      setError('Please enter a valid URL');
      return;
    }

    setIsDownloading(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch('/api/download-link', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ url }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to download file');
      }

      // Get filename from Content-Disposition header
      const contentDisposition = response.headers.get('content-disposition');
      let filename = 'download';
      if (contentDisposition) {
        const filenameMatch = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
        if (filenameMatch && filenameMatch[1]) {
          filename = filenameMatch[1].replace(/['"]/g, '');
        }
      } else {
        // Extract from URL
        try {
          const urlObj = new URL(url);
          const urlFilename = urlObj.pathname.split('/').pop();
          if (urlFilename && urlFilename.includes('.')) {
            filename = urlFilename;
          }
        } catch {
          // Use default
        }
      }

      // Get the blob
      const blob = await response.blob();
      const downloadUrl = URL.createObjectURL(blob);
      
      // Create download link
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      
      // Clean up
      URL.revokeObjectURL(downloadUrl);
      
      setSuccess(`Successfully downloaded: ${filename}`);
      setUrl(''); // Clear URL after successful download
    } catch (err: any) {
      console.error('Error downloading file:', err);
      setError(err.message || 'Failed to download file. Please try again.');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !isDownloading) {
      handleDownload();
    }
  };

  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar />
      <SecondarySidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#2a2a2a]">
          <h1 className="text-2xl font-semibold text-white mb-1">Link Downloader</h1>
          <p className="text-gray-400 text-sm">
            Enter a URL to download files directly from the web
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 flex items-center justify-center">
          <div className="max-w-4xl w-full space-y-6">
            {/* URL Input Section */}
            <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6 space-y-4">
              <div>
                <label className="block text-white text-sm font-medium mb-2">
                  File URL
                </label>
                <div className="flex items-center gap-3">
                  <input
                    ref={urlInputRef}
                    type="text"
                    value={url}
                    onChange={handleUrlChange}
                    onKeyPress={handleKeyPress}
                    placeholder="https://example.com/file.mp4"
                    className="flex-1 px-4 py-3 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#404040]"
                  />
                  <button
                    onClick={handleDownload}
                    disabled={isDownloading || !url.trim()}
                    className="px-6 py-3 bg-[#2a2a2a] text-white rounded-lg hover:bg-[#404040] transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 border border-[#404040] whitespace-nowrap"
                  >
                    {isDownloading ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        <span>Downloading...</span>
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
                            d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5m0 0l-4.5 4.5m4.5-4.5l4.5 4.5"
                          />
                        </svg>
                        <span>Download</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-gray-500 text-xs mt-2">
                  Supports images, videos, documents, and other file types
                </p>
              </div>

              {/* Error Message */}
              {error && (
                <div className="p-4 bg-red-500/20 border border-red-500/30 rounded-lg text-red-400 text-sm">
                  {error}
                </div>
              )}

              {/* Success Message */}
              {success && (
                <div className="p-4 bg-green-500/20 border border-green-500/30 rounded-lg text-green-400 text-sm">
                  {success}
                </div>
              )}

              {/* Preview Section */}
              {previewUrl && previewType && (
                <div className="mt-4 space-y-2">
                  <label className="block text-white text-sm font-medium">
                    Preview
                  </label>
                  <div className="bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg p-4 flex items-center justify-center">
                    {previewType === 'image' ? (
                      <img
                        src={previewUrl}
                        alt="Preview"
                        className="max-w-full max-h-96 rounded-lg"
                        onError={() => {
                          setPreviewUrl(null);
                          setPreviewType(null);
                        }}
                      />
                    ) : (
                      <video
                        src={previewUrl}
                        controls
                        className="max-w-full max-h-96 rounded-lg"
                        onError={() => {
                          setPreviewUrl(null);
                          setPreviewType(null);
                        }}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Instructions */}
            <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6">
              <h3 className="text-white font-medium mb-3">How to use</h3>
              <ul className="space-y-2 text-gray-400 text-sm">
                <li className="flex items-start gap-2">
                  <span className="text-gray-500 mt-0.5">•</span>
                  <span>Enter a direct download link (URL) to any file</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-gray-500 mt-0.5">•</span>
                  <span>Supported formats: Images (JPG, PNG, GIF), Videos (MP4, WebM), Documents (PDF, DOC), and more</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-gray-500 mt-0.5">•</span>
                  <span>Press Enter or click Download to start the download</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-gray-500 mt-0.5">•</span>
                  <span>Images and videos will show a preview before downloading</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
