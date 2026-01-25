// Import SearchFilters type
import { SearchFilters } from '@/components/SearchBar';

// Mock movie data for autocomplete suggestions
export const mockMovies: string[] = [
  'The Matrix',
  'Inception',
  'The Dark Knight',
  'Interstellar',
  'Pulp Fiction',
  'The Shawshank Redemption',
  'Forrest Gump',
  'The Godfather',
  'Fight Club',
  'Goodfellas'
];

// Mock folders
export const mockFolders: string[] = [
  'Action Movies',
  'Drama',
  'Comedy',
  'Sci-Fi',
  'Thriller',
  'Classics'
];

// Mock clips
export const mockClips: string[] = [
  'Opening Scene',
  'Best Action Sequence',
  'Emotional Moment',
  'Plot Twist',
  'Final Battle'
];

// Mock movie data with full metadata
export interface Movie {
  id: string;
  title: string;
  director: string;
  year: number;
  cast: string[];
  tags: string[];
  runtime: string;
  thumbnail: string;
  clipCount: number;
  matchReason?: string; // Why this movie matched the search
  synopsis?: string;
  rating?: string;
  genre?: string[];
  trailerYoutubeId?: string; // YouTube video ID for trailer
  type?: 'movie' | 'tv-series'; // Type of content
  seasons?: number; // For TV series
  episodes?: number; // For TV series
  screenplay?: string; // New field
  productionCompany?: string; // New field
  copyright?: string; // New field
  videoFileName?: string; // Video file name
  videoAvailableSize?: string; // Available video size (e.g., 1080p, 4K)
  videoVersion?: string; // Video version (e.g., Theatrical, Director's Cut)
  hasVideoFile?: boolean; // Whether a video file has been uploaded
  videoUrl?: string; // Object URL for the video (temporary, for display)
  videoS3Key?: string; // S3 key for the video file (for AWS storage)
  thumbnailTimestamp?: number; // Timestamp in seconds to use as thumbnail (default: 5 or 1/4 of duration)
  hasTranscript?: boolean; // Whether the video has been transcribed
  transcriptSrt?: string; // SRT format transcript (for subtitles) - stored in IndexedDB, not in Movie object
  transcriptData?: any; // JSON format transcript (for search) - stored in IndexedDB, not in Movie object
}

// Helper function to get the correct URL path based on content type
export function getContentUrl(movie: Movie, path: string = ''): string {
  const basePath = movie.type === 'tv-series' ? '/series' : '/movie';
  return `${basePath}/${movie.id}${path}`;
}

// Helper function to get a movie by ID (checks mock data and local storage)
export async function getMovieById(id: string): Promise<Movie | null> {
  // First check mock data
  const mockMovie = mockMoviesWithMetadata.find(m => m.id === id);
  if (mockMovie) {
    return mockMovie;
  }
  
  // If not found in mock data, check local storage
  try {
    const response = await fetch(`/api/aws/content?id=${encodeURIComponent(id)}`);
    if (response.ok) {
      const localContent = await response.json();
      if (localContent) {
        // Convert local content to Movie format
        const movie: Movie = {
          id: localContent.id,
          title: localContent.title,
          director: localContent.director || '',
          year: localContent.year || new Date().getFullYear(),
          cast: localContent.cast || [],
          tags: localContent.tags || [],
          genre: localContent.genre || [],
          runtime: localContent.runtime || '',
          thumbnail: localContent.thumbnail || '/api/placeholder/300/450',
          clipCount: 0, // Will be loaded separately
          synopsis: localContent.synopsis || '',
          rating: localContent.rating || '',
          trailerYoutubeId: localContent.trailerYoutubeId || '',
          type: localContent.type || 'movie',
          hasVideoFile: localContent.hasVideoFile || false,
          hasTranscript: localContent.hasTranscript || false,
          videoS3Key: localContent.videoS3Key,
          videoUrl: localContent.videoUrl,
          videoFileName: localContent.videoFileName,
          thumbnailTimestamp: localContent.thumbnailTimestamp,
        };
        return movie;
      }
    }
  } catch (error) {
    console.error('Error loading movie from local storage:', error);
  }
  
  return null;
}

