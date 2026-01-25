/**
 * Local Storage Service
 * Handles metadata storage for movies, series, clips, and episodes using JSON files
 */

import { writeFile, readFile, mkdir, readdir, unlink } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import { ProjectFile } from '@/data/mockProjects';

// Local storage directory
const LOCAL_STORAGE_DIR = process.env.LOCAL_STORAGE_DIR || join(process.cwd(), 'data', 'local-storage');

// Ensure storage directory exists
async function ensureStorageDir() {
  if (!existsSync(LOCAL_STORAGE_DIR)) {
    await mkdir(LOCAL_STORAGE_DIR, { recursive: true });
  }
}

// File paths
const CONTENT_FILE = join(LOCAL_STORAGE_DIR, 'content.json');
const CLIPS_FILE = join(LOCAL_STORAGE_DIR, 'clips.json');
const EPISODES_FILE = join(LOCAL_STORAGE_DIR, 'episodes.json');
const PROJECTS_FILE = join(LOCAL_STORAGE_DIR, 'projects.json');
const ARCHIVE_FILE = join(LOCAL_STORAGE_DIR, 'archive.json');

// Types (re-export from dynamodb for compatibility)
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
  videoS3Key?: string; // Keep name for compatibility, but stores local path
  videoUrl?: string;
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
  actorsInScene?: string[];
  season?: number;
  episode?: number;
  episodeTitle?: string;
  videoS3Keys?: Record<string, string>; // Keep name for compatibility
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
  videoS3Key?: string; // Keep name for compatibility
  hasVideoFile?: boolean;
  createdAt: string;
}

// Helper functions to read/write JSON files
async function readContentFile(): Promise<ContentItem[]> {
  await ensureStorageDir();
  try {
    if (existsSync(CONTENT_FILE)) {
      const data = await readFile(CONTENT_FILE, 'utf-8');
      return JSON.parse(data);
    }
    return [];
  } catch (error) {
    console.error('Error reading content file:', error);
    return [];
  }
}

async function writeContentFile(content: ContentItem[]): Promise<void> {
  await ensureStorageDir();
  await writeFile(CONTENT_FILE, JSON.stringify(content, null, 2), 'utf-8');
}

async function readClipsFile(): Promise<ClipItem[]> {
  await ensureStorageDir();
  try {
    if (existsSync(CLIPS_FILE)) {
      const data = await readFile(CLIPS_FILE, 'utf-8');
      return JSON.parse(data);
    }
    return [];
  } catch (error) {
    console.error('Error reading clips file:', error);
    return [];
  }
}

async function writeClipsFile(clips: ClipItem[]): Promise<void> {
  await ensureStorageDir();
  await writeFile(CLIPS_FILE, JSON.stringify(clips, null, 2), 'utf-8');
}

async function readEpisodesFile(): Promise<EpisodeItem[]> {
  await ensureStorageDir();
  try {
    if (existsSync(EPISODES_FILE)) {
      const data = await readFile(EPISODES_FILE, 'utf-8');
      return JSON.parse(data);
    }
    return [];
  } catch (error) {
    console.error('Error reading episodes file:', error);
    return [];
  }
}

async function writeEpisodesFile(episodes: EpisodeItem[]): Promise<void> {
  await ensureStorageDir();
  await writeFile(EPISODES_FILE, JSON.stringify(episodes, null, 2), 'utf-8');
}

/**
 * Save content (movie/series) to local storage
 */
export async function saveContent(item: ContentItem): Promise<void> {
  try {
    const items = await readContentFile();
    const index = items.findIndex(i => i.id === item.id);
    
    const itemToSave = {
      ...item,
      updatedAt: new Date().toISOString(),
    };
    
    if (!itemToSave.createdAt) {
      itemToSave.createdAt = new Date().toISOString();
    }
    
    if (index >= 0) {
      items[index] = itemToSave;
    } else {
      items.push(itemToSave);
    }
    
    await writeContentFile(items);
    console.log('✅ Successfully saved content locally:', itemToSave.id);
  } catch (error: any) {
    console.error('❌ Error saving content locally:', error);
    throw error;
  }
}

