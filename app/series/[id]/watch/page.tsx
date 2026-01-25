'use client';

/**
 * Series Player Page
 * 
 * Route: /series/[id]/watch?season=X&episode=Y
 * 
 * Displays the full TV series episode player with video editing tools.
 * This page is specifically for TV series (not movies).
 * 
 * Differences from Movie Player Page:
 * - Season/episode dropdown selectors in header
 * - URL parameters for season/episode (?season=X&episode=Y)
 * - Shows season/episode info (S1E1) in title
 * - Updates URL without page reload when switching episodes
 * - Different URL structure (/series/[id]/watch vs /movie/[id]/watch)
 */
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Movie, mockMoviesWithMetadata, getContentUrl } from '@/data/mockMovies';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import ShareModal from '@/components/ShareModal';
import VideoToolsPanel from '@/components/VideoToolsPanel';
import { getVideoFileUrl, getVideoFile, getEpisodesForContent } from '@/lib/uploadContent';

export default function SeriesPlayerPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const seriesId = params.id as string;
  const [series, setSeries] = useState<Movie | null>(null);
  const [episodes, setEpisodes] = useState<any[]>([]); // Episodes for the series
  const [isLoading, setIsLoading] = useState(true);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  
  // Get season/episode from URL or default to 1
  const seasonFromUrl = searchParams.get('season') ? parseInt(searchParams.get('season')!) : 1;
  const episodeFromUrl = searchParams.get('episode') ? parseInt(searchParams.get('episode')!) : 1;
  const [selectedSeason, setSelectedSeason] = useState<number>(seasonFromUrl);
  const [selectedEpisode, setSelectedEpisode] = useState<number>(episodeFromUrl);
  const [previewCut, setPreviewCut] = useState<{ start: string; end: string; aspectRatio: '16:9' | '9:16' | '1:1' } | null>(null);
  const [subtitleSettings, setSubtitleSettings] = useState<{
    enabled: boolean;
    position: 'bottom' | 'top' | 'center';
    style: 'default' | 'bold' | 'outline';
    fontSize: 'small' | 'medium' | 'large';
    animation: 'none' | 'fade' | 'slide' | 'typewriter';
    fontFamily: 'default' | 'sans' | 'serif' | 'mono';
    height: number;
    strokeWidth: number;
    strokeColor: string;
    textColor: string;
    backgroundColor: string;
    backgroundOpacity: number;
  } | null>(null);

  const loadSeriesData = () => {
    setIsLoading(true);
    // Get uploaded content from localStorage
    let uploadedContent: Movie[] = [];
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('uploaded_content');
        uploadedContent = stored ? JSON.parse(stored) : [];
      } catch (e) {
        console.error('Error loading uploaded content:', e);
      }
    }
    
    // Search in both mock data and uploaded content
    const allMovies = [...mockMoviesWithMetadata, ...uploadedContent];
    const foundSeries = allMovies.find(m => m.id === seriesId && m.type === 'tv-series');
    setSeries(foundSeries || null);
    
    // Load episodes if this is uploaded content
    if (foundSeries && foundSeries.id.startsWith('uploaded-')) {
      const uploadedEpisodes = getEpisodesForContent(foundSeries.id);
      console.log('Loaded episodes for series:', foundSeries.id);
      console.log('Episodes found:', uploadedEpisodes.length);
      uploadedEpisodes.forEach((ep, idx) => {
        console.log(`Episode ${idx + 1}:`, {
          id: ep.id,
          episodeNumber: ep.episodeNumber,
          season: ep.season,
          title: ep.title,
          hasVideoFile: ep.hasVideoFile
        });
      });
      setEpisodes(uploadedEpisodes);
    }
    
    setIsLoading(false);
  };

  useEffect(() => {
    loadSeriesData();
  }, [seriesId]);

  // Listen for content updates
  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    const handleContentUpdate = () => {
      console.log('Content updated, reloading series data...');
      loadSeriesData();
    };
    
    window.addEventListener('contentUpdated', handleContentUpdate);
    
    return () => {
      window.removeEventListener('contentUpdated', handleContentUpdate);
    };
  }, [seriesId]);
  
  // Load video URL for the selected episode
  useEffect(() => {
    if (!series || !series.id.startsWith('uploaded-') || !selectedEpisode) {
      setVideoUrl(null);
      return;
    }

    // Use the selected episode number directly - this matches what's stored in IndexedDB
    const episodeContentId = `${series.id}-episode-${selectedEpisode}`;
    console.log(`Loading episode ${selectedEpisode} with contentId: ${episodeContentId}`);
    console.log('Episodes available:', episodes.length);
    
    setVideoUrl(null); // Clear previous video while loading
    
    getVideoFileUrl(episodeContentId).then(url => {
      if (url) {
        console.log(`✅ Episode ${selectedEpisode} video loaded successfully!`);
        setVideoUrl(url);
      } else {
        console.warn(`❌ No video file found for episode ${selectedEpisode}`);
        console.log('ContentId tried:', episodeContentId);
        console.log('Available episodes:', episodes.map(e => ({
          episodeNumber: e.episodeNumber,
          season: e.season,
          title: e.title
        })));
        setVideoUrl(null);
      }
    }).catch(error => {
      console.error('Error loading episode video:', error);
      setVideoUrl(null);
    });
  }, [series?.id, selectedEpisode]);

  // Update URL when season/episode changes (without reloading the page)
  useEffect(() => {
    if (series && series.type === 'tv-series') {
      const newUrl = `/series/${seriesId}/watch?season=${selectedSeason}&episode=${selectedEpisode}`;
      // Use replace to update URL without reloading - just for sharing/bookmarking
      window.history.replaceState({}, '', newUrl);
    }
  }, [selectedSeason, selectedEpisode, seriesId, series]);

  // Sync state with URL params on mount or URL change
  useEffect(() => {
    const season = searchParams.get('season') ? parseInt(searchParams.get('season')!) : 1;
    const episode = searchParams.get('episode') ? parseInt(searchParams.get('episode')!) : 1;
    setSelectedSeason(season);
    setSelectedEpisode(episode);
  }, [searchParams]);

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
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#2a2a2a]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={() => router.push(getContentUrl(series))}
                className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors"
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
                <span className="text-sm">Back to Details</span>
              </button>
              <div>
                <h1 className="text-xl font-semibold text-white">
                  {series.title}
                  {series.type === 'tv-series' && (
                    <span className="ml-2 text-base font-normal text-gray-400">
                      • S{selectedSeason}E{selectedEpisode}
                    </span>
                  )}
                </h1>
                <p className="text-sm text-gray-400 mt-1">
                  {series.director} • {series.year} • {series.runtime}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {/* Season/Episode Selector for TV Series */}
              {series.type === 'tv-series' && (
                <div className="flex items-center gap-2">
                  {series.seasons && (
                    <select
                      value={selectedSeason}
                      onChange={(e) => {
                        const newSeason = Number(e.target.value);
                        setSelectedSeason(newSeason);
                        // Find first episode in new season, or default to 1
                        const seasonEpisodes = episodes.filter(e => e.season === newSeason);
                        setSelectedEpisode(seasonEpisodes.length > 0 ? seasonEpisodes[0].episodeNumber : 1);
                      }}
                      className="px-3 py-2 bg-[#171717] border border-[#2a2a2a] hover:border-[#404040] text-white text-sm rounded-lg transition-colors focus:outline-none focus:border-[#404040]"
                    >
                      {Array.from({ length: series.seasons || 1 }, (_, i) => i + 1).map((season) => (
                        <option key={season} value={season}>
                          Season {season}
                        </option>
                      ))}
                    </select>
                  )}
                  <select
                    value={selectedEpisode}
                    onChange={(e) => {
                      setSelectedEpisode(Number(e.target.value));
                    }}
                    className="px-3 py-2 bg-[#171717] border border-[#2a2a2a] hover:border-[#404040] text-white text-sm rounded-lg transition-colors focus:outline-none focus:border-[#404040]"
                  >
                    {episodes.length > 0 ? (
                      // Use actual uploaded episodes
                      episodes
                        .filter(e => !selectedSeason || e.season === selectedSeason || !e.season)
                        .sort((a, b) => {
                          const seasonA = a.season || 1;
                          const seasonB = b.season || 1;
                          if (seasonA !== seasonB) return seasonA - seasonB;
                          return a.episodeNumber - b.episodeNumber;
                        })
                        .map((episode) => {
                          const season = episode.season || 1;
                          return (
                            <option key={episode.id} value={episode.episodeNumber}>
                              S{season} E{episode.episodeNumber}{episode.title ? `: ${episode.title}` : ''}
                            </option>
                          );
                        })
                    ) : (
                      // Fallback to estimated episodes if no uploaded episodes
                      Array.from({ length: Math.ceil((series.episodes || 1) / (series.seasons || 1)) }, (_, i) => i + 1).map((episode) => (
                        <option key={episode} value={episode}>
                          Episode {episode}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              )}
              <button
                onClick={() => setIsShareModalOpen(true)}
                className="px-4 py-2 bg-[#171717] border border-[#2a2a2a] hover:border-[#404040] hover:bg-[#2a2a2a] text-white text-sm rounded-lg transition-colors"
              >
                Share
              </button>
              <button 
                onClick={async () => {
                  if (series?.id.startsWith('uploaded-') && selectedEpisode) {
                    try {
                      const episodeContentId = `${series.id}-episode-${selectedEpisode}`;
                      const file = await getVideoFile(episodeContentId);
                      if (file) {
                        // Create a download link
                        const url = URL.createObjectURL(file);
                        const a = document.createElement('a');
                        a.href = url;
                        const episode = episodes.find(e => e.episodeNumber === selectedEpisode);
                        const fileName = episode?.title || `Episode ${selectedEpisode}`;
                        a.download = `${series.title} - ${fileName}.mp4`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                      } else {
                        alert('Episode video file not found');
                      }
                    } catch (error) {
                      console.error('Error downloading episode video:', error);
                      alert('Error downloading episode. Please try again.');
                    }
                  } else {
                    alert('No episode video file available for download');
                  }
                }}
                disabled={!series?.id.startsWith('uploaded-') || !selectedEpisode}
                className="px-4 py-2 bg-[#171717] border border-[#2a2a2a] hover:border-[#404040] hover:bg-[#2a2a2a] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm rounded-lg transition-colors"
              >
                Download
              </button>
            </div>
          </div>
        </div>

        {/* Video Player with Tools */}
        <div className="flex-1 flex bg-black overflow-hidden">
          <div className="flex-1 flex items-center justify-center min-h-0">
            <div className={`w-full bg-gradient-to-br from-[#2a2a2a] to-[#1a1a1a] rounded-lg overflow-hidden flex items-center justify-center border border-[#2a2a2a] mx-6 aspect-[16/9] max-w-7xl relative ${
              previewCut 
                ? previewCut.aspectRatio === '9:16' ? '!aspect-[9/16] !max-w-md' :
                  previewCut.aspectRatio === '1:1' ? '!aspect-[1/1] !max-w-2xl' :
                  ''
                : ''
            }`}>
              {videoUrl ? (
                <video
                  key={`${series.id}-episode-${selectedEpisode}`} // Force reload when episode changes
                  src={videoUrl}
                  controls
                  className="w-full h-full object-contain"
                  onLoadedMetadata={(e) => {
                    console.log('✅ Video metadata loaded for episode:', selectedEpisode);
                    console.log('Video duration:', e.currentTarget.duration);
                  }}
                  onError={(e) => {
                    console.error('❌ Video playback error for episode:', selectedEpisode, e);
                  }}
                  onLoadedData={() => {
                    console.log('✅ Video data loaded for episode:', selectedEpisode);
                  }}
                />
              ) : (
                <div className="text-center w-full">
                  {previewCut && (
                    <div className="mb-3 px-4 py-2 bg-blue-600/20 border border-blue-600/50 rounded text-xs text-blue-300">
                      Preview: {previewCut.start} - {previewCut.end} ({previewCut.aspectRatio})
                    </div>
                  )}
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={1.5}
                    stroke="currentColor"
                    className="w-16 h-16 text-gray-600 mx-auto mb-3"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.986V5.653z" />
                  </svg>
                  <p className="text-sm text-gray-500">Video Player</p>
                  <p className="text-xs text-gray-600 mt-1">{series.title}</p>
                </div>
              )}
              {subtitleSettings?.enabled && (
                <div
                  className={`absolute w-full text-white text-center p-4 pointer-events-none ${
                    subtitleSettings.position === 'bottom' ? 'bottom-0' :
                    subtitleSettings.position === 'top' ? 'top-0' :
                    'top-1/2 -translate-y-1/2'
                  }`}
                  style={{
                    fontSize: subtitleSettings.fontSize === 'small' ? '0.8rem' :
                              subtitleSettings.fontSize === 'large' ? '1.5rem' : '1.1rem',
                    fontFamily: subtitleSettings.fontFamily === 'sans' ? 'sans-serif' :
                                subtitleSettings.fontFamily === 'serif' ? 'serif' :
                                subtitleSettings.fontFamily === 'mono' ? 'monospace' : 'inherit',
                    bottom: subtitleSettings.position === 'bottom' ? `${subtitleSettings.height}%` : undefined,
                    top: subtitleSettings.position === 'top' ? `${subtitleSettings.height}%` : undefined,
                    textShadow: subtitleSettings.style === 'outline' ? `
                      -${subtitleSettings.strokeWidth}px -${subtitleSettings.strokeWidth}px 0 ${subtitleSettings.strokeColor},
                      ${subtitleSettings.strokeWidth}px -${subtitleSettings.strokeWidth}px 0 ${subtitleSettings.strokeColor},
                      -${subtitleSettings.strokeWidth}px ${subtitleSettings.strokeWidth}px 0 ${subtitleSettings.strokeColor},
                      ${subtitleSettings.strokeWidth}px ${subtitleSettings.strokeWidth}px 0 ${subtitleSettings.strokeColor}
                    ` : 'none',
                    color: subtitleSettings.textColor,
                    backgroundColor: `rgba(${parseInt(subtitleSettings.backgroundColor.slice(1, 3), 16)}, ${parseInt(subtitleSettings.backgroundColor.slice(3, 5), 16)}, ${parseInt(subtitleSettings.backgroundColor.slice(5, 7), 16)}, ${subtitleSettings.backgroundOpacity / 100})`,
                  }}
                >
                  {/* Mock Subtitle Text */}
                  <span className={`${subtitleSettings.style === 'bold' ? 'font-bold' : ''}`}>
                    This is a mock subtitle.
                  </span>
                </div>
              )}
            </div>
          </div>
          <VideoToolsPanel 
            type="movie"
            availableAspectRatios={['16:9']}
            selectedAspectRatio="16:9"
            onAspectRatioChange={() => {}}
            onPreviewChange={setPreviewCut}
            onSubtitlesChange={setSubtitleSettings}
            tags={series?.tags || []}
            description={series?.synopsis || ''}
            contentId={series?.id.startsWith('uploaded-') && selectedEpisode ? `${series.id}-episode-${selectedEpisode}` : undefined}
          />
        </div>
      </main>

      <ShareModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        title={series.title}
        type="movie"
      />
    </div>
  );
}