// Mock movie data with full metadata
export const mockMoviesWithMetadata: Movie[] = [
  {
    id: '1',
    title: 'The Matrix',
    director: 'The Wachowskis',
    year: 1999,
    cast: ['Keanu Reeves', 'Laurence Fishburne', 'Carrie-Anne Moss', 'Hugo Weaving'],
    tags: ['Sci-Fi', 'Action', 'Philosophy', 'Cyberpunk'],
    genre: ['Action', 'Sci-Fi'],
    runtime: '2h 16m',
    thumbnail: '/api/placeholder/300/450',
    clipCount: 4, // Actual clips: Red Pill or Blue Pill, Bullet Time, Dojo Training, Lobby Shootout
    synopsis: 'A computer hacker learns from mysterious rebels about the true nature of his reality and his role in the war against its controllers.',
    rating: 'R',
    trailerYoutubeId: 'vKQi3bBA1y8',
    type: 'movie',
    hasTranscript: true // Mock transcript available for testing
  },
  {
    id: '2',
    title: 'Inception',
    director: 'Christopher Nolan',
    year: 2010,
    cast: ['Leonardo DiCaprio', 'Marion Cotillard', 'Tom Hardy', 'Ellen Page', 'Joseph Gordon-Levitt'],
    tags: ['Sci-Fi', 'Thriller', 'Mind-Bending', 'Dreams'],
    genre: ['Action', 'Sci-Fi', 'Thriller'],
    runtime: '2h 28m',
    thumbnail: '/api/placeholder/300/450',
    clipCount: 4, // Actual clips: Dream Within a Dream, Paris Folding, Zero Gravity Fight, Spinning Top Ending
    synopsis: 'A skilled thief is given a chance at redemption if he can pull off an impossible task: inception, planting an idea in someone\'s mind.',
    rating: 'PG-13',
    trailerYoutubeId: 'YoHD9XEInc0',
    type: 'movie'
  },
  {
    id: '3',
    title: 'The Dark Knight',
    director: 'Christopher Nolan',
    year: 2008,
    cast: ['Christian Bale', 'Heath Ledger', 'Aaron Eckhart', 'Gary Oldman', 'Maggie Gyllenhaal'],
    tags: ['Superhero', 'Crime', 'Drama', 'Batman'],
    genre: ['Action', 'Crime', 'Drama'],
    runtime: '2h 32m',
    thumbnail: '/api/placeholder/300/450',
    clipCount: 2, // Actual clips: Why So Serious?, Interrogation Scene
    synopsis: 'Batman faces the Joker, a criminal mastermind who seeks to undermine Batman\'s influence and create chaos in Gotham.',
    rating: 'PG-13',
    trailerYoutubeId: 'EXeTwQWrcwY',
    type: 'movie'
  },
  {
    id: '4',
    title: 'Interstellar',
    director: 'Christopher Nolan',
    year: 2014,
    cast: ['Matthew McConaughey', 'Anne Hathaway', 'Jessica Chastain', 'Michael Caine'],
    tags: ['Sci-Fi', 'Space', 'Drama', 'Time'],
    genre: ['Adventure', 'Drama', 'Sci-Fi'],
    runtime: '2h 49m',
    thumbnail: '/api/placeholder/300/450',
    clipCount: 5, // Actual clips: The Launch, Docking Sequence, Water Planet, Tesseract Scene, Reunion with Murph
    synopsis: 'A team of explorers travel through a wormhole in space in an attempt to ensure humanity\'s survival.',
    rating: 'PG-13',
    trailerYoutubeId: 'zSWdZVtGT14',
    type: 'movie'
  },
  {
    id: '5',
    title: 'Pulp Fiction',
    director: 'Quentin Tarantino',
    year: 1994,
    cast: ['John Travolta', 'Samuel L. Jackson', 'Uma Thurman', 'Bruce Willis'],
    tags: ['Crime', 'Drama', 'Non-Linear', 'Classic'],
    genre: ['Crime', 'Drama'],
    runtime: '2h 34m',
    thumbnail: '/api/placeholder/300/450',
    clipCount: 0, // No clips defined for this movie yet
    synopsis: 'The lives of two mob hitmen, a boxer, a gangster and his wife, and a pair of diner bandits intertwine in four tales of violence and redemption.',
    rating: 'R',
    trailerYoutubeId: 's7EdQ4FqbhY',
    type: 'movie'
  },
  {
    id: '6',
    title: 'When Harry Met Sally',
    director: 'Rob Reiner',
    year: 1989,
    cast: ['Meg Ryan', 'Billy Crystal', 'Carrie Fisher', 'Bruno Kirby'],
    tags: ['Romance', 'Comedy', 'Drama', 'Classic'],
    genre: ['Comedy', 'Romance', 'Drama'],
    runtime: '1h 36m',
    thumbnail: '/api/placeholder/300/450',
    clipCount: 3,
    synopsis: 'Harry and Sally meet when she gives him a ride to New York, and the film follows them for the next twelve years as they try to stay friends without becoming lovers.',
    rating: 'R',
    trailerYoutubeId: 'V8DgDmUxLh0',
    type: 'movie'
  }
];

