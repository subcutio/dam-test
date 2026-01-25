/**
 * Client-side AWS helper functions
 * These run in the browser and call our API routes
 */

/**
 * Get a video URL from local storage (or S3 if still using AWS)
 * @param s3Key - The key (path) of the video file (e.g., "videos/{contentId}/{fileName}")
 * @param useProxy - If true, use the proxy endpoint to bypass CORS. Default: true
 * @param preferPresigned - If true and useProxy is false, try presigned URL first. For clips, we might want faster loading
 * @returns URL to the video (local storage URL or proxy URL)
 */
export async function getVideoUrlFromS3(s3Key: string, useProxy: boolean = true, preferPresigned: boolean = false): Promise<string | null> {
  try {
    // Videos are now stored locally in public/uploads/videos/
    // The s3Key format is: videos/{contentId}/{fileName}
    // Convert to local URL: /uploads/videos/{contentId}/{fileName}
    if (s3Key && s3Key.startsWith('videos/')) {
      const localUrl = `/uploads/${s3Key}`;
      console.log('Using local video URL:', localUrl);
      return localUrl;
    }
    
    // Fallback to proxy endpoint for backwards compatibility
    if (useProxy) {
      const proxyUrl = `/api/aws/proxy-video?key=${encodeURIComponent(s3Key)}`;
      console.log('Using proxy URL for video:', proxyUrl);
      return proxyUrl;
    }
    
    // Fallback to get-video-url endpoint
    const response = await fetch(`/api/aws/get-video-url?key=${encodeURIComponent(s3Key)}`);
    if (!response.ok) {
      console.error('Failed to get video URL:', await response.text());
      return null;
    }
    const data = await response.json();
    return data.url || null;
  } catch (error) {
    console.error('Error getting video URL:', error);
    return null;
  }
}

/**
 * Get all content from AWS
 */
export async function getAllContentFromAWS(): Promise<any[]> {
  try {
    const response = await fetch('/api/aws/content');
    if (!response.ok) {
      console.error('Failed to get content:', await response.text());
      return [];
    }
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('Error getting content from AWS:', error);
    return [];
  }
}

/**
 * Get content by ID from AWS
 */
export async function getContentFromAWS(contentId: string): Promise<any | null> {
  try {
    const response = await fetch(`/api/aws/content?id=${encodeURIComponent(contentId)}`);
    if (!response.ok) {
      if (response.status === 404) {
        return null;
      }
      console.error('Failed to get content:', await response.text());
      return null;
    }
    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Error getting content from AWS:', error);
    return null;
  }
}

/**
 * Get clips for content from AWS
 */
export async function getClipsFromAWS(contentId: string): Promise<any[]> {
  try {
    const response = await fetch(`/api/aws/clips?contentId=${encodeURIComponent(contentId)}`);
    if (!response.ok) {
      console.error('Failed to get clips:', await response.text());
      return [];
    }
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('Error getting clips from AWS:', error);
    return [];
  }
}

/**
 * Get episodes for content from AWS
 */
export async function getEpisodesFromAWS(contentId: string): Promise<any[]> {
  try {
    const response = await fetch(`/api/aws/episodes?contentId=${encodeURIComponent(contentId)}`);
    if (!response.ok) {
      console.error('Failed to get episodes:', await response.text());
      return [];
    }
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('Error getting episodes from AWS:', error);
    return [];
  }
}

/**
 * Get a poster URL from S3
 * @param s3Key - The S3 key (path) of the poster image
 * @returns Presigned URL that expires in 1 hour, or null if key is not an S3 key
 */
export async function getPosterUrlFromS3(s3Key: string): Promise<string | null> {
  // If it's not an S3 key (starts with "posters/"), return null
  if (!s3Key || !s3Key.startsWith('posters/')) {
    return null;
  }
  
  try {
    const response = await fetch(`/api/aws/get-poster-url?key=${encodeURIComponent(s3Key)}`);
    if (!response.ok) {
      console.error('Failed to get poster URL:', await response.text());
      return null;
    }
    const data = await response.json();
    return data.url || null;
  } catch (error) {
    console.error('Error getting poster URL from S3:', error);
    return null;
  }
}

