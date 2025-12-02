/**
 * Test AWS Connection
 * This endpoint tests if your AWS credentials are working
 */

import { NextResponse } from 'next/server';
import { S3Client, ListBucketsCommand } from '@aws-sdk/client-s3';
import { DynamoDBClient, ListTablesCommand } from '@aws-sdk/client-dynamodb';

export async function GET() {
  try {
    // Check if environment variables are set
    const hasAccessKey = !!process.env.AWS_ACCESS_KEY_ID;
    const hasSecretKey = !!process.env.AWS_SECRET_ACCESS_KEY;
    const hasRegion = !!process.env.AWS_REGION;
    const hasBucket = !!process.env.AWS_S3_BUCKET_NAME;

    if (!hasAccessKey || !hasSecretKey || !hasRegion) {
      return NextResponse.json({
        success: false,
        error: 'Missing AWS credentials in .env.local',
        details: {
          hasAccessKey,
          hasSecretKey,
          hasRegion,
          hasBucket,
        },
      }, { status: 400 });
    }

    // Test S3 connection
    const s3Client = new S3Client({
      region: process.env.AWS_REGION || 'us-east-1',
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
      },
    });

    const s3Command = new ListBucketsCommand({});
    const s3Response = await s3Client.send(s3Command);
    const bucketNames = s3Response.Buckets?.map(b => b.Name) || [];
    const hasYourBucket = bucketNames.includes(process.env.AWS_S3_BUCKET_NAME);

    // Test DynamoDB connection
    const dynamoClient = new DynamoDBClient({
      region: process.env.AWS_REGION || 'us-east-1',
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
      },
    });

    const dynamoCommand = new ListTablesCommand({});
    const dynamoResponse = await dynamoClient.send(dynamoCommand);
    const tableNames = dynamoResponse.TableNames || [];
    const hasContentTable = tableNames.includes('dam-content');
    const hasClipsTable = tableNames.includes('dam-clips');
    const hasEpisodesTable = tableNames.includes('dam-episodes');

    return NextResponse.json({
      success: true,
      message: 'AWS connection successful!',
      s3: {
        connected: true,
        bucketName: process.env.AWS_S3_BUCKET_NAME,
        bucketExists: hasYourBucket,
        allBuckets: bucketNames,
      },
      dynamodb: {
        connected: true,
        tables: {
          'dam-content': hasContentTable,
          'dam-clips': hasClipsTable,
          'dam-episodes': hasEpisodesTable,
        },
        allTables: tableNames,
      },
    });
  } catch (error: any) {
    return NextResponse.json({
      success: false,
      error: 'Failed to connect to AWS',
      message: error.message,
      details: error,
    }, { status: 500 });
  }
}