// Comprehensive search function that searches through ALL metadata fields
export async function searchMovies(query: string, filters?: SearchFilters): Promise<Movie[]> {
  const lowerQuery = query.toLowerCase().trim();
  const queryWords = lowerQuery.split(/\s+/).filter(w => w.length > 0);
  
  // Load content from local storage
  let localContent: any[] = [];
  try {
    const response = await fetch('/api/aws/content');
    if (response.ok) {
      localContent = await response.json();
      console.log(`📦 Loaded ${localContent.length} items from local storage`);
    }
  } catch (error) {
    console.error('Error loading local content for search:', error);
  }
  
  // Convert local content to Movie format for search
  const localMovies: Movie[] = localContent.map((item: any) => ({
    id: item.id,
    title: item.title,
    director: item.director || '',
    year: item.year || new Date().getFullYear(),
    cast: item.cast || [],
    tags: item.tags || [],
    genre: item.genre || [],
    synopsis: item.synopsis || '',
    rating: item.rating || '',
    runtime: item.runtime || '',
    thumbnail: item.thumbnail || '',
    clipCount: 0, // Will be loaded separately
    trailerYoutubeId: item.trailerYoutubeId || '',
    type: item.type || 'movie',
    hasVideoFile: item.hasVideoFile || false,
    hasTranscript: item.hasTranscript || false,
    videoS3Key: item.videoS3Key, // Keep for compatibility
    videoUrl: item.videoUrl,
  }));
  
  // Combine mock and local content
  const allMovies = [...mockMoviesWithMetadata, ...localMovies];
  
  console.log(`🔍 Searching for "${query}" across ${allMovies.length} movies/series (${mockMoviesWithMetadata.length} mock + ${localMovies.length} local)`);
  console.log(`   Query words: [${queryWords.join(', ')}]`);
  
  return allMovies
    .filter(movie => {
      // Apply content type filter
      if (filters && filters.contentTypes.length < 4) {
        const isSeries = movie.type === 'tv-series';
        const isMovie = movie.type === 'movie';
        if (isSeries && !filters.contentTypes.includes('series') && !filters.contentTypes.includes('episode')) return false;
        if (isMovie && !filters.contentTypes.includes('movie')) return false;
      }

      // Build searchable text based on filters
      const searchableFields: string[] = [];
      
      // Always search in title
      searchableFields.push(movie.title);
      
      // Search in quotes/transcript if enabled
      if (!filters || filters.searchIn.includes('quote')) {
        searchableFields.push(movie.synopsis || '');
      }
      
      // Search in tags if enabled
      if (!filters || filters.searchIn.includes('tag')) {
        searchableFields.push(...(movie.tags || []));
        searchableFields.push(...(movie.genre || []));
      }
      
      // Search in actors if enabled
      if (!filters || filters.searchIn.includes('actor')) {
        searchableFields.push(...(movie.cast || []));
        searchableFields.push(movie.director);
      }
      
      // Always include other metadata fields
      searchableFields.push(
        movie.year?.toString() || '',
        movie.rating || '',
        movie.screenplay || '',
        movie.productionCompany || '',
        movie.copyright || '',
        movie.videoFileName || '',
        movie.videoVersion || ''
      );
      
      const searchableText = searchableFields.join(" ").toLowerCase();
      
      // Apply actor filter if specified
      if (filters && filters.actors && filters.actors.length > 0) {
        const movieActors = (movie.cast || []).map(a => a.toLowerCase());
        const movieDirector = (movie.director || '').toLowerCase();
        const filterActors = filters.actors.map(a => a.toLowerCase());
        const hasMatchingActor = filterActors.some(filterActor => 
          movieActors.some(actor => actor.includes(filterActor)) ||
          movieDirector.includes(filterActor)
        );
        if (!hasMatchingActor) return false;
      }
      
      // Check if all words in the query appear in the searchable text
      // This allows "ron howard" to match even if the words are separated
      let matches = false;
      if (queryWords.length > 1) {
        // For multi-word queries, check if all words appear
        matches = queryWords.every(word => searchableText.includes(word));
      } else {
        // For single word queries, use simple includes
        matches = searchableText.includes(lowerQuery);
      }
      
      if (matches) {
        console.log(`   ✅ Match: "${movie.title}" (Director: ${movie.director}, Cast: ${movie.cast?.slice(0, 3).join(', ') || 'none'})`);
      }
      
      return matches;
    })
    .map(movie => {
      // Determine why it matched with more specific reasons
      const lowerTitle = movie.title.toLowerCase();
      const lowerSynopsis = (movie.synopsis || '').toLowerCase();
      const lowerTags = (movie.tags || []).join(" ").toLowerCase();
      const lowerCast = (movie.cast || []).join(" ").toLowerCase();
      const lowerDirector = (movie.director || '').toLowerCase();
      const lowerYear = movie.year?.toString() || '';
      
      if (lowerTitle.includes(lowerQuery)) {
        movie.matchReason = `Title matches "${query}"`;
      } else if (lowerSynopsis.includes(lowerQuery)) {
        movie.matchReason = `Synopsis contains "${query}"`;
      } else if (lowerTags.includes(lowerQuery)) {
        const matchingTag = movie.tags?.find(t => t.toLowerCase().includes(lowerQuery));
        movie.matchReason = `Tagged: ${matchingTag || query}`;
      } else if (lowerDirector.includes(lowerQuery) || queryWords.some(word => lowerDirector.includes(word))) {
        movie.matchReason = `Directed by ${movie.director}`;
      } else if (lowerCast.includes(lowerQuery) || queryWords.some(word => lowerCast.includes(word))) {
        const matchingCast = movie.cast?.find(c => {
          const lowerCastName = c.toLowerCase();
          return lowerQuery.includes(lowerCastName) || lowerCastName.includes(lowerQuery) || 
                 queryWords.some(word => lowerCastName.includes(word));
        });
        movie.matchReason = `Cast: ${matchingCast || query}`;
      } else if (lowerYear.includes(lowerQuery)) {
        movie.matchReason = `Released in ${movie.year}`;
      } else if ((movie.screenplay || '').toLowerCase().includes(lowerQuery)) {
        movie.matchReason = `Screenplay by ${movie.screenplay}`;
      } else if ((movie.productionCompany || '').toLowerCase().includes(lowerQuery)) {
        movie.matchReason = `Production: ${movie.productionCompany}`;
      } else {
        movie.matchReason = `Contains "${query}" in metadata`;
      }
      return movie;
    });
}

