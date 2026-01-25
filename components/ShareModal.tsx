'use client';

import { useState } from 'react';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  type: 'movie' | 'clip' | 'project';
}

export default function ShareModal({ isOpen, onClose, title, type }: ShareModalProps) {
  const [linkEnabled, setLinkEnabled] = useState(true);
  const [permission, setPermission] = useState<'view' | 'download'>('view');
  const [expiration, setExpiration] = useState<string>('7');
  const [passwordEnabled, setPasswordEnabled] = useState(false);
  const [password, setPassword] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);

  if (!isOpen) return null;

  const getShareLink = () => {
    if (type === 'movie') return `https://yourdomain.com/movie/share/abc123`;
    if (type === 'clip') return `https://yourdomain.com/clip/share/abc123`;
    if (type === 'project') return `https://yourdomain.com/project/share/abc123`;
    return `https://yourdomain.com/share/abc123`;
  };
  
  const shareLink = getShareLink();

  const handleCopyLink = () => {
    navigator.clipboard.writeText(shareLink);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  };

  const handleGenerateLink = () => {
    // TODO: Generate actual share link via API
    handleCopyLink();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />
      
      {/* Modal */}
      <div className="relative bg-[#171717] border border-[#2a2a2a] rounded-lg shadow-xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#2a2a2a] flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Share "{title}"</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              className="w-6 h-6"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="px-6 py-6 space-y-6">
          {/* Link Sharing Toggle */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-medium text-white mb-1">Anyone with the link</h3>
              <p className="text-xs text-gray-400">People who have the link can access this {type === 'project' ? 'project' : type}</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={linkEnabled}
                onChange={(e) => setLinkEnabled(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-[#2a2a2a] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
            </label>
          </div>

          {linkEnabled && (
            <>
              {/* Generated Link */}
              <div>
                <label className="block text-sm font-medium text-white mb-2">Link</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={shareLink}
                    readOnly
                    className="flex-1 px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-sm text-gray-300"
                  />
                  <button
                    onClick={handleCopyLink}
                    className="px-4 py-2 bg-[#2a2a2a] hover:bg-[#404040] text-white text-sm rounded transition-colors"
                  >
                    {linkCopied ? 'Copied!' : 'Copy'}
                  </button>
                </div>
              </div>

              {/* Permissions */}
              <div>
                <label className="block text-sm font-medium text-white mb-3">Access</label>
                <div className="space-y-2">
                  <label className="flex items-center gap-3 p-3 border border-[#2a2a2a] rounded-lg cursor-pointer hover:border-[#404040] transition-colors">
                    <input
                      type="radio"
                      name="permission"
                      value="view"
                      checked={permission === 'view'}
                      onChange={(e) => setPermission(e.target.value as 'view' | 'download')}
                      className="w-4 h-4 text-blue-600 bg-[#2a2a2a] border-[#404040] focus:ring-blue-500"
                    />
                    <div className="flex-1">
                      <div className="text-sm font-medium text-white">View only</div>
                      <div className="text-xs text-gray-400">People can view but not download</div>
                    </div>
                  </label>
                  <label className="flex items-center gap-3 p-3 border border-[#2a2a2a] rounded-lg cursor-pointer hover:border-[#404040] transition-colors">
                    <input
                      type="radio"
                      name="permission"
                      value="download"
                      checked={permission === 'download'}
                      onChange={(e) => setPermission(e.target.value as 'view' | 'download')}
                      className="w-4 h-4 text-blue-600 bg-[#2a2a2a] border-[#404040] focus:ring-blue-500"
                    />
                    <div className="flex-1">
                      <div className="text-sm font-medium text-white">View and download</div>
                      <div className="text-xs text-gray-400">People can view and download</div>
                    </div>
                  </label>
                </div>
              </div>

              {/* Expiration */}
              <div>
                <label className="block text-sm font-medium text-white mb-2">Link expires</label>
                <select
                  value={expiration}
                  onChange={(e) => setExpiration(e.target.value)}
                  className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-sm text-white"
                >
                  <option value="1">1 day</option>
                  <option value="7">7 days</option>
                  <option value="30">30 days</option>
                  <option value="90">90 days</option>
                  <option value="never">Never</option>
                </select>
              </div>

              {/* Password Protection */}
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-medium text-white mb-1">Password protection</h3>
                  <p className="text-xs text-gray-400">Require a password to access this link</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={passwordEnabled}
                    onChange={(e) => setPasswordEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-[#2a2a2a] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              {passwordEnabled && (
                <div>
                  <label className="block text-sm font-medium text-white mb-2">Password</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-sm text-white placeholder-gray-500"
                  />
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#2a2a2a] flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-400 hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleGenerateLink}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded-lg transition-colors"
          >
            {linkEnabled ? 'Create link' : 'Save settings'}
          </button>
        </div>
      </div>
    </div>
  );
}

