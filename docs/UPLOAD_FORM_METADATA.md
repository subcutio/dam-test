# Upload Form - Complete Metadata & Components Guide

## Overview
The upload form handles two main content types: **Movies** and **TV Series**. Each has different metadata fields and components.

---

## 📋 **Content Type Selection**

### Component
- **Movie** button - For single films
- **TV Series** button - For television shows with seasons/episodes

### What It Controls
- Which fields are shown/hidden
- How video files are stored (single file vs. multiple episodes)
- How runtime is displayed

---

## 🎬 **BASIC INFORMATION SECTION**

### 1. **Title** (Required)
- **Field Type**: Text input
- **Stored As**: `content.title`
- **Features**:
  - Auto-complete suggestions from existing content
  - Click suggestion to load all existing metadata
- **Purpose**: Primary identifier for the content

### 2. **Year/Release Date**
- **Field Type**: Text input (accepts dates like "2024" or "2024-12-25")
- **Stored As**: `content.year` (extracted as number)
- **Purpose**: Release year for sorting/filtering

### 3. **Director**
- **Field Type**: Text input
- **Stored As**: `content.director`
- **Purpose**: Searchable field for finding content by director

### 4. **Cast** (Actors)
- **Field Type**: Tag input (type name, press Enter)
- **Stored As**: `content.cast` (array of strings)
- **Purpose**: 
  - Searchable by actor name
  - Clickable links to find all content with that actor
- **Example**: ["Tom Hanks", "Meg Ryan"]

### 5. **Synopsis**
- **Field Type**: Textarea
- **Stored As**: `content.synopsis`
- **Purpose**: Full description/plot summary (searchable)

### 6. **Rating**
- **Field Type**: Text input
- **Stored As**: `content.rating`
- **Examples**: "PG-13", "R", "TV-MA"
- **Purpose**: Content rating information

### 7. **Genre**
- **Field Type**: Tag input (type genre, press Enter)
- **Stored As**: `content.genre` (array of strings)
- **Purpose**: Categorization and filtering
- **Examples**: ["Comedy", "Drama", "Action"]

### 8. **Tags**
- **Field Type**: Tag input (type tag, press Enter)
- **Stored As**: `content.tags` (array of strings)
- **Purpose**: Custom keywords for search/filtering
- **Examples**: ["Christmas", "Romance", "Holiday"]

---

## 🎥 **MOVIE-SPECIFIC FIELDS**

### Runtime
- **Field Type**: Text input
- **Stored As**: `content.runtime` (string like "1h 45m")
- **Purpose**: Movie duration
- **Only shown for**: Movies

---

## 📺 **TV SERIES-SPECIFIC FIELDS**

### Seasons
- **Field Type**: Number input
- **Stored As**: `content.seasons` (number)
- **Purpose**: Total number of seasons

### Episodes
- **Field Type**: Number input
- **Stored As**: `content.episodes` (number)
- **Purpose**: Total number of episodes

### Episode Slots (Advanced)
- **Component**: Dynamic episode upload interface
- **Stored As**: Separate episode objects in `uploaded_episodes` localStorage
- **Fields per Episode**:
  - **Season** (number)
  - **Episode Number** (number)
  - **Title** (text)
  - **Description** (textarea)
  - **Tags** (tag input)
  - **Video File** (file upload)
- **Storage Key**: `${contentId}-episode-${episodeNumber}` in IndexedDB
- **Purpose**: Upload individual episode video files

---

## 🎞️ **VIDEO FILE SECTION**

### Main Video File Upload
- **Component**: Drag & drop or file picker
- **Stored As**: 
  - File in IndexedDB with key: `contentId`
  - Metadata: `content.hasVideoFile = true`
  - Metadata: `content.videoFileName` (filename)
- **Purpose**: The main video file for the movie/series

### Video File Metadata
- **Video File Name**: Text input (auto-filled from upload)
- **Video Available Size**: Text input (e.g., "1080p", "4K")
- **Video Version**: Text input (e.g., "Theatrical", "Director's Cut")
- **Stored As**: 
  - `content.videoFileName`
  - `content.videoAvailableSize`
  - `content.videoVersion`