/**
 * Get content by ID
 */
export async function getContent(contentId: string): Promise<ContentItem | null> {
  try {
    const items = await readContentFile();
    return items.find(item => item.id === contentId) || null;
  } catch (error) {
    console.error('Error getting content:', error);
    return null;
  }
}

/**
 * Get all content
 */
export async function getAllContent(limit: number = 100): Promise<ContentItem[]> {
  try {
    const items = await readContentFile();
    return items.slice(0, limit);
  } catch (error) {
    console.error('Error getting all content:', error);
    return [];
  }
}

/**
 * Save clip to local storage
 */
export async function saveClip(item: ClipItem): Promise<void> {
  try {
    const clips = await readClipsFile();
    const index = clips.findIndex(c => c.id === item.id);
    
    const itemToSave = {
      ...item,
      createdAt: item.createdAt || new Date().toISOString(),
    };
    
    if (index >= 0) {
      clips[index] = itemToSave;
    } else {
      clips.push(itemToSave);
    }
    
    await writeClipsFile(clips);
    console.log('✅ Successfully saved clip locally:', itemToSave.id);
  } catch (error) {
    console.error('Error saving clip locally:', error);
    throw error;
  }
}

/**
 * Get clips for a content ID
 */
export async function getClipsForContent(contentId: string): Promise<ClipItem[]> {
  try {
    const clips = await readClipsFile();
    return clips.filter(clip => clip.contentId === contentId);
  } catch (error) {
    console.error('Error getting clips:', error);
    return [];
  }
}

/**
 * Save episode to local storage
 */
export async function saveEpisode(item: EpisodeItem): Promise<void> {
  try {
    const episodes = await readEpisodesFile();
    const index = episodes.findIndex(e => e.id === item.id);
    
    const itemToSave = {
      ...item,
      createdAt: item.createdAt || new Date().toISOString(),
    };
    
    if (index >= 0) {
      episodes[index] = itemToSave;
    } else {
      episodes.push(itemToSave);
    }
    
    await writeEpisodesFile(episodes);
    console.log('✅ Successfully saved episode locally:', itemToSave.id);
  } catch (error) {
    console.error('Error saving episode locally:', error);
    throw error;
  }
}

/**
 * Get episodes for a content ID
 */
export async function getEpisodesForContent(contentId: string): Promise<EpisodeItem[]> {
  try {
    const episodes = await readEpisodesFile();
    return episodes.filter(episode => episode.contentId === contentId);
  } catch (error) {
    console.error('Error getting episodes:', error);
    return [];
  }
}

/**
 * Delete content and all related clips/episodes
 */
export async function deleteContent(contentId: string): Promise<void> {
  try {
    // Delete content
    const items = await readContentFile();
    const filtered = items.filter(item => item.id !== contentId);
    await writeContentFile(filtered);
    
    // Delete clips
    const clips = await readClipsFile();
    const filteredClips = clips.filter(clip => clip.contentId !== contentId);
    await writeClipsFile(filteredClips);
    
    // Delete episodes
    const episodes = await readEpisodesFile();
    const filteredEpisodes = episodes.filter(episode => episode.contentId !== contentId);
    await writeEpisodesFile(filteredEpisodes);
    
    console.log('✅ Successfully deleted content locally:', contentId);
  } catch (error) {
    console.error('Error deleting content locally:', error);
    throw error;
  }
}

// Project storage functions
export interface ProjectItem {
  id: string;
  name: string;
  description?: string;
  clientName?: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  files: any[];
  color?: string;
  imageUrl?: string; // URL to project image/thumbnail
}

async function readProjectsFile(): Promise<ProjectItem[]> {
  await ensureStorageDir();
  try {
    if (existsSync(PROJECTS_FILE)) {
      const content = await readFile(PROJECTS_FILE, 'utf-8');
      return JSON.parse(content);
    }
    return [];
  } catch (error) {
    console.error('Error reading projects file:', error);
    return [];
  }
}

async function writeProjectsFile(projects: ProjectItem[]): Promise<void> {
  await ensureStorageDir();
  await writeFile(PROJECTS_FILE, JSON.stringify(projects, null, 2), 'utf-8');
}

