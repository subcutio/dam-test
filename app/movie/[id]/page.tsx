'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Movie, getMovieById } from '@/data/mockMovies';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import MovieDetail from '@/components/MovieDetail';

export default function MovieDetailPage() {
  const params = useParams();
  const router = useRouter();
  const movieId = params?.id as string;
  const [movie, setMovie] = useState<Movie | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadMovie = async () => {
    if (!movieId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    
    try {
      // Load from mock data or AWS
      const movieData = await getMovieById(movieId);
      if (movieData) {
        setMovie(movieData);
      } else {
        setMovie(null);
      }
    } catch (error) {
      console.error('Error loading movie:', error);
      setMovie(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadMovie();
  }, [movieId]);

  // Listen for content updates to refresh
  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    const handleContentUpdate = () => {
      loadMovie();
    };
    
    window.addEventListener('contentUpdated', handleContentUpdate);
    
    return () => {
      window.removeEventListener('contentUpdated', handleContentUpdate);
    };
  }, [movieId]);

  if (isLoading) {
    return (
      <div className="flex h-screen bg-[#0f0f0f]">
        <Sidebar />
        <SecondarySidebar />
        <main className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center gap-4">
            <div className="w-8 h-8 border-2 border-gray-600 border-t-white rounded-full animate-spin"></div>
            <p className="text-gray-400 text-sm">Loading...</p>
          </div>
        </main>
      </div>
    );
  }

  if (!movie) {
    return (
      <div className="flex h-screen bg-[#0f0f0f]">
        <Sidebar />
        <SecondarySidebar />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <p className="text-gray-400 text-lg">Movie not found</p>
            <button
              onClick={() => router.push('/')}
              className="mt-4 text-blue-400 hover:text-blue-300"
            >
              Back to home
            </button>
          </div>
        </main>
      </div>
    );
  }

  const handleBack = () => {
    // Check if we came from all-titles page
    const previousPage = sessionStorage.getItem('previousPage');
    if (previousPage === '/all-titles') {
      sessionStorage.removeItem('previousPage'); // Clear it after using
      router.push('/all-titles');
    } else {
      router.push('/');
    }
  };

  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar />
      <SecondarySidebar />
      <main className="flex-1 flex flex-col px-4 overflow-y-auto">
        <div className="w-full pt-8 pb-8">
          <MovieDetail 
            movie={movie} 
            onBack={handleBack}
            onPersonClick={(personName) => router.push(`/?person=${encodeURIComponent(personName)}`)}
          />
        </div>
      </main>
    </div>
  );
}
