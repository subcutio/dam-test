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

// Helper function to get a movie by ID (mock data only for now)
export async function getMovieById(id: string): Promise<Movie | null> {
  // Use only mock data (AWS disabled)
  const mockMovie = mockMoviesWithMetadata.find(m => m.id === id);
  if (mockMovie) {
    return mockMovie;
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
  }
];

// Comprehensive search function that searches through ALL metadata fields
export async function searchMovies(query: string): Promise<Movie[]> {
  const lowerQuery = query.toLowerCase().trim();
  const queryWords = lowerQuery.split(/\s+/).filter(w => w.length > 0);
  
  // Use only mock data (AWS disabled)
  const allMovies = [...mockMoviesWithMetadata];
  
  console.log(`🔍 Searching for "${query}" across ${allMovies.length} mock movies/series`);
  console.log(`   Query words: [${queryWords.join(', ')}]`);
  
  return allMovies
    .filter(movie => {
      // Search through ALL metadata fields
      const searchableText = [
        movie.title,
        movie.director,
        movie.year?.toString() || '',
        movie.synopsis || '',
        movie.rating || '',
        movie.screenplay || '',
        movie.productionCompany || '',
        movie.copyright || '',
        movie.videoFileName || '',
        movie.videoVersion || '',
        ...(movie.cast || []),
        ...(movie.tags || []),
        ...(movie.genre || []),
      ].join(" ").toLowerCase();
      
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

export async function searchClips(query: string): Promise<SearchClipResult[]> {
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
        // Search through all clip metadata
        const searchableText = [
          clip.title || '',
          clip.description || '',
          ...(clip.tags || []),
          clip.season?.toString() || '',
          clip.episode?.toString() || '',
          clip.episodeTitle || '',
        ].join(" ").toLowerCase();
        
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

