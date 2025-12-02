/**
 * AWS DynamoDB Service
 * Handles metadata storage for movies, series, clips, and episodes
 */

import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, GetCommand, QueryCommand, DeleteCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';

// Initialize DynamoDB client
const dynamoClient = new DynamoDBClient({
  region: process.env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

const docClient = DynamoDBDocumentClient.from(dynamoClient);

// Table names
const CONTENT_TABLE = process.env.AWS_DYNAMODB_CONTENT_TABLE || 'dam-content';
const CLIPS_TABLE = process.env.AWS_DYNAMODB_CLIPS_TABLE || 'dam-clips';
const EPISODES_TABLE = process.env.AWS_DYNAMODB_EPISODES_TABLE || 'dam-episodes';

// Types
export interface ContentItem {
  id: string;
  type: 'movie' | 'tv-series';
  title: string;
  director?: string;
  year?: number;
  cast?: string[];
  tags?: string[];
  genre?: string[];
  synopsis?: string;
  rating?: string;
  runtime?: string;
  seasons?: number;
  episodes?: number;
  thumbnail?: string;
  trailerYoutubeId?: string;
  videoFileName?: string;
  videoS3Key?: string; // S3 key for the video file
  videoUrl?: string; // Full URL to video
  hasVideoFile?: boolean;
  thumbnailTimestamp?: number;
  hasTranscript?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ClipItem {
  id: string;
  contentId: string;
  title: string;
  description?: string;
  startTime?: string;
  endTime?: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  availableAspectRatios?: string[];
  tags?: string[];
  actorsInScene?: string[]; // Actors/people who appear in this specific clip/scene
  season?: number;
  episode?: number;
  episodeTitle?: string;
  videoS3Keys?: Record<string, string>; // Map of aspectRatio -> S3 key
  hasVideoFile?: boolean;
  createdAt: string;
}

export interface EpisodeItem {
  id: string;
  contentId: string;
  title: string;
  episodeNumber: number;
  season: number;
  description?: string;
  tags?: string[];
  videoS3Key?: string;
  hasVideoFile?: boolean;
  createdAt: string;
}

/**
 * Save content (movie/series) to DynamoDB
 */
export async function saveContent(item: ContentItem): Promise<void> {
  try {
    // Check if credentials are set
    if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
      throw new Error('AWS credentials not configured. Please set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY in .env.local');
    }
    
    // Ensure all fields are included, especially videoS3Key
    const itemToSave = {
      ...item,
      updatedAt: new Date().toISOString(),
    };
    
    // Ensure createdAt is set
    if (!itemToSave.createdAt) {
      itemToSave.createdAt = new Date().toISOString();
    }
    
    console.log('💾 Saving to DynamoDB:', {
      id: itemToSave.id,
      title: itemToSave.title,
      videoS3Key: itemToSave.videoS3Key,
      hasVideoFile: itemToSave.hasVideoFile,
      thumbnail: itemToSave.thumbnail,
      table: CONTENT_TABLE,
    });
    
    const command = new PutCommand({
      TableName: CONTENT_TABLE,
      Item: itemToSave,
    });
    
    await docClient.send(command);
    console.log('✅ Successfully saved to DynamoDB');
  } catch (error: any) {
    console.error('❌ Error saving content to DynamoDB:', error);
    // Re-throw with more context
    if (error.name === 'UnrecognizedClientException') {
      throw new Error('Invalid AWS credentials. Please check your AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY.');
    } else if (error.name === 'ResourceNotFoundException') {
      throw new Error(`DynamoDB table "${CONTENT_TABLE}" does not exist. Please create it in AWS DynamoDB.`);
    }
    throw error;
  }
}

/**
 * Get content by ID
 */
export async function getContent(contentId: string): Promise<ContentItem | null> {
  try {
    const command = new GetCommand({
      TableName: CONTENT_TABLE,
      Key: { id: contentId },
    });
    
    const response = await docClient.send(command);
    return response.Item as ContentItem | null;
  } catch (error) {
    console.error('Error getting content from DynamoDB:', error);
    return null;
  }
}

/**
 * Get all content (with pagination)
 */
export async function getAllContent(limit: number = 100): Promise<ContentItem[]> {
  try {
    const command = new ScanCommand({
      TableName: CONTENT_TABLE,
      Limit: limit,
    });
    
    const response = await docClient.send(command);
    return (response.Items || []) as ContentItem[];
  } catch (error) {
    console.error('Error getting all content from DynamoDB:', error);
    return [];
  }
}

/**
 * Save clip to DynamoDB
 */
export async function saveClip(item: ClipItem): Promise<void> {
  try {
    const command = new PutCommand({
      TableName: CLIPS_TABLE,
      Item: {
        ...item,
        createdAt: item.createdAt || new Date().toISOString(),
      },
    });
    
    await docClient.send(command);
  } catch (error) {
    console.error('Error saving clip to DynamoDB:', error);
    throw error;
  }
}

/**
 * Get clips for a content ID
 */
export async function getClipsForContent(contentId: string): Promise<ClipItem[]> {
  try {
    // Use Scan with FilterExpression since we don't have a GSI yet
    const command = new ScanCommand({
      TableName: CLIPS_TABLE,
      FilterExpression: 'contentId = :contentId',
      ExpressionAttributeValues: {
        ':contentId': contentId,
      },
    });
    
    const response = await docClient.send(command);
    return (response.Items || []) as ClipItem[];
  } catch (error) {
    console.error('Error getting clips from DynamoDB:', error);
    return [];
  }
}

/**
 * Save episode to DynamoDB
 */
export async function saveEpisode(item: EpisodeItem): Promise<void> {
  try {
    const command = new PutCommand({
      TableName: EPISODES_TABLE,
      Item: {
        ...item,
        createdAt: item.createdAt || new Date().toISOString(),
      },
    });
    
    await docClient.send(command);
  } catch (error) {
    console.error('Error saving episode to DynamoDB:', error);
    throw error;
  }
}

/**
 * Get episodes for a content ID
 */
export async function getEpisodesForContent(contentId: string): Promise<EpisodeItem[]> {
  try {
    // Use Scan with FilterExpression since we don't have a GSI yet
    const command = new ScanCommand({
      TableName: EPISODES_TABLE,
      FilterExpression: 'contentId = :contentId',
      ExpressionAttributeValues: {
        ':contentId': contentId,
      },
    });
    
    const response = await docClient.send(command);
    return (response.Items || []) as EpisodeItem[];
  } catch (error) {
    console.error('Error getting episodes from DynamoDB:', error);
    return [];
  }
}

/**
 * Delete content and all related clips/episodes
 */
export async function deleteContent(contentId: string): Promise<void> {
  try {
    // Delete content
    await docClient.send(new DeleteCommand({
      TableName: CONTENT_TABLE,
      Key: { id: contentId },
    }));
    
    // Delete clips (in batches)
    const clips = await getClipsForContent(contentId);
    for (const clip of clips) {
      await docClient.send(new DeleteCommand({
        TableName: CLIPS_TABLE,
        Key: { id: clip.id },
      }));
    }
    
    // Delete episodes (in batches)
    const episodes = await getEpisodesForContent(contentId);
    for (const episode of episodes) {
      await docClient.send(new DeleteCommand({
        TableName: EPISODES_TABLE,
        Key: { id: episode.id },
      }));
    }
  } catch (error) {
    console.error('Error deleting content from DynamoDB:', error);
    throw error;
  }
}

