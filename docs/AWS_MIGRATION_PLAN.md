# AWS Cloud Storage Migration Plan

## Architecture Recommendation

### Primary Services
1. **AWS S3** - Video file storage
   - Cost-effective for large files
   - Built-in CDN capabilities
   - Lifecycle policies for cost optimization

2. **DynamoDB** - Metadata storage
   - Fast, scalable NoSQL database
   - Perfect for content metadata, clips, episodes
   - Lower cost than RDS for this use case

3. **Next.js API Routes** - Backend API
   - Handle uploads, retrievals, metadata operations
   - Can be deployed to Vercel/Next.js hosting

### Optional Enhancements
4. **CloudFront** - CDN for video delivery (recommended)
   - Faster global video streaming
   - Reduced S3 costs

5. **Lambda** - Serverless functions (optional)
   - Video processing (transcoding, thumbnails)
   - Background tasks

## Cost Estimates (Monthly)

### Small Team (< 5 users, ~100GB videos)
- S3 Storage: ~$2.30/month (100GB)
- S3 Requests: ~$0.50/month
- DynamoDB: ~$1-5/month (on-demand pricing)
- CloudFront: ~$10-20/month (optional)
- **Total: ~$15-30/month**

### Medium Team (10-20 users, ~500GB videos)
- S3 Storage: ~$11.50/month
- S3 Requests: ~$2/month
- DynamoDB: ~$5-15/month
- CloudFront: ~$50-100/month
- **Total: ~$70-130/month**

## Implementation Steps

1. **Phase 1: Setup AWS Infrastructure**
   - Create S3 bucket
   - Setup DynamoDB tables
   - Configure IAM roles
   - Setup environment variables

2. **Phase 2: Implement AWS Storage Layer**
   - Create AWS service wrapper
   - Implement upload/download functions
   - Add migration utility

3. **Phase 3: Update Application**
   - Replace IndexedDB calls with AWS calls
   - Add fallback to local storage
   - Update UI for cloud uploads

4. **Phase 4: Migration**
   - Export existing data
   - Upload to S3
   - Import to DynamoDB

## Security Considerations

- Use IAM roles with least privilege
- Enable S3 bucket encryption
- Use presigned URLs for secure access
- Implement authentication (Cognito or custom)
- Set up CORS properly

