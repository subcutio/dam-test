# AWS Setup - Step by Step Instructions

## ✅ Step 1: Account Created! (DONE!)

---

## 📦 Step 2: Create Your Storage Box (S3 Bucket)

### What We're Doing
Creating a "storage box" in the cloud where all your videos will live.

### Instructions:

1. **Log into AWS**
   - Go to: https://console.aws.amazon.com
   - Sign in with your email and password

2. **Find S3**
   - At the very top, there's a search bar (says "Search for services, features, blogs, docs...")
   - Type: **S3**
   - Click on **"S3"** when it appears in the dropdown

3. **Create Your Bucket**
   - You'll see a big orange button that says **"Create bucket"**
   - Click it!

4. **Name Your Bucket**
   - **Bucket name**: Type something like:
     - `dam-videos-[yourname]` (replace [yourname] with your name)
     - Or: `mycompany-dam-videos`
     - Or: `dam-storage-2024`
   - **Important**: The name must be unique (like a website name)
   - If it says "name already taken", try adding numbers or your name
   - Example: `dam-videos-christian` or `dam-videos-123`

5. **Choose Region**
   - Scroll down to "AWS Region"
   - Pick one close to you:
     - **US East (N. Virginia)** - `us-east-1` (good default)
     - **US West (Oregon)** - `us-west-2` (if you're on west coast)
   - Don't worry too much - any US region is fine!

6. **Keep It Private (IMPORTANT!)**
   - Look for "Block Public Access settings"
   - Make sure **"Block all public access"** is **CHECKED** ✅
   - This keeps your videos safe and private
   - Leave all the checkboxes checked

7. **Create!**
   - Scroll all the way down
   - Click the orange **"Create bucket"** button
   - Wait a few seconds...
   - **Success!** 🎉 You'll see your bucket in the list!

### What You Should See:
- A list with your bucket name
- Status should say "Enabled"
- You're done with this step!

---

## 📚 Step 3: Create Your Shared Notebooks (DynamoDB Tables)

### What We're Doing
Creating 3 "notebooks" (tables) to store:
1. Movies/Series info
2. Clips info  
3. Episodes info

### Instructions:

1. **Find DynamoDB**
   - At the top, use the search bar again
   - Type: **DynamoDB**
   - Click on **"DynamoDB"** when it appears

2. **Create First Table (Movies/Series)**
   - Click the orange **"Create table"** button
   - **Table name**: Type exactly: `dam-content`
   - **Partition key**: Type: `id`
   - Make sure it says **"String"** next to it (not Number)
   - Scroll down to "Table settings"
   - Leave everything as default (on-demand is fine)
   - Click orange **"Create table"** button
   - Wait ~30 seconds for it to be created

3. **Create Second Table (Clips)**
   - Click **"Create table"** again (or the button at top)
   - **Table name**: Type exactly: `dam-clips`
   - **Partition key**: Type: `id`
   - Make sure it says **"String"**
   - Leave settings as default
   - Click **"Create table"**
   - Wait ~30 seconds

4. **Create Third Table (Episodes)**
   - Click **"Create table"** again
   - **Table name**: Type exactly: `dam-episodes`
   - **Partition key**: Type: `id`
   - Make sure it says **"String"**
   - Leave settings as default
   - Click **"Create table"**
   - Wait ~30 seconds

### What You Should See:
- In the left sidebar, click "Tables"
- You should see 3 tables:
  - `dam-content` ✅
  - `dam-clips` ✅
  - `dam-episodes` ✅
- All should say "Active" status

---

## 🔑 Step 4: Get Your Access Keys (Passwords)

### What We're Doing
Getting "passwords" so your app can talk to AWS.

### Instructions:

1. **Find IAM**
   - Use the search bar at top
   - Type: **IAM**
   - Click on **"IAM"** when it appears

2. **Create a User**
   - On the left side, click **"Users"**
   - Click the orange **"Create user"** button
   - **User name**: Type: `dam-app-user` (or any name you like)
   - Click **"Next"**

3. **Give Permissions**
   - You'll see "Set permissions"
   - Click **"Attach policies directly"** (the middle option)
   - In the search box, type: **S3**
   - Find and check the box next to: **"AmazonS3FullAccess"**
   - Now search for: **DynamoDB**
   - Find and check the box next to: **"AmazonDynamoDBFullAccess"**
   - Click **"Next"**
   - Click **"Create user"**

4. **Get Your Keys**
   - Click on the user you just created (the name you typed)
   - Click the **"Security credentials"** tab
   - Scroll down to **"Access keys"** section
   - Click **"Create access key"** button
   - Choose: **"Application running outside AWS"**
   - Click **"Next"**
   - (Optional) Add a description like "For DAM app"
   - Click **"Create access key"**

5. **SAVE YOUR KEYS!** ⚠️
   - You'll see two important things:
     - **Access key ID**: Looks like `AKIAIOSFODNN7EXAMPLE`
     - **Secret access key**: Looks like `wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY`
   - **IMPORTANT**: 
     - Click "Show" next to the secret key to see it
     - Copy BOTH keys
     - Save them in a text file or notes app
     - You won't see the secret key again!
   - Click **"Done"**

### What You Should Have:
- ✅ Access Key ID (like: AKIA...)
- ✅ Secret Access Key (like: wJalr...)
- ✅ Saved somewhere safe!

---

## ✅ Checklist - What You Should Have Now:

- [ ] AWS Account (you can log in) ✅
- [ ] S3 Bucket created (named something like `dam-videos-yourname`)
- [ ] 3 DynamoDB Tables:
  - [ ] `dam-content`
  - [ ] `dam-clips`
  - [ ] `dam-episodes`
- [ ] Access Keys:
  - [ ] Access Key ID
  - [ ] Secret Access Key (saved somewhere!)

---

## 🎯 Next Steps (After You Complete Above)

Once you have everything checked off, tell me and we'll:
1. Install AWS tools in your project
2. Add your keys safely
3. Connect everything together!

---

## 🆘 If You Get Stuck:

- Take a screenshot of what you see
- Tell me exactly where you are
- I'll help you figure it out!

