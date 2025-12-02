# 🔑 Setting Up Your AWS Keys

## Step 1: Create Environment File

You need to create a file called `.env.local` in your project root (same folder as `package.json`).

### How to Create It:

1. **Open your project folder** in your code editor
2. **Create a new file** called `.env.local` (make sure it starts with a dot!)
3. **Copy and paste this** into the file:

```env
# AWS Configuration
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=YOUR_ACCESS_KEY_ID_HERE
AWS_SECRET_ACCESS_KEY=YOUR_SECRET_ACCESS_KEY_HERE
AWS_S3_BUCKET_NAME=tfz-dam-bucket

# DynamoDB Table Names
AWS_DYNAMODB_CONTENT_TABLE=dam-content
AWS_DYNAMODB_CLIPS_TABLE=dam-clips
AWS_DYNAMODB_EPISODES_TABLE=dam-episodes
```

4. **Replace the placeholders**:
   - Replace `YOUR_ACCESS_KEY_ID_HERE` with your actual Access Key ID (starts with `AKIA...`)
   - Replace `YOUR_SECRET_ACCESS_KEY_HERE` with your actual Secret Access Key

### Example (what it should look like):

```env
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE
AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY
AWS_S3_BUCKET_NAME=tfz-dam-bucket

AWS_DYNAMODB_CONTENT_TABLE=dam-content
AWS_DYNAMODB_CLIPS_TABLE=dam-clips
AWS_DYNAMODB_EPISODES_TABLE=dam-episodes
```

## ⚠️ Important Notes:

- **Never share this file** - it contains your passwords!
- **Don't commit it to git** - it's already in `.gitignore`
- **Keep it secret** - treat it like a password file

## ✅ When You're Done:

1. Save the `.env.local` file
2. **Restart your development server** (if it's running):
   - Stop it (Ctrl+C)
   - Run `npm run dev` again
3. Tell me when it's done and we'll test the connection!

