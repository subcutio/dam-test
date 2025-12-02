/**
 * Utility functions for uploading new content
 * In production, these would be API calls to your backend
 */

import { Movie } from '@/data/mockMovies';

const STORAGE_KEY = 'uploaded_content';
const CLIPS_STORAGE_KEY = 'uploaded_clips'; // Store clips by movie ID
const EPISODES_STORAGE_KEY = 'uploaded_episodes'; // Store episodes by series ID
const DB_NAME = 'dam_videos';
const DB_VERSION = 2; // Increment version to add transcripts store
const STORE_NAME = 'videos';
const TRANSCRIPTS_STORE_NAME = 'transcripts';

/**
 * Get all uploaded content from localStorage
 */
export function getUploadedContent(): Movie[] {
  if (typeof window === 'undefined') return [];
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored ? JSON.parse(stored) : [];
}

/**
 * Save new content to localStorage
 * In production, this would be an API call
 */
export function saveUploadedContent(content: Movie): void {
  if (typeof window === 'undefined') return;
  const existing = getUploadedContent();
  const existingIndex = existing.findIndex(c => c.id === content.id);
  
  if (existingIndex >= 0) {
    // Update existing content
    existing[existingIndex] = content;
  } else {
    // Add new content
    existing.push(content);
  }
  
  localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
}

/**
 * Delete content from localStorage
 */
export function deleteUploadedContent(contentId: string): void {
  if (typeof window === 'undefined') return;
  const existing = getUploadedContent();
  const filtered = existing.filter(c => c.id !== contentId);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
}

/**
 * Generate a unique ID for new content
 */
