'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Movie, getContentUrl } from '@/data/mockMovies';
import { saveUploadedContent, generateContentId, extractYear, storeVideoFile, storeTranscript, saveClipsForContent, getClipsForContent, getUploadedContent, saveEpisodesForContent } from '@/lib/uploadContent';
import { mockMoviesWithMetadata } from '@/data/mockMovies';
import { getAllContentFromAWS } from '@/lib/aws/client';

interface ClipFormData {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  availableAspectRatios: ('16:9' | '9:16' | '1:1')[];
  tags: string[];
  description: string;
  actorsInScene?: string[]; // Actors who appear in this specific clip/scene
  season?: number;
  episode?: number;
  episodeTitle?: string;
  videoFilesByRatio?: ('16:9' | '9:16' | '1:1')[]; // Track which aspect ratios have video files
  hasVideoFile?: boolean; // Track if clip has video file(s)
}

interface EpisodeFormData {
  id: string;
  title: string; // Episode title/label
  episodeNumber: number;
  season: number; // Required for series
  description: string;
  tags: string[];
  videoFile?: File;
  hasVideoFile?: boolean;
}

interface UploadFormProps {
  uploadedFile?: File;
  editingMovie?: Movie;
  onSave?: () => void;
}

/**
 * Extract YouTube video ID from various URL formats
 */
function extractYouTubeId(input: string): string | null {
  if (!input) return null;
  
  // If it's already just an ID (11 characters, alphanumeric, dashes, underscores)
  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) {
    return input;
  }
  
  // Try to extract from various YouTube URL formats
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/watch\?.*v=([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
  ];
  
  for (const pattern of patterns) {
    const match = input.match(pattern);
    if (match && match[1]) {
      return match[1];
    }
  }
  
  return null;
}