export async function saveProject(project: ProjectItem): Promise<void> {
  try {
    const projects = await readProjectsFile();
    const index = projects.findIndex(p => p.id === project.id);
    
    const projectToSave = {
      ...project,
      updatedAt: new Date().toISOString(),
    };
    
    if (!projectToSave.createdAt) {
      projectToSave.createdAt = new Date().toISOString();
    }
    
    if (index >= 0) {
      projects[index] = projectToSave;
    } else {
      projects.push(projectToSave);
    }
    
    await writeProjectsFile(projects);
    console.log('✅ Successfully saved project locally:', projectToSave.id);
  } catch (error: any) {
    console.error('❌ Error saving project locally:', error);
    throw error;
  }
}

export async function getProject(projectId: string): Promise<ProjectItem | null> {
  try {
    const projects = await readProjectsFile();
    return projects.find(p => p.id === projectId) || null;
  } catch (error) {
    console.error('Error getting project:', error);
    return null;
  }
}

export async function getAllProjects(): Promise<ProjectItem[]> {
  try {
    return await readProjectsFile();
  } catch (error) {
    console.error('Error getting all projects:', error);
    return [];
  }
}

export async function deleteProject(projectId: string): Promise<void> {
  try {
    const projects = await readProjectsFile();
    const filtered = projects.filter(p => p.id !== projectId);
    await writeProjectsFile(filtered);
    console.log('✅ Successfully deleted project locally:', projectId);
  } catch (error) {
    console.error('Error deleting project locally:', error);
    throw error;
  }
}

// Archive functions
export interface ArchivedItem {
  id: string;
  projectId: string;
  projectName: string;
  file: ProjectFile;
  archivedAt: string;
  archivedBy?: string;
}

async function readArchiveFile(): Promise<ArchivedItem[]> {
  await ensureStorageDir();
  try {
    if (existsSync(ARCHIVE_FILE)) {
      const data = await readFile(ARCHIVE_FILE, 'utf-8');
      return JSON.parse(data);
    }
    return [];
  } catch (error) {
    console.error('Error reading archive file:', error);
    return [];
  }
}

async function writeArchiveFile(items: ArchivedItem[]): Promise<void> {
  await ensureStorageDir();
  await writeFile(ARCHIVE_FILE, JSON.stringify(items, null, 2), 'utf-8');
}

export async function archiveFile(projectId: string, projectName: string, file: ProjectFile): Promise<void> {
  try {
    const archive = await readArchiveFile();
    const archivedItem: ArchivedItem = {
      id: `archived-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
      projectId,
      projectName,
      file,
      archivedAt: new Date().toISOString(),
    };
    archive.push(archivedItem);
    await writeArchiveFile(archive);
    console.log('✅ Successfully archived file:', file.name);
  } catch (error) {
    console.error('Error archiving file:', error);
    throw error;
  }
}

export async function getAllArchivedItems(): Promise<ArchivedItem[]> {
  try {
    return await readArchiveFile();
  } catch (error) {
    console.error('Error reading archived items:', error);
    return [];
  }
}

export async function restoreArchivedItem(archiveId: string): Promise<ArchivedItem | null> {
  try {
    const archive = await readArchiveFile();
    const itemIndex = archive.findIndex(item => item.id === archiveId);
    if (itemIndex === -1) {
      return null;
    }
    const item = archive.splice(itemIndex, 1)[0];
    await writeArchiveFile(archive);
    console.log('✅ Successfully restored archived item:', item.file.name);
    return item;
  } catch (error) {
    console.error('Error restoring archived item:', error);
    throw error;
  }
}

export async function permanentlyDeleteArchivedItem(archiveId: string): Promise<void> {
  try {
    const archive = await readArchiveFile();
    const filtered = archive.filter(item => item.id !== archiveId);
    await writeArchiveFile(filtered);
    console.log('✅ Successfully permanently deleted archived item:', archiveId);
  } catch (error) {
    console.error('Error permanently deleting archived item:', error);
    throw error;
  }
}