export function generateContentId(): string {
  return `uploaded-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Extract year from release date string
 */
export function extractYear(releaseDate: string): number {
  // Try to extract year from various formats
  const yearMatch = releaseDate.match(/\b(19|20)\d{2}\b/);
  if (yearMatch) {
    return parseInt(yearMatch[0]);
  }
  // Default to current year if no year found
  return new Date().getFullYear();
}

/**
 * Initialize IndexedDB for storing video files
 */
function initDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('IndexedDB not available'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
      if (!db.objectStoreNames.contains(TRANSCRIPTS_STORE_NAME)) {
        db.createObjectStore(TRANSCRIPTS_STORE_NAME);
      }
    };
  });
}

/**
 * Store video file in IndexedDB
 */
export async function storeVideoFile(contentId: string, file: File): Promise<void> {
  if (typeof window === 'undefined') {
    console.error('❌ storeVideoFile: window is undefined');
    return;
  }
  
  if (!file) {
    console.error('❌ storeVideoFile: No file provided');
    throw new Error('No file provided');
  }
  
  console.log(`💾 Storing video file: ${contentId}`, {
    fileName: file.name,
    fileSize: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
    fileType: file.type
  });
  
  try {
    const db = await initDB();
    console.log(`✅ Database opened successfully: ${DB_NAME} v${DB_VERSION}`);
    
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    
    // Wait for both the put request AND the transaction to complete
    await new Promise<void>((resolve, reject) => {
      const request = store.put(file, contentId);
      
      request.onsuccess = () => {
        console.log(`✅ Put request succeeded for: ${contentId}`);
        // Put succeeded, but wait for transaction to complete
        transaction.oncomplete = () => {
          console.log(`✅ Transaction completed - video file stored for: ${contentId}`);
          // Verify it was stored
          const verifyRequest = store.get(contentId);
          verifyRequest.onsuccess = () => {
            if (verifyRequest.result) {
              console.log(`✅ Verified: File is in IndexedDB for: ${contentId}`);
            } else {
              console.error(`❌ Verification failed: File not found after storing: ${contentId}`);
            }
            resolve();
          };
          verifyRequest.onerror = () => {
            console.error('❌ Verification request error:', verifyRequest.error);
            resolve(); // Still resolve, as the put succeeded
          };
        };
        transaction.onerror = () => {
          console.error('❌ Transaction error:', transaction.error);
          reject(transaction.error);
        };
      };
      request.onerror = () => {
        console.error('❌ Put request error:', request.error);
        reject(request.error);
      };
    });
    
    // Additional small delay to ensure IndexedDB has fully committed
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Final verification
    const verifyDb = await initDB();
    const verifyTransaction = verifyDb.transaction([STORE_NAME], 'readonly');
    const verifyStore = verifyTransaction.objectStore(STORE_NAME);
    const verifyRequest = verifyStore.get(contentId);
    await new Promise<void>((resolve) => {
      verifyRequest.onsuccess = () => {
        if (verifyRequest.result) {
          console.log(`✅ Final verification: File confirmed in IndexedDB for: ${contentId}`);
        } else {
          console.error(`❌ Final verification failed: File not in IndexedDB for: ${contentId}`);
        }
        resolve();
      };
      verifyRequest.onerror = () => {
        console.error('❌ Final verification request error:', verifyRequest.error);
        resolve();
      };
    });
  } catch (error) {
    console.error('❌ Error storing video file:', error);
    console.error('Error details:', {
      contentId,
      fileName: file.name,
      fileSize: file.size,
      error: error instanceof Error ? error.message : String(error)
    });
    throw error; // Re-throw so caller knows it failed
  }
}

/**
 * List all keys in IndexedDB (for debugging)
 */
export async function listAllStoredFiles(): Promise<string[]> {
  if (typeof window === 'undefined') return [];
  
  try {
    const db = await initDB();
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    
    return new Promise((resolve) => {
      const request = store.getAllKeys();
      request.onsuccess = () => {
        const keys = request.result as string[];
        console.log(`📋 All stored files in IndexedDB (${keys.length} total):`, keys);
        resolve(keys);
      };
      request.onerror = () => {
        console.error('❌ Error listing files:', request.error);
        resolve([]);
      };
    });
  } catch (error) {
    console.error('❌ Error listing files:', error);
    return [];
  }
}

/**
 * Get video file from IndexedDB and create object URL
 */
export async function getVideoFileUrl(contentId: string): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  
  try {
    console.log(`🔍 Retrieving video file from IndexedDB for: ${contentId}`);
    const db = await initDB();
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    
    return new Promise((resolve) => {
      const request = store.get(contentId);
      request.onsuccess = () => {
        const file = request.result as File | undefined;
        if (file) {
          console.log(`✅ Video file found in IndexedDB: ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`);
          const url = URL.createObjectURL(file);
          resolve(url);
        } else {
          console.warn(`❌ No video file found in IndexedDB for contentId: ${contentId}`);
          // List all keys in the store for debugging
          const getAllRequest = store.getAllKeys();
          getAllRequest.onsuccess = () => {
            const keys = getAllRequest.result as string[];
            console.log(`📋 Available keys in IndexedDB (${keys.length} total):`, keys.length > 0 ? keys : 'Array(0)');
            if (keys.length === 0) {
              console.warn('⚠️ IndexedDB is empty! Files may not have been stored during upload.');
            }
          };
          resolve(null);
        }
      };
      request.onerror = () => {
        console.error('❌ Error retrieving video file:', request.error);
        resolve(null);
      };
    });
  } catch (error) {
    console.error('❌ Error retrieving video file:', error);
    return null;
  }
}

/**
 * Get video file object from IndexedDB (for downloading)
 */
export async function getVideoFile(contentId: string): Promise<File | null> {
  if (typeof window === 'undefined') return null;
  
  try {
    const db = await initDB();
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    
    return new Promise((resolve) => {
      const request = store.get(contentId);
      request.onsuccess = () => {
        const file = request.result as File | undefined;
        resolve(file || null);
      };
      request.onerror = () => resolve(null);
    });
  } catch (error) {
    console.error('Error retrieving video file:', error);
    return null;
  }
}

/**
 * Delete video file from IndexedDB
 */
export async function deleteVideoFile(contentId: string): Promise<void> {
  if (typeof window === 'undefined') return;
  
  try {
    const db = await initDB();
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    await new Promise<void>((resolve, reject) => {
      const request = store.delete(contentId);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    console.error('Error deleting video file:', error);
  }
}

/**
 * Store transcript (SRT and JSON) in IndexedDB
 */
export async function storeTranscript(contentId: string, srt: string, transcriptData: any): Promise<void> {
  if (typeof window === 'undefined') return;
  
  try {
    const db = await initDB();
    const transaction = db.transaction([TRANSCRIPTS_STORE_NAME], 'readwrite');
    const store = transaction.objectStore(TRANSCRIPTS_STORE_NAME);
    await new Promise<void>((resolve, reject) => {
      const request = store.put({ srt, transcriptData }, contentId);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    console.error('Error storing transcript:', error);
  }
}

/**
 * Get transcript from IndexedDB
 */
export async function getTranscript(contentId: string): Promise<{ srt: string; transcriptData: any } | null> {
  if (typeof window === 'undefined') return null;
  
  try {
    const db = await initDB();
    const transaction = db.transaction([TRANSCRIPTS_STORE_NAME], 'readonly');
    const store = transaction.objectStore(TRANSCRIPTS_STORE_NAME);
    
    return new Promise((resolve) => {
      const request = store.get(contentId);
      request.onsuccess = () => {
        const result = request.result as { srt: string; transcriptData: any } | undefined;
        resolve(result || null);
      };
      request.onerror = () => resolve(null);
    });
  } catch (error) {
    console.error('Error retrieving transcript:', error);
    return null;
  }
}

/**
 * Delete transcript from IndexedDB
 */
export async function deleteTranscript(contentId: string): Promise<void> {
  if (typeof window === 'undefined') return;
  
  try {
    const db = await initDB();
    const transaction = db.transaction([TRANSCRIPTS_STORE_NAME], 'readwrite');
    const store = transaction.objectStore(TRANSCRIPTS_STORE_NAME);
    await new Promise<void>((resolve, reject) => {
      const request = store.delete(contentId);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    console.error('Error deleting transcript:', error);
  }
}

/**
 * Store clips for a movie/series
 */
export function saveClipsForContent(contentId: string, clips: any[]): void {
  if (typeof window === 'undefined') return;
  const stored = localStorage.getItem(CLIPS_STORAGE_KEY);
  const allClips = stored ? JSON.parse(stored) : {};
  allClips[contentId] = clips;
  localStorage.setItem(CLIPS_STORAGE_KEY, JSON.stringify(allClips));
}

/**
 * Get clips for a movie/series
 */
export function getClipsForContent(contentId: string): any[] {
  if (typeof window === 'undefined') {
    console.log('getClipsForContent: window is undefined');
    return [];
  }
  const stored = localStorage.getItem(CLIPS_STORAGE_KEY);
  if (!stored) {
    console.log(`getClipsForContent: No clips stored for any content (key: ${CLIPS_STORAGE_KEY})`);
    return [];
  }
  const allClips = JSON.parse(stored);
  const clips = allClips[contentId] || [];
  console.log(`getClipsForContent: Found ${clips.length} clips for ${contentId}`, {
    contentId,
    allContentIds: Object.keys(allClips),
    clips: clips.map((c: any) => ({ id: c.id, title: c.title }))
  });
  return clips;
}

/**
 * Delete clips for a movie/series
 */
export function deleteClipsForContent(contentId: string): void {
  if (typeof window === 'undefined') return;
  const stored = localStorage.getItem(CLIPS_STORAGE_KEY);
  if (!stored) return;
  const allClips = JSON.parse(stored);
  delete allClips[contentId];
  localStorage.setItem(CLIPS_STORAGE_KEY, JSON.stringify(allClips));
}

/**
 * Store episodes for a series
 */
export function saveEpisodesForContent(contentId: string, episodes: any[]): void {
  if (typeof window === 'undefined') return;
  console.log(`💾 saveEpisodesForContent called for ${contentId} with ${episodes.length} episodes`);
  episodes.forEach((ep, idx) => {
    console.log(`  Episode ${idx + 1}:`, {
      episodeNumber: ep.episodeNumber,
      season: ep.season,
      title: ep.title,
      hasVideoFile: ep.hasVideoFile
    });
  });
  
  const stored = localStorage.getItem(EPISODES_STORAGE_KEY);
  const allEpisodes = stored ? JSON.parse(stored) : {};
  allEpisodes[contentId] = episodes;
  localStorage.setItem(EPISODES_STORAGE_KEY, JSON.stringify(allEpisodes));
  console.log(`✅ Saved ${episodes.length} episodes to localStorage for ${contentId}`);
}

/**
 * Get episodes for a series
 */
export function getEpisodesForContent(contentId: string): any[] {
  if (typeof window === 'undefined') return [];
  const stored = localStorage.getItem(EPISODES_STORAGE_KEY);
  if (!stored) {
    console.log(`📖 getEpisodesForContent: No episodes found for ${contentId} (no stored data)`);
    return [];
  }
  const allEpisodes = JSON.parse(stored);
  const episodes = allEpisodes[contentId] || [];
  console.log(`📖 getEpisodesForContent: Found ${episodes.length} episodes for ${contentId}`);
  episodes.forEach((ep: any, idx: number) => {
    console.log(`  Episode ${idx + 1}:`, {
      episodeNumber: ep.episodeNumber,
      season: ep.season,
      title: ep.title,
      hasVideoFile: ep.hasVideoFile
    });
  });
  return episodes;
}

/**
 * Delete episodes for a series
 */
export function deleteEpisodesForContent(contentId: string): void {
  if (typeof window === 'undefined') return;
  const stored = localStorage.getItem(EPISODES_STORAGE_KEY);
  if (!stored) return;
  const allEpisodes = JSON.parse(stored);
  delete allEpisodes[contentId];
  localStorage.setItem(EPISODES_STORAGE_KEY, JSON.stringify(allEpisodes));
}

