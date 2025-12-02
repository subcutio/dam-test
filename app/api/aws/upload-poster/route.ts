/**
 * API Route for uploading poster images to S3
 */

import { NextRequest, NextResponse } from 'next/server';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const s3Client = new S3Client({
  region: process.env.AWS_REGION || 'us-east-2',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

const BUCKET_NAME = process.env.AWS_S3_BUCKET_NAME || 'tfz-dam-bucket';

/**
 * POST /api/aws/upload-poster
 * Upload a poster image to S3
 */
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const contentId = formData.get('contentId') as string;

    if (!file || !contentId) {
      return NextResponse.json(
        { error: 'file and contentId are required' },
        { status: 400 }
      );
    }

    // Determine file extension
    const extension = file.name.split('.').pop() || 'jpg';
    const key = `posters/${contentId}/poster.${extension}`;

    // Convert File to Buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const command = new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
      Body: buffer,
      ContentType: file.type || 'image/jpeg',
      Metadata: {
        originalName: file.name,
        uploadedAt: new Date().toISOString(),
        contentId: contentId,
      },
    });

    await s3Client.send(command);

    return NextResponse.json({
      success: true,
      key: key,
      url: `s3://${BUCKET_NAME}/${key}`,
    });
  } catch (error: any) {
    console.error('Error uploading poster to S3:', error);
    return NextResponse.json(
      { error: 'Failed to upload poster', details: error.message },
      { status: 500 }
    );
  }
}

