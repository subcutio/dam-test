# AWS Setup Guide - Step by Step (Like You're 5!)

## 🎯 **What We're Doing**
We're going to create a "cloud storage box" and "shared notebook" on the internet so everyone on your team can see the same movies and clips.

---

## 📝 **STEP 1: Create AWS Account**

### What is AWS?
- **AWS** = Amazon Web Services
- It's like Amazon's "cloud storage warehouse"
- Instead of storing things in your house, you store them in Amazon's big warehouse
- Everyone can access the same warehouse

### Why AWS?
- It's reliable (Amazon runs it)
- It's secure (your data is safe)
- It's scalable (grows with you)
- Free tier to start (won't cost money initially)

### Let's Create Your Account!

#### Step 1.1: Go to AWS Website
1. Open your web browser (Chrome, Safari, etc.)
2. Go to: **https://aws.amazon.com**
3. Look for a button that says **"Create an AWS Account"** or **"Sign Up"**
4. Click it!

#### Step 1.2: Fill Out the Form
AWS will ask you for:
- **Email address** (use your work email or personal email)
- **Password** (make it strong! Write it down somewhere safe)
- **Account name** (can be your name or company name)

**Think of it like:** Creating a new email account, but for cloud storage instead

#### Step 1.3: Payment Information
- AWS will ask for a credit card
- **Don't worry!** The free tier means you won't be charged for the first year (up to certain limits)
- They need it to verify you're a real person
- You can set up billing alerts so you know if you're about to spend money

**Think of it like:** They need your card "just in case" but won't charge it for free stuff

#### Step 1.4: Phone Verification
- AWS will call or text you a code
- Enter the code to verify it's really you

#### Step 1.5: Choose Support Plan
- Choose **"Basic Plan"** (it's free!)
- You don't need paid support right now

#### Step 1.6: Wait for Account Activation
- AWS will send you an email
- It might take a few minutes
- Once you get the email, your account is ready!

---

## 🎉 **Congratulations!**
You now have an AWS account! This is like having a key to Amazon's cloud storage warehouse.

**Next Step:** We'll create your storage box (S3) and shared notebook (DynamoDB)

---

## 📦 **STEP 2: Create S3 Bucket (Your Storage Box)**

### What is S3?
- **S3** = Simple Storage Service
- It's like a big storage box in the cloud
- You can put videos in it
- Everyone on your team can access it

### Let's Create Your Storage Box!

#### Step 2.1: Go to S3
1. Log into AWS (go to aws.amazon.com and sign in)
2. At the top, there's a search bar
3. Type: **"S3"**
4. Click on **"S3"** when it appears

#### Step 2.2: Create Bucket
1. You'll see a button that says **"Create bucket"**
2. Click it!

#### Step 2.3: Name Your Bucket
- **Bucket name**: Think of a name like `dam-videos-yourname` or `yourcompany-videos`
- **Important**: The name must be unique (like a website domain)
- Try: `dam-videos-[yourname]` or `[yourcompany]-dam-videos`
- If it says "name already taken", try a different one

**Think of it like:** Naming a folder, but the name has to be unique in the whole world

#### Step 2.4: Choose Region
- **Region**: Pick the one closest to you
- For US: `us-east-1` (N. Virginia) or `us-west-2` (Oregon)
- This is like choosing which warehouse location (closer = faster)

#### Step 2.5: Block Public Access Settings
- **IMPORTANT**: Leave "Block all public access" **CHECKED** ✅
- This keeps your videos private (only your team can see them)
- We'll set up proper access later

#### Step 2.6: Create!
- Scroll down and click **"Create bucket"**
- Wait a few seconds...
- **Success!** You now have a storage box! 🎉

---

## 📚 **STEP 3: Create DynamoDB Tables (Your Shared Notebooks)**

### What is DynamoDB?
- **DynamoDB** = Database (like a shared notebook)
- It stores all your metadata (titles, descriptions, etc.)
- Everyone can read and write in it

### Let's Create Your Tables!

#### Step 3.1: Go to DynamoDB
1. In AWS, use the search bar at the top
2. Type: **"DynamoDB"**
3. Click on **"DynamoDB"**

#### Step 3.2: Create First Table (Content/Movies)
1. Click **"Create table"**
2. **Table name**: `dam-content`
3. **Partition key**: `id` (choose "String" type)
4. **Settings**: Leave defaults (on-demand is fine for free tier)
5. Click **"Create table"**
6. Wait for it to be created (takes ~30 seconds)

**Think of it like:** Creating a notebook with pages, where each page has an ID number

#### Step 3.3: Create Second Table (Clips)
1. Click **"Create table"** again
2. **Table name**: `dam-clips`
3. **Partition key**: `id` (choose "String" type)
4. **Settings**: Leave defaults
5. Click **"Create table"**

#### Step 3.4: Create Third Table (Episodes)
1. Click **"Create table"** again
2. **Table name**: `dam-episodes`
3. **Partition key**: `id` (choose "String" type)
4. **Settings**: Leave defaults
5. Click **"Create table"**

**Congratulations!** You now have 3 shared notebooks! 🎉

---

## 🔑 **STEP 4: Get Your Access Keys (Your Passwords)**

### What are Access Keys?
- Like passwords that let your app talk to AWS
- You need them so your website can upload videos
- Keep them secret! (Like real passwords)

### Let's Get Your Keys!

#### Step 4.1: Go to IAM (Identity and Access Management)
1. Search for **"IAM"** in AWS
2. Click on **"IAM"**

#### Step 4.2: Create a User
1. On the left side, click **"Users"**
2. Click **"Create user"**
3. **User name**: `dam-app-user` (or any name you like)
4. Click **"Next"**

#### Step 4.3: Give Permissions
1. Click **"Attach policies directly"**
2. Search for and check these:
   - **"AmazonS3FullAccess"** (lets you upload videos)
   - **"AmazonDynamoDBFullAccess"** (lets you save metadata)
3. Click **"Next"**
4. Click **"Create user"**

#### Step 4.4: Get Your Keys
1. Click on the user you just created
2. Click the **"Security credentials"** tab
3. Scroll down to **"Access keys"**
4. Click **"Create access key"**
5. Choose **"Application running outside AWS"**
6. Click **"Next"**
7. Click **"Create access key"**

#### Step 4.5: Save Your Keys! ⚠️
**IMPORTANT**: You'll see two things:
- **Access Key ID**: Looks like `AKIAIOSFODNN7EXAMPLE`
- **Secret Access Key**: Looks like `wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY`

**SAVE THESE SOMEWHERE SAFE!**
- Copy them to a text file
- Or write them down
- You won't see the secret key again!

**Think of it like:** 
- Access Key ID = Your username
- Secret Access Key = Your password
- Keep them secret!

---

## ✅ **What You Should Have Now**

1. ✅ AWS Account (you can log in)
2. ✅ S3 Bucket (your storage box) - named something like `dam-videos-yourname`
3. ✅ 3 DynamoDB Tables:
   - `dam-content` (for movies/series)
   - `dam-clips` (for clips)
   - `dam-episodes` (for episodes)
4. ✅ Access Keys:
   - Access Key ID
   - Secret Access Key

---

## 🎯 **Next Steps**

Once you have all of the above, we'll:
1. Install AWS tools in your project
2. Add your keys (safely)
3. Write code to connect to AWS
4. Test it!

---

## 🆘 **If You Get Stuck**

- Take screenshots and share them
- Tell me exactly what you see
- I'll help you figure it out!

---

## 💡 **Remember**

- AWS can seem complicated, but we're just:
  1. Creating a storage box (S3)
  2. Creating notebooks (DynamoDB)
  3. Getting keys to access them (IAM)

That's it! You've got this! 🚀

