'use client';

import { useState, FormEvent, useEffect, useRef } from 'react';
import { getAllContentFromAWS } from '@/lib/aws/client';
import { mockMoviesWithMetadata, mockMovies, mockFolders } from '@/data/mockMovies';
import { mockClipsByMovie } from '@/data/mockClips';

export interface SearchFilters {
  contentTypes: ('movie' | 'series' | 'episode' | 'clip')[];
  searchIn: ('quote' | 'tag' | 'actor')[];
  actors?: string[];
}

interface SearchBarProps {
  onSearch: (query: string, filters?: SearchFilters, aiResults?: any[]) => void;
  initialValue?: string;
  initialFilters?: SearchFilters;
  showFilters?: boolean; // Only show filters after search
}

interface Suggestion {
  text: string;
  type: 'movie' | 'clip' | 'folder';
}

export default function SearchBar({ onSearch, initialValue = '', initialFilters, showFilters = false }: SearchBarProps) {
  const [query, setQuery] = useState(initialValue);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [aiMode, setAiMode] = useState(false);
  const [isAiSearching, setIsAiSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);
  
  // Filter state
  const [filters, setFilters] = useState<SearchFilters>(initialFilters || {
    contentTypes: ['movie', 'series', 'episode', 'clip'],
    searchIn: ['quote', 'tag', 'actor'],
    actors: []
  });
  const [actorInputValue, setActorInputValue] = useState('');

  // Get content titles from local storage
  const [contentTitles, setContentTitles] = useState<string[]>([]);

  // Load content titles from local storage on mount
  useEffect(() => {
    const loadTitles = async () => {
      try {
        const allContent = await getAllContentFromAWS();
        const titles = allContent.map((item: any) => item.title);
        setContentTitles(titles);
      } catch (e) {
        console.error('Error loading content titles from local storage for suggestions:', e);
        setContentTitles([]);
      }
    };
    loadTitles();
  }, []);

  useEffect(() => {
    if (query.trim().length > 0) {
      const searchQuery = query.toLowerCase().trim();
      const allSuggestions: Suggestion[] = [];
      
      // Get movie/series titles from mock data
      const mockMovieSuggestions = mockMoviesWithMetadata
        .filter(m => m.title.toLowerCase().includes(searchQuery))
        .slice(0, 3)
        .map(m => ({ text: m.title, type: 'movie' as const }));
      
      // Get movie/series titles from local storage
      const localMovieSuggestions = contentTitles
        .filter(title => title.toLowerCase().includes(searchQuery))
        .slice(0, 2)
        .map(title => ({ text: title, type: 'movie' as const }));
      
      // Get clip titles from mock data
      const mockClipSuggestions: Suggestion[] = [];
      for (const clips of Object.values(mockClipsByMovie)) {
        for (const clip of clips) {
          if (clip.title.toLowerCase().includes(searchQuery)) {
            mockClipSuggestions.push({ text: clip.title, type: 'clip' as const });
            if (mockClipSuggestions.length >= 2) break;
          }
        }
        if (mockClipSuggestions.length >= 2) break;
      }
      
      // Get folder names from mock data
      const folderSuggestions = mockFolders
        .filter(folder => folder.toLowerCase().includes(searchQuery))
        .slice(0, 2)
        .map(folder => ({ text: folder, type: 'folder' as const }));
      
      // Combine all suggestions, prioritizing movies, then clips, then folders
      allSuggestions.push(...mockMovieSuggestions);
      allSuggestions.push(...localMovieSuggestions);
      allSuggestions.push(...mockClipSuggestions);
      allSuggestions.push(...folderSuggestions);
      
      // Remove duplicates and limit to 8 total
      const uniqueSuggestions = Array.from(
        new Map(allSuggestions.map(s => [s.text, s])).values()
      ).slice(0, 8);
      
      setSuggestions(uniqueSuggestions);
      setShowSuggestions(uniqueSuggestions.length > 0);
      setSelectedIndex(-1);
    } else {
      setSuggestions([]);
      setShowSuggestions(false);
    }
  }, [query, contentTitles]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      setShowSuggestions(false);
      
      if (aiMode) {
        // Perform AI search
        setIsAiSearching(true);
        try {
          const response = await fetch('/api/ai-search', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ query: query.trim() }),
          });

          if (!response.ok) {
            throw new Error('AI search failed');
          }

          const data = await response.json();
          onSearch(query.trim(), filters, data.results || []);
        } catch (error) {
          console.error('Error performing AI search:', error);
          // Fallback to regular search
          onSearch(query.trim(), filters);
        } finally {
          setIsAiSearching(false);
        }
      } else {
        // Regular search
        onSearch(query.trim(), filters);
      }
    }
  };

  const handleSuggestionClick = (suggestion: Suggestion) => {
    setQuery(suggestion.text);
    setShowSuggestions(false);
    onSearch(suggestion.text, filters);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!showSuggestions || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => 
        prev < suggestions.length - 1 ? prev + 1 : prev
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => prev > 0 ? prev - 1 : -1);
    } else if (e.key === 'Enter' && selectedIndex >= 0 && selectedIndex < suggestions.length) {
      e.preventDefault();
      handleSuggestionClick(suggestions[selectedIndex]);
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        suggestionsRef.current &&
        !suggestionsRef.current.contains(event.target as Node) &&
        inputRef.current &&
        !inputRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleContentType = (type: 'movie' | 'series' | 'episode' | 'clip') => {
    setFilters(prev => {
      const newFilters = {
        ...prev,
        contentTypes: prev.contentTypes.includes(type)
          ? prev.contentTypes.filter(t => t !== type)
          : [...prev.contentTypes, type]
      };
      // Auto-apply filters if we have a query and filters are enabled
      if (showFilters && query.trim()) {
        onSearch(query.trim(), newFilters);
      }
      return newFilters;
    });
  };

  const toggleSearchIn = (type: 'quote' | 'tag' | 'actor') => {
    setFilters(prev => {
      const newFilters = {
        ...prev,
        searchIn: prev.searchIn.includes(type)
          ? prev.searchIn.filter(t => t !== type)
          : [...prev.searchIn, type]
      };
      // Auto-apply filters if we have a query and filters are enabled
      if (showFilters && query.trim()) {
        onSearch(query.trim(), newFilters);
      }
      return newFilters;
    });
  };

  const handleActorInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setActorInputValue(value);
    if (value.includes(',')) {
      const actors = value.split(',').map(a => a.trim()).filter(a => a.length > 0);
      setFilters(prev => ({
        ...prev,
        actors: actors
      }));
    } else if (value.trim()) {
      setFilters(prev => ({
        ...prev,
        actors: [value.trim()]
      }));
    } else {
      setFilters(prev => ({
        ...prev,
        actors: []
      }));
    }
  };

  const clearFilters = (e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    const defaultFilters: SearchFilters = {
      contentTypes: ['movie', 'series', 'episode', 'clip'],
      searchIn: ['quote', 'tag', 'actor'],
      actors: []
    };
    setFilters(defaultFilters);
    setActorInputValue('');
    // Re-run search with cleared filters if we have a query
    if (showFilters && query.trim()) {
      onSearch(query.trim(), defaultFilters);
    }
  };

  return (
    <div className="w-full relative">
      <form onSubmit={handleSubmit} className="w-full">
        <div className="relative">
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => query.trim().length > 0 && suggestions.length > 0 && setShowSuggestions(true)}
            placeholder={aiMode ? "Ask anything... e.g., 'Show me a scene where al pacino and robert de niro star together'" : "Search for movies, TV series, clips, folders..."}
            className="w-full px-4 py-3.5 pl-12 pr-28 bg-[#171717] border border-[#2a2a2a] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#404040] focus:ring-1 focus:ring-[#404040] transition-colors"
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
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAiMode(!aiMode)}
              className={`p-1.5 rounded-md transition-colors ${
                aiMode
                  ? 'bg-blue-600 text-white hover:bg-blue-700'
                  : 'text-gray-400 hover:text-white hover:bg-[#2a2a2a]'
              }`}
              title={aiMode ? 'Disable AI search' : 'Enable AI search'}
            >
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
                  d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z"
                />
              </svg>
            </button>
            {query && (
              <button
                type="submit"
                disabled={isAiSearching}
                className="px-4 py-1.5 bg-white text-black rounded-md text-sm font-medium hover:bg-gray-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isAiSearching ? (
                  <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  'Search'
                )}
              </button>
            )}
          </div>
        </div>
      </form>
      
      {/* Advanced Filters Toggle - Only show after search */}
      {showFilters && (
        <>
          <div className="mt-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
                className={`w-4 h-4 transition-transform ${showAdvancedFilters ? 'rotate-180' : ''}`}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
              </svg>
              <span>Advanced Filters</span>
            </button>
            {filters.contentTypes.length < 4 || filters.searchIn.length < 3 || (filters.actors && filters.actors.length > 0) ? (
              <span className="text-xs text-blue-400">Filters Active</span>
            ) : null}
          </div>

          {/* Advanced Filters Panel */}
          {showAdvancedFilters && (
        <div className="mt-3 p-4 bg-[#171717] border border-[#2a2a2a] rounded-lg space-y-4">
          {/* Clear Filters Button */}
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-gray-500">Filter Options</span>
            <button
              type="button"
              onClick={(e) => clearFilters(e)}
              className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-gray-400 hover:text-white hover:bg-[#2a2a2a] rounded-md transition-colors"
              title="Clear all filters"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                className="w-3.5 h-3.5"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
              <span>Clear Filters</span>
            </button>
          </div>
          
          {/* Content Type Filters */}
          <div>
            <label className="text-sm font-medium text-gray-300 mb-2 block">Content Type</label>
            <div className="flex flex-wrap gap-2">
              {(['movie', 'series', 'episode', 'clip'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => toggleContentType(type)}
                  className={`px-3 py-1.5 rounded-md text-sm transition-colors ${
                    filters.contentTypes.includes(type)
                      ? 'bg-[#404040] text-white font-medium border border-[#555555]'
                      : 'bg-[#2a2a2a] text-gray-400 hover:bg-[#353535] hover:text-white border border-transparent'
                  }`}
                >
                  {type.charAt(0).toUpperCase() + type.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {/* Search In Filters */}
          <div>
            <label className="text-sm font-medium text-gray-300 mb-2 block">Search In</label>
            <div className="flex flex-wrap gap-2">
              {(['quote', 'tag', 'actor'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => toggleSearchIn(type)}
                  className={`px-3 py-1.5 rounded-md text-sm transition-colors ${
                    filters.searchIn.includes(type)
                      ? 'bg-[#404040] text-white font-medium border border-[#555555]'
                      : 'bg-[#2a2a2a] text-gray-400 hover:bg-[#353535] hover:text-white border border-transparent'
                  }`}
                >
                  {type.charAt(0).toUpperCase() + type.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {/* Actor Filter */}
          {filters.searchIn.includes('actor') && (
            <div>
              <label className="text-sm font-medium text-gray-300 mb-2 block">Actors (comma-separated)</label>
              <input
                type="text"
                value={actorInputValue}
                placeholder="e.g., Tom Hanks, Meryl Streep"
                onChange={handleActorInput}
                className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-md text-white placeholder-gray-500 focus:outline-none focus:border-[#404040] focus:ring-1 focus:ring-[#404040] transition-colors text-sm"
              />
              {filters.actors && filters.actors.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {filters.actors.map((actor, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-1 bg-[#2a2a2a] text-gray-300 text-xs rounded"
                    >
                      {actor}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
          )}
        </>
      )}
      
      {showSuggestions && suggestions.length > 0 && (
        <div
          ref={suggestionsRef}
          className="absolute top-full mt-2 w-full bg-[#171717] border border-[#2a2a2a] rounded-lg shadow-xl z-50 max-h-64 overflow-y-auto"
        >
          {suggestions.map((suggestion, index) => (
            <button
              key={`${suggestion.type}-${index}`}
              type="button"
              onClick={() => handleSuggestionClick(suggestion)}
              onMouseEnter={() => setSelectedIndex(index)}
              className={`w-full px-4 py-3 text-left text-white hover:bg-[#2a2a2a] transition-colors first:rounded-t-lg last:rounded-b-lg ${
                selectedIndex === index ? 'bg-[#2a2a2a]' : ''
              }`}
            >
              <div className="flex items-center gap-3">
                {suggestion.type === 'movie' ? (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={1.5}
                    stroke="currentColor"
                    className="w-4 h-4 text-blue-400 flex-shrink-0"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 20.25h12m-7.5-3v3m3-3v3m-10.125-3h17.25c.621 0 1.125-.504 1.125-1.125V4.875c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125z" />
                  </svg>
                ) : suggestion.type === 'clip' ? (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={1.5}
                    stroke="currentColor"
                    className="w-4 h-4 text-purple-400 flex-shrink-0"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.986V5.653z" />
                  </svg>
                ) : (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={1.5}
                    stroke="currentColor"
                    className="w-4 h-4 text-green-400 flex-shrink-0"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12.75V12A2.25 2.25 0 014.5 9.75h15A2.25 2.25 0 0121.75 12v.75m-8.69-6.44l-2.12-2.12a1.5 1.5 0 00-1.061-.44H4.5A2.25 2.25 0 002.25 6v12a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9a2.25 2.25 0 00-2.25-2.25h-5.379a1.5 1.5 0 01-1.06-.44z" />
                  </svg>
                )}
                <span className="text-sm flex-1">{suggestion.text}</span>
                <span className="text-xs text-gray-500 capitalize">{suggestion.type}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