### Thumbnail Timestamp
- **Field Type**: Number input (seconds)
- **Stored As**: `content.thumbnailTimestamp` (number)
- **Purpose**: Which frame to use as thumbnail (default: middle of video)
- **Example**: `150` = 2 minutes 30 seconds into video

---

## 🖼️ **POSTER/THUMBNAIL SECTION**

### Poster Upload
- **Component**: File picker or drag & drop
- **Stored As**: 
  - Base64 image in `content.thumbnail`
  - Or URL if using external image
- **Purpose**: Movie/series poster image

---

## 🎬 **TRAILER SECTION**

### YouTube Trailer ID
- **Field Type**: Text input
- **Stored As**: `content.trailerYoutubeId`
- **Features**: 
  - Auto-extracts ID from full YouTube URLs
  - Accepts: full URL or just the ID
- **Purpose**: Link to trailer on YouTube

---

## ✂️ **CLIPS SECTION**

### Clip Form Data Structure
Each clip has:

#### Basic Clip Info
- **ID**: Auto-generated unique ID
- **Title**: Clip name/description
- **Description**: Detailed description
- **Start Time**: Timestamp where clip starts (format: "HH:MM:SS" or "MM:SS")
- **End Time**: Timestamp where clip ends
- **Aspect Ratio**: Primary ratio ('16:9', '9:16', or '1:1')
- **Available Aspect Ratios**: Array of all ratios this clip has

#### Video Files
- **Multiple Aspect Ratios**: Can upload same clip in different ratios
  - 16:9 (landscape)
  - 9:16 (portrait/vertical)
  - 1:1 (square)
- **Storage**: 
  - Each ratio stored separately in IndexedDB
  - Key format: `${contentId}-${clipId}-${ratio}`
  - Legacy format: `${contentId}-${clipId}` (for backward compatibility)

#### TV Series Clip Fields
- **Season**: Which season the clip is from
- **Episode**: Which episode number
- **Episode Title**: Title of the episode

#### Tags
- **Field Type**: Tag input
- **Stored As**: `clip.tags` (array)
- **Purpose**: Searchable keywords for the clip

#### Storage Location
- **Metadata**: Stored in `uploaded_clips` localStorage
- **Video Files**: Stored in IndexedDB
- **Linked To**: Content via `clip.contentId`

---

## 📝 **TRANSCRIPT SECTION**

### Generate Transcript
- **Component**: Button that triggers transcription
- **Process**:
  1. Extracts audio from video
  2. Sends to OpenAI Whisper API
  3. Generates SRT format subtitles
  4. Stores in IndexedDB
- **Stored As**: 
  - `content.hasTranscript = true`
  - Transcript in IndexedDB with key: `${contentId}-transcript`
- **Purpose**: Subtitles and searchable transcript text

---

## 💾 **STORAGE ARCHITECTURE**

### localStorage Keys

#### `uploaded_content`
- **Type**: Array of Movie objects
- **Contains**: All movie/series metadata
- **Structure**: Full Movie interface with all fields

#### `uploaded_clips`
- **Type**: Object mapping contentId → array of clips
- **Contains**: All clip metadata for each movie/series
- **Structure**: 
```json
{
  "uploaded-123": [
    {
      "id": "clip-456",
      "title": "Beach Scene",
      "contentId": "uploaded-123",
      "aspectRatio": "16:9",
      ...
    }
  ]
}
```

#### `uploaded_episodes`
- **Type**: Object mapping contentId → array of episodes
- **Contains**: All episode metadata for TV series
- **Structure**: Similar to clips but for episodes

### IndexedDB Storage

#### Video Files
- **Store Name**: `videos`
- **Keys**:
  - Movies: `{contentId}`
  - Episodes: `{contentId}-episode-{episodeNumber}`
  - Clips: `{contentId}-{clipId}-{ratio}` or `{contentId}-{clipId}`

#### Transcripts
- **Store Name**: `transcripts`
- **Key**: `{contentId}-transcript`
- **Contains**: SRT format subtitle file

---

## 🔄 **DATA FLOW**

### Upload Process
1. User fills form → State variables updated
2. User clicks "Upload Content" → `handleSubmit()` called
3. Content object created → Saved to localStorage
4. Video file(s) uploaded → Stored in IndexedDB
5. Clips processed → Metadata to localStorage, videos to IndexedDB
6. Episodes processed → Metadata to localStorage, videos to IndexedDB
7. Transcript generated (optional) → Stored in IndexedDB
8. Navigate to detail page