// Search clips across all content
export interface SearchClipResult {
  id: string;
  title: string;
  description: string;
  tags: string[];
  contentId: string;
  contentTitle: string;
  aspectRatio: string;
  availableAspectRatios: string[];
  thumbnail?: string; // Clip thumbnail URL or S3 key
  season?: number;
  episode?: number;
  episodeTitle?: string;
  matchReason: string;
}

export async function searchClips(query: string, filters?: SearchFilters): Promise<SearchClipResult[]> {
  const lowerQuery = query.toLowerCase().trim();
  const queryWords = lowerQuery.split(/\s+/).filter(w => w.length > 0);
  const results: SearchClipResult[] = [];
  
  if (typeof window === 'undefined') return results;
  
  try {
    // Use only mock data (AWS disabled)
    const allContent = mockMoviesWithMetadata;
    
    // Get all clips from mock data
    const { mockClipsByMovie } = await import('./mockClips');
    const allClipsByContent: Record<string, any[]> = {};
    for (const content of allContent) {
      allClipsByContent[content.id] = mockClipsByMovie[content.id] || [];
    }
    
    // Search through all clips
    Object.keys(allClipsByContent).forEach(contentId => {
      const clips = allClipsByContent[contentId] || [];
      const content = allContent.find(c => c.id === contentId);
      const contentTitle = content?.title || 'Unknown';
      
      clips.forEach((clip: any) => {
        // Build searchable text based on filters
        const searchableFields: string[] = [];
        
        // Always search in title
        searchableFields.push(clip.title || '');
        
        // Search in quotes/transcript if enabled
        if (!filters || filters.searchIn.includes('quote')) {
          searchableFields.push(clip.description || '');
        }
        
        // Search in tags if enabled
        if (!filters || filters.searchIn.includes('tag')) {
          searchableFields.push(...(clip.tags || []));
        }
        
        // Always include episode metadata
        searchableFields.push(
          clip.season?.toString() || '',
          clip.episode?.toString() || '',
          clip.episodeTitle || ''
        );
        
        const searchableText = searchableFields.join(" ").toLowerCase();
        
        // Apply actor filter if specified (check parent content)
        if (filters && filters.actors && filters.actors.length > 0) {
          const contentActors = (content?.cast || []).map((a: string) => a.toLowerCase());
          const contentDirector = (content?.director || '').toLowerCase();
          const filterActors = filters.actors.map(a => a.toLowerCase());
          const hasMatchingActor = filterActors.some(filterActor => 
            contentActors.some(actor => actor.includes(filterActor)) ||
            contentDirector.includes(filterActor)
          );
          if (!hasMatchingActor) return;
        }
        
        // Check if all words in the query appear in the searchable text
        const matches = queryWords.length > 1
          ? queryWords.every(word => searchableText.includes(word))
          : searchableText.includes(lowerQuery);
        
        if (matches) {
          // Determine why it matched
          let matchReason = '';
          const lowerTitle = (clip.title || '').toLowerCase();
          const lowerDescription = (clip.description || '').toLowerCase();
          const lowerTags = (clip.tags || []).join(" ").toLowerCase();
          
          if (lowerTitle.includes(lowerQuery)) {
            matchReason = `Clip title matches "${query}"`;
          } else if (lowerDescription.includes(lowerQuery)) {
            matchReason = `Clip description contains "${query}"`;
          } else if (lowerTags.includes(lowerQuery)) {
            const matchingTag = clip.tags?.find((t: string) => t.toLowerCase().includes(lowerQuery));
            matchReason = `Clip tagged: ${matchingTag || query}`;
          } else {
            matchReason = `Contains "${query}" in clip metadata`;
          }
          
          results.push({
            id: clip.id,
            title: clip.title || 'Untitled Clip',
            description: clip.description || '',
            tags: clip.tags || [],
            contentId: contentId,
            contentTitle: contentTitle,
            aspectRatio: clip.aspectRatio || '16:9',
            availableAspectRatios: clip.availableAspectRatios || [clip.aspectRatio || '16:9'],
            thumbnail: clip.thumbnail, // Include clip thumbnail
            season: clip.season,
            episode: clip.episode,
            episodeTitle: clip.episodeTitle,
            matchReason: matchReason,
          });
        }
      });
    });
  } catch (e) {
    console.error('Error searching clips:', e);
  }
  
  return results;
}