export default function UploadForm({ uploadedFile, editingMovie, onSave }: UploadFormProps) {
  const router = useRouter();
  const [contentType, setContentType] = useState<'movie' | 'tv-series' | 'clip' | 'image'>(
    editingMovie?.type === 'tv-series' ? 'tv-series' : 'movie'
  );
  const [clipSourceType, setClipSourceType] = useState<'movie' | 'tv-series'>('movie'); // For clips: which type of content it's from
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string>('');
  
  // Basic Info - pre-fill if editing
  const [title, setTitle] = useState(editingMovie?.title || '');
  const [titleSuggestions, setTitleSuggestions] = useState<string[]>([]);
  const [showTitleSuggestions, setShowTitleSuggestions] = useState(false);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const [year, setYear] = useState(editingMovie?.year?.toString() || '');
  const [director, setDirector] = useState(editingMovie?.director || '');
  const [screenplay, setScreenplay] = useState('');
  const [productionCompany, setProductionCompany] = useState('');
  const [copyright, setCopyright] = useState('');
  const [cast, setCast] = useState<string[]>(editingMovie?.cast || []);
  const [castInput, setCastInput] = useState('');
  const [synopsis, setSynopsis] = useState(editingMovie?.synopsis || '');
  const [rating, setRating] = useState(editingMovie?.rating || '');
  const [genre, setGenre] = useState<string[]>(editingMovie?.genre || []);
  const [genreInput, setGenreInput] = useState('');
  const [tags, setTags] = useState<string[]>(editingMovie?.tags || []);
  const [tagInput, setTagInput] = useState('');
  
  // Series-specific
  const [seasons, setSeasons] = useState(editingMovie?.seasons?.toString() || '');
  const [episodes, setEpisodes] = useState(editingMovie?.episodes?.toString() || '');
  
  // Clip-specific (for series clips) - guided flow state
  const [showClipEpisodeSelector, setShowClipEpisodeSelector] = useState(false);
  const [currentClipSeason, setCurrentClipSeason] = useState('');
  const [currentClipEpisode, setCurrentClipEpisode] = useState('');
  const [currentClipEpisodeTitle, setCurrentClipEpisodeTitle] = useState('');
  const [justUploadedClips, setJustUploadedClips] = useState(false);
  const [lastUploadedSeason, setLastUploadedSeason] = useState<number | null>(null);
  const [lastUploadedEpisode, setLastUploadedEpisode] = useState<number | null>(null);
  
  // Media
  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [posterPreview, setPosterPreview] = useState<string | null>(editingMovie?.thumbnail || null);
  const [trailerYoutubeId, setTrailerYoutubeId] = useState(editingMovie?.trailerYoutubeId || '');
  
  // Movie-specific
  const [runtime, setRuntime] = useState(editingMovie?.type === 'movie' ? editingMovie.runtime : '');
  
  // Episode management
  const [episodeSlots, setEpisodeSlots] = useState<Map<string, EpisodeFormData>>(new Map()); // Key: "S{season}E{episode}"
  const [expandedEpisodeSlot, setExpandedEpisodeSlot] = useState<string | null>(null);
  const [draggingSlot, setDraggingSlot] = useState<string | null>(null); // Track which slot is being dragged over
  
  const generateEpisodeSlots = (): string[] => {
    if (contentType !== 'tv-series' || !seasons || !episodes) return [];
    const seasonCount = parseInt(seasons) || 1;
    const episodeCount = parseInt(episodes) || 0;
    const slots: string[] = [];
    for (let season = 1; season <= seasonCount; season++) {
      for (let episode = 1; episode <= episodeCount; episode++) {
        slots.push(`S${season}E${episode}`);
      }
    }
    return slots;
  };
  
  const episodeSlotKeys = generateEpisodeSlots();
  
  // Uploaded video file info
  const [uploadedVideoFile, setUploadedVideoFile] = useState<File | null>(
    uploadedFile && uploadedFile.type.startsWith('video/') ? uploadedFile : null
  );
  const [videoFileName, setVideoFileName] = useState(editingMovie?.videoFileName || '');
  const [videoAvailableSize, setVideoAvailableSize] = useState(editingMovie?.videoAvailableSize || '');
  const [videoVersion, setVideoVersion] = useState(editingMovie?.videoVersion || '');
  const [thumbnailTimestamp, setThumbnailTimestamp] = useState<string>(
    editingMovie?.thumbnailTimestamp?.toString() || ''
  );
  const [isGeneratingSRT, setIsGeneratingSRT] = useState(false);
  const [hasTranscript, setHasTranscript] = useState(editingMovie?.hasTranscript || false);
  const [generateSRT, setGenerateSRT] = useState(false); // Checkbox to generate .srt after upload
  const [isDraggingMovie, setIsDraggingMovie] = useState(false);
  const [isDraggingClips, setIsDraggingClips] = useState(false);
  
  // Clips
  const [clips, setClips] = useState<ClipFormData[]>([]);
  const [expandedClipIndex, setExpandedClipIndex] = useState<number | null>(null);
  const [uploadedClipFiles, setUploadedClipFiles] = useState<Map<string, File>>(new Map()); // Map clip ID to File (legacy - for primary aspect ratio)
  const [uploadedClipFilesByRatio, setUploadedClipFilesByRatio] = useState<Map<string, Map<'16:9' | '9:16' | '1:1', File>>>(new Map()); // Map clip ID -> aspect ratio -> File
  
  // Actor autocomplete state for clips
  const [actorSuggestions, setActorSuggestions] = useState<Map<number, string[]>>(new Map()); // Map clip index -> suggestions
  const [showActorSuggestions, setShowActorSuggestions] = useState<Map<number, boolean>>(new Map()); // Map clip index -> show/hide
  const [actorInputs, setActorInputs] = useState<Map<number, string>>(new Map()); // Map clip index -> current input value

  // Load existing clips when editing
  useEffect(() => {
    if (editingMovie && editingMovie.id.startsWith('uploaded-')) {
      const existingClips = getClipsForContent(editingMovie.id);
      if (existingClips.length > 0) {
        // Convert stored clips to ClipFormData format
        const clipsData: ClipFormData[] = existingClips.map(clip => ({
          id: clip.id,
          title: clip.title || '',
          startTime: clip.startTime || '',
          endTime: clip.endTime || '',
          aspectRatio: clip.aspectRatio || '16:9',
          availableAspectRatios: clip.availableAspectRatios || [clip.aspectRatio || '16:9'],
          tags: clip.tags || [],
          actorsInScene: clip.actorsInScene || [],
          description: clip.description || '',
          season: clip.season,
          episode: clip.episode,
          episodeTitle: clip.episodeTitle,
          videoFilesByRatio: (clip as any).videoFilesByRatio, // Preserve which ratios have files
        }));
        setClips(clipsData);
      }
    }
  }, [editingMovie?.id]);

  const handlePosterUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPosterFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPosterPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const addCastMember = () => {
    if (castInput.trim()) {
      // Split by comma or semicolon, trim each name, and filter out empty strings
      const names = castInput
        .split(/[,;]/)
        .map(name => name.trim())
        .filter(name => name.length > 0);
      
      // Add all names to cast (avoid duplicates)
      const newCast = [...cast];
      names.forEach(name => {
        if (!newCast.includes(name)) {
          newCast.push(name);
        }
      });
      
      setCast(newCast);
      setCastInput('');
    }
  };

  const removeCastMember = (index: number) => {
    setCast(cast.filter((_, i) => i !== index));
  };

  const addGenre = () => {
    if (genreInput.trim()) {
      setGenre([...genre, genreInput.trim()]);
      setGenreInput('');
    }
  };

  const removeGenre = (index: number) => {
    setGenre(genre.filter((_, i) => i !== index));
  };

  const addTag = () => {
    if (tagInput.trim()) {
      setTags([...tags, tagInput.trim()]);
      setTagInput('');
    }
  };

  const removeTag = (index: number) => {
    setTags(tags.filter((_, i) => i !== index));
  };

  const addClip = () => {
    const newClip: ClipFormData = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      title: '',
      startTime: '',
      endTime: '',
      aspectRatio: '16:9',
      availableAspectRatios: ['16:9'],
      tags: [],
      description: '',
    };
    if (contentType === 'tv-series') {
      newClip.season = undefined;
      newClip.episode = undefined;
      newClip.episodeTitle = '';
    }
    setClips([...clips, newClip]);
    setExpandedClipIndex(clips.length);
  };

  const removeClip = (index: number) => {
    const clipToRemove = clips[index];
    // Remove the clip file from storage
    if (clipToRemove && uploadedClipFiles.has(clipToRemove.id)) {
      const newClipFiles = new Map(uploadedClipFiles);
      newClipFiles.delete(clipToRemove.id);
      setUploadedClipFiles(newClipFiles);
    }
    // Remove the clip from the list
    setClips(clips.filter((_, i) => i !== index));
    if (expandedClipIndex === index) {
      setExpandedClipIndex(null);
    } else if (expandedClipIndex !== null && expandedClipIndex > index) {
      setExpandedClipIndex(expandedClipIndex - 1);
    }
  };

  const updateClip = (index: number, field: keyof ClipFormData, value: any) => {
    const updatedClips = [...clips];
    updatedClips[index] = { ...updatedClips[index], [field]: value };
    setClips(updatedClips);
  };

  const addClipTag = (clipIndex: number, tag: string) => {
    if (tag.trim()) {
      const clip = clips[clipIndex];
      updateClip(clipIndex, 'tags', [...clip.tags, tag.trim()]);
    }
  };

  // Episode management functions
  // Handle episode file upload for a specific slot
  const handleEpisodeSlotUpload = (slotKey: string, file: File) => {
    const match = slotKey.match(/S(\d+)E(\d+)/);
    if (!match) {
      console.error('Invalid slot key format:', slotKey);
      return;
    }
    const season = Number(match[1]);
    const episode = Number(match[2]);
    console.log(`📹 Uploading episode for slot ${slotKey}: Season ${season}, Episode ${episode}`);
    
    const episodeId = `episode-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const fileName = file.name.replace(/\.[^/.]+$/, ''); // Remove extension
    
    const newSlot: EpisodeFormData = {
      id: episodeId,
      title: fileName || `Season ${season} Episode ${episode}`,
      episodeNumber: episode,
      season: season,
      description: '',
      tags: [],
      videoFile: file,
      hasVideoFile: true,
    };
    
    console.log(`✅ Created episode slot:`, {
      slotKey,
      episodeNumber: newSlot.episodeNumber,
      season: newSlot.season,
      title: newSlot.title
    });
    
    const newSlots = new Map(episodeSlots);
    newSlots.set(slotKey, newSlot);
    setEpisodeSlots(newSlots);
  };

  const removeEpisodeSlot = (slotKey: string) => {
    const newSlots = new Map(episodeSlots);
    newSlots.delete(slotKey);
    setEpisodeSlots(newSlots);
    if (expandedEpisodeSlot === slotKey) {
      setExpandedEpisodeSlot(null);
    }
  };

  const updateEpisodeSlot = (slotKey: string, field: keyof EpisodeFormData, value: any) => {
    const newSlots = new Map(episodeSlots);
    const existing = newSlots.get(slotKey);
    if (existing) {
      newSlots.set(slotKey, { ...existing, [field]: value });
      setEpisodeSlots(newSlots);
    }
  };

  const addEpisodeSlotTag = (slotKey: string, tag: string) => {
    if (tag.trim()) {
      const episode = episodeSlots.get(slotKey);
      if (episode) {
        updateEpisodeSlot(slotKey, 'tags', [...episode.tags, tag.trim()]);
      }
    }
  };

  const handleMovieUpload = (file: File) => {
    console.log('handleMovieUpload called with file:', file.name, 'Size:', (file.size / (1024 * 1024)).toFixed(2), 'MB', 'Type:', file.type);
    if (file && file.type.startsWith('video/')) {
      // Check file size limit: 20GB = 20 * 1024 * 1024 * 1024 bytes
      const maxSizeBytes = 20 * 1024 * 1024 * 1024; // 20GB
      if (file.size > maxSizeBytes) {
        const maxSizeGB = (maxSizeBytes / (1024 * 1024 * 1024)).toFixed(0);
        const fileSizeGB = (file.size / (1024 * 1024 * 1024)).toFixed(2);
        console.warn('File size exceeds limit:', fileSizeGB, 'GB >', maxSizeGB, 'GB');
        alert(`File size (${fileSizeGB} GB) exceeds the maximum allowed size of ${maxSizeGB} GB. Please upload a smaller file.`);
        return;
      }
      console.log('File accepted, setting uploadedVideoFile');
      setUploadedVideoFile(file);
      // Only set videoFileName if it's empty, otherwise keep the user's edited name
      if (!videoFileName || videoFileName === '') {
        setVideoFileName(file.name);
      }
      setVideoAvailableSize(`${(file.size / (1024 * 1024)).toFixed(2)} MB`);
    } else {
      console.warn('File rejected - not a video file:', file?.type);
    }
  };

  const handleClipFilesUpload = (files: File[]) => {
    const newClips: ClipFormData[] = [];
    const newClipFiles = new Map(uploadedClipFiles);
    const newClipFilesByRatio = new Map(uploadedClipFilesByRatio);

    files.forEach((file) => {
      const clipId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      const fileName = file.name.replace(/\.[^/.]+$/, ''); // Remove extension
      
      // Detect aspect ratio from filename or default to 16:9
      let detectedAspectRatio: '16:9' | '9:16' | '1:1' = '16:9';
      const fileNameLower = fileName.toLowerCase();
      if (fileNameLower.includes('9:16') || fileNameLower.includes('9x16') || fileNameLower.includes('vertical') || fileNameLower.includes('portrait')) {
        detectedAspectRatio = '9:16';
      } else if (fileNameLower.includes('1:1') || fileNameLower.includes('1x1') || fileNameLower.includes('square')) {
        detectedAspectRatio = '1:1';
      }

      // Get current season/episode for TV series or standalone clips from series
      const hasSeasonEpisode = (contentType === 'tv-series' || (contentType === 'clip' && clipSourceType === 'tv-series')) 
        && currentClipSeason && currentClipEpisode;

      const newClip: ClipFormData = {
        id: clipId,
        title: fileName,
        startTime: '',
        endTime: '',
        aspectRatio: detectedAspectRatio,
        availableAspectRatios: [detectedAspectRatio], // Can be expanded later
        tags: [],
        actorsInScene: [],
        description: '',
        ...(hasSeasonEpisode ? {
          season: parseInt(currentClipSeason),
          episode: parseInt(currentClipEpisode),
          episodeTitle: currentClipEpisodeTitle || undefined,
        } : {}),
      };

      newClips.push(newClip);
      // Store in both legacy and aspect ratio formats for backward compatibility
      newClipFiles.set(clipId, file);
      const clipFilesByRatio = new Map<'16:9' | '9:16' | '1:1', File>();
      clipFilesByRatio.set(detectedAspectRatio, file);
      newClipFilesByRatio.set(clipId, clipFilesByRatio);
    });

    setClips([...clips, ...newClips]);
    setUploadedClipFiles(newClipFiles);
    setUploadedClipFilesByRatio(newClipFilesByRatio);
    
    // For TV series: track what was just uploaded and show options
    if (contentType === 'tv-series' && currentClipSeason && currentClipEpisode) {
      setLastUploadedSeason(parseInt(currentClipSeason));
      setLastUploadedEpisode(parseInt(currentClipEpisode));
      setJustUploadedClips(true);
    }
    
    // Expand the first new clip for editing
    if (newClips.length > 0) {
      setExpandedClipIndex(clips.length);
    }
  };

  const removeClipTag = (clipIndex: number, tagIndex: number) => {
    const clip = clips[clipIndex];
    updateClip(clipIndex, 'tags', clip.tags.filter((_, i) => i !== tagIndex));
  };

  const addClipActor = (clipIndex: number, actor: string) => {
    if (actor.trim()) {
      const clip = clips[clipIndex];
      const currentActors = clip.actorsInScene || [];
      updateClip(clipIndex, 'actorsInScene', [...currentActors, actor.trim()]);
    }
  };

  const removeClipActor = (clipIndex: number, actorIndex: number) => {
    const clip = clips[clipIndex];
    const currentActors = clip.actorsInScene || [];
    updateClip(clipIndex, 'actorsInScene', currentActors.filter((_, i) => i !== actorIndex));
  };

  const toggleAspectRatio = (clipIndex: number, ratio: '16:9' | '9:16' | '1:1') => {
    const clip = clips[clipIndex];
    const currentRatios = clip.availableAspectRatios;
    if (currentRatios.includes(ratio)) {
      // If this is the primary aspect ratio and there are other ratios, set the first other ratio as primary
      if (clip.aspectRatio === ratio && currentRatios.length > 1) {
        const otherRatios = currentRatios.filter(r => r !== ratio);
        updateClip(clipIndex, 'aspectRatio', otherRatios[0]);
      }
      // Remove if it's the only one, don't allow removing all
      if (currentRatios.length > 1) {
        updateClip(clipIndex, 'availableAspectRatios', currentRatios.filter(r => r !== ratio));
      }
    } else {
      // Add the ratio and set it as primary if it's the first one
      const newRatios = [...currentRatios, ratio];
      updateClip(clipIndex, 'availableAspectRatios', newRatios);
      // Set as primary aspect ratio if this is the first one or if user wants to change primary
      if (currentRatios.length === 0 || clip.aspectRatio === currentRatios[0]) {
        updateClip(clipIndex, 'aspectRatio', ratio);
      }
    }
  };

  // Function to set primary aspect ratio
  const setPrimaryAspectRatio = (clipIndex: number, ratio: '16:9' | '9:16' | '1:1') => {
    const clip = clips[clipIndex];
    // Only set as primary if it's in available ratios
    if (clip.availableAspectRatios.includes(ratio)) {
      updateClip(clipIndex, 'aspectRatio', ratio);
    }
  };

  // Function to handle uploading a file for a specific aspect ratio
  const handleClipRatioFileUpload = (clipIndex: number, ratio: '16:9' | '9:16' | '1:1', file: File) => {
    const clip = clips[clipIndex];
    const clipId = clip.id;
    
    // Update uploadedClipFilesByRatio
    const newClipFilesByRatio = new Map(uploadedClipFilesByRatio);
    if (!newClipFilesByRatio.has(clipId)) {
      newClipFilesByRatio.set(clipId, new Map());
    }
    const clipFilesByRatio = newClipFilesByRatio.get(clipId)!;
    clipFilesByRatio.set(ratio, file);
    newClipFilesByRatio.set(clipId, clipFilesByRatio);
    setUploadedClipFilesByRatio(newClipFilesByRatio);
    
    // Also update legacy file if this is the primary aspect ratio
    if (clip.aspectRatio === ratio) {
      const newClipFiles = new Map(uploadedClipFiles);
      newClipFiles.set(clipId, file);
      setUploadedClipFiles(newClipFiles);
    }
    
    // Ensure the ratio is in availableAspectRatios
    if (!clip.availableAspectRatios.includes(ratio)) {
      updateClip(clipIndex, 'availableAspectRatios', [...clip.availableAspectRatios, ratio]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      console.log('Starting form submission...', { contentType, title, editingMovie: !!editingMovie });
      // Check if a content with this title already exists (mock data only for now)
      let existingContentByTitle = null;
      if (!editingMovie) {
        // Check mock data only (AWS disabled)
        existingContentByTitle = mockMoviesWithMetadata.find(m => 
          m.title === title && 
          m.type === (contentType === 'tv-series' ? 'tv-series' : 'movie')
        ) || null;
      }
      
      // Use existing ID if editing or if title matches existing content, otherwise generate new one
      const contentId = editingMovie?.id || existingContentByTitle?.id || generateContentId();
      
      // Extract year from release date
      const releaseYear = extractYear(year);

      // Check if there's a new video file being uploaded
      const hasNewVideoFile = contentType === 'tv-series' 
        ? episodeSlots.size > 0
        : !!(uploadedVideoFile || (uploadedFile && uploadedFile.name !== 'no-file-uploaded.txt' && uploadedFile.type.startsWith('video/')));
      
      // Preserve existing hasVideoFile flag if editing and no new video file is uploaded
      // Otherwise, set it based on whether there's a new video file
      const shouldHaveVideoFile = hasNewVideoFile 
        ? true 
        : (editingMovie?.hasVideoFile ?? false);

      // Create/update content object
      const content: Movie = {
        id: contentId,
        title: title || 'Untitled',
        director: director || 'Unknown',
        year: releaseYear || new Date().getFullYear(),
        cast: cast || [],
        tags: tags || [],
        runtime: contentType === 'movie' ? (runtime || 'Unknown') : `${seasons || 0} seasons, ${episodes || 0} episodes`,
        thumbnail: posterPreview || editingMovie?.thumbnail || '/api/placeholder/300/450',
        clipCount: clips.length, // Count all clips
        synopsis: synopsis || undefined,
        rating: rating || undefined,
        genre: genre.length > 0 ? genre : undefined,
        trailerYoutubeId: trailerYoutubeId || undefined,
        type: contentType === 'tv-series' ? 'tv-series' : 'movie',
        seasons: contentType === 'tv-series' && seasons ? parseInt(seasons) || undefined : undefined,
        episodes: contentType === 'tv-series' && episodes ? parseInt(episodes) || undefined : undefined,
        videoFileName: videoFileName || editingMovie?.videoFileName || (uploadedFile && uploadedFile.name !== 'no-file-uploaded.txt' ? uploadedFile.name : undefined) || undefined,
        videoAvailableSize: videoAvailableSize || editingMovie?.videoAvailableSize || undefined,
        videoVersion: videoVersion || editingMovie?.videoVersion || undefined,
        hasVideoFile: shouldHaveVideoFile || undefined,
        thumbnailTimestamp: thumbnailTimestamp && thumbnailTimestamp.trim() !== '' ? parseFloat(thumbnailTimestamp) : undefined,
        hasTranscript: hasTranscript || editingMovie?.hasTranscript || undefined,
      };

      // Convert Movie to ContentItem format for AWS
      const contentItem = {
        id: content.id,
        type: content.type || 'movie',
        title: content.title,
        director: content.director || 'Unknown',
        year: content.year || new Date().getFullYear(),
        cast: content.cast || [],
        tags: content.tags || [],
        genre: content.genre || [],
        synopsis: content.synopsis,
        rating: content.rating,
        runtime: content.runtime,
        seasons: content.seasons,
        episodes: content.episodes,
        thumbnail: content.thumbnail,
        trailerYoutubeId: content.trailerYoutubeId,
        videoFileName: content.videoFileName,
        // PRESERVE existing videoS3Key if editing and no new video uploaded
        videoS3Key: (editingMovie?.videoS3Key || (editingMovie as any)?.videoS3Key) as string | undefined,
        hasVideoFile: content.hasVideoFile || false,
        thumbnailTimestamp: content.thumbnailTimestamp,
        hasTranscript: content.hasTranscript || false,
        createdAt: editingMovie ? new Date().toISOString() : new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      
      console.log('📝 ContentItem created:', {
        id: contentItem.id,
        title: contentItem.title,
        videoS3Key: contentItem.videoS3Key || 'NOT SET',
        hasVideoFile: contentItem.hasVideoFile,
        editingMovie: !!editingMovie,
        editingMovieVideoS3Key: (editingMovie as any)?.videoS3Key || 'NOT IN EDITING MOVIE'
      });

      // Upload poster to S3 if provided
      if (posterFile) {
        setUploadProgress('Uploading poster to AWS...');
        const posterFormData = new FormData();
        posterFormData.append('file', posterFile);
        posterFormData.append('contentId', contentId);
        
        const posterResponse = await fetch('/api/aws/upload-poster', {
          method: 'POST',
          body: posterFormData,
        });
        
        if (posterResponse.ok) {
          const posterData = await posterResponse.json();
          contentItem.thumbnail = posterData.key;
          console.log('✅ Poster uploaded to S3:', posterData.key);
        } else {
          console.error('Failed to upload poster:', await posterResponse.text());
          // Use poster preview as fallback
          if (posterPreview) {
            contentItem.thumbnail = posterPreview;
          }
        }
      }

      // Save content metadata to DynamoDB
      // For mock movies (not starting with 'uploaded-'), try to save but don't fail if it errors
      const isMockMovie = !contentId.startsWith('uploaded-');
      
      console.log('💾 Saving content to AWS DynamoDB...', contentItem);
      setUploadProgress('Saving content metadata...');
      
      try {
        const contentResponse = await fetch('/api/aws/content', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(contentItem),
        });
        
        if (!contentResponse.ok) {
          const errorText = await contentResponse.text();
          const errorData = await contentResponse.json().catch(() => ({ error: errorText }));
          console.error('❌ Failed to save content to AWS:', errorData);
          
          // If poster was uploaded successfully, we should still try to save the metadata
          // For mock movies, this is expected - they don't exist in AWS yet
          if (isMockMovie) {
            console.warn('⚠️ Mock movie save to AWS failed (expected for first-time save):', errorText);
            // Try one more time - sometimes first save needs the item to not exist
            try {
              // Ensure createdAt is set
              if (!contentItem.createdAt) {
                contentItem.createdAt = new Date().toISOString();
              }
              const retryResponse = await fetch('/api/aws/content', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(contentItem),
              });
              
              if (retryResponse.ok) {
                console.log('✅ Content saved to DynamoDB on retry');
              } else {
                const retryError = await retryResponse.text();
                console.warn('⚠️ Retry also failed, but poster was uploaded:', retryError);
                // If poster was uploaded, that's the main goal - don't fail completely
                if (!posterFile || !contentItem.thumbnail) {
                  throw new Error(`Failed to save content to AWS: ${errorText}`);
                }
              }
            } catch (retryError) {
              // If poster was uploaded, that's the main goal
              if (posterFile && contentItem.thumbnail) {
                console.warn('⚠️ Could not save mock movie to AWS, but poster was uploaded');
                // Don't throw - poster upload succeeded
              } else {
                throw new Error(`Failed to save content to AWS: ${errorText}`);
              }
            }
          } else {
            throw new Error(`Failed to save content to AWS: ${errorText}`);
          }
        } else {
          console.log('✅ Content saved to DynamoDB successfully');
        }
      } catch (error) {
        if (isMockMovie && posterFile && contentItem.thumbnail) {
          // For mock movies, if poster was uploaded, that's the main goal
          console.warn('⚠️ Could not save mock movie to AWS, but poster was uploaded:', error);
          // Don't throw - poster upload succeeded, user can see the poster
        } else {
          throw error;
        }
      }
      
      // Also save to localStorage as backup
      saveUploadedContent(content);
      console.log('✅ Content also saved to localStorage');
      
      // Dispatch custom event to notify other components of the update
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('contentUpdated'));
      }

      // Upload video files to S3
      try {
        if (contentType === 'tv-series' && episodeSlots.size > 0) {
          // Upload multiple episode files for series
          const episodesToSave: any[] = [];
          console.log(`💾 Uploading ${episodeSlots.size} episode(s) to S3 for series:`, content.title);
          setUploadProgress(`Uploading ${episodeSlots.size} episode(s) to AWS...`);
          
          let episodeCount = 0;
          const totalEpisodes = Array.from(episodeSlots.values()).filter(e => e.videoFile).length;
          for (const [slotKey, episode] of episodeSlots.entries()) {
            if (episode.videoFile) {
              episodeCount++;
              const sizeMB = (episode.videoFile.size / (1024 * 1024)).toFixed(2);
              console.log(`💾 Uploading episode to S3:`, {
                slotKey,
                episodeNumber: episode.episodeNumber,
                season: episode.season,
                title: episode.title,
                sizeMB
              });
              setUploadProgress(`Uploading episode ${episodeCount}/${totalEpisodes} to AWS (${sizeMB} MB)...`);
              
              // Upload episode video to S3
              const episodeFormData = new FormData();
              episodeFormData.append('file', episode.videoFile);
              episodeFormData.append('contentId', contentId);
              episodeFormData.append('episodeNumber', episode.episodeNumber.toString());
              episodeFormData.append('fileName', episode.videoFile.name);
              
              const episodeVideoResponse = await fetch('/api/aws/upload-video', {
                method: 'POST',
                body: episodeFormData,
              });
              
              if (!episodeVideoResponse.ok) {
                throw new Error(`Failed to upload episode ${episode.episodeNumber} video`);
              }
              
              const episodeVideoData = await episodeVideoResponse.json();
              console.log(`✅ Episode ${episode.episodeNumber} video uploaded to S3:`, episodeVideoData.key);
              
              // Save episode metadata to DynamoDB
              const episodeItem = {
                id: episode.id,
                contentId: contentId,
                title: episode.title,
                episodeNumber: episode.episodeNumber,
                season: episode.season,
                description: episode.description || '',
                tags: episode.tags || [],
                videoS3Key: episodeVideoData.key,
                hasVideoFile: true,
                createdAt: new Date().toISOString(),
              };
              
              await fetch('/api/aws/episodes', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(episodeItem),
              });
              
              episodesToSave.push(episodeItem);
              console.log(`✅ Saved episode ${episode.episodeNumber} to DynamoDB`);
            } else {
              console.warn(`⚠️ Skipping ${slotKey} - no video file attached`);
            }
          }
          
          // Also save to localStorage as backup
          saveEpisodesForContent(contentId, episodesToSave);
          console.log('✅ All episode files and metadata stored successfully');
        } else {
          // Upload single video file for movies
          const videoFile = uploadedVideoFile || (uploadedFile && uploadedFile.name !== 'no-file-uploaded.txt' && uploadedFile.type.startsWith('video/') ? uploadedFile : null);
          
          if (videoFile) {
            const fileSizeMB = (videoFile.size / (1024 * 1024)).toFixed(2);
            console.log('Processing movie video:', content.title, 'Size:', fileSizeMB, 'MB');
            setUploadProgress(`Converting video to web format (${fileSizeMB} MB)...`);
            
            // First, convert video to web-compatible format (H.264 + AAC)
            let fileToUpload = videoFile;
            try {
              const convertFormData = new FormData();
              convertFormData.append('file', videoFile);
              
              setUploadProgress(`Converting "${videoFile.name}" to H.264/AAC format...`);
              const convertResponse = await fetch('/api/video/convert', {
                method: 'POST',
                body: convertFormData,
              });
              
              if (convertResponse.ok) {
                const convertedBlob = await convertResponse.blob();
                const convertedFileName = videoFile.name.replace(/\.[^/.]+$/, '.mp4');
                fileToUpload = new File([convertedBlob], convertedFileName, { type: 'video/mp4' });
                const convertedSizeMB = (fileToUpload.size / (1024 * 1024)).toFixed(2);
                console.log(`✅ Video converted: ${fileSizeMB} MB → ${convertedSizeMB} MB`);
                setUploadProgress(`Uploading converted video to AWS (${convertedSizeMB} MB)...`);
              } else {
                const errorText = await convertResponse.text();
                console.warn('⚠️ Video conversion failed, uploading original file:', errorText);
                setUploadProgress(`Uploading original video to AWS (${fileSizeMB} MB)...`);
                // Continue with original file if conversion fails
              }
            } catch (convertError) {
              console.warn('⚠️ Video conversion error, uploading original file:', convertError);
              setUploadProgress(`Uploading original video to AWS (${fileSizeMB} MB)...`);
              // Continue with original file if conversion fails
            }
            
            // Upload video to S3 (either converted or original)
            // Use the edited file name if provided, otherwise use the converted/original file name
            const finalFileName = videoFileName && videoFileName.trim() !== '' 
              ? (videoFileName.endsWith('.mp4') ? videoFileName : `${videoFileName}.mp4`)
              : fileToUpload.name;
            
            const videoFormData = new FormData();
            videoFormData.append('file', fileToUpload);
            videoFormData.append('contentId', contentId);
            videoFormData.append('fileName', finalFileName);
            
            // Create an AbortController for timeout handling
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 30 * 60 * 1000); // 30 minute timeout
            
            try {
              const videoResponse = await fetch('/api/aws/upload-video', {
                method: 'POST',
                body: videoFormData,
                signal: controller.signal,
              });
              
              clearTimeout(timeoutId);
              
              if (!videoResponse.ok) {
                const errorText = await videoResponse.text();
                throw new Error(`Failed to upload video to S3: ${errorText}`);
              }
              
              const videoData = await videoResponse.json();
              console.log('✅ Video uploaded to S3:', videoData.key);
              
              // Update content item with S3 key
              contentItem.videoS3Key = videoData.key;
              contentItem.hasVideoFile = true;
              contentItem.updatedAt = new Date().toISOString();
              
              console.log('💾 Updating content in DynamoDB with videoS3Key:', videoData.key);
              console.log('💾 Full contentItem being saved:', JSON.stringify({
                id: contentItem.id,
                title: contentItem.title,
                videoS3Key: contentItem.videoS3Key,
                hasVideoFile: contentItem.hasVideoFile,
                videoFileName: contentItem.videoFileName
              }, null, 2));
              
              // Update content in DynamoDB with video S3 key
              const updateResponse = await fetch('/api/aws/content', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(contentItem),
              });
              
              if (!updateResponse.ok) {
                const errorText = await updateResponse.text();
                console.error('❌ Failed to update content with videoS3Key:', errorText);
                throw new Error('Failed to update content with video S3 key');
              }
              
              const updateResult = await updateResponse.json();
              console.log('✅ Content updated in DynamoDB with videoS3Key. Response:', updateResult);
              
              // Verify the save worked by fetching it back
              const verifyResponse = await fetch(`/api/aws/content?id=${encodeURIComponent(contentId)}`);
              if (verifyResponse.ok) {
                const verified = await verifyResponse.json();
                console.log('✅ Verified videoS3Key in DynamoDB:', verified.videoS3Key || 'NOT FOUND!');
                if (!verified.videoS3Key) {
                  console.error('❌ CRITICAL: videoS3Key was not saved to DynamoDB!');
                }
              }
              
              // Start background transcript generation if checkbox is checked
              if (generateSRT && videoData.key) {
                console.log('🎬 Starting background transcript generation for:', contentId);
                // Trigger background transcript generation (non-blocking)
                fetch('/api/transcribe-background', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    contentId: contentId,
                    videoS3Key: videoData.key,
                  }),
                }).catch((error) => {
                  console.error('Error starting background transcript generation:', error);
                  // Don't fail the upload if transcript generation fails to start
                });
              }
            } catch (uploadError: any) {
              clearTimeout(timeoutId);
              if (uploadError.name === 'AbortError') {
                const fileSizeGB = (fileToUpload.size / (1024 * 1024 * 1024)).toFixed(2);
                throw new Error(`Video upload timed out after 30 minutes. File size: ${fileSizeGB} GB. Large files may take longer. Please try again or contact support.`);
              }
              throw uploadError;
            }
          } else if (editingMovie && editingMovie.hasVideoFile) {
            console.log('Preserving existing video file for:', content.title, '- no new file uploaded');
            // Make sure videoS3Key is preserved in the final save
            if ((editingMovie as any).videoS3Key && !contentItem.videoS3Key) {
              contentItem.videoS3Key = (editingMovie as any).videoS3Key;
              console.log('✅ Preserved existing videoS3Key:', contentItem.videoS3Key);
            }
            
            // Update content in DynamoDB to ensure videoS3Key is saved
            const finalUpdateResponse = await fetch('/api/aws/content', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(contentItem),
            });
            
            if (finalUpdateResponse.ok) {
              console.log('✅ Content updated with preserved videoS3Key');
            } else {
              console.error('❌ Failed to update content with preserved videoS3Key');
            }
          } else {
            console.warn('⚠️ No video file to upload for movie:', content.title);
          }
        }
      } catch (videoError: any) {
        console.error('Error uploading video file(s) to S3:', videoError);
        const errorMessage = videoError instanceof Error ? videoError.message : String(videoError);
        
        // Don't fail the entire save if video upload fails - content is already saved
        if (errorMessage.includes('timeout') || errorMessage.includes('timed out') || errorMessage.includes('AbortError')) {
          const fileSizeGB = uploadedVideoFile ? `${(uploadedVideoFile.size / (1024 * 1024 * 1024)).toFixed(2)} GB` : 'unknown size';
          alert(`Warning: Content saved but video upload timed out after 30 minutes. File size: ${fileSizeGB}. Large files may take longer. Please try uploading again or contact support if the issue persists.`);
        } else {
          alert(`Warning: Content saved but there was an error uploading the video file: ${errorMessage}. You may need to re-upload it.`);
        }
      }

      // Store transcript if it was generated
      try {
        const pendingTranscript = (window as any).__pendingTranscript;
        if (pendingTranscript && pendingTranscript.srt && pendingTranscript.transcriptData) {
          await storeTranscript(contentId, pendingTranscript.srt, pendingTranscript.transcriptData);
          delete (window as any).__pendingTranscript;
        }
      } catch (transcriptError) {
        console.error('Error storing transcript:', transcriptError);
        // Don't fail the entire save if transcript storage fails
      }

      // Upload clips to S3 and save to DynamoDB
      if (clips.length > 0) {
        console.log(`💾 Uploading ${clips.length} clip(s) to AWS...`);
        setUploadProgress(`Uploading ${clips.length} clip(s) to AWS...`);
        
        try {
          const clipsToSave: any[] = [];
          
          for (let i = 0; i < clips.length; i++) {
            const clip = clips[i];
            const clipFiles = uploadedClipFiles.get(clip.id);
            
            console.log(`Processing clip ${i + 1}/${clips.length}: ${clip.title}`);
            setUploadProgress(`Uploading clip ${i + 1}/${clips.length} to AWS...`);
            
            const videoS3Keys: Record<string, string> = {};
            let hasVideoFile = false;
            
            // Upload video files for each aspect ratio
            if (clipFiles && clipFiles instanceof Map && clipFiles.size > 0) {
              for (const [ratio, file] of clipFiles.entries()) {
                const clipFormData = new FormData();
                clipFormData.append('file', file);
                clipFormData.append('contentId', contentId);
                clipFormData.append('clipId', clip.id);
                clipFormData.append('aspectRatio', ratio);
                clipFormData.append('fileName', file.name);
                
                const clipVideoResponse = await fetch('/api/aws/upload-video', {
                  method: 'POST',
                  body: clipFormData,
                });
                
                if (clipVideoResponse.ok) {
                  const clipVideoData = await clipVideoResponse.json();
                  videoS3Keys[ratio] = clipVideoData.key;
                  hasVideoFile = true;
                  console.log(`✅ Clip ${clip.title} (${ratio}) uploaded to S3:`, clipVideoData.key);
                } else {
                  console.error(`Failed to upload clip ${clip.title} (${ratio}):`, await clipVideoResponse.text());
                }
              }
            }
            
            // Save clip metadata to DynamoDB
            const clipItem = {
              id: clip.id,
              contentId: contentId,
              title: clip.title,
              startTime: clip.startTime,
              endTime: clip.endTime,
              aspectRatio: clip.aspectRatio,
              availableAspectRatios: clip.availableAspectRatios,
              tags: clip.tags || [],
              description: clip.description || '',
              actorsInScene: clip.actorsInScene || [],
              season: clip.season,
              episode: clip.episode,
              episodeTitle: clip.episodeTitle,
              videoS3Keys: hasVideoFile ? videoS3Keys : undefined,
              hasVideoFile: hasVideoFile,
              createdAt: new Date().toISOString(),
            };
            
            const clipResponse = await fetch('/api/aws/clips', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(clipItem),
            });
            
            if (clipResponse.ok) {
              clipsToSave.push(clipItem);
              console.log(`✅ Clip ${clip.title} saved to DynamoDB`);
            } else {
              console.error(`Failed to save clip ${clip.title}:`, await clipResponse.text());
            }
          }
          
          // Also save to localStorage as backup
          saveClipsForContent(contentId, clipsToSave);
          console.log(`✅ All ${clipsToSave.length} clip(s) uploaded and saved successfully`);
          setUploadProgress('Finalizing...');
        } catch (clipError) {
          console.error('Error uploading clips:', clipError);
          alert('Warning: There was an error uploading some clips. Please check the console for details.');
        }
      }

      setUploadProgress('');
      setIsSubmitting(false);
      
      if (editingMovie && onSave) {
        // If editing, call onSave callback which will refresh the page
        console.log('Editing mode - calling onSave callback');
        onSave();
      } else {
        // If new, navigate to detail page (wait a moment for AWS to be ready)
        console.log('New content - navigating to detail page...');
        // Wait a moment for DynamoDB to be ready
        await new Promise(resolve => setTimeout(resolve, 500));
        const detailUrl = getContentUrl(content);
        console.log('Navigating to detail URL:', detailUrl);
        window.location.href = detailUrl;
      }
    } catch (error) {
      console.error('Error saving content:', error);
      console.error('Error stack:', error instanceof Error ? error.stack : 'No stack trace');
      setUploadProgress('');
      setIsSubmitting(false);
      const errorMessage = error instanceof Error ? error.message : String(error);
      alert(`Error saving content: ${errorMessage}\n\nPlease check the browser console for more details.`);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {/* Content Type Selection */}
      <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-4">
        <label className="block text-xs text-gray-400 mb-2">
          Content Type
        </label>
        <div className="flex flex-wrap gap-2">
          {(['movie', 'tv-series'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => {
                setContentType(type);
                if (type === 'movie') {
                  setSeasons('');
                  setEpisodes('');
                  // Clear episode files when switching to movie
                  setEpisodeSlots(new Map());
                  setExpandedEpisodeSlot(null);
                } else if (type === 'tv-series') {
                  setRuntime('');
                  // Clear movie video file when switching to series
                  setUploadedVideoFile(null);
                  setVideoFileName('');
                  setEpisodeSlots(new Map());
                  setExpandedEpisodeSlot(null);
                }
              }}
              className={`px-3 py-1.5 text-sm rounded-lg border transition-colors ${
                contentType === type
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'bg-[#0f0f0f] border-[#2a2a2a] text-gray-400 hover:border-[#404040]'
              }`}
            >
              {type === 'tv-series' ? 'TV Series' : 'Movie'}
            </button>
          ))}
        </div>
      </div>

      {/* Basic Information */}
      <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6 space-y-6">
        <h2 className="text-lg font-semibold text-white mb-4">Basic Information</h2>
        
        <div className="relative">
          <label className="block text-sm text-gray-400 mb-2">Title *</label>
          <input
            ref={titleInputRef}
            type="text"
            value={title}
            onChange={(e) => {
              const value = e.target.value;
              setTitle(value);
              
              // Show suggestions if typing and not editing existing content
              if (!editingMovie && value.trim().length > 0) {
                const query = value.toLowerCase();
                
                // Get suggestions from mock data (instant, no async needed)
                const mockSuggestions = mockMoviesWithMetadata
                  .filter((m: any) => 
                    m.title.toLowerCase().includes(query) &&
                    m.type === (contentType === 'tv-series' ? 'tv-series' : 'movie')
                  )
                  .map((m: any) => m.title)
                  .slice(0, 5);
                
                // Show mock suggestions immediately
                console.log('🔍 Autocomplete query:', query, 'Found mock suggestions:', mockSuggestions);
                setTitleSuggestions(mockSuggestions);
                setShowTitleSuggestions(mockSuggestions.length > 0);
                
                // Also fetch AWS suggestions in background (non-blocking)
                const currentQuery = query; // Capture query for comparison
                getAllContentFromAWS()
                  .then((allContent) => {
                    const awsSuggestions = allContent
                      .filter((m: any) => 
                        m.title.toLowerCase().includes(currentQuery) &&
                        m.type === (contentType === 'tv-series' ? 'tv-series' : 'movie')
                      )
                      .map((m: any) => m.title);
                    
                    // Combine and deduplicate with mock suggestions
                    const allSuggestions = [...new Set([...mockSuggestions, ...awsSuggestions])]
                      .slice(0, 5);
                    
                    // Update with combined suggestions
                    setTitleSuggestions(allSuggestions);
                    setShowTitleSuggestions(allSuggestions.length > 0);
                  })
                  .catch((error) => {
                    console.error('Error loading AWS content for suggestions:', error);
                    // Keep showing mock suggestions even if AWS fails
                  });
              } else {
                setShowTitleSuggestions(false);
                setTitleSuggestions([]);
              }
            }}
            onFocus={async (e) => {
              // Show suggestions on focus if there's text and not editing
              if (!editingMovie && e.target.value.trim().length > 0) {
                const query = e.target.value.toLowerCase();
                
                // Get suggestions from mock data
                const mockSuggestions = mockMoviesWithMetadata
                  .filter((m: any) => 
                    m.title.toLowerCase().includes(query) &&
                    m.type === (contentType === 'tv-series' ? 'tv-series' : 'movie')
                  )
                  .map((m: any) => m.title);
                
                // Get suggestions from AWS
                let awsSuggestions: string[] = [];
                try {
                  const allContent = await getAllContentFromAWS();
                  awsSuggestions = allContent
                    .filter((m: any) => 
                      m.title.toLowerCase().includes(query) &&
                      m.type === (contentType === 'tv-series' ? 'tv-series' : 'movie')
                    )
                    .map((m: any) => m.title);
                } catch (error) {
                  console.error('Error loading AWS content for suggestions:', error);
                }
                
                // Combine and deduplicate suggestions
                const allSuggestions = [...new Set([...mockSuggestions, ...awsSuggestions])]
                  .slice(0, 5);
                
                setTitleSuggestions(allSuggestions);
                setShowTitleSuggestions(allSuggestions.length > 0);
              }
            }}
            onBlur={() => {
              // Delay hiding suggestions to allow click on suggestion
              setTimeout(() => setShowTitleSuggestions(false), 200);
            }}
            required
            className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
            placeholder={contentType === 'clip' ? 'Enter clip title' : 'Enter title'}
          />
          {showTitleSuggestions && titleSuggestions.length > 0 && (
            <div className="absolute z-10 w-full mt-1 bg-[#171717] border border-[#2a2a2a] rounded-lg shadow-lg max-h-48 overflow-y-auto">
              {titleSuggestions.map((suggestion, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={async () => {
                    try {
                      // Find the content with this title and load its data
                      // First check mock data, then AWS
                      let existingContent = mockMoviesWithMetadata.find((m: any) => m.title === suggestion);
                      
                      // If not in mock data, try AWS
                      if (!existingContent) {
                        const allContent = await getAllContentFromAWS();
                        existingContent = allContent.find((m: any) => m.title === suggestion);
                      }
                      
                      if (existingContent) {
                        // Load all the data from existing content
                        setTitle(existingContent.title);
                        setYear(existingContent.year?.toString() || '');
                        setDirector(existingContent.director || '');
                        setCast(existingContent.cast || []);
                        setSynopsis(existingContent.synopsis || '');
                        setRating(existingContent.rating || '');
                        setGenre(existingContent.genre || []);
                        setTags(existingContent.tags || []);
                        setTrailerYoutubeId(existingContent.trailerYoutubeId || '');
                        setPosterPreview(existingContent.thumbnail || null);
                        setVideoFileName(existingContent.videoFileName || '');
                        setVideoAvailableSize(existingContent.videoAvailableSize || '');
                        setVideoVersion(existingContent.videoVersion || '');
                        setThumbnailTimestamp(existingContent.thumbnailTimestamp?.toString() || '');
                        setHasTranscript(existingContent.hasTranscript || false);
                        
                        if (existingContent.type === 'tv-series') {
                          setSeasons(existingContent.seasons?.toString() || '');
                          setEpisodes(existingContent.episodes?.toString() || '');
                        } else {
                          setRuntime(existingContent.runtime || '');
                        }
                        
                        // Load existing clips
                        const existingClips = getClipsForContent(existingContent.id);
                        if (existingClips.length > 0) {
                          const clipsData: ClipFormData[] = existingClips.map(clip => ({
                            id: clip.id,
                            title: clip.title || '',
                            startTime: clip.startTime || '',
                            endTime: clip.endTime || '',
                            aspectRatio: clip.aspectRatio || '16:9',
                            availableAspectRatios: clip.availableAspectRatios || [clip.aspectRatio || '16:9'],
                            tags: clip.tags || [],
                            description: clip.description || '',
                            season: clip.season,
                            episode: clip.episode,
                            episodeTitle: clip.episodeTitle,
                            videoFilesByRatio: (clip as any).videoFilesByRatio,
                          }));
                          setClips(clipsData);
                        }
                        
                        // Set as editing mode (but we'll use the existing ID when saving)
                        // We'll handle this in handleSubmit by checking if content with this title exists
                      }
                    } catch (error) {
                      console.error('Error loading content:', error);
                    }
                    setShowTitleSuggestions(false);
                  }}
                className="w-full text-left px-4 py-2 text-sm text-white hover:bg-[#2a2a2a] transition-colors border-b border-[#2a2a2a] last:border-b-0"
              >
                  <div className="flex items-center gap-2">
                    <span>{suggestion}</span>
                    <span className="text-xs text-gray-400">(Click to load existing)</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Clip Source Type Selector (only for clips) */}
        {contentType === 'clip' && (
          <div>
            <label className="block text-xs text-gray-400 mb-2">Clip Source</label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setClipSourceType('movie');
                }}
                className={`px-3 py-1.5 text-sm rounded-lg border transition-colors ${
                  clipSourceType === 'movie'
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-[#0f0f0f] border-[#2a2a2a] text-gray-400 hover:border-[#404040]'
                }`}
              >
                Movie
              </button>
              <button
                type="button"
                onClick={() => setClipSourceType('tv-series')}
                className={`px-3 py-1.5 text-sm rounded-lg border transition-colors ${
                  clipSourceType === 'tv-series'
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-[#0f0f0f] border-[#2a2a2a] text-gray-400 hover:border-[#404040]'
                }`}
              >
                TV Series
              </button>
            </div>
          </div>
        )}

        {/* Season/Episode for Series Clips */}
        {contentType === 'clip' && clipSourceType === 'tv-series' && (
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm text-gray-400 mb-2">Season</label>
              <input
                type="number"
                value={currentClipSeason}
                onChange={(e) => setCurrentClipSeason(e.target.value)}
                min="1"
                className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
                placeholder="1"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-2">Episode</label>
              <input
                type="number"
                value={currentClipEpisode}
                onChange={(e) => setCurrentClipEpisode(e.target.value)}
                min="1"
                className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
                placeholder="1"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-2">Episode Title</label>
              <input
                type="text"
                value={currentClipEpisodeTitle}
                onChange={(e) => setCurrentClipEpisodeTitle(e.target.value)}
                className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
                placeholder="Pilot"
              />
            </div>
          </div>
        )}

        {/* Only show these fields for movies and series, not clips */}
        {contentType !== 'clip' && (
          <>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-gray-400 mb-2">Release Date *</label>
                <input
                  type="text"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  required
                  className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
                  placeholder="June 17, 1999 or 1999"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-2">Director *</label>
                <input
                  type="text"
                  value={director}
                  onChange={(e) => setDirector(e.target.value)}
                  required
                  className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
                  placeholder="Director name"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-gray-400 mb-2">Screenplay</label>
                <input
                  type="text"
                  value={screenplay}
                  onChange={(e) => setScreenplay(e.target.value)}
                  className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
                  placeholder="Screenwriter name"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-2">Production Company</label>
                <input
                  type="text"
                  value={productionCompany}
                  onChange={(e) => setProductionCompany(e.target.value)}
                  className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
                  placeholder="Production company name"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm text-gray-400 mb-2">Copyright Information</label>
              <input
                type="text"
                value={copyright}
                onChange={(e) => setCopyright(e.target.value)}
                className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
                placeholder="© 2024 Production Company"
              />
            </div>

            {contentType === 'movie' ? (
              <div>
                <label className="block text-sm text-gray-400 mb-2">Runtime *</label>
                <input
                  type="text"
                  value={runtime}
                  onChange={(e) => setRuntime(e.target.value)}
                  required
                  className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
                  placeholder="2h 30m"
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-2">Seasons *</label>
                  <input
                    type="number"
                    value={seasons}
                    onChange={(e) => setSeasons(e.target.value)}
                    required
                    min="1"
                    className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
                    placeholder="5"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-2">Episodes *</label>
                  <input
                    type="number"
                    value={episodes}
                    onChange={(e) => setEpisodes(e.target.value)}
                    required
                    min="1"
                    className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
                    placeholder="62"
                  />
                </div>
              </div>
            )}
          </>
        )}

        <div>
          <label className="block text-sm text-gray-400 mb-2">Rating</label>
          <input
            type="text"
            value={rating}
            onChange={(e) => setRating(e.target.value)}
            className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
            placeholder="PG-13, R, TV-MA, etc."
          />
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-2">Synopsis</label>
          <textarea
            value={synopsis}
            onChange={(e) => setSynopsis(e.target.value)}
            rows={4}
            className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040] resize-none"
            placeholder="Enter synopsis..."
          />
        </div>

        {/* Cast */}
        <div>
          <label className="block text-sm text-gray-400 mb-2">Cast</label>
          <div className="flex gap-2 mb-2">
            <input
              type="text"
              value={castInput}
              onChange={(e) => setCastInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCastMember();
                }
              }}
              className="flex-1 px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
              placeholder="Add cast member"
            />
            <button
              type="button"
              onClick={addCastMember}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
            >
              Add
            </button>
          </div>
          {cast.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {cast.map((member, index) => (
                <span
                  key={index}
                  className="px-3 py-1 bg-[#2a2a2a] text-sm text-gray-300 rounded-lg flex items-center gap-2"
                >
                  {member}
                  <button
                    type="button"
                    onClick={() => removeCastMember(index)}
                    className="text-gray-500 hover:text-white"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Genre */}
        <div>
          <label className="block text-sm text-gray-400 mb-2">Genre</label>
          <div className="flex gap-2 mb-2">
            <input
              type="text"
              value={genreInput}
              onChange={(e) => setGenreInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addGenre();
                }
              }}
              className="flex-1 px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
              placeholder="Add genre"
            />
            <button
              type="button"
              onClick={addGenre}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
            >
              Add
            </button>
          </div>
          {genre.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {genre.map((g, index) => (
                <span
                  key={index}
                  className="px-3 py-1 bg-[#2a2a2a] text-sm text-gray-300 rounded-lg flex items-center gap-2"
                >
                  {g}
                  <button
                    type="button"
                    onClick={() => removeGenre(index)}
                    className="text-gray-500 hover:text-white"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Tags */}
        <div>
          <label className="block text-sm text-gray-400 mb-2">Tags</label>
          <div className="flex gap-2 mb-2">
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addTag();
                }
              }}
              className="flex-1 px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
              placeholder="Add tag"
            />
            <button
              type="button"
              onClick={addTag}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
            >
              Add
            </button>
          </div>
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {tags.map((tag, index) => (
                <span
                  key={index}
                  className="px-3 py-1 bg-[#2a2a2a] text-sm text-gray-300 rounded-lg flex items-center gap-2"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => removeTag(index)}
                    className="text-gray-500 hover:text-white"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Media Upload */}
      <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6 space-y-6">
        <h2 className="text-lg font-semibold text-white mb-4">Media</h2>
        
        <div>
          <label className="block text-sm text-gray-400 mb-2">Poster</label>
          <div className="flex items-center gap-4">
            {posterPreview ? (
              <div className="relative">
                <img
                  src={posterPreview}
                  alt="Poster preview"
                  className="w-32 aspect-[2/3] object-cover rounded-lg border border-[#2a2a2a]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPosterFile(null);
                    setPosterPreview(null);
                  }}
                  className="absolute -top-2 -right-2 w-6 h-6 bg-red-600 rounded-full flex items-center justify-center text-white text-xs hover:bg-red-700"
                >
                  ×
                </button>
              </div>
            ) : (
              <div className="w-32 aspect-[2/3] bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg flex items-center justify-center">
                <span className="text-gray-600 text-xs">Poster</span>
              </div>
            )}
            <div>
              <label className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer inline-block transition-colors">
                Upload Poster
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePosterUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-2">Trailer YouTube URL or ID</label>
          <input
            type="text"
            value={trailerYoutubeId}
            onChange={(e) => {
              const input = e.target.value.trim();
              // Extract YouTube ID from URL if full URL is pasted
              const extractedId = extractYouTubeId(input);
              setTrailerYoutubeId(extractedId || input);
            }}
            className="w-full px-4 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white focus:outline-none focus:border-[#404040]"
            placeholder="https://www.youtube.com/watch?v=dQw4w9WgXcQ or dQw4w9WgXcQ"
          />
          <p className="text-xs text-gray-500 mt-1">
            Paste the full YouTube URL or just the video ID (e.g., dQw4w9WgXcQ)
          </p>
          {trailerYoutubeId && (
            <p className="text-xs text-green-400 mt-1 flex items-center gap-1">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3 h-3">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              ID: {trailerYoutubeId}
            </p>
          )}
        </div>
      </div>

      {/* Video File Upload (only show if no file was uploaded initially) */}
      {!uploadedFile && contentType !== 'clip' && (
        <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6 space-y-6">
          <h2 className="text-lg font-semibold text-white mb-4">
            {contentType === 'tv-series' ? 'Upload Series' : 'Upload Movie'}
          </h2>
          
          {contentType === 'tv-series' ? (
            // Series: Episode slots based on seasons/episodes count
            <div className="space-y-4">
              {!seasons || !episodes ? (
                <div className="text-sm text-gray-500 p-4 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg">
                  Please specify the number of seasons and episodes above to see episode upload slots.
                </div>
              ) : (
                <>
                  <label className="block text-sm text-gray-400 mb-2">
                    Upload Episodes ({episodeSlotKeys.length} slots available)
                  </label>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {episodeSlotKeys.map((slotKey) => {
                      const episode = episodeSlots.get(slotKey);
                      const [season, episodeNum] = slotKey.match(/S(\d+)E(\d+)/)?.slice(1).map(Number) || [1, 1];
                      const slotId = `episode-slot-${slotKey}`;
                      
                      return (
                        <div
                          key={slotKey}
                          className="bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg p-4"
                        >
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="text-sm font-medium text-white">
                              Season {season} Episode {episodeNum}
                            </h4>
                            {episode && (
                              <button
                                type="button"
                                onClick={() => removeEpisodeSlot(slotKey)}
                                className="text-gray-500 hover:text-red-400 transition-colors"
                              >
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  strokeWidth={1.5}
                                  stroke="currentColor"
                                  className="w-4 h-4"
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                                </svg>
                              </button>
                            )}
                          </div>
                          
                          {episode ? (
                            <div className="space-y-2">
                              <div className="flex items-center gap-2 text-xs text-gray-400">
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  strokeWidth={1.5}
                                  stroke="currentColor"
                                  className="w-4 h-4 text-green-400"
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                <span>{episode.videoFile?.name || 'Uploaded'}</span>
                                {episode.videoFile && (
                                  <span className="text-gray-500">
                                    • {(episode.videoFile.size / (1024 * 1024)).toFixed(2)} MB
                                  </span>
                                )}
                              </div>
                              <input
                                type="text"
                                value={episode.title}
                                onChange={(e) => updateEpisodeSlot(slotKey, 'title', e.target.value)}
                                placeholder="Episode title"
                                className="w-full px-2 py-1 text-xs text-white bg-[#171717] border border-[#2a2a2a] rounded focus:outline-none focus:border-[#404040]"
                              />
                              <button
                                type="button"
                                onClick={() => setExpandedEpisodeSlot(expandedEpisodeSlot === slotKey ? null : slotKey)}
                                className="w-full text-left text-xs text-gray-400 hover:text-white transition-colors flex items-center justify-between"
                              >
                                <span>{expandedEpisodeSlot === slotKey ? 'Hide details' : 'Edit details'}</span>
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  strokeWidth={1.5}
                                  stroke="currentColor"
                                  className={`w-3 h-3 transition-transform ${expandedEpisodeSlot === slotKey ? 'rotate-180' : ''}`}
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                                </svg>
                              </button>
                              
                              {expandedEpisodeSlot === slotKey && (
                                <div className="mt-2 space-y-2 pt-2 border-t border-[#2a2a2a]">
                                  <div>
                                    <label className="block text-xs text-gray-400 mb-1">Description</label>
                                    <textarea
                                      value={episode.description}
                                      onChange={(e) => updateEpisodeSlot(slotKey, 'description', e.target.value)}
                                      placeholder="Episode description"
                                      rows={2}
                                      className="w-full px-2 py-1 bg-[#171717] border border-[#2a2a2a] rounded text-white text-xs focus:outline-none focus:border-[#404040] resize-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs text-gray-400 mb-1">Tags</label>
                                    <input
                                      type="text"
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          addEpisodeSlotTag(slotKey, e.currentTarget.value);
                                          e.currentTarget.value = '';
                                        }
                                      }}
                                      className="w-full px-2 py-1 bg-[#171717] border border-[#2a2a2a] rounded text-white text-xs focus:outline-none focus:border-[#404040]"
                                      placeholder="Add tag and press Enter"
                                    />
                                    {episode.tags.length > 0 && (
                                      <div className="flex flex-wrap gap-1 mt-1">
                                        {episode.tags.map((tag, tagIndex) => (
                                          <span
                                            key={tagIndex}
                                            className="px-1.5 py-0.5 bg-[#2a2a2a] text-xs text-gray-300 rounded flex items-center gap-1"
                                          >
                                            {tag}
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const updatedTags = episode.tags.filter((_, i) => i !== tagIndex);
                                                updateEpisodeSlot(slotKey, 'tags', updatedTags);
                                              }}
                                              className="text-gray-500 hover:text-red-400"
                                            >
                                              ×
                                            </button>
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div
                              onDrop={(e) => {
                                e.preventDefault();
                                setDraggingSlot(null);
                                const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('video/'));
                                if (files.length > 0) {
                                  handleEpisodeSlotUpload(slotKey, files[0]);
                                }
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                setDraggingSlot(slotKey);
                              }}
                              onDragLeave={(e) => {
                                e.preventDefault();
                                setDraggingSlot(null);
                              }}
                              onClick={() => document.getElementById(slotId)?.click()}
                              className={`border-2 border-dashed rounded p-3 text-center transition-colors cursor-pointer ${
                                draggingSlot === slotKey
                                  ? 'border-blue-500 bg-blue-500/10'
                                  : 'border-[#2a2a2a] hover:border-[#404040]'
                              }`}
                            >
                              <input
                                type="file"
                                accept="video/*"
                                className="hidden"
                                id={slotId}
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file && file.type.startsWith('video/')) {
                                    handleEpisodeSlotUpload(slotKey, file);
                                  }
                                  e.target.value = '';
                                }}
                              />
                              <div className="flex flex-col items-center gap-1">
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  strokeWidth={1.5}
                                  stroke="currentColor"
                                  className="w-5 h-5 text-gray-400"
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5m0 0l-4.5 4.5m4.5-4.5l4.5 4.5" />
                                </svg>
                                <p className="text-xs text-gray-400">
                                  {draggingSlot === slotKey ? 'Drop here' : 'Click or drag to upload'}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          ) : (
            // Movie: Single file upload
            <div className="space-y-4">
              <label className="block text-sm text-gray-400 mb-2">Upload Movie</label>
              <div
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingMovie(false);
                  const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('video/'));
                  if (files.length > 0) {
                    console.log('File dropped:', files[0].name);
                    handleMovieUpload(files[0]);
                  } else {
                    console.warn('No video files in dropped files');
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingMovie(true);
                }}
                onDragEnter={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingMovie(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  // Only set to false if we're leaving the drop zone (not entering a child element)
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = e.clientX;
                  const y = e.clientY;
                  if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
                    setIsDraggingMovie(false);
                  }
                }}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const input = document.getElementById('movie-upload') as HTMLInputElement;
                  if (input) {
                    input.click();
                  } else {
                    console.error('Movie upload input not found');
                  }
                }}
                className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors cursor-pointer ${
                  isDraggingMovie
                    ? 'border-blue-500 bg-blue-500/10'
                    : 'border-[#2a2a2a] hover:border-[#404040]'
                }`}
              >
                <input
                  type="file"
                  accept="video/*"
                  className="hidden"
                  id="movie-upload"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    console.log('File input changed:', file?.name, file?.type);
                    if (file && file.type.startsWith('video/')) {
                      handleMovieUpload(file);
                    } else if (file) {
                      console.warn('File rejected - not a video file:', file.type);
                      alert('Please select a video file (MP4, MOV, AVI, etc.)');
                    }
                    e.target.value = '';
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                  }}
                  // Note: HTML5 file input doesn't support max size attribute, so validation is done in handleMovieUpload
                />
                <div className="flex flex-col items-center gap-2">
                  {uploadedVideoFile ? (
                    <>
                      <div className="w-10 h-10 bg-green-500/20 rounded-full flex items-center justify-center">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={2}
                          stroke="currentColor"
                          className="w-5 h-5 text-green-400"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </div>
                      <div className="w-full max-w-xs space-y-2">
                        <input
                          type="text"
                          value={videoFileName || uploadedVideoFile.name}
                          onChange={(e) => setVideoFileName(e.target.value)}
                          placeholder={uploadedVideoFile.name}
                          className="w-full px-3 py-1.5 text-sm text-white bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg focus:outline-none focus:border-[#404040]"
                        />
                        <p className="text-xs text-gray-400 text-center">
                          Edit file name (optional)
                        </p>
                        {/* Generate .srt Checkbox */}
                        <label 
                          className="flex items-center justify-center gap-2 cursor-pointer mt-3"
                          onClick={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={generateSRT}
                            onChange={(e) => {
                              e.stopPropagation();
                              setGenerateSRT(e.target.checked);
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                            }}
                            className="w-4 h-4 rounded border-[#2a2a2a] bg-[#0f0f0f] text-white focus:ring-[#404040] focus:ring-2"
                          />
                          <span className="text-xs text-gray-400">
                            Generate transcript
                          </span>
                        </label>
                      </div>
                      <p className="text-xs text-green-400">
                        {videoAvailableSize || `${(uploadedVideoFile.size / (1024 * 1024)).toFixed(2)} MB`} • Click to replace
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="w-10 h-10 bg-[#2a2a2a] rounded-full flex items-center justify-center">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          className="w-5 h-5 text-gray-400"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5m0 0l-4.5 4.5m4.5-4.5l4.5 4.5" />
                        </svg>
                      </div>
                      <p className="text-sm text-white">
                        {isDraggingMovie ? 'Drop your file here' : 'Drag and drop or click to upload movie file'}
                      </p>
                      <p className="text-xs text-gray-400">
                        MP4, MOV, AVI, or other video formats (Max 20GB)
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Clips Upload Section */}
      {contentType !== 'clip' && (
          <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg p-6 space-y-6">
            <h2 className="text-lg font-semibold text-white mb-4">Upload Clips</h2>
            
            {/* For TV Series: Guided step-by-step clip upload flow */}
            {contentType === 'tv-series' ? (
              <div className="space-y-6">
                {!seasons || !episodes ? (
                  <div className="text-sm text-gray-500 p-4 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg">
                    Please specify the number of seasons and episodes above to start uploading clips.
                  </div>
                ) : (
                  <>
                    {/* Show options after upload */}
                    {justUploadedClips && lastUploadedSeason && lastUploadedEpisode ? (
                      <div className="bg-blue-500/10 border border-blue-500 rounded-lg p-4 space-y-4">
                        <div className="flex items-center gap-2 text-blue-400">
                          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          <span className="font-medium">Clips uploaded to Season {lastUploadedSeason}, Episode {lastUploadedEpisode}!</span>
                        </div>
                        <div className="flex gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              // Keep same season/episode, just show upload again
                              setJustUploadedClips(false);
                              setShowClipEpisodeSelector(false);
                            }}
                            className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors text-sm font-medium"
                          >
                            Add More Clips to S{lastUploadedSeason}E{lastUploadedEpisode}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              // Reset for new episode
                              setJustUploadedClips(false);
                              setShowClipEpisodeSelector(true);
                              setCurrentClipSeason('');
                              setCurrentClipEpisode('');
                              setCurrentClipEpisodeTitle('');
                              setLastUploadedSeason(null);
                              setLastUploadedEpisode(null);
                            }}
                            className="flex-1 px-4 py-2 bg-[#2a2a2a] hover:bg-[#404040] text-white rounded-lg transition-colors text-sm font-medium"
                          >
                            Add Clip for Different Episode
                          </button>
                        </div>
                      </div>
                    ) : showClipEpisodeSelector ? (
                      <>
                        {/* Season/Episode Selection Form */}
                        <div className="bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg p-4 space-y-4">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-medium text-white">Where does this clip belong?</h3>
                          <button
                            type="button"
                            onClick={() => {
                              setShowClipEpisodeSelector(false);
                              setCurrentClipSeason('');
                              setCurrentClipEpisode('');
                              setCurrentClipEpisodeTitle('');
                            }}
                            className="text-gray-500 hover:text-white transition-colors"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs text-gray-400 mb-1">Season</label>
                            <select
                              value={currentClipSeason}
                              onChange={(e) => {
                                setCurrentClipSeason(e.target.value);
                                setCurrentClipEpisode(''); // Reset episode when season changes
                              }}
                              className="w-full px-3 py-2 bg-[#171717] border border-[#2a2a2a] rounded text-white text-sm focus:outline-none focus:border-[#404040]"
                            >
                              <option value="">Select Season</option>
                              {Array.from({ length: parseInt(seasons) || 0 }, (_, i) => i + 1).map((seasonNum) => (
                                <option key={seasonNum} value={seasonNum}>
                                  Season {seasonNum}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs text-gray-400 mb-1">Episode</label>
                            <select
                              value={currentClipEpisode}
                              onChange={(e) => setCurrentClipEpisode(e.target.value)}
                              disabled={!currentClipSeason}
                              className="w-full px-3 py-2 bg-[#171717] border border-[#2a2a2a] rounded text-white text-sm focus:outline-none focus:border-[#404040] disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <option value="">Select Episode</option>
                              {currentClipSeason && Array.from({ length: parseInt(episodes) || 0 }, (_, i) => i + 1).map((episodeNum) => (
                                <option key={episodeNum} value={episodeNum}>
                                  Episode {episodeNum}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs text-gray-400 mb-1">Episode Title (Optional)</label>
                            <input
                              type="text"
                              value={currentClipEpisodeTitle}
                              onChange={(e) => setCurrentClipEpisodeTitle(e.target.value)}
                              placeholder="e.g., Pilot"
                              className="w-full px-3 py-2 bg-[#171717] border border-[#2a2a2a] rounded text-white text-sm focus:outline-none focus:border-[#404040]"
                            />
                          </div>
                        </div>
                        {currentClipSeason && currentClipEpisode && (
                          <div className="pt-2 border-t border-[#2a2a2a]">
                            <div
                              onDrop={(e) => {
                                e.preventDefault();
                                setIsDraggingClips(false);
                                const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('video/'));
                                if (files.length > 0) {
                                  handleClipFilesUpload(files);
                                }
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                setIsDraggingClips(true);
                              }}
                              onDragLeave={(e) => {
                                e.preventDefault();
                                setIsDraggingClips(false);
                              }}
                              onClick={() => document.getElementById('series-clip-upload')?.click()}
                              className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors cursor-pointer ${
                                isDraggingClips
                                  ? 'border-blue-500 bg-blue-500/10'
                                  : 'border-[#2a2a2a] hover:border-[#404040]'
                              }`}
                            >
                              <input
                                type="file"
                                accept="video/*"
                                multiple
                                className="hidden"
                                id="series-clip-upload"
                                onChange={(e) => {
                                  const files = Array.from(e.target.files || []).filter(f => f.type.startsWith('video/'));
                                  if (files.length > 0) {
                                    handleClipFilesUpload(files);
                                  }
                                  e.target.value = '';
                                }}
                              />
                              <div className="flex flex-col items-center gap-2">
                                <div className="w-10 h-10 bg-[#2a2a2a] rounded-full flex items-center justify-center">
                                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-400">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5m0 0l-4.5 4.5m4.5-4.5l4.5 4.5" />
                                  </svg>
                                </div>
                                <p className="text-sm text-white">
                                  {isDraggingClips ? 'Drop your files here' : 'Drag and drop or click to upload clips'}
                                </p>
                                <p className="text-xs text-gray-400">
                                  Multiple files allowed • Will assign to S{currentClipSeason}E{currentClipEpisode}
                                </p>
                              </div>
                            </div>
                          </div>
                        )}
                        </div>
                      </>
                    ) : (
                      <>
                        {/* Initial "Add Clip" button */}
                        <button
                        type="button"
                        onClick={() => setShowClipEpisodeSelector(true)}
                        className="w-full px-4 py-4 bg-[#0f0f0f] border-2 border-dashed border-[#2a2a2a] hover:border-blue-500 rounded-lg transition-colors flex items-center justify-center gap-3 text-gray-400 hover:text-white"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                        </svg>
                        <span className="text-base font-medium">Add Clip</span>
                      </button>
                      </>
                    )}

                    {/* Summary of clips by episode */}
                    {clips.length > 0 && (() => {
                      // Group clips by season/episode
                      const clipsByEpisode = new Map<string, ClipFormData[]>();
                      clips.forEach(clip => {
                        if (clip.season && clip.episode) {
                          const key = `S${clip.season}E${clip.episode}`;
                          if (!clipsByEpisode.has(key)) {
                            clipsByEpisode.set(key, []);
                          }
                          clipsByEpisode.get(key)!.push(clip);
                        }
                      });

                      if (clipsByEpisode.size === 0) return null;

                      return (
                        <div className="mt-6 space-y-3">
                          <h3 className="text-sm font-medium text-gray-400">Clips by Episode</h3>
                          <div className="space-y-2">
                            {Array.from(clipsByEpisode.entries()).map(([key, episodeClips]) => {
                              const firstClip = episodeClips[0];
                              return (
                                <div key={key} className="bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg p-3 flex items-center justify-between">
                                  <div className="flex items-center gap-3">
                                    <span className="text-sm font-medium text-purple-400">{key}</span>
                                    {firstClip.episodeTitle && (
                                      <span className="text-xs text-gray-500">- {firstClip.episodeTitle}</span>
                                    )}
                                    <span className="text-xs text-gray-500">
                                      ({episodeClips.length} clip{episodeClips.length !== 1 ? 's' : ''})
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCurrentClipSeason(firstClip.season!.toString());
                                      setCurrentClipEpisode(firstClip.episode!.toString());
                                      setCurrentClipEpisodeTitle(firstClip.episodeTitle || '');
                                      setShowClipEpisodeSelector(true);
                                      setJustUploadedClips(false);
                                    }}
                                    className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                                  >
                                    Add More
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                    </>
                  )}
                </div>
              ) : (
              <>
                {/* For movies: Simple upload section */}
                <div className="space-y-4">
                <label className="block text-sm text-gray-400 mb-2">
                  Upload Clips (Multiple files allowed)
                </label>
                <div
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingClips(false);
                    const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('video/'));
                    if (files.length > 0) {
                      handleClipFilesUpload(files);
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingClips(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    setIsDraggingClips(false);
                  }}
                  onClick={() => document.getElementById('clip-upload')?.click()}
                  className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors cursor-pointer ${
                    isDraggingClips
                      ? 'border-blue-500 bg-blue-500/10'
                      : 'border-[#2a2a2a] hover:border-[#404040]'
                  }`}
                >
                  <input
                    type="file"
                    accept="video/*"
                    multiple
                    className="hidden"
                    id="clip-upload"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []).filter(f => f.type.startsWith('video/'));
                      if (files.length > 0) {
                        handleClipFilesUpload(files);
                      }
                      e.target.value = ''; // Reset input
                    }}
                  />
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-10 h-10 bg-[#2a2a2a] rounded-full flex items-center justify-center">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={1.5}
                        stroke="currentColor"
                        className="w-5 h-5 text-gray-400"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5m0 0l-4.5 4.5m4.5-4.5l4.5 4.5" />
                      </svg>
                    </div>
                    <p className="text-sm text-white">
                      {isDraggingClips ? 'Drop your files here' : 'Drag and drop or click to upload clip files'}
                    </p>
                    <p className="text-xs text-gray-400">
                      You can select multiple files at once
                    </p>
                  </div>
                </div>
              </div>
              </>
            )}

            {/* Display uploaded clips */}
            {clips.length > 0 && (
              <div className="mt-6 space-y-4">
                  <h3 className="text-sm font-medium text-gray-400">Uploaded Clips ({clips.length})</h3>
                  <div className="space-y-3">
                    {clips.map((clip, index) => (
                      <div
                        key={clip.id}
                        className="bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg p-4"
                      >
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-[#2a2a2a] rounded flex items-center justify-center">
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                                strokeWidth={1.5}
                                stroke="currentColor"
                                className="w-5 h-5 text-gray-400"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.986V5.653z" />
                              </svg>
                            </div>
                            <div>
                              <input
                                type="text"
                                value={clip.title}
                                onChange={(e) => updateClip(index, 'title', e.target.value)}
                                placeholder="Clip title"
                                className="text-sm font-medium text-white bg-transparent border-none focus:outline-none focus:ring-0 p-0"
                              />
                              <p className="text-xs text-gray-400 mt-0.5">
                                <span className="text-blue-400">{clip.aspectRatio}</span>
                                {clip.availableAspectRatios.length > 1 && (
                                  <span className="text-gray-500">
                                    {' '}(+{clip.availableAspectRatios.length - 1} more)
                                  </span>
                                )}
                                {clip.season && clip.episode && (
                                  <span className="text-purple-400">
                                    {' '}• S{clip.season}E{clip.episode}
                                    {clip.episodeTitle && ` - ${clip.episodeTitle}`}
                                  </span>
                                )}
                                {(uploadedClipFiles.get(clip.id) || uploadedClipFilesByRatio.get(clip.id)?.size) && (
                                  <span> • {((uploadedClipFiles.get(clip.id)?.size || Array.from(uploadedClipFilesByRatio.get(clip.id)?.values() || [])[0]?.size || 0) / (1024 * 1024)).toFixed(2)} MB</span>
                                )}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeClip(index)}
                            className="text-gray-500 hover:text-red-400 transition-colors"
                          >
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              fill="none"
                              viewBox="0 0 24 24"
                              strokeWidth={1.5}
                              stroke="currentColor"
                              className="w-5 h-5"
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                            </svg>
                          </button>
                        </div>
                        
                        {/* Expandable clip details */}
                        <button
                          type="button"
                          onClick={() => setExpandedClipIndex(expandedClipIndex === index ? null : index)}
                          className="w-full text-left text-xs text-gray-400 hover:text-white transition-colors flex items-center justify-between"
                        >
                          <span>{expandedClipIndex === index ? 'Hide details' : 'Edit details'}</span>
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={1.5}
                            stroke="currentColor"
                            className={`w-4 h-4 transition-transform ${expandedClipIndex === index ? 'rotate-180' : ''}`}
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                          </svg>
                        </button>
                        
                        {expandedClipIndex === index && (
                          <div className="mt-4 space-y-3 pt-4 border-t border-[#2a2a2a]">
                            {/* Description */}
                            <div>
                              <label className="block text-xs text-gray-400 mb-1">Description</label>
                              <textarea
                                value={clip.description}
                                onChange={(e) => updateClip(index, 'description', e.target.value)}
                                placeholder="Clip description"
                                rows={3}
                                className="w-full px-3 py-2 bg-[#171717] border border-[#2a2a2a] rounded text-white text-sm focus:outline-none focus:border-[#404040] resize-none"
                              />
                            </div>

                            {/* Who's in this scene? */}
                            <div className="relative">
                              <label className="block text-xs text-gray-400 mb-1">Who's in this scene?</label>
                              <div className="flex gap-2 mb-2">
                                <div className="flex-1 relative">
                                  <input
                                    type="text"
                                    value={actorInputs.get(index) || ''}
                                    onChange={(e) => {
                                      const inputValue = e.target.value;
                                      const newInputs = new Map(actorInputs);
                                      newInputs.set(index, inputValue);
                                      setActorInputs(newInputs);
                                      
                                      // Filter cast members based on input
                                      if (inputValue.trim().length > 0 && cast.length > 0) {
                                        const filtered = cast
                                          .filter(actor => 
                                            actor.toLowerCase().includes(inputValue.toLowerCase()) &&
                                            !clip.actorsInScene?.includes(actor) // Don't show already added actors
                                          )
                                          .slice(0, 5);
                                        const newSuggestions = new Map(actorSuggestions);
                                        newSuggestions.set(index, filtered);
                                        setActorSuggestions(newSuggestions);
                                        
                                        const newShow = new Map(showActorSuggestions);
                                        newShow.set(index, filtered.length > 0);
                                        setShowActorSuggestions(newShow);
                                      } else {
                                        const newShow = new Map(showActorSuggestions);
                                        newShow.set(index, false);
                                        setShowActorSuggestions(newShow);
                                      }
                                    }}
                                    onFocus={(e) => {
                                      // Show suggestions if there's text and cast members available
                                      const inputValue = e.target.value;
                                      if (inputValue.trim().length > 0 && cast.length > 0) {
                                        const filtered = cast
                                          .filter(actor => 
                                            actor.toLowerCase().includes(inputValue.toLowerCase()) &&
                                            !clip.actorsInScene?.includes(actor)
                                          )
                                          .slice(0, 5);
                                        const newSuggestions = new Map(actorSuggestions);
                                        newSuggestions.set(index, filtered);
                                        setActorSuggestions(newSuggestions);
                                        
                                        const newShow = new Map(showActorSuggestions);
                                        newShow.set(index, filtered.length > 0);
                                        setShowActorSuggestions(newShow);
                                      }
                                    }}
                                    onBlur={() => {
                                      // Delay hiding suggestions to allow click on suggestion
                                      setTimeout(() => {
                                        const newShow = new Map(showActorSuggestions);
                                        newShow.set(index, false);
                                        setShowActorSuggestions(newShow);
                                      }, 200);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        const inputValue = actorInputs.get(index) || '';
                                        if (inputValue.trim()) {
                                          addClipActor(index, inputValue);
                                          const newInputs = new Map(actorInputs);
                                          newInputs.set(index, '');
                                          setActorInputs(newInputs);
                                          const newShow = new Map(showActorSuggestions);
                                          newShow.set(index, false);
                                          setShowActorSuggestions(newShow);
                                        }
                                      }
                                    }}
                                    className="w-full px-3 py-2 bg-[#171717] border border-[#2a2a2a] rounded text-white text-sm focus:outline-none focus:border-[#404040]"
                                    placeholder={cast.length > 0 ? "Type to search cast members or add name" : "Add actor/person name and press Enter"}
                                  />
                                  {showActorSuggestions.get(index) && actorSuggestions.get(index) && actorSuggestions.get(index)!.length > 0 && (
                                    <div className="absolute z-10 w-full mt-1 bg-[#171717] border border-[#2a2a2a] rounded-lg shadow-lg max-h-48 overflow-y-auto">
                                      {actorSuggestions.get(index)!.map((suggestion, suggestionIndex) => (
                                        <button
                                          key={suggestionIndex}
                                          type="button"
                                          onClick={() => {
                                            addClipActor(index, suggestion);
                                            const newInputs = new Map(actorInputs);
                                            newInputs.set(index, '');
                                            setActorInputs(newInputs);
                                            const newShow = new Map(showActorSuggestions);
                                            newShow.set(index, false);
                                            setShowActorSuggestions(newShow);
                                          }}
                                          className="w-full text-left px-3 py-2 text-sm text-white hover:bg-[#2a2a2a] transition-colors border-b border-[#2a2a2a] last:border-b-0"
                                        >
                                          <div className="flex items-center gap-2">
                                            <svg
                                              xmlns="http://www.w3.org/2000/svg"
                                              fill="none"
                                              viewBox="0 0 24 24"
                                              strokeWidth={1.5}
                                              stroke="currentColor"
                                              className="w-4 h-4 text-blue-400"
                                            >
                                              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                                            </svg>
                                            <span>{suggestion}</span>
                                          </div>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                              {cast.length > 0 && (
                                <p className="text-xs text-gray-500 mb-2">
                                  Suggestions from cast: {cast.slice(0, 3).join(', ')}{cast.length > 3 ? '...' : ''}
                                </p>
                              )}
                              {(clip.actorsInScene && clip.actorsInScene.length > 0) && (
                                <div className="flex flex-wrap gap-2">
                                  {clip.actorsInScene.map((actor, actorIndex) => (
                                    <span
                                      key={actorIndex}
                                      className="px-2 py-1 bg-blue-900/30 border border-blue-700/50 text-xs text-blue-300 rounded flex items-center gap-2"
                                    >
                                      {actor}
                                      <button
                                        type="button"
                                        onClick={() => removeClipActor(index, actorIndex)}
                                        className="text-blue-400 hover:text-red-400"
                                      >
                                        ×
                                      </button>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* Aspect Ratios */}
                            <div>
                              <label className="block text-xs text-gray-400 mb-2">Aspect Ratios</label>
                              <div className="space-y-2">
                                {(['16:9', '9:16', '1:1'] as const).map((ratio) => {
                                  const isSelected = clip.availableAspectRatios.includes(ratio);
                                  const isPrimary = clip.aspectRatio === ratio;
                                  const hasFile = uploadedClipFilesByRatio.get(clip.id)?.has(ratio) || false;
                                  const file = uploadedClipFilesByRatio.get(clip.id)?.get(ratio);
                                  const fileInputId = `clip-${clip.id}-ratio-${ratio}`;
                                  
                                  return (
                                    <div
                                      key={ratio}
                                      className={`flex items-center gap-2 p-2 bg-[#171717] border rounded ${
                                        isSelected ? 'border-[#404040]' : 'border-[#2a2a2a]'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={(e) => {
                                          if (e.target.checked) {
                                            // Add ratio to availableAspectRatios
                                            if (!clip.availableAspectRatios.includes(ratio)) {
                                              updateClip(index, 'availableAspectRatios', [...clip.availableAspectRatios, ratio]);
                                            }
                                          } else {
                                            // Remove ratio (but don't allow removing if it's the only one)
                                            if (clip.availableAspectRatios.length > 1) {
                                              const newRatios = clip.availableAspectRatios.filter(r => r !== ratio);
                                              updateClip(index, 'availableAspectRatios', newRatios);
                                              // If this was the primary, set the first remaining as primary
                                              if (isPrimary) {
                                                updateClip(index, 'aspectRatio', newRatios[0]);
                                              }
                                              // Remove file if it exists
                                              const newClipFilesByRatio = new Map(uploadedClipFilesByRatio);
                                              const clipFilesByRatio = newClipFilesByRatio.get(clip.id);
                                              if (clipFilesByRatio) {
                                                clipFilesByRatio.delete(ratio);
                                                setUploadedClipFilesByRatio(newClipFilesByRatio);
                                              }
                                            }
                                          }
                                        }}
                                        className="w-4 h-4 text-blue-600 bg-[#0f0f0f] border-[#2a2a2a] rounded focus:ring-blue-500"
                                      />
                                      <div className="flex-1 flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                          <span className={`text-xs font-medium ${isSelected ? 'text-white' : 'text-gray-500'}`}>
                                            {ratio}
                                          </span>
                                          {isPrimary && isSelected && (
                                            <span className="text-xs text-blue-400">(Primary)</span>
                                          )}
                                          {hasFile && file && (
                                            <span className="text-xs text-green-400">
                                              ✓ {(file.size / (1024 * 1024)).toFixed(2)} MB
                                            </span>
                                          )}
                                        </div>
                                        {isSelected && (
                                          <div className="flex items-center gap-2">
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setPrimaryAspectRatio(index, ratio);
                                              }}
                                              className={`text-xs px-2 py-1 rounded transition-colors ${
                                                isPrimary
                                                  ? 'bg-blue-600 text-white'
                                                  : 'bg-[#2a2a2a] text-gray-400 hover:bg-[#404040]'
                                              }`}
                                            >
                                              {isPrimary ? 'Primary' : 'Set Primary'}
                                            </button>
                                            <label
                                              htmlFor={fileInputId}
                                              className="text-xs px-2 py-1 bg-[#2a2a2a] text-gray-400 hover:bg-[#404040] rounded cursor-pointer transition-colors"
                                            >
                                              {hasFile ? 'Replace' : 'Upload'}
                                            </label>
                                            <input
                                              type="file"
                                              id={fileInputId}
                                              accept="video/*"
                                              onChange={(e) => {
                                                const selectedFile = e.target.files?.[0];
                                                if (selectedFile) {
                                                  handleClipRatioFileUpload(index, ratio, selectedFile);
                                                }
                                                e.target.value = ''; // Reset input
                                              }}
                                              className="hidden"
                                            />
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                              <p className="text-xs text-gray-500 mt-2">
                                Select aspect ratios and upload video files for each. The primary ratio is used as the default.
                              </p>
                            </div>

                            {/* Tags */}
                            <div>
                              <label className="block text-xs text-gray-400 mb-1">Tags</label>
                              <div className="flex gap-2 mb-2">
                                <input
                                  type="text"
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      addClipTag(index, e.currentTarget.value);
                                      e.currentTarget.value = '';
                                    }
                                  }}
                                  className="flex-1 px-3 py-2 bg-[#171717] border border-[#2a2a2a] rounded text-white text-sm focus:outline-none focus:border-[#404040]"
                                  placeholder="Add tag and press Enter"
                                />
                              </div>
                              {clip.tags.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                  {clip.tags.map((tag, tagIndex) => (
                                    <span
                                      key={tagIndex}
                                      className="px-2 py-1 bg-[#2a2a2a] text-xs text-gray-300 rounded flex items-center gap-2"
                                    >
                                      {tag}
                                      <button
                                        type="button"
                                        onClick={() => removeClipTag(index, tagIndex)}
                                        className="text-gray-500 hover:text-red-400"
                                      >
                                        ×
                                      </button>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
          </div>
        )}

      {/* Submit Button */}
      <div className="flex justify-end gap-4">
        {!editingMovie && (
          <button
            type="button"
            onClick={() => window.history.back()}
            className="px-6 py-3 bg-[#171717] border border-[#2a2a2a] hover:border-[#404040] text-white rounded-lg transition-colors"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white rounded-lg transition-colors flex items-center gap-2"
        >
          {isSubmitting ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              <div className="flex flex-col items-start">
                <span>{editingMovie ? 'Saving...' : 'Uploading...'}</span>
                {uploadProgress && (
                  <span className="text-xs text-blue-200 mt-0.5">{uploadProgress}</span>
                )}
              </div>
            </>
          ) : (
            editingMovie ? 'Save Changes' : 'Upload Content'
          )}
        </button>
      </div>
    </form>
  );
}

