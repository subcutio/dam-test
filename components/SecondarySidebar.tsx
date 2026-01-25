'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useSecondarySidebar } from '@/contexts/SecondarySidebarContext';

export default function SecondarySidebar() {
  const { isOpen } = useSecondarySidebar();
  const router = useRouter();
  const pathname = usePathname();
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    workspace: true,
    teams: true,
    'team-dam': true,
    tools: true,
  });
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const [accountName, setAccountName] = useState<string>('THE FILM ZONE');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showSearchInput, setShowSearchInput] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isProjectsActive = pathname?.startsWith('/projects');
  const isArchiveActive = pathname === '/archive';
  const isAllTitlesActive = pathname === '/all-titles';

  // Load account name from localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedAccountName = localStorage.getItem('userAccountName');
      if (savedAccountName) {
        setAccountName(savedAccountName);
      }
    }
  }, []);

  // Focus search input when it's shown
  useEffect(() => {
    if (showSearchInput && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [showSearchInput]);

  // Define all searchable items
  const searchableItems = [
    { name: 'Projects', path: '/projects', section: 'workspace' },
    { name: 'Archive', path: '/archive', section: 'workspace' },
    { name: 'Recent uploads', path: '/recent-uploads', section: 'teams' },
    { name: 'All titles', path: '/all-titles', section: 'teams' },
    { name: 'Favorites', path: '/favorites', section: 'teams' },
    { name: 'Invite people', path: '/invite', section: 'teams' },
    { name: 'Request title', path: '/request-title', section: 'teams' },
    { name: 'Settings', path: '/settings', section: 'teams' },
    { name: 'Editor', path: '/add-subtitles', section: 'tools' },
  ];

  // Filter items based on search query
  const filteredItems = searchQuery
    ? searchableItems.filter(item =>
        item.name.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  // Check if item matches search
  const itemMatchesSearch = (itemName: string) => {
    if (!searchQuery) return true;
    return itemName.toLowerCase().includes(searchQuery.toLowerCase());
  };

  // Auto-expand sections that have matching items
  useEffect(() => {
    if (searchQuery) {
      const hasWorkspaceMatches = filteredItems.some(item => item.section === 'workspace');
      const hasTeamMatches = filteredItems.some(item => item.section === 'teams');
      const hasToolMatches = filteredItems.some(item => item.section === 'tools');
      
      setExpandedSections(prev => ({
        ...prev,
        workspace: hasWorkspaceMatches ? true : prev.workspace,
        teams: hasTeamMatches ? true : prev.teams,
        'team-dam': hasTeamMatches ? true : prev['team-dam'],
        tools: hasToolMatches ? true : prev.tools,
      }));
    }
  }, [searchQuery, filteredItems]);

  // Close account menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setShowAccountMenu(false);
      }
    };

    if (showAccountMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showAccountMenu]);

  const toggleSection = (section: string) => {
    setExpandedSections(prev => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  if (!isOpen) {
    return null;
  }

  return (
    <aside className="w-56 bg-[#151515] border-r border-[#2a2a2a] flex flex-col h-screen overflow-y-auto">
      {/* Top Section - App Title */}
      <div className="px-4 py-3 border-b border-[#2a2a2a] relative" ref={accountMenuRef}>
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-black border border-[#2a2a2a] flex items-center justify-center text-white text-xs font-semibold">
            {accountName.charAt(0).toUpperCase()}
          </div>
          <button
            onClick={() => setShowAccountMenu(!showAccountMenu)}
            className="flex items-center gap-3 flex-1 hover:bg-[#2a2a2a] rounded px-2 py-1 transition-colors group min-w-0"
          >
            <span className="text-white font-medium text-sm whitespace-nowrap truncate">{accountName}</span>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2}
              stroke="currentColor"
              className={`w-4 h-4 text-gray-400 transition-transform flex-shrink-0 ${showAccountMenu ? 'rotate-180' : ''}`}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
            </svg>
          </button>
          {showSearchInput ? (
            <div className="flex items-center gap-2 flex-1">
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onBlur={() => {
                  // Keep search open if there's a query
                  if (!searchQuery) {
                    setShowSearchInput(false);
                  }
                }}
                placeholder="Search sidebar..."
                className="flex-1 px-2 py-1 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-white text-xs placeholder-gray-500 focus:outline-none focus:border-[#404040]"
              />
              <button
                onClick={() => {
                  setSearchQuery('');
                  setShowSearchInput(false);
                }}
                className="w-6 h-6 rounded flex items-center justify-center text-gray-400 hover:text-white hover:bg-[#2a2a2a] transition-colors"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                  className="w-4 h-4"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowSearchInput(true)}
              className="w-6 h-6 rounded flex items-center justify-center text-gray-400 hover:text-white hover:bg-[#2a2a2a] transition-colors"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                className="w-4 h-4"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
              </svg>
            </button>
          )}
        </div>
        
        {/* Account Menu Dropdown */}
        {showAccountMenu && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg shadow-lg z-50 overflow-hidden">
            <div className="py-1">
              <button
                onClick={() => {
                  const newName = prompt('Enter your account name:', accountName);
                  if (newName && newName.trim()) {
                    const trimmedName = newName.trim();
                    setAccountName(trimmedName);
                    if (typeof window !== 'undefined') {
                      localStorage.setItem('userAccountName', trimmedName);
                    }
                  }
                  setShowAccountMenu(false);
                }}
                className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="w-4 h-4"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
                </svg>
                Edit Account Name
              </button>
              <button
                onClick={() => {
                  // TODO: Implement switch account functionality
                  alert('Switch account functionality coming soon');
                  setShowAccountMenu(false);
                }}
                className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="w-4 h-4"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75" />
                </svg>
                Switch Account
              </button>
              <button
                onClick={() => {
                  // TODO: Implement add account functionality
                  alert('Add account functionality coming soon');
                  setShowAccountMenu(false);
                }}
                className="w-full px-4 py-2 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="w-4 h-4"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M18 7.5v3m0 0v3m0-3h3m-3 0h-3m-2.25-4.125a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zM3 19.235v-.11a6.375 6.375 0 0112.75 0v.109A12.318 12.318 0 019.374 21c-2.331 0-4.512-.645-6.374-1.766z" />
                </svg>
                Add Account
              </button>
              <div className="border-t border-[#2a2a2a] my-1"></div>
              <button
                onClick={() => {
                  // TODO: Implement logout functionality
                  if (confirm('Are you sure you want to logout?')) {
                    alert('Logout functionality coming soon');
                    setShowAccountMenu(false);
                  }
                }}
                className="w-full px-4 py-2 text-left text-sm text-red-400 hover:bg-[#2a2a2a] transition-colors flex items-center gap-2"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="w-4 h-4"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
                </svg>
                Logout
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Workspace Section */}
      <div className="px-2 py-2">
        <button
          onClick={() => toggleSection('workspace')}
          className="w-full flex items-center justify-between px-2 py-1.5 rounded text-gray-400 hover:text-white transition-colors text-xs font-medium uppercase tracking-wider"
        >
          <span>WORKSPACE</span>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
            className={`w-3 h-3 transition-transform ${expandedSections.workspace ? 'rotate-0' : '-rotate-90'}`}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
          </svg>
        </button>
        {expandedSections.workspace && (
          <div className="mt-1 space-y-0.5">
            {(!searchQuery || itemMatchesSearch('Projects')) && (
              <button 
                onClick={() => router.push('/projects')}
                className={`w-full flex items-center gap-2 px-2 py-1.5 rounded transition-colors text-sm pl-8 ${
                  isProjectsActive
                    ? 'bg-[#2a2a2a] text-white'
                    : 'text-gray-300 hover:bg-[#2a2a2a] hover:text-white'
                }`}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                  className="w-4 h-4"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12.75V12A2.25 2.25 0 014.5 9.75h15A2.25 2.25 0 0121.75 12v.75m-8.69-6.44l-2.12-2.12a1.5 1.5 0 00-1.061-.44H4.5A2.25 2.25 0 002.25 6v12a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9a2.25 2.25 0 00-2.25-2.25h-5.379a1.5 1.5 0 01-1.06-.44z" />
                </svg>
                <span>Projects</span>
              </button>
            )}
            {(!searchQuery || itemMatchesSearch('Archive')) && (
              <button 
                onClick={() => router.push('/archive')}
                className={`w-full flex items-center gap-2 px-2 py-1.5 rounded transition-colors text-sm pl-8 ${
                  isArchiveActive
                    ? 'bg-[#2a2a2a] text-white'
                    : 'text-gray-300 hover:bg-[#2a2a2a] hover:text-white'
                }`}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                  className="w-4 h-4"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.75 7.5l-1.409-1.409A2.25 2.25 0 015.091 5.25h13.818a2.25 2.25 0 011.664.841L21.75 7.5M7.5 11.25V9a2.25 2.25 0 012.25-2.25h4.5A2.25 2.25 0 0116.5 9v2.25" />
                </svg>
                <span>Archive</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Library Section */}
      <div className="px-2 py-2">
        <button
          onClick={() => toggleSection('teams')}
          className="w-full flex items-center justify-between px-2 py-1.5 rounded text-gray-400 hover:text-white transition-colors text-xs font-medium uppercase tracking-wider"
        >
          <span>LIBRARY</span>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
            className={`w-3 h-3 transition-transform ${expandedSections.teams ? 'rotate-0' : '-rotate-90'}`}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
          </svg>
        </button>
        {expandedSections.teams && (
          <div className="mt-1 space-y-0.5">
            {(!searchQuery || itemMatchesSearch('Recent uploads')) && (
                    <button 
                      onClick={() => router.push('/recent-uploads')}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded transition-colors text-sm pl-8 ${
                        pathname === '/recent-uploads'
                          ? 'bg-[#2a2a2a] text-white'
                          : 'text-gray-300 hover:bg-[#2a2a2a] hover:text-white'
                      }`}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={2}
                        stroke="currentColor"
                        className="w-4 h-4"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5m0 0l-4.5 4.5m4.5-4.5l4.5 4.5" />
                      </svg>
                      <span>Recent uploads</span>
                    </button>
                  )}
                  {(!searchQuery || itemMatchesSearch('All titles')) && (
                    <button 
                      onClick={() => router.push('/all-titles')}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded transition-colors text-sm pl-8 ${
                        isAllTitlesActive
                          ? 'bg-[#2a2a2a] text-white'
                          : 'text-gray-300 hover:bg-[#2a2a2a] hover:text-white'
                      }`}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={2}
                        stroke="currentColor"
                        className="w-4 h-4"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
                      </svg>
                      <span>All titles</span>
                    </button>
                  )}
                  {(!searchQuery || itemMatchesSearch('Favorites')) && (
                    <button 
                      onClick={() => router.push('/favorites')}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded transition-colors text-sm pl-8 ${
                        pathname === '/favorites'
                          ? 'bg-[#2a2a2a] text-white'
                          : 'text-gray-300 hover:bg-[#2a2a2a] hover:text-white'
                      }`}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={2}
                        stroke="currentColor"
                        className="w-4 h-4"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />
                      </svg>
                      <span>Favorites</span>
                    </button>
                  )}
          </div>
        )}
      </div>

      {/* Tools Section */}
      <div className="px-2 py-2">
        <button
          onClick={() => toggleSection('tools')}
          className="w-full flex items-center justify-between px-2 py-1.5 rounded text-gray-400 hover:text-white transition-colors text-xs font-medium uppercase tracking-wider"
        >
          <span>TOOLS</span>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
            className={`w-3 h-3 transition-transform ${expandedSections.tools ? 'rotate-0' : '-rotate-90'}`}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
          </svg>
        </button>
        {expandedSections.tools && (
          <div className="mt-1 space-y-0.5">
            {(!searchQuery || itemMatchesSearch('Editor')) && (
              <button 
                onClick={() => router.push('/add-subtitles')}
                className={`w-full flex items-center gap-2 px-2 py-1.5 rounded transition-colors text-sm pl-8 ${
                  pathname === '/add-subtitles'
                    ? 'bg-[#2a2a2a] text-white'
                    : 'text-gray-300 hover:bg-[#2a2a2a] hover:text-white'
                }`}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="w-4 h-4"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
                </svg>
                <span>Editor</span>
              </button>
            )}
          </div>
        )}
      </div>

    </aside>
  );
}

