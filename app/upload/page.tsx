'use client';

/**
 * Upload Page
 * 
 * Route: /upload
 * 
 * Backend form for uploading movies and TV series with all their metadata.
 * Flow: Drag & drop video file first, then fill out metadata form.
 */
import { useState, useRef, useCallback } from 'react';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import UploadForm from '@/components/UploadForm';

export default function UploadPage() {
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [skipUpload, setSkipUpload] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = useCallback((file: File) => {
    // Validate file type
    const validTypes = ['video/mp4', 'video/mpeg', 'video/quicktime', 'video/x-msvideo', 'video/webm'];
    if (!validTypes.includes(file.type)) {
      alert('Please upload a valid video file (MP4, MOV, AVI, etc.)');
      return;
    }

    setIsUploading(true);
    // Simulate upload process
    setTimeout(() => {
      setUploadedFile(file);
      setIsUploading(false);
    }, 1000);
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

  // If file is uploaded or user skipped, show the form
  if (uploadedFile || skipUpload) {
    return (
      <div className="flex h-screen bg-[#0f0f0f]">
        <Sidebar />
        <SecondarySidebar />
        <main className="flex-1 flex flex-col px-4 overflow-y-auto">
          <div className="w-full max-w-5xl mx-auto pt-8 pb-8">
            {/* Uploaded File Info (only show if file was uploaded) */}
            {uploadedFile && (
              <div className="mb-6 bg-[#171717] border border-[#2a2a2a] rounded-lg p-4 flex items-center justify-between">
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
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5m0 0l-4.5 4.5m4.5-4.5l4.5 4.5" />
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
                  className="px-4 py-2 text-sm text-gray-400 hover:text-white transition-colors"
                >
                  Remove
                </button>
              </div>
            )}

            <div className="mb-6">
              <h1 className="text-3xl font-bold text-white mb-2">Add Content Details</h1>
              <p className="text-gray-400 text-sm">
                Fill in the metadata for your uploaded content
              </p>
            </div>
            <UploadForm uploadedFile={uploadedFile || undefined} />
          </div>
        </main>
      </div>
    );
  }

  // Show drag and drop interface
  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar />
      <SecondarySidebar />
      <main className="flex-1 flex flex-col items-center justify-center px-4">
        <div className="w-full max-w-3xl">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-white mb-2">Upload Content</h1>
            <p className="text-gray-400 text-sm">
              Drag and drop your video file or click to browse
            </p>
          </div>

          <div
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onClick={() => fileInputRef.current?.click()}
            className={`
              relative border-2 border-dashed rounded-xl p-16 text-center cursor-pointer
              transition-all duration-200
              ${isDragging 
                ? 'border-blue-500 bg-blue-500/10' 
                : 'border-[#2a2a2a] hover:border-[#404040] bg-[#171717]'
              }
              ${isUploading ? 'pointer-events-none opacity-50' : ''}
            `}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="video/*"
              onChange={handleFileInputChange}
              className="hidden"
            />

            {isUploading ? (
              <div className="flex flex-col items-center gap-4">
                <div className="w-12 h-12 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                <p className="text-gray-400 text-sm">Uploading...</p>
              </div>
            ) : (
              <>
                <div className="mb-6 flex justify-center">
                  <div className="w-20 h-20 bg-[#2a2a2a] rounded-full flex items-center justify-center">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={1.5}
                      stroke="currentColor"
                      className="w-10 h-10 text-gray-400"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5m0 0l-4.5 4.5m4.5-4.5l4.5 4.5" />
                    </svg>
                  </div>
                </div>
                <h3 className="text-lg font-semibold text-white mb-2">
                  {isDragging ? 'Drop your file here' : 'Drag and drop your video file'}
                </h3>
                <p className="text-gray-400 text-sm mb-4">
                  or click to browse from your computer
                </p>
                <p className="text-xs text-gray-500">
                  Supports MP4, MOV, AVI, and other video formats
                </p>
              </>
            )}
          </div>

          {/* Add new title option */}
          <div className="mt-6 text-center">
            <button
              onClick={() => setSkipUpload(true)}
              className="text-sm text-gray-400 hover:text-white transition-colors underline"
            >
              Add new title
            </button>
            <p className="text-xs text-gray-500 mt-2">
              Create a new title without uploading a file
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

