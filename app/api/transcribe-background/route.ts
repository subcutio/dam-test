/**
 * API Route: /api/transcribe-background
 * 
 * Starts background transcript generation for a video
 * This endpoint triggers the transcription process which runs asynchronously
 * 
 * POST body:
 * {
 *   contentId: string,
 *   videoS3Key: string
 * }
 */

import { NextRequest, NextResponse } from 'next/server';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';

const s3Client = new S3Client({
  region: process.env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

const dynamoClient = new DynamoDBClient({
  region: process.env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

const docClient = DynamoDBDocumentClient.from(dynamoClient);
const CONTENT_TABLE = process.env.AWS_DYNAMODB_CONTENT_TABLE || 'dam-content';

export async function POST(request: NextRequest) {
  try {
    const { contentId, videoS3Key } = await request.json();

    if (!contentId || !videoS3Key) {
      return NextResponse.json(
        { error: 'contentId and videoS3Key are required' },
        { status: 400 }
      );
    }

    // Update content to mark transcript as generating
    await docClient.send(new UpdateCommand({
      TableName: CONTENT_TABLE,
      Key: { id: contentId },
      UpdateExpression: 'SET transcriptStatus = :status, updatedAt = :updatedAt',
      ExpressionAttributeValues: {
        ':status': 'generating',
        ':updatedAt': new Date().toISOString(),
      },
    }));

    // Start background transcription (don't await - let it run in background)
    transcribeVideoInBackground(contentId, videoS3Key).catch((error) => {
      console.error('Background transcription error:', error);
      // Update status to failed
      docClient.send(new UpdateCommand({
        TableName: CONTENT_TABLE,
        Key: { id: contentId },
        UpdateExpression: 'SET transcriptStatus = :status, updatedAt = :updatedAt',
        ExpressionAttributeValues: {
          ':status': 'failed',
          ':updatedAt': new Date().toISOString(),
        },
      })).catch(console.error);
    });

    return NextResponse.json({
      success: true,
      message: 'Transcript generation started in background',
    });
  } catch (error) {
    console.error('Error starting background transcription:', error);
    return NextResponse.json(
      { error: 'Failed to start transcript generation' },
      { status: 500 }
    );
  }
}

async function transcribeVideoInBackground(contentId: string, videoS3Key: string) {
  try {
    console.log(`🎬 Starting background transcription for ${contentId}`);
    
    // Download video from S3
    const getObjectResponse = await s3Client.send(new GetObjectCommand({
      Bucket: process.env.AWS_S3_BUCKET_NAME,
      Key: videoS3Key,
    }));

    if (!getObjectResponse.Body) {
      throw new Error('No video file found in S3');
    }

    // Convert stream to buffer
    const chunks: Uint8Array[] = [];
    for await (const chunk of getObjectResponse.Body as any) {
      chunks.push(chunk);
    }
    const videoBuffer = Buffer.concat(chunks);

    // Extract audio using ffmpeg
    const fs = await import('fs/promises');
    const path = await import('path');
    const os = await import('os');
    const { spawn } = await import('child_process');

    const tmpDir = os.tmpdir();
    const timestamp = Date.now();
    const inputPath = path.join(tmpDir, `input_${timestamp}.mp4`);
    const audioPath = path.join(tmpDir, `audio_${timestamp}.mp3`);

    try {
      // Write video file
      await fs.writeFile(inputPath, videoBuffer);

      // Extract audio
      await new Promise<void>((resolve, reject) => {
        const ffmpeg = spawn('ffmpeg', [
          '-i', inputPath,
          '-vn',
          '-acodec', 'libmp3lame',
          '-ar', '16000',
          '-ac', '1',
          audioPath,
          '-y',
        ]);

        ffmpeg.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(`FFmpeg exited with code ${code}`));
        });

        ffmpeg.on('error', reject);
      });

      // Read audio file
      const audioBuffer = await fs.readFile(audioPath);
      const audioBlob = new Blob([audioBuffer], { type: 'audio/mpeg' });

      // Clean up files
      await fs.unlink(inputPath).catch(() => {});
      await fs.unlink(audioPath).catch(() => {});

      // Call OpenAI Whisper API
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) {
        throw new Error('OpenAI API key not configured');
      }

      const openAIFormData = new FormData();
      openAIFormData.append('file', audioBlob, `audio_${timestamp}.mp3`);
      openAIFormData.append('model', 'whisper-1');
      openAIFormData.append('response_format', 'verbose_json');

      const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
        },
        body: openAIFormData,
      });

      if (!response.ok) {
        throw new Error(`OpenAI API error: ${await response.text()}`);
      }

      const transcriptData = await response.json();
      
      // Generate SRT format
      const srtText = generateSRT(transcriptData);

      // Store transcript in S3
      const { PutObjectCommand } = await import('@aws-sdk/client-s3');
      const transcriptS3Key = `transcripts/${contentId}.srt`;
      
      await s3Client.send(new PutObjectCommand({
        Bucket: process.env.AWS_S3_BUCKET_NAME,
        Key: transcriptS3Key,
        Body: srtText,
        ContentType: 'text/plain',
      }));

      // Store transcript JSON in S3
      const transcriptJsonKey = `transcripts/${contentId}.json`;
      await s3Client.send(new PutObjectCommand({
        Bucket: process.env.AWS_S3_BUCKET_NAME,
        Key: transcriptJsonKey,
        Body: JSON.stringify(transcriptData),
        ContentType: 'application/json',
      }));

      // Update content in DynamoDB with transcript status and S3 keys
      await docClient.send(new UpdateCommand({
        TableName: CONTENT_TABLE,
        Key: { id: contentId },
        UpdateExpression: 'SET transcriptStatus = :status, transcriptS3Key = :srtKey, transcriptJsonS3Key = :jsonKey, hasTranscript = :hasTranscript, updatedAt = :updatedAt',
        ExpressionAttributeValues: {
          ':status': 'completed',
          ':srtKey': transcriptS3Key,
          ':jsonKey': transcriptJsonKey,
          ':hasTranscript': true,
          ':updatedAt': new Date().toISOString(),
        },
      }));

      console.log(`✅ Background transcription completed for ${contentId}`);
    } catch (error) {
      // Clean up files on error
      await fs.unlink(inputPath).catch(() => {});
      await fs.unlink(audioPath).catch(() => {});
      throw error;
    }
  } catch (error) {
    console.error('Error in background transcription:', error);
    throw error;
  }
}

