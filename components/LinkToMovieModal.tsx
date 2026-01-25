'use client';

import { useState, useEffect, useRef } from 'react';
import { searchMovies, Movie } from '@/data/mockMovies';

interface LinkToMovieModalProps {
  isOpen: boolean;
  onClose: () => void;
  fileName: string;
  fileId: string;
  projectId: string;
  fileUrl?: string;
  onSuccess?: () => void;
}

export default function LinkToMovieModal({
  isOpen,
  onClose,
  fileName,
  fileId,
  projectId,
  fileUrl,
  onSuccess
}: LinkToMovieModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Movie[]>([]);
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [showResults, setShowResults] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  
  // Form fields
  const [clipName, setClipName] = useState('');
  const [size, setSize] = useState('');
  const [description, setDescription] = useState('');
  const [actorsInScene, setActorsInScene] = useState('');
  const [tags, setTags] = useState('');
  const [isLinking, setIsLinking] = useState(false);
  
  // Autocomplete state
  const [allTagSuggestions, setAllTagSuggestions] = useState<string[]>([]);
  const [allActorSuggestions, setAllActorSuggestions] = useState<string[]>([]);
  const [filteredTagSuggestions, setFilteredTagSuggestions] = useState<string[]>([]);
  const [filteredActorSuggestions, setFilteredActorSuggestions] = useState<string[]>([]);
  const [showTagSuggestions, setShowTagSuggestions] = useState(false);
  const [showActorSuggestions, setShowActorSuggestions] = useState(false);
  const [tagInputValue, setTagInputValue] = useState('');
  const [actorInputValue, setActorInputValue] = useState('');
  
  // Clip name autocomplete
  const [allClipNameSuggestions, setAllClipNameSuggestions] = useState<string[]>([]);
  const [filteredClipNameSuggestions, setFilteredClipNameSuggestions] = useState<string[]>([]);
  const [showClipNameSuggestions, setShowClipNameSuggestions] = useState(false);
  const clipNameInputRef = useRef<HTMLInputElement>(null);
  const clipNameSuggestionsRef = useRef<HTMLDivElement>(null);
  
  const searchInputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const tagInputRef = useRef<HTMLInputElement>(null);
  const actorInputRef = useRef<HTMLInputElement>(null);
  const tagSuggestionsRef = useRef<HTMLDivElement>(null);
  const actorSuggestionsRef = useRef<HTMLDivElement>(null);

  // Search movies as user types
  useEffect(() => {
    if (!isOpen) return;
    
    const searchMoviesAsync = async () => {
      if (searchQuery.trim().length < 2) {
        setSearchResults([]);
        setShowResults(false);
        return;
      }

      setIsSearching(true);
      try {
        // Call searchMovies with default filters to search all content types
        const defaultFilters = {
          contentTypes: ['movie', 'series', 'episode', 'clip'] as const,
          searchIn: ['quote', 'tag', 'actor'] as const,
        };
        const results = await searchMovies(searchQuery.trim(), defaultFilters);
        setSearchResults(results);
        setShowResults(true);
      } catch (error: any) {
        console.error('Error searching movies:', error);
        console.error('Error details:', error?.message, error?.stack);
        setSearchResults([]);
        setShowResults(false);
        // Show user-friendly error
        alert(`Error searching: ${error?.message || 'Unknown error'}`);
      } finally {
        setIsSearching(false);
      }
    };

    const debounceTimer = setTimeout(searchMoviesAsync, 300);
    return () => clearTimeout(debounceTimer);
  }, [searchQuery, isOpen]);

  // Close results when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        resultsRef.current &&
        !resultsRef.current.contains(event.target as Node) &&
        searchInputRef.current &&
        !searchInputRef.current.contains(event.target as Node)
      ) {
        setShowResults(false);
      }
      if (
        tagSuggestionsRef.current &&
        !tagSuggestionsRef.current.contains(event.target as Node) &&
        tagInputRef.current &&
        !tagInputRef.current.contains(event.target as Node)
      ) {
        setShowTagSuggestions(false);
      }
      if (
        actorSuggestionsRef.current &&
        !actorSuggestionsRef.current.contains(event.target as Node) &&
        actorInputRef.current &&
        !actorInputRef.current.contains(event.target as Node)
      ) {
        setShowActorSuggestions(false);
      }
      if (
        clipNameSuggestionsRef.current &&
        !clipNameSuggestionsRef.current.contains(event.target as Node) &&
        clipNameInputRef.current &&
        !clipNameInputRef.current.contains(event.target as Node)
      ) {
        setShowClipNameSuggestions(false);
      }
    };

    if (showResults || showTagSuggestions || showActorSuggestions || showClipNameSuggestions) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showResults, showTagSuggestions, showActorSuggestions, showClipNameSuggestions]);

  // Load clip name suggestions from localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    const loadSuggestions = () => {
      try {
        const allClipData = localStorage.getItem('linkedClipsData');
        if (allClipData) {
          const clips = JSON.parse(allClipData);
          // Get actual clip names (not keys)
          const clipNames = Object.values(clips).map((c: any) => c.clipName).filter(Boolean);
          setAllClipNameSuggestions(clipNames);
          console.log('Loaded clip name suggestions:', clipNames);
        } else {
          console.log('No linkedClipsData found in localStorage');
        }
      } catch (e) {
        console.error('Error loading clip name suggestions:', e);
      }
    };
    
    if (isOpen) {
      loadSuggestions();
    }
  }, [isOpen]);

  // Load last linked clip data from localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    if (isOpen) {
      // Don't auto-populate on open - let user type clip name first
      // Focus search input when modal opens
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
    } else {
      setSearchQuery('');
      setSearchResults([]);
      setSelectedMovie(null);
      setShowResults(false);
      setSize(''); // Only clear size, keep other fields for next link
    }
  }, [isOpen]);

  // Load suggestions when movie is selected
  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    if (selectedMovie) {
      // Load tags and actors from movie
      const movieTags = selectedMovie.tags || [];
      const movieCast = selectedMovie.cast || [];
      
      // Load previously used tags/actors from all linked clips
      let previousTags: string[] = [];
      let previousActors: string[] = [];
      
      try {
        const allClipData = localStorage.getItem('linkedClipsData');
        if (allClipData) {
          try {
            const clips = JSON.parse(allClipData);
            // Collect all tags and actors from all stored clips
            Object.values(clips).forEach((clipData: any) => {
              if (clipData.tags) previousTags.push(...clipData.tags);
              if (clipData.actorsInScene) previousActors.push(...clipData.actorsInScene);
            });
          } catch (e) {
            // Ignore
          }
        }
      } catch (e) {
        console.error('Error accessing localStorage:', e);
      }
      
      // Combine and deduplicate
      const allTags = [...new Set([...movieTags, ...previousTags])];
      const allActors = [...new Set([...movieCast, ...previousActors])];
      
      setAllTagSuggestions(allTags);
      setAllActorSuggestions(allActors);
    }
  }, [selectedMovie]);

  const handleSelectMovie = (movie: Movie) => {
    setSelectedMovie(movie);
    setSearchQuery(movie.title);
    setShowResults(false);
  };

  // Handle clip name input with autocomplete
  const handleClipNameChange = (value: string) => {
    setClipName(value);
    
    if (value.trim().length > 0) {
      const query = value.toLowerCase();
      const filtered = allClipNameSuggestions.filter(name => 
        name.toLowerCase().includes(query) && name.toLowerCase() !== query
      );
      setFilteredClipNameSuggestions(filtered);
      setShowClipNameSuggestions(filtered.length > 0);
      console.log('Filtered clip name suggestions:', filtered, 'for query:', query);
    } else {
      setFilteredClipNameSuggestions([]);
      setShowClipNameSuggestions(false);
    }
  };

  const handleClipNameSuggestionClick = (e: React.MouseEvent, suggestedName: string) => {
    e.preventDefault();
    e.stopPropagation();
    
    // Update clip name first - this should update the input since it's controlled
    setClipName(suggestedName);
    setShowClipNameSuggestions(false);
    
    // Load data for this clip name
    if (typeof window !== 'undefined') {
      try {
        const allClipData = localStorage.getItem('linkedClipsData');
        if (allClipData) {
          const clips = JSON.parse(allClipData);
          // Find clip by name (case-insensitive)
          const clipData = Object.values(clips).find((c: any) => 
            c.clipName && c.clipName.toLowerCase() === suggestedName.toLowerCase()
          ) as any;
          
          if (clipData) {
            // Auto-fill all fields except size
            if (clipData.description) setDescription(clipData.description);
            if (clipData.tags && clipData.tags.length > 0) {
              setTags(clipData.tags.join(', '));
              setTagInputValue(clipData.tags.join(', '));
            }
            if (clipData.actorsInScene && clipData.actorsInScene.length > 0) {
              setActorsInScene(clipData.actorsInScene.join(', '));
              setActorInputValue(clipData.actorsInScene.join(', '));
            }
          }
        }
      } catch (e) {
        console.error('Error loading clip data:', e);
      }
    }
  };

  // Handle tag input with autocomplete
  const handleTagInputChange = (value: string) => {
    setTagInputValue(value);
    setTags(value);
    
    if (value.trim().length > 0) {
      const query = value.split(',').pop()?.trim().toLowerCase() || '';
      if (query.length > 0) {
        const currentTags = value.split(',').map(t => t.trim().toLowerCase()).filter(t => t.length > 0);
        const filtered = allTagSuggestions.filter(tag => 
          tag.toLowerCase().includes(query) && 
          !currentTags.includes(tag.toLowerCase())
        );
        setFilteredTagSuggestions(filtered);
        setShowTagSuggestions(filtered.length > 0);
      } else {
        setShowTagSuggestions(false);
      }
    } else {
      setShowTagSuggestions(false);
    }
  };

  const handleTagSuggestionClick = (e: React.MouseEvent, tag: string) => {
    e.preventDefault();
    e.stopPropagation();
    
    // Get current value from tagInputValue (what's actually in the input)
    const currentValue = tagInputValue || '';
    const currentTags = currentValue.split(',').map(t => t.trim()).filter(t => t.length > 0);
    
    // Check if tag is already in the list (case-insensitive)
    const tagLower = tag.toLowerCase();
    const isAlreadyAdded = currentTags.some(t => t.toLowerCase() === tagLower);
    
    if (!isAlreadyAdded) {
      // If there's a partial text being typed, replace it with the full tag name
      // Otherwise, append the tag
      let newValue = '';
      if (currentValue.trim().length > 0) {
        // Check if the last part matches what we're typing
        const lastPart = currentValue.split(',').pop()?.trim() || '';
        if (lastPart.length > 0 && tag.toLowerCase().includes(lastPart.toLowerCase())) {
          // Replace the last part with the full tag name
          const parts = currentValue.split(',').slice(0, -1);
          newValue = parts.length > 0 
            ? [...parts, tag].join(', ')
            : tag;
        } else {
          // Append the tag with a comma
          newValue = currentValue.trim() + (currentValue.trim().endsWith(',') ? ' ' : ', ') + tag;
        }
      } else {
        newValue = tag;
      }
      
      setTags(newValue);
      setTagInputValue(newValue);
    }
    
    setShowTagSuggestions(false);
    
    // Refocus the input after a brief delay
    setTimeout(() => {
      tagInputRef.current?.focus();
      // Move cursor to end
      if (tagInputRef.current) {
        const length = tagInputRef.current.value.length;
        tagInputRef.current.setSelectionRange(length, length);
      }
    }, 0);
  };

  // Handle actor input with autocomplete
  const handleActorInputChange = (value: string) => {
    setActorInputValue(value);
    setActorsInScene(value);
    
    if (value.trim().length > 0) {
      const query = value.split(',').pop()?.trim().toLowerCase() || '';
      if (query.length > 0) {
        const currentActors = value.split(',').map(a => a.trim().toLowerCase()).filter(a => a.length > 0);
        const filtered = allActorSuggestions.filter(actor => 
          actor.toLowerCase().includes(query) && 
          !currentActors.includes(actor.toLowerCase())
        );
        setFilteredActorSuggestions(filtered);
        setShowActorSuggestions(filtered.length > 0);
      } else {
        setShowActorSuggestions(false);
      }
    } else {
      setShowActorSuggestions(false);
    }
  };

  const handleActorSuggestionClick = (e: React.MouseEvent, actor: string) => {
    e.preventDefault();
    e.stopPropagation();
    
    // Get current value from actorInputValue (what's actually in the input)
    const currentValue = actorInputValue || '';
    const currentActors = currentValue.split(',').map(a => a.trim()).filter(a => a.length > 0);
    
    // Check if actor is already in the list (case-insensitive)
    const actorLower = actor.toLowerCase();
    const isAlreadyAdded = currentActors.some(a => a.toLowerCase() === actorLower);
    
    if (!isAlreadyAdded) {
      // If there's a partial text being typed, replace it with the full actor name
      // Otherwise, append the actor
      let newValue = '';
      if (currentValue.trim().length > 0) {
        // Check if the last part matches what we're typing
        const lastPart = currentValue.split(',').pop()?.trim() || '';
        if (lastPart.length > 0 && actor.toLowerCase().includes(lastPart.toLowerCase())) {
          // Replace the last part with the full actor name
          const parts = currentValue.split(',').slice(0, -1);
          newValue = parts.length > 0 
            ? [...parts, actor].join(', ')
            : actor;
        } else {
          // Append the actor with a comma
          newValue = currentValue.trim() + (currentValue.trim().endsWith(',') ? ' ' : ', ') + actor;
        }
      } else {
        newValue = actor;
      }
      
      setActorsInScene(newValue);
      setActorInputValue(newValue);
    }
    
    setShowActorSuggestions(false);
    
    // Refocus the input after a brief delay
    setTimeout(() => {
      actorInputRef.current?.focus();
      // Move cursor to end
      if (actorInputRef.current) {
        const length = actorInputRef.current.value.length;
        actorInputRef.current.setSelectionRange(length, length);
      }
    }, 0);
  };

  const handleLink = async () => {
    if (!selectedMovie || !fileId || !projectId) {
      alert('Please select a movie/series');
      return;
    }

    setIsLinking(true);
    try {
      const finalClipName = clipName.trim() || fileName;
      const finalDescription = description.trim() || undefined;
      const finalActors = actorInputValue.split(',').map(a => a.trim()).filter(a => a.length > 0);
      const finalTags = tagInputValue.split(',').map(t => t.trim()).filter(t => t.length > 0);

      const response = await fetch('/api/projects/link-to-movie', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fileId,
          projectId,
          movieId: selectedMovie.id,
          movieTitle: selectedMovie.title,
          movieType: selectedMovie.type || 'movie',
          fileName,
          fileUrl,
          clipName: finalClipName,
          size: size.trim() || undefined,
          description: finalDescription,
          actorsInScene: finalActors,
          tags: finalTags,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        
        // Save this link data to localStorage keyed by clip name (except size)
        if (typeof window !== 'undefined') {
          try {
            // Load existing clips data
            const existingData = localStorage.getItem('linkedClipsData');
            const clipsData = existingData ? JSON.parse(existingData) : {};
            
            // Store data keyed by clip name (case-insensitive key)
            const clipNameKey = finalClipName.toLowerCase();
            clipsData[clipNameKey] = {
              clipName: finalClipName,
              description: finalDescription,
              tags: finalTags,
              actorsInScene: finalActors,
              movieId: selectedMovie.id,
            };
            
            localStorage.setItem('linkedClipsData', JSON.stringify(clipsData));
            
            // Update suggestions list
            const clipNames = Object.values(clipsData).map((c: any) => c.clipName).filter(Boolean);
            setAllClipNameSuggestions(clipNames);
            console.log('Updated clip name suggestions after save:', clipNames);
          } catch (e) {
            console.error('Error saving to localStorage:', e);
          }
        }
        
        alert(`Successfully linked "${fileName}" to "${selectedMovie.title}"`);
        if (onSuccess) onSuccess();
        onClose();
      } else {
        const error = await response.json();
        alert(`Failed to link file: ${error.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error linking file to movie:', error);
      alert('Failed to link file. Please try again.');
    } finally {
      setIsLinking(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-semibold text-white">Link to Movie/Series</h2>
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

        <div className="space-y-6">
          {/* File Info */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">File</label>
            <div className="px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-gray-300 text-sm">
              {fileName}
            </div>
          </div>

          {/* Movie/Series Search */}
          <div className="relative">
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Search Movie/Series <span className="text-red-400">*</span>
            </label>
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (selectedMovie) {
                  setSelectedMovie(null);
                }
              }}
              onFocus={() => {
                if (searchResults.length > 0) {
                  setShowResults(true);
                }
              }}
              placeholder="Type to search for a movie or series..."
              className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-white placeholder-gray-500 focus:outline-none focus:border-[#404040]"
            />
            
            {/* Search Results Dropdown */}
            {showResults && searchResults.length > 0 && (
              <div
                ref={resultsRef}
                className="absolute z-10 w-full mt-1 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg shadow-lg max-h-60 overflow-y-auto"
              >
                {searchResults.map((movie) => (
                  <button
                    key={movie.id}
                    onClick={() => handleSelectMovie(movie)}
                    className="w-full px-4 py-3 text-left hover:bg-[#2a2a2a] transition-colors border-b border-[#2a2a2a] last:border-b-0"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex-1">
                        <div className="text-white font-medium">{movie.title}</div>
                        <div className="text-xs text-gray-400 mt-1">
                          {movie.type === 'tv-series' ? 'TV Series' : 'Movie'} • {movie.year}
                          {movie.director && ` • ${movie.director}`}
                        </div>
                      </div>
                      {selectedMovie?.id === movie.id && (
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={2}
                          stroke="currentColor"
                          className="w-5 h-5 text-blue-500"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                        </svg>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {isSearching && (
              <div className="absolute right-3 top-9">
                <div className="w-4 h-4 border-2 border-gray-600 border-t-white rounded-full animate-spin"></div>
              </div>
            )}
          </div>

          {/* Show form fields after movie is selected */}
          {selectedMovie && (
            <>
              <div className="border-t border-[#2a2a2a] pt-4">
                <div className="text-sm text-gray-400 mb-4">
                  Selected: <span className="text-white font-medium">{selectedMovie.title}</span>
                </div>
              </div>

              {/* Clip Name */}
              <div className="relative">
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Clip Name
                </label>
                <input
                  ref={clipNameInputRef}
                  type="text"
                  value={clipName}
                  onChange={(e) => handleClipNameChange(e.target.value)}
                  onFocus={() => {
                    if (allClipNameSuggestions.length > 0 && clipName.trim().length > 0) {
                      handleClipNameChange(clipName);
                    }
                  }}
                  placeholder={fileName}
                  className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-white placeholder-gray-500 focus:outline-none focus:border-[#404040]"
                />
                
                {/* Clip Name Suggestions Dropdown */}
                {showClipNameSuggestions && filteredClipNameSuggestions.length > 0 && (
                  <div
                    ref={clipNameSuggestionsRef}
                    className="absolute z-10 w-full mt-1 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg shadow-lg max-h-40 overflow-y-auto"
                  >
                    {filteredClipNameSuggestions.map((name, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={(e) => handleClipNameSuggestionClick(e, name)}
                        className="w-full px-4 py-2 text-left hover:bg-[#2a2a2a] transition-colors border-b border-[#2a2a2a] last:border-b-0 text-white text-sm"
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Size/Aspect Ratio */}
              <div className="relative">
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Size/Aspect Ratio
                </label>
                <select
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                  className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-white focus:outline-none focus:border-[#404040] appearance-none cursor-pointer pr-10"
                >
                  <option value="" className="bg-[#0f0f0f] text-white">Select aspect ratio...</option>
                  <option value="16:9" className="bg-[#0f0f0f] text-white">16:9</option>
                  <option value="9:16" className="bg-[#0f0f0f] text-white">9:16</option>
                  <option value="1:1" className="bg-[#0f0f0f] text-white">1:1</option>
                  <option value="4:5" className="bg-[#0f0f0f] text-white">4:5</option>
                </select>
                <div className="absolute right-3 top-9 pointer-events-none">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-400">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                  </svg>
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Clip Description
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe this clip..."
                  rows={3}
                  className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-white placeholder-gray-500 focus:outline-none focus:border-[#404040] resize-none"
                />
              </div>

              {/* Who's in this scene? */}
              <div className="relative">
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Who's in this scene?
                </label>
                <input
                  ref={actorInputRef}
                  type="text"
                  value={actorInputValue}
                  onChange={(e) => handleActorInputChange(e.target.value)}
                  onFocus={() => {
                    if (allActorSuggestions.length > 0 && actorInputValue.trim().length > 0) {
                      handleActorInputChange(actorInputValue);
                    }
                  }}
                  placeholder="Comma-separated actor names (e.g., Tom Cruise, Emily Blunt)"
                  className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-white placeholder-gray-500 focus:outline-none focus:border-[#404040]"
                />
                <p className="text-xs text-gray-500 mt-1">Separate multiple actors with commas</p>
                
                {/* Actor Suggestions Dropdown */}
                {showActorSuggestions && filteredActorSuggestions.length > 0 && (
                  <div
                    ref={actorSuggestionsRef}
                    className="absolute z-10 w-full mt-1 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg shadow-lg max-h-40 overflow-y-auto"
                  >
                    {filteredActorSuggestions.map((actor, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={(e) => handleActorSuggestionClick(e, actor)}
                        className="w-full px-4 py-2 text-left hover:bg-[#2a2a2a] transition-colors border-b border-[#2a2a2a] last:border-b-0 text-white text-sm"
                      >
                        {actor}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Tags */}
              <div className="relative">
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Tags
                </label>
                <input
                  ref={tagInputRef}
                  type="text"
                  value={tagInputValue}
                  onChange={(e) => handleTagInputChange(e.target.value)}
                  onFocus={() => {
                    if (allTagSuggestions.length > 0 && tagInputValue.trim().length > 0) {
                      handleTagInputChange(tagInputValue);
                    }
                  }}
                  placeholder="Comma-separated tags (e.g., action, dramatic, emotional)"
                  className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-white placeholder-gray-500 focus:outline-none focus:border-[#404040]"
                />
                <p className="text-xs text-gray-500 mt-1">Separate multiple tags with commas</p>
                
                {/* Tag Suggestions Dropdown */}
                {showTagSuggestions && filteredTagSuggestions.length > 0 && (
                  <div
                    ref={tagSuggestionsRef}
                    className="absolute z-10 w-full mt-1 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg shadow-lg max-h-40 overflow-y-auto"
                  >
                    {filteredTagSuggestions.map((tag, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={(e) => handleTagSuggestionClick(e, tag)}
                        className="w-full px-4 py-2 text-left hover:bg-[#2a2a2a] transition-colors border-b border-[#2a2a2a] last:border-b-0 text-white text-sm"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 mt-6 pt-6 border-t border-[#2a2a2a]">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-400 hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleLink}
            disabled={!selectedMovie || isLinking}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm rounded-lg transition-colors"
          >
            {isLinking ? 'Linking...' : 'Link to Movie/Series'}
          </button>
        </div>
      </div>
    </div>
  );
}

