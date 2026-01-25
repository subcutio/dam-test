'use client';

import { useState } from 'react';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';

export default function RequestTitlePage() {
  const [title, setTitle] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSubmittedMessage, setShowSubmittedMessage] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!title.trim()) {
      return;
    }

    setIsSubmitting(true);

    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 500));

    // Save to localStorage
    if (typeof window !== 'undefined') {
      const existingRequests = JSON.parse(localStorage.getItem('titleRequests') || '[]');
      const newRequest = {
        id: Date.now().toString(),
        title: title.trim(),
        requestedAt: new Date().toISOString(),
      };
      localStorage.setItem('titleRequests', JSON.stringify([newRequest, ...existingRequests]));
    }

    // Reset form
    setTitle('');
    setIsSubmitting(false);
    setShowSubmittedMessage(true);
    setTimeout(() => setShowSubmittedMessage(false), 3000);
  };

  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar />
      <SecondarySidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#2a2a2a]">
          <h1 className="text-2xl font-semibold text-white mb-1">Request Title</h1>
          <p className="text-gray-400 text-sm">
            Request a movie or TV series to be added to the DAM
          </p>
        </div>

        <div className="flex-1 flex items-center justify-center px-6 py-6">
          <div className="w-full max-w-md">
            {showSubmittedMessage && (
              <div className="mb-3 p-2 bg-green-500/20 border border-green-500/30 rounded-lg text-green-400 text-xs">
                ✓ Request submitted successfully!
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter movie or series title..."
                className="w-full px-4 py-2.5 bg-[#171717] border border-[#2a2a2a] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#404040] text-sm"
                autoFocus
              />
              
              <button
                type="submit"
                disabled={isSubmitting || !title.trim()}
                className="w-full px-4 py-2.5 bg-white text-black rounded-lg hover:bg-gray-200 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? 'Submitting...' : 'Submit Request'}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}