function generateSRT(transcriptData: any): string {
  if (!transcriptData.words || !Array.isArray(transcriptData.words)) {
    const text = transcriptData.text || '';
    const duration = transcriptData.duration || Math.max(10, Math.ceil(text.length / 10));
    const endTime = formatSRTTime(duration);
    return `1\n00:00:00,000 --> ${endTime}\n${text}\n\n`;
  }

  const words = transcriptData.words;
  const srtEntries: string[] = [];
  let currentEntry = { index: 1, start: '', end: '', startSeconds: 0, endSeconds: 0, text: '' };
  let currentText: string[] = [];
  const maxCharsPerLine = 32;
  const maxDuration = 5;

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const wordStart = word.start || 0;
    const wordEnd = word.end || wordStart + 1;
    const wordText = word.word || '';

    if (currentEntry.startSeconds === 0) {
      currentEntry.startSeconds = wordStart;
      currentEntry.start = formatSRTTime(wordStart);
    }

    currentText.push(wordText);
    currentEntry.endSeconds = wordEnd;
    currentEntry.end = formatSRTTime(wordEnd);

    const currentLineLength = currentText.join(' ').length;
    const duration = wordEnd - currentEntry.startSeconds;

    if (currentLineLength >= maxCharsPerLine || duration >= maxDuration || i === words.length - 1) {
      currentEntry.text = currentText.join(' ');
      srtEntries.push(
        `${currentEntry.index}\n${currentEntry.start} --> ${currentEntry.end}\n${currentEntry.text}\n\n`
      );
      currentEntry = {
        index: currentEntry.index + 1,
        start: '',
        end: '',
        startSeconds: 0,
        endSeconds: 0,
        text: '',
      };
      currentText = [];
    }
  }

  return srtEntries.join('');
}

function formatSRTTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const millis = Math.floor((seconds % 1) * 1000);
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')},${millis.toString().padStart(3, '0')}`;
}

