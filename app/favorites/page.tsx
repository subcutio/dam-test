'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import { mockMoviesWithMetadata, Movie } from '@/data/mockMovies';
import { getAllContentFromAWS, getPosterUrlFromS3 } from '@/lib/aws/client';
import { mockClipsByMovie } from '@/data/mockClips';

export default function FavoritesPage() {
  const router = useRouter();
  const [favorites, setFavorites] = useState<Movie[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [posterUrls, setPosterUrls] = useState<Record<string, string>>({});
  const [loadingPosters, setLoadingPosters] = useState<Set<string>>(new Set());

  useEffect(() => {
    const loadFavorites = async () => {
      setIsLoading(true);
      const favoriteIds = JSON.parse(localStorage.getItem('favorites') || '[]');
      
      if (favoriteIds.length === 0) {
        setFavorites([]);
        setIsLoading(false);
        return;
      }

      const allFavorites: Movie[] = [];

      // Load from mock data
      for (const id of favoriteIds) {
        const mockMovie = mockMoviesWithMetadata.find(m => m.id === id);
        if (mockMovie) {
          allFavorites.push(mockMovie);
        }
      }

      // Load from AWS
      try {
        const awsContent = await getAllContentFromAWS();
        for (const id of favoriteIds) {
          const awsMovie = awsContent.find(c => c.id === id);
          if (awsMovie) {
            // Convert AWS format to Movie format
            const movieData: Movie = {
              id: awsMovie.id,
              title: awsMovie.title,
              director: awsMovie.director || 'Unknown',
              year: awsMovie.year || new Date().getFullYear(),
              cast: awsMovie.cast || [],
              tags: awsMovie.tags || [],
              genre: awsMovie.genre || [],
              runtime: awsMovie.runtime || 'Unknown',
              thumbnail: awsMovie.thumbnail || '/api/placeholder/300/450',
              clipCount: 0,
              synopsis: awsMovie.synopsis,
              rating: awsMovie.rating,
              trailerYoutubeId: awsMovie.trailerYoutubeId,
              type: awsMovie.type === 'tv-series' ? 'tv-series' : 'movie',
              seasons: awsMovie.seasons,
              episodes: awsMovie.episodes,
              videoFileName: awsMovie.videoFileName,
              videoAvailableSize: awsMovie.videoAvailableSize,
              videoVersion: awsMovie.videoVersion,
              hasVideoFile: awsMovie.hasVideoFile || false,
              thumbnailTimestamp: awsMovie.thumbnailTimestamp,
              hasTranscript: awsMovie.hasTranscript || false,
            };
            // Only add if not already in favorites (from mock data)
            if (!allFavorites.find(m => m.id === awsMovie.id)) {
              allFavorites.push(movieData);
            }
          }
        }
      } catch (error) {
        console.error('Error loading favorites from AWS:', error);
      }

      setFavorites(allFavorites);
      setIsLoading(false);
    };

    loadFavorites();
  }, []);

  // Load poster URLs for favorites
  useEffect(() => {
    const loadPosters = async () => {
      const posterUrlsMap: Record<string, string> = {};
      
      const promises = favorites.map(async (movie) => {
        if (movie.thumbnail && movie.thumbnail.startsWith('posters/')) {
          if (loadingPosters.has(movie.id)) return;
          setLoadingPosters(prev => new Set(prev).add(movie.id));
          
          try {
            const posterUrl = await getPosterUrlFromS3(movie.thumbnail);
            if (posterUrl) {
              posterUrlsMap[movie.id] = posterUrl;
            }
          } catch (error) {
            console.error(`Error loading poster for ${movie.id}:`, error);
          } finally {
            setLoadingPosters(prev => {
              const newSet = new Set(prev);
              newSet.delete(movie.id);
              return newSet;
            });
          }
        }
      });

      await Promise.all(promises);
      setPosterUrls(prev => ({ ...prev, ...posterUrlsMap }));
    };

    if (favorites.length > 0) {
      loadPosters();
    }
  }, [favorites]);

  const handleTitleClick = (movie: Movie) => {
    sessionStorage.setItem('previousPage', '/favorites');
    const basePath = movie.type === 'tv-series' ? '/series' : '/movie';
    router.push(`${basePath}/${movie.id}`);
  };

  const getClipCount = (movieId: string): number => {
    const clips = mockClipsByMovie[movieId] || [];
    return clips.length;
  };

  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar />
      <SecondarySidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#2a2a2a]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-2xl font-semibold text-white mb-1">Favorites</h1>
              <p className="text-gray-400 text-sm">
                {favorites.length} {favorites.length === 1 ? 'favorite' : 'favorites'}
              </p>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <div className="flex flex-col items-center gap-4">
                <div className="w-8 h-8 border-2 border-gray-600 border-t-white rounded-full animate-spin"></div>
                <p className="text-gray-400 text-sm">Loading favorites...</p>
              </div>
            </div>
          ) : favorites.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="w-16 h-16 text-gray-600 mx-auto mb-4"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />
                </svg>
                <p className="text-gray-400 text-lg mb-2">No favorites yet</p>
                <p className="text-gray-500 text-sm">Add titles to your favorites to see them here</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3">
              {favorites.map((movie) => (
                <button
                  key={movie.id}
                  onClick={() => handleTitleClick(movie)}
                  className="bg-[#171717] border border-[#2a2a2a] rounded-lg overflow-hidden hover:border-[#404040] transition-all hover:shadow-lg text-left group block"
                >
                  {/* Thumbnail/Poster */}
                  <div className="relative w-full aspect-[2/3] bg-gradient-to-br from-[#2a2a2a] to-[#1a1a1a] overflow-hidden rounded-t-lg">
                    {posterUrls[movie.id] ? (
                      <img
                        src={posterUrls[movie.id]}
                        alt={movie.title}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = '/api/placeholder/300/450';
                        }}
                      />
                    ) : (movie.thumbnail && movie.thumbnail !== '/api/placeholder/300/450' && !movie.thumbnail.startsWith('posters/')) ? (
                      <img
                        src={movie.thumbnail}
                        alt={movie.title}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = '/api/placeholder/300/450';
                        }}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          className="w-6 h-6 text-gray-600"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 20.25h12m-7.5-3v3m3-3v3m-10.125-3h17.25c.621 0 1.125-.504 1.125-1.125V4.875c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125z" />
                        </svg>
                      </div>
                    )}
                    {/* Favorite icon */}
                    <div className="absolute top-1 left-1 bg-black/80 p-1 rounded-full">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        className="w-3 h-3 text-red-500"
                      >
                        <path d="M11.645 20.91l-.007-.003-.022-.012a15.247 15.247 0 01-.383-.218 25.18 25.18 0 01-4.244-3.17C4.688 15.36 2.25 12.174 2.25 8.25 2.25 5.322 4.714 3 7.688 3A5.5 5.5 0 0112 5.052 5.5 5.5 0 0116.313 3c2.973 0 5.437 2.322 5.437 5.25 0 3.925-2.438 7.111-4.739 9.256a25.175 25.175 0 01-4.244 3.17 15.247 15.247 0 01-.383.219l-.022.012-.007.004-.003.001a.752.752 0 01-.704 0l-.003-.001z" />
                      </svg>
                    </div>
                    {/* Clip count badge */}
                    {getClipCount(movie.id) > 0 && (
                      <div className="absolute top-1 right-1 bg-black/80 px-1 py-0.5 rounded text-[9px] text-white font-medium">
                        {getClipCount(movie.id)}
                      </div>
                    )}
                  </div>
                  
                  {/* Content Info */}
                  <div className="p-2">
                    <h3 className="text-xs font-medium text-white mb-1 group-hover:text-gray-200 transition-colors line-clamp-2 leading-tight">
                      {movie.title}
                    </h3>
                    <div className="flex items-center justify-between text-[10px] text-gray-400">
                      <span>{movie.year}</span>
                      <span className="text-gray-500 capitalize">
                        {movie.type === 'tv-series' ? 'Series' : 'Movie'}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}



