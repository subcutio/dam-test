'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import SearchBar from '@/components/SearchBar';
import SearchResults from '@/components/SearchResults';
import PersonSearchResults from '@/components/PersonSearchResults';
import { Movie, searchMovies, searchClips, SearchClipResult } from '@/data/mockMovies';
import { PersonSearchResult, searchByPerson } from '@/data/personSearch';

type ViewMode = 'home' | 'movie-search' | 'person-search';

// Force dynamic rendering
export const dynamic = 'force-dynamic';

function HomeContent() {
  const searchParams = useSearchParams();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Movie[]>([]);
  const [clipSearchResults, setClipSearchResults] = useState<SearchClipResult[]>([]);
  const [personSearchResults, setPersonSearchResults] = useState<PersonSearchResult[]>([]);
  const [personSearchName, setPersonSearchName] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('home');
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);

  useEffect(() => {
    if (!searchParams) return;
    
    // Check for person search in URL params
    const personParam = searchParams.get('person');
    if (personParam) {
      handlePersonSearch(personParam);
      return;
    }
    
    // Check for regular search query in URL params
    const queryParam = searchParams.get('q');
    if (queryParam) {
      handleSearch(queryParam);
      return;
    }
    
    // Reset to home view if no search params
    const paramsString = searchParams.toString();
    if (paramsString === '' || paramsString === '?') {
      setViewMode('home');
      setSearchQuery('');
      setSearchResults([]);
      setClipSearchResults([]);
      setPersonSearchResults([]);
      setPersonSearchName('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handleSearch = async (query: string) => {
    if (!query.trim()) {
      setSearchResults([]);
      setClipSearchResults([]);
      return;
    }
    
    setSearchQuery(query);
    setViewMode('movie-search');
    setSelectedMovie(null);
    
    try {
      // Search movies/series with comprehensive metadata search (now async - loads from AWS)
      const movieResults = await searchMovies(query.trim());
      setSearchResults(movieResults);
      
      // Search clips with comprehensive metadata search
      const clipResults = await searchClips(query.trim());
      setClipSearchResults(clipResults);
    } catch (error) {
      console.error('Error searching:', error);
      setSearchResults([]);
      setClipSearchResults([]);
    }
  };

  const handleMovieClick = (movie: Movie) => {
    // Navigate to movie/series detail page
    const basePath = movie.type === 'tv-series' ? '/series' : '/movie';
    window.location.href = `${basePath}/${movie.id}`;
  };

  const handleBackToSearch = () => {
    if (viewMode === 'person-search') {
      setViewMode('movie-search');
    } else {
      setSelectedMovie(null);
      setViewMode('movie-search');
    }
  };

  const handlePersonSearch = (personName: string) => {
    setPersonSearchName(personName);
    try {
      const results = searchByPerson(personName);
      setPersonSearchResults(results);
      setViewMode('person-search');
    } catch (error) {
      console.error('Error searching by person:', error);
      setPersonSearchResults([]);
    }
  };

  const handlePersonClick = (personName: string) => {
    handlePersonSearch(personName);
  };


  return (
    <div className="flex h-screen bg-[#0f0f0f] dark:bg-[#0f0f0f] bg-gray-50 transition-colors">
      <Sidebar />
      <main className={`flex-1 flex flex-col px-4 overflow-y-auto ${viewMode === 'home' ? 'items-center justify-center' : 'items-center'}`}>
        {viewMode === 'home' ? (
          <div className="w-full max-w-3xl flex flex-col items-center">
                  <h1 className="text-4xl font-semibold text-center mb-12 text-white">
                    Search your library
                  </h1>
            <div className="w-full">
              <SearchBar onSearch={handleSearch} />
            </div>
          </div>
        ) : viewMode === 'person-search' ? (
          <div className="w-full max-w-6xl pt-8 pb-8">
            <button
              onClick={handleBackToSearch}
              className="mb-6 flex items-center gap-2 text-gray-400 hover:text-white transition-colors"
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
            <div className="mb-6">
              <SearchBar onSearch={handleSearch} initialValue={personSearchName} />
            </div>
            <PersonSearchResults 
              personName={personSearchName} 
              results={personSearchResults} 
              onMovieClick={handleMovieClick} 
            />
          </div>
        ) : (
          <div className="w-full max-w-6xl pt-8 pb-8">
            <div className="mb-6">
              <SearchBar onSearch={handleSearch} initialValue={searchQuery} />
            </div>
            <SearchResults 
              query={searchQuery} 
              results={searchResults} 
              clipResults={clipSearchResults}
              onMovieClick={handleMovieClick} 
            />
          </div>
        )}
      </main>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={
      <div className="flex h-screen bg-[#0f0f0f]">
        <Sidebar />
        <main className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center gap-4">
            <div className="w-8 h-8 border-2 border-gray-600 border-t-white rounded-full animate-spin"></div>
            <p className="text-gray-400 text-sm">Loading...</p>
          </div>
        </main>
      </div>
    }>
      <HomeContent />
    </Suspense>
  );
}
