import { Movie, mockMoviesWithMetadata } from './mockMovies';
import { mockClipsByMovie } from './mockClips';

export interface PersonSearchResult {
  movie: Movie;
  clipCount: number;
}

export function searchByPerson(personName: string): PersonSearchResult[] {
  const results: PersonSearchResult[] = [];
  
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
  
  // Combine mock data with uploaded content
  const allMovies = [...mockMoviesWithMetadata, ...uploadedContent];
  
  allMovies.forEach(movie => {
    // Check if person is in cast or is the director
    const isInCast = movie.cast.some(actor => 
      actor.toLowerCase().includes(personName.toLowerCase())
    );
    const isDirector = movie.director.toLowerCase().includes(personName.toLowerCase());
    
    if (isInCast || isDirector) {
      const clips = mockClipsByMovie[movie.id] || [];
      results.push({
        movie,
        clipCount: clips.length,
      });
    }
  });
  
  return results;
}

