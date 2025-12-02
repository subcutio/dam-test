/**
 * AWS S3 Storage Service
 * Handles video file uploads and downloads
 */

import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

// Initialize S3 client
const s3Client = new S3Client({
  region: process.env.AWS_REGION || 'us-east-2',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

const BUCKET_NAME = process.env.AWS_S3_BUCKET_NAME || 'tfz-dam-bucket';
const CLOUDFRONT_DOMAIN = process.env.AWS_CLOUDFRONT_DOMAIN; // Optional: for CDN URLs

/**
 * Upload a video file to S3
 */
export async function uploadVideoToS3(contentId: string, file: File): Promise<string> {
  const key = `videos/${contentId}/${file.name}`;
  
  try {
    // Convert File to Buffer for Node.js
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    
    const command = new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
      Body: buffer,
      ContentType: file.type,
      Metadata: {
        originalName: file.name,
        uploadedAt: new Date().toISOString(),
      },
    });
    
    await s3Client.send(command);
    
    // Return the S3 key or CloudFront URL if configured
    if (CLOUDFRONT_DOMAIN) {
      return `https://${CLOUDFRONT_DOMAIN}/${key}`;
    }
    
    return key;
  } catch (error) {
    console.error('Error uploading to S3:', error);
    throw error;
  }
}

/**
 * Get a presigned URL for downloading/viewing a video
 * Presigned URLs expire after 1 hour by default
 */
export async function getVideoUrlFromS3(contentId: string, fileName: string, expiresIn: number = 3600): Promise<string> {
  const key = `videos/${contentId}/${fileName}`;
  
  try {
    const command = new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
    });
    
    // If CloudFront is configured, return direct URL
    if (CLOUDFRONT_DOMAIN) {
      return `https://${CLOUDFRONT_DOMAIN}/${key}`;
    }
    
    // Otherwise, generate presigned URL
    const url = await getSignedUrl(s3Client, command, { expiresIn });
    return url;
  } catch (error) {
    console.error('Error getting video URL from S3:', error);
    throw error;
  }
}

/**
 * Delete a video file from S3
 */
export async function deleteVideoFromS3(contentId: string, fileName: string): Promise<void> {
  const key = `videos/${contentId}/${fileName}`;
  
  try {
    const command = new DeleteObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
    });
    
    await s3Client.send(command);
  } catch (error) {
    console.error('Error deleting from S3:', error);
    throw error;
  }
}

/**
 * List all videos for a content ID
 */
export async function listVideosForContent(contentId: string): Promise<string[]> {
  const prefix = `videos/${contentId}/`;
  
  try {
    const command = new ListObjectsV2Command({
      Bucket: BUCKET_NAME,
      Prefix: prefix,
    });
    
    const response = await s3Client.send(command);
    return response.Contents?.map(obj => obj.Key || '') || [];
  } catch (error) {
    console.error('Error listing videos from S3:', error);
    return [];
  }
}

/**
 * Delete all files for a content ID from S3
 * This includes: videos, posters, clips, episodes
 */
export async function deleteAllContentFiles(contentId: string): Promise<void> {
  try {
    console.log(`🗑️ Deleting all S3 files for content: ${contentId}`);
    
    // List all files with the content ID prefix
    const prefixes = [
      `videos/${contentId}/`,
      `posters/${contentId}/`,
    ];
    
    for (const prefix of prefixes) {
      let continuationToken: string | undefined;
      
      do {
        const command = new ListObjectsV2Command({
          Bucket: BUCKET_NAME,
          Prefix: prefix,
          ContinuationToken: continuationToken,
        });
        
        const response = await s3Client.send(command);
        const keys = response.Contents?.map(obj => obj.Key || '').filter(Boolean) || [];
        
        // Delete all files in this batch
        for (const key of keys) {
          try {
            const deleteCommand = new DeleteObjectCommand({
              Bucket: BUCKET_NAME,
              Key: key,
            });
            await s3Client.send(deleteCommand);
            console.log(`  ✅ Deleted S3 file: ${key}`);
          } catch (error) {
            console.error(`  ❌ Error deleting S3 file ${key}:`, error);
          }
        }
        
        continuationToken = response.NextContinuationToken;
      } while (continuationToken);
    }
    
    console.log(`✅ Finished deleting S3 files for content: ${contentId}`);
  } catch (error) {
    console.error('Error deleting content files from S3:', error);
    throw error;
  }
}

