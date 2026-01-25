'use client';

/**
 * Series Detail Page
 * 
 * Route: /series/[id]
 * 
 * Displays detailed information for a single TV series (not movies).
 * Uses the MovieDetail component which handles both movies and series,
 * but this page specifically filters for TV series only.
 * 
 * Differences from Movie Detail Page:
 * - Only shows TV series (type === 'tv-series')
 * - Shows season/episode information
 * - Displays season/episode filters for clips
 * - Different URL structure (/series/[id] vs /movie/[id])
 * - Shows "X seasons, Y episodes" instead of runtime
 */
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Movie } from '@/data/mockMovies';
import { getContentFromAWS } from '@/lib/aws/client';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import MovieDetail from '@/components/MovieDetail';

export default function SeriesDetailPage() {
  const params = useParams();
  const router = useRouter();
  const seriesId = params.id as string;
  const [series, setSeries] = useState<Movie | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadSeries = async () => {
    if (typeof window === 'undefined') return;
    setIsLoading(true);
    try {
      // Load from AWS (only source of truth - no mock data)
      try {
        const awsContent = await getContentFromAWS(seriesId);
        if (awsContent && awsContent.type === 'tv-series') {
          // Convert AWS format to Movie format
          const seriesData: Movie = {
            id: awsContent.id,
            title: awsContent.title,
            director: awsContent.director || 'Unknown',
            year: awsContent.year || new Date().getFullYear(),
            cast: awsContent.cast || [],
            tags: awsContent.tags || [],
            genre: awsContent.genre || [],
            runtime: awsContent.runtime || 'Unknown',
            thumbnail: awsContent.thumbnail || '/api/placeholder/300/450',
            clipCount: 0,
            synopsis: awsContent.synopsis,
            rating: awsContent.rating,
            trailerYoutubeId: awsContent.trailerYoutubeId,
            type: 'tv-series',
            seasons: awsContent.seasons,
            episodes: awsContent.episodes,
            videoFileName: awsContent.videoFileName,
            videoAvailableSize: awsContent.videoAvailableSize,
            videoVersion: awsContent.videoVersion,
            hasVideoFile: awsContent.hasVideoFile || false,
            thumbnailTimestamp: awsContent.thumbnailTimestamp,
            hasTranscript: awsContent.hasTranscript || false,
          };
          setSeries(seriesData);
          setIsLoading(false);
          return;
        } else {
          // Not found in AWS - return null (will show "not found" message)
          setSeries(null);
          setIsLoading(false);
          return;
        }
      } catch (awsError) {
        console.error('❌ Error loading from AWS:', awsError);
        // AWS is the only source - show error state
        setSeries(null);
        setIsLoading(false);
        return;
      }
    } catch (error) {
      console.error('Error loading series:', error);
      setSeries(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSeries();
  }, [seriesId]);

  // Listen for content updates to refresh
  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    const handleContentUpdate = () => {
      loadSeries();
    };
    
    window.addEventListener('contentUpdated', handleContentUpdate);
    
    return () => {
      window.removeEventListener('contentUpdated', handleContentUpdate);
    };
  }, [seriesId]);

  const handlePersonClick = (personName: string) => {
    // Navigate to home page with person search
    router.push(`/?person=${encodeURIComponent(personName)}`);
  };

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

  if (!series) {
    return (
      <div className="flex h-screen bg-[#0f0f0f]">
        <Sidebar />
        <SecondarySidebar />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <p className="text-gray-400 text-lg">Series not found</p>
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

  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar />
      <SecondarySidebar />
      <main className="flex-1 flex flex-col px-4 overflow-y-auto">
        <div className="w-full pt-8 pb-8">
          <MovieDetail 
            movie={series} 
            onBack={handleBack}
            onPersonClick={handlePersonClick}
          />
        </div>
      </main>
    </div>
  );
}

