/**
 * API Route: /api/ai-search
 * 
 * AI-powered semantic search for clips based on natural language queries
 * 
 * POST body:
 * {
 *   query: string (e.g., "Show me a scene where al pacino and robert de niro star together")
 * }
 */

import { NextRequest, NextResponse } from 'next/server';
import { readClipsFile } from '@/lib/local-storage';
import { getAllContentFromAWS } from '@/lib/aws/client';
import { mockClipsByMovie } from '@/data/mockClips';
import { mockMoviesWithMetadata } from '@/data/mockMovies';

interface ClipWithContent {
  id: string;
  contentId: string;
  title: string;
  description?: string;
  tags?: string[];
  actorsInScene?: string[];
  startTime?: string;
  endTime?: string;
  aspectRatio: string;
  thumbnail?: string;
  movieTitle: string;
  movieId: string;
  season?: number;
  episode?: number;
  episodeTitle?: string;
  transcript?: string; // If available
  score: number; // Relevance score
}

/**
 * Extract key information from natural language query
 */
function parseQuery(query: string): {
  actors: string[];
  actions: string[];
  sceneDescriptions: string[];
  keywords: string[];
} {
  const lowerQuery = query.toLowerCase();
  const actors: string[] = [];
  const actions: string[] = [];
  const sceneDescriptions: string[] = [];
  const keywords: string[] = [];

  // Common actor names to look for (case-insensitive matching)
  const commonActors = [
    'al pacino', 'robert de niro', 'leonardo dicaprio', 'meryl streep',
    'tom hanks', 'brad pitt', 'jennifer lawrence', 'christian bale',
    'heath ledger', 'keanu reeves', 'laurence fishburne', 'carrie-anne moss',
    'matthew mcconaughey', 'anne hathaway', 'jessica chastain',
    'ellen page', 'joseph gordon-levitt', 'hugo weaving', 'ellen burstyn',
    'wes bentley'
  ];

  // Extract actors
  for (const actor of commonActors) {
    if (lowerQuery.includes(actor)) {
      actors.push(actor);
    }
  }

  // Extract action verbs and scene descriptions
  const actionKeywords = [
    'kissing', 'kiss', 'fighting', 'fight', 'shooting', 'shoot', 'dancing', 'dance',
    'running', 'run', 'crying', 'cry', 'laughing', 'laugh', 'talking', 'talk',
    'arguing', 'argue', 'embracing', 'embrace', 'hugging', 'hug', 'star together',
    'appear together', 'scene with', 'scene of', 'show me', 'i want'
  ];

  for (const keyword of actionKeywords) {
    if (lowerQuery.includes(keyword)) {
      actions.push(keyword);
    }
  }

  // Extract scene descriptions (phrases after "scene of", "scene where", etc.)
  const scenePatterns = [
    /scene (?:of|where|with) (.+?)(?:\.|$|,)/gi,
    /show me (.+?)(?:\.|$|,)/gi,
    /i want (.+?)(?:\.|$|,)/gi,
  ];

  for (const pattern of scenePatterns) {
    const matches = lowerQuery.matchAll(pattern);
    for (const match of matches) {
      if (match[1]) {
        sceneDescriptions.push(match[1].trim());
      }
    }
  }

  // Extract all words as keywords (excluding common stop words)
  const stopWords = new Set(['a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'should', 'could', 'may', 'might', 'must', 'can', 'this', 'that', 'these', 'those', 'i', 'me', 'you', 'he', 'she', 'it', 'we', 'they', 'what', 'which', 'who', 'where', 'when', 'why', 'how', 'show', 'me', 'want', 'scene', 'of', 'where', 'with', 'together', 'star']);
  const words = lowerQuery.split(/\s+/).filter(word => word.length > 2 && !stopWords.has(word));
  keywords.push(...words);

  return { actors, actions, sceneDescriptions, keywords };
}

/**
 * Calculate relevance score for a clip based on query
 */
function calculateScore(
  clip: ClipWithContent,
  parsedQuery: ReturnType<typeof parseQuery>
): number {
  let score = 0;
  const searchText = [
    clip.title,
    clip.description || '',
    ...(clip.tags || []),
    ...(clip.actorsInScene || []),
    clip.movieTitle,
    clip.transcript || '',
  ].join(' ').toLowerCase();

  const lowerQuery = searchText;

  // Actor matching (high weight)
  for (const actor of parsedQuery.actors) {
    const actorLower = actor.toLowerCase();
    if (clip.actorsInScene?.some(a => a.toLowerCase().includes(actorLower))) {
      score += 50;
    }
    if (searchText.includes(actorLower)) {
      score += 30;
    }
  }

  // Action/Scene description matching (high weight)
  for (const action of parsedQuery.actions) {
    if (searchText.includes(action)) {
      score += 40;
    }
  }

  for (const sceneDesc of parsedQuery.sceneDescriptions) {
    const words = sceneDesc.split(/\s+/);
    let matchCount = 0;
    for (const word of words) {
      if (word.length > 2 && searchText.includes(word)) {
        matchCount++;
      }
    }
    if (matchCount > 0) {
      score += (matchCount / words.length) * 30;
    }
  }

  // Keyword matching (medium weight)
  for (const keyword of parsedQuery.keywords) {
    if (searchText.includes(keyword)) {
      score += 10;
    }
    // Exact phrase match gets bonus
    if (lowerQuery.includes(keyword)) {
      score += 5;
    }
  }

  // Title match gets bonus
  if (clip.title.toLowerCase().includes(parsedQuery.keywords.join(' '))) {
    score += 20;
  }

  // Description match gets bonus
  if (clip.description && clip.description.toLowerCase().includes(parsedQuery.keywords.join(' '))) {
    score += 15;
  }

  // Tag match
  for (const tag of clip.tags || []) {
    for (const keyword of parsedQuery.keywords) {
      if (tag.toLowerCase().includes(keyword)) {
        score += 8;
      }
    }
  }

  // Transcript match (if available)
  if (clip.transcript) {
    const transcriptLower = clip.transcript.toLowerCase();
    for (const keyword of parsedQuery.keywords) {
      if (transcriptLower.includes(keyword)) {
        score += 5;
      }
    }
    // Check for scene descriptions in transcript
    for (const sceneDesc of parsedQuery.sceneDescriptions) {
      const words = sceneDesc.split(/\s+/);
      let matchCount = 0;
      for (const word of words) {
        if (word.length > 2 && transcriptLower.includes(word)) {
          matchCount++;
        }
      }
      if (matchCount > 0) {
        score += (matchCount / words.length) * 15;
      }
    }
  }

  return score;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { query } = body;

    if (!query || typeof query !== 'string' || !query.trim()) {
      return NextResponse.json(
        { error: 'Query is required' },
        { status: 400 }
      );
    }

    console.log(`🔍 AI Search query: "${query}"`);

    // Parse the query
    const parsedQuery = parseQuery(query);

    // Load all clips
    const allClips: ClipWithContent[] = [];

    // Load clips from local storage
    try {
      const localClips = await readClipsFile();
      const allContent = await getAllContentFromAWS();
      const contentMap = new Map(allContent.map(c => [c.id, c]));

      for (const clip of localClips) {
        const content = contentMap.get(clip.contentId);
        if (content) {
          allClips.push({
            id: clip.id,
            contentId: clip.contentId,
            title: clip.title,
            description: clip.description,
            tags: clip.tags,
            actorsInScene: clip.actorsInScene,
            startTime: clip.startTime,
            endTime: clip.endTime,
            aspectRatio: clip.aspectRatio,
            thumbnail: clip.thumbnail,
            movieTitle: content.title,
            movieId: content.id,
            season: clip.season,
            episode: clip.episode,
            episodeTitle: clip.episodeTitle,
            score: 0,
          });
        }
      }
    } catch (error) {
      console.error('Error loading clips from local storage:', error);
    }

    // Load clips from mock data
    try {
      for (const [movieId, clips] of Object.entries(mockClipsByMovie)) {
        const movie = mockMoviesWithMetadata.find(m => m.id === movieId);
        if (movie) {
          for (const clip of clips) {
            allClips.push({
              id: clip.id,
              contentId: movieId,
              title: clip.title,
              description: clip.description,
              tags: clip.tags,
              actorsInScene: clip.actorsInScene,
              startTime: clip.startTime,
              endTime: clip.endTime,
              aspectRatio: clip.aspectRatio,
              thumbnail: clip.thumbnail,
              movieTitle: movie.title,
              movieId: movieId,
              season: clip.season,
              episode: clip.episode,
              episodeTitle: clip.episodeTitle,
              score: 0,
            });
          }
        }
      }
    } catch (error) {
      console.error('Error loading clips from mock data:', error);
    }

    // Calculate scores for all clips
    const clipsWithScores = allClips.map(clip => ({
      ...clip,
      score: calculateScore(clip, parsedQuery),
    }));

    // Filter and sort by score (only return clips with score > 0)
    const results = clipsWithScores
      .filter(clip => clip.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 50); // Limit to top 50 results

    console.log(`✅ AI Search found ${results.length} results`);

    return NextResponse.json({
      success: true,
      results: results.map(({ score, ...clip }) => clip), // Remove score from response
      query: query,
      parsedQuery: parsedQuery, // For debugging
    });
  } catch (error: any) {
    console.error('Error in AI search:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to perform AI search' },
      { status: 500 }
    );
  }
}