### Retrieval Process
1. Detail page loads → Gets content from localStorage
2. Load clips → Gets from `uploaded_clips[contentId]`
3. Load episodes → Gets from `uploaded_episodes[contentId]`
4. Load video URLs → Gets from IndexedDB, creates object URLs
5. Display content → Renders with all metadata

---

## 🎯 **KEY CONCEPTS**

### Content ID
- **Format**: `uploaded-{timestamp}-{random}`
- **Purpose**: Unique identifier for each movie/series
- **Used For**: 
  - Linking clips/episodes to content
  - IndexedDB keys
  - URL routing

### Clip ID
- **Format**: `clip-{timestamp}-{random}`
- **Purpose**: Unique identifier for each clip
- **Used For**: IndexedDB keys for clip videos

### Episode ID
- **Format**: Similar to clip ID
- **Purpose**: Unique identifier for each episode
- **Used For**: IndexedDB keys for episode videos

---

## 📊 **COMPLETE DATA STRUCTURE**

### Movie Object (saved to localStorage)
```typescript
{
  id: string,                    // "uploaded-1234567890-abc123"
  title: string,                 // "The Matrix"
  director: string,               // "Wachowski Brothers"
  year: number,                  // 1999
  cast: string[],                // ["Keanu Reeves", "Laurence Fishburne"]
  tags: string[],                // ["Sci-Fi", "Action"]
  genre: string[],               // ["Action", "Sci-Fi"]
  synopsis: string,              // "A computer hacker learns..."
  rating: string,                // "R"
  runtime: string,                // "2h 16m" (movies only)
  seasons: number,               // 3 (series only)
  episodes: number,              // 24 (series only)
  thumbnail: string,             // Base64 image or URL
  trailerYoutubeId: string,      // "vKQi3bBA1y8"
  videoFileName: string,         // "matrix_1080p.mp4"
  videoAvailableSize: string,    // "1080p"
  videoVersion: string,          // "Theatrical"
  hasVideoFile: boolean,         // true if video uploaded
  thumbnailTimestamp: number,    // 300 (seconds)
  hasTranscript: boolean,  // true if transcript generated
  type: "movie" | "tv-series",
  clipCount: number             // Number of clips
}
```

### Clip Object (saved to localStorage)
```typescript
{
  id: string,                    // "clip-1234567890-xyz789"
  contentId: string,             // Links to parent movie/series
  title: string,                 // "Neo dodges bullets"
  description: string,           // "The famous bullet time scene"
  startTime: string,             // "01:23:45"
  endTime: string,               // "01:25:30"
  aspectRatio: "16:9" | "9:16" | "1:1",
  availableAspectRatios: string[], // ["16:9", "9:16"]
  tags: string[],                // ["action", "bullet-time"]
  season: number,                // 1 (if from series)
  episode: number,               // 5 (if from series)
  episodeTitle: string,          // "The One" (if from series)
  hasVideoFile: boolean,         // true if video uploaded
  videoFilesByRatio: string[]   // Which ratios have files
}
```

---

## 🔍 **SEARCH & DISPLAY**

### Searchable Fields
All these fields are searchable:
- Title
- Director
- Year
- Synopsis
- Rating
- Cast (actor names)
- Tags
- Genre
- Video file name
- Video version

### Display Fields
Shown on detail pages:
- All basic info
- Video player (if hasVideoFile = true)
- Clips grid
- Episodes list (for series)
- Transcript viewer (if available)

---

## ⚠️ **IMPORTANT NOTES**

1. **Video Files**: Stored in IndexedDB (browser storage), not localStorage
2. **Metadata**: Stored in localStorage (JSON)
3. **Large Files**: IndexedDB can handle large video files, localStorage cannot
4. **Browser Limits**: IndexedDB has size limits per domain (usually 50% of disk space)
5. **Persistence**: Data persists until browser cache is cleared

---

## 🚀 **FUTURE ENHANCEMENTS (AWS Migration)**

When migrating to AWS:
- **S3**: Will store video files (replaces IndexedDB)
- **DynamoDB**: Will store metadata (replaces localStorage)
- **CloudFront**: Will serve videos via CDN
- **API Routes**: Will handle uploads/downloads

