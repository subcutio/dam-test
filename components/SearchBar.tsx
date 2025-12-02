'use client';

import { useState, FormEvent, useEffect, useRef } from 'react';
import { getAllContentFromAWS } from '@/lib/aws/client';
import { mockMoviesWithMetadata, mockMovies, mockFolders } from '@/data/mockMovies';
import { mockClipsByMovie } from '@/data/mockClips';

interface SearchBarProps {
  onSearch: (query: string) => void;
  initialValue?: string;
}

interface Suggestion {
  text: string;
  type: 'movie' | 'clip' | 'folder';
}

export default function SearchBar({ onSearch, initialValue = '' }: SearchBarProps) {
  const [query, setQuery] = useState(initialValue);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  // Get content titles from AWS
  const [contentTitles, setContentTitles] = useState<string[]>([]);

  // Load content titles from AWS on mount
  useEffect(() => {
    const loadTitles = async () => {
      try {
        const allContent = await getAllContentFromAWS();
        const titles = allContent.map((item: any) => item.title);
        setContentTitles(titles);
      } catch (e) {
        console.error('Error loading content titles from AWS for suggestions:', e);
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
      
      // Get movie/series titles from AWS
      const awsMovieSuggestions = contentTitles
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
      allSuggestions.push(...awsMovieSuggestions);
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

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      setShowSuggestions(false);
      onSearch(query.trim());
    }
  };

  const handleSuggestionClick = (suggestion: Suggestion) => {
    setQuery(suggestion.text);
    setShowSuggestions(false);
    onSearch(suggestion.text);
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
                  placeholder="Search for movies, TV series, clips, folders..."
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
          {query && (
            <button
              type="submit"
              className="absolute right-3 top-1/2 -translate-y-1/2 px-4 py-1.5 bg-white text-black rounded-md text-sm font-medium hover:bg-gray-100 transition-colors"
            >
              Search
            </button>
          )}
        </div>
      </form>
      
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

