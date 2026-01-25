'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import SecondarySidebar from '@/components/SecondarySidebar';
import { Clip, mockClipsByMovie, getClipById } from '@/data/mockClips';
import { getAllContentFromAWS, getClipsFromAWS, getVideoUrlFromS3 } from '@/lib/aws/client';
import { getMovieById } from '@/data/mockMovies';
import { getPreviewStyle, fontSizeToPercent, marginToPercent, DEFAULT_SUBTITLE_STYLE, type SubtitleStyleConfig } from '@/lib/subtitleStyle';

interface VideoClip {
  id: string;
  start: number; // in seconds
  end: number; // in seconds
  name: string;
  originalStart?: number; // original start time when clip was created
  originalEnd?: number; // original end time when clip was created
}

interface HistoryState {
  clips: VideoClip[];
}

interface DAMClip extends Clip {
  contentId: string;
  movieTitle: string;
  videoS3Keys?: Record<string, string>;
}

export default function AddSubtitlesPage() {
  const router = useRouter();
  const pathname = usePathname();
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [clips, setClips] = useState<VideoClip[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryState[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [showClipBrowser, setShowClipBrowser] = useState<boolean>(false);
  const [damClips, setDamClips] = useState<DAMClip[]>([]);
  const [isLoadingClips, setIsLoadingClips] = useState<boolean>(false);
  const [clipSearchQuery, setClipSearchQuery] = useState<string>('');
  const [trimmingClipId, setTrimmingClipId] = useState<string | null>(null);
  const [trimType, setTrimType] = useState<'start' | 'end' | null>(null);
  const [trimTimeInput, setTrimTimeInput] = useState<string>('');
  const [srtContent, setSrtContent] = useState<string>('');
  const [isGeneratingSrt, setIsGeneratingSrt] = useState<boolean>(false);
  const [videoZoom, setVideoZoom] = useState<number>(1.0);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<boolean>(false);
  const [showLeaveWarning, setShowLeaveWarning] = useState<boolean>(false);
  const [pendingNavigation, setPendingNavigation] = useState<string | null>(null);
  const isMountedRef = useRef<boolean>(false);
  const [subtitleEntries, setSubtitleEntries] = useState<Array<{ 
    id: string; 
    start: number; 
    end: number; 
    text: string;
    position?: 'bottom' | 'top' | 'center';
    fontSize?: number;
    color?: string;
    backgroundColor?: string;
    opacity?: number;
    xOffset?: number;
    yOffset?: number;
    template?: string;
  }>>([]);
  const [editingSubtitleId, setEditingSubtitleId] = useState<string | null>(null);
  const [selectedSubtitleId, setSelectedSubtitleId] = useState<string | null>(null);
  const [showSubtitleEdit, setShowSubtitleEdit] = useState<boolean>(false);
  
  // Global subtitle style (applies to all subtitles) - using percentage-based config
  const [globalSubtitleStyle, setGlobalSubtitleStyle] = useState<{
    position: 'bottom' | 'top' | 'center';
    fontSize: number; // Keep as pixels for UI, convert to percent when needed
    color: string;
    template?: string;
  }>({
    position: 'bottom',
    fontSize: 18,
    color: '#ffffff',
    template: 'default'
  });
  
  // Get video dimensions for preview calculations
  const [previewVideoDimensions, setPreviewVideoDimensions] = useState<{ width: number; height: number }>({
    width: 1920,
    height: 1080
  });

  // Aspect ratio switching for clips with multiple sizes
  const [currentAspectRatio, setCurrentAspectRatio] = useState<'16:9' | '9:16' | '1:1'>('16:9');
  const [availableAspectRatios, setAvailableAspectRatios] = useState<('16:9' | '9:16' | '1:1')[]>(['16:9']);
  const [clipVideoS3Keys, setClipVideoS3Keys] = useState<Record<string, string> | null>(null);
  const [isLoadingAspectRatio, setIsLoadingAspectRatio] = useState(false);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [showCustomResize, setShowCustomResize] = useState<boolean>(false);
  const [customWidth, setCustomWidth] = useState<string>('');
  const [customHeight, setCustomHeight] = useState<string>('');

  // Subtitle templates
  const subtitleTemplates = [
    {
      id: 'default',
      name: 'Default',
      position: 'bottom' as const,
      fontSize: 18,
      color: '#ffffff'
    },
    {
      id: 'large-bottom',
      name: 'Large Bottom',
      position: 'bottom' as const,
      fontSize: 24,
      color: '#ffffff'
    },
    {
      id: 'small-bottom',
      name: 'Small Bottom',
      position: 'bottom' as const,
      fontSize: 14,
      color: '#ffffff'
    },
    {
      id: 'center-white',
      name: 'Center White',
      position: 'center' as const,
      fontSize: 20,
      color: '#ffffff'
    },
    {
      id: 'center-yellow',
      name: 'Center Yellow',
      position: 'center' as const,
      fontSize: 20,
      color: '#ffff00'
    },
    {
      id: 'top-white',
      name: 'Top White',
      position: 'top' as const,
      fontSize: 18,
      color: '#ffffff'
    },
    {
      id: 'bottom-yellow',
      name: 'Bottom Yellow',
      position: 'bottom' as const,
      fontSize: 18,
      color: '#ffff00'
    },
    {
      id: 'large-center',
      name: 'Large Center',
      position: 'center' as const,
      fontSize: 28,
      color: '#ffffff'
    }
  ];

  // Get current subtitle based on currentTime
  const getCurrentSubtitle = () => {
    if (subtitleEntries.length === 0) return null;
    return subtitleEntries.find(
      entry => currentTime >= entry.start && currentTime <= entry.end
    ) || null;
  };

  // Update current time as video plays and constrain to selected clip
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoUrl) return;

    const selectedClip = selectedClipId ? clips.find(c => c.id === selectedClipId) : null;

    const updateTime = () => {
      let time = video.currentTime;
      
      // If a clip is selected, constrain playback to clip bounds
      if (selectedClip) {
        // If we've gone past the clip end, pause and set to clip end
        if (time >= selectedClip.end) {
          video.pause();
          video.currentTime = selectedClip.end;
          setIsPlaying(false);
          time = selectedClip.end;
        }
        // If we've gone before the clip start, set to clip start
        else if (time < selectedClip.start) {
          video.currentTime = selectedClip.start;
          time = selectedClip.start;
        }
      }
      
      setCurrentTime(time);
    };

    video.addEventListener('timeupdate', updateTime);
    video.addEventListener('loadedmetadata', () => {
      setVideoDuration(video.duration);
      // Capture video dimensions for subtitle calculations
      setPreviewVideoDimensions({
        width: video.videoWidth || 1920,
        height: video.videoHeight || 1080
      });
      if (clips.length === 0 && video.duration > 0) {
        // Initialize with full video as one clip
        const initialClip = {
          id: 'clip-1',
          start: 0,
          end: video.duration,
          name: 'Clip 1',
          originalStart: 0,
          originalEnd: video.duration
        };
        setClips([initialClip]);
        addToHistory([initialClip]);
      }
    });
    video.addEventListener('play', () => {
      setIsPlaying(true);
      // When starting to play, ensure we're within clip bounds
      if (selectedClip && video.currentTime < selectedClip.start) {
        video.currentTime = selectedClip.start;
      }
    });
    video.addEventListener('pause', () => setIsPlaying(false));
    video.addEventListener('ended', () => setIsPlaying(false));

    return () => {
      video.removeEventListener('timeupdate', updateTime);
      video.removeEventListener('play', () => setIsPlaying(true));
      video.removeEventListener('pause', () => setIsPlaying(false));
      video.removeEventListener('ended', () => setIsPlaying(false));
    };
  }, [videoUrl, clips.length, selectedClipId, clips]);

  const addToHistory = (newClips: VideoClip[]) => {
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push({ clips: [...newClips] });
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith('video/')) {
      setVideoFile(file);
      const url = URL.createObjectURL(file);
      setVideoUrl(url);
      setClips([]);
      setHistory([]);
      setHistoryIndex(-1);
      setCurrentTime(0);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('video/')) {
      setVideoFile(file);
      const url = URL.createObjectURL(file);
      setVideoUrl(url);
      setClips([]);
      setHistory([]);
      setHistoryIndex(-1);
      setCurrentTime(0);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const togglePlayPause = () => {
    const video = videoRef.current;
    if (!video || !videoUrl) return;
    
    const selectedClip = selectedClipId ? clips.find(c => c.id === selectedClipId) : null;
    
    if (isPlaying) {
      video.pause();
    } else {
      // If a clip is selected and we're past its end, start from clip start
      if (selectedClip && video.currentTime >= selectedClip.end) {
        video.currentTime = selectedClip.start;
      }
      // If a clip is selected and we're before its start, start from clip start
      else if (selectedClip && video.currentTime < selectedClip.start) {
        video.currentTime = selectedClip.start;
      }
      video.play();
    }
  };

  const handleSeek = (time: number) => {
    const video = videoRef.current;
    if (!video || !videoUrl) return;
    
    const selectedClip = selectedClipId ? clips.find(c => c.id === selectedClipId) : null;
    
    // If a clip is selected, constrain seeking to clip bounds
    if (selectedClip) {
      time = Math.max(selectedClip.start, Math.min(time, selectedClip.end));
    } else {
      time = Math.max(0, Math.min(time, videoDuration || 0));
    }
    
    video.currentTime = time;
    setCurrentTime(time);
  };

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!timelineRef.current || !videoDuration) return;
    const rect = timelineRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const width = rect.width;
    
    const fps = 24; // Assuming 24fps
    const frameTime = 1 / fps;
    
    const selectedClip = selectedClipId ? clips.find(c => c.id === selectedClipId) : null;
    
    // If a clip is selected, map click to clip's time range
    let time: number;
    if (selectedClip) {
      const clipDuration = selectedClip.end - selectedClip.start;
      const timeInClip = (x / width) * clipDuration;
      time = selectedClip.start + timeInClip;
      time = Math.max(selectedClip.start, Math.min(time, selectedClip.end));
    } else {
      time = (x / width) * videoDuration;
      time = Math.max(0, Math.min(time, videoDuration));
    }
    
    // Snap to nearest frame
    const frame = Math.round(time * fps);
    const snappedTime = frame * frameTime;
    handleSeek(snappedTime);
  };

  const handleSplit = () => {
    if (clips.length === 0 || !videoDuration) return;
    
    const clipToSplit = clips.find(c => currentTime >= c.start && currentTime <= c.end);
    if (!clipToSplit) return;

    const newClips = clips.filter(c => c.id !== clipToSplit.id);
    newClips.push(
      {
        id: clipToSplit.id,
        start: clipToSplit.start,
        end: currentTime,
        name: clipToSplit.name,
        originalStart: clipToSplit.originalStart ?? clipToSplit.start,
        originalEnd: clipToSplit.originalEnd ?? clipToSplit.end
      },
      {
        id: `clip-${Date.now()}`,
        start: currentTime,
        end: clipToSplit.end,
        name: `Clip ${newClips.length + 2}`,
        originalStart: currentTime,
        originalEnd: clipToSplit.originalEnd ?? clipToSplit.end
      }
    );
    newClips.sort((a, b) => a.start - b.start);
    setClips(newClips);
    addToHistory(newClips);
  };

  const handleDeleteClip = (clipId: string) => {
    const newClips = clips.filter(c => c.id !== clipId);
    setClips(newClips);
    addToHistory(newClips);
    if (selectedClipId === clipId) {
      setSelectedClipId(null);
    }
  };

  const handleRevertClip = (clipId: string) => {
    const clip = clips.find(c => c.id === clipId);
    if (!clip || clip.originalStart === undefined || clip.originalEnd === undefined) {
      alert('No original timestamps found for this clip');
      return;
    }

    const newClips = clips.map(c => 
      c.id === clipId 
        ? { ...c, start: c.originalStart!, end: c.originalEnd! }
        : c
    );
    setClips(newClips);
    addToHistory(newClips);
    
    // Regenerate .srt for the reverted clip if subtitles exist
    const revertedClip = newClips.find(c => c.id === clipId);
    if (revertedClip && subtitleEntries.length > 0) {
      // Note: Regenerating would require re-calling Whisper API
      // For now, we'll just adjust existing subtitle times if needed
    }
    
    // If this clip is selected, update the playhead
    if (selectedClipId === clipId) {
      handleSeek(clip.originalStart!);
    }
  };

  const handleTrimStart = (clipId: string) => {
    const clip = clips.find(c => c.id === clipId);
    if (!clip) return;
    setTrimmingClipId(clipId);
    setTrimType('start');
    setTrimTimeInput(formatTime(clip.start));
  };

  const handleTrimEnd = (clipId: string) => {
    const clip = clips.find(c => c.id === clipId);
    if (!clip) return;
    setTrimmingClipId(clipId);
    setTrimType('end');
    setTrimTimeInput(formatTime(clip.end));
  };

  const handleApplyTrim = () => {
    if (!trimmingClipId || !trimType) return;
    
    const clip = clips.find(c => c.id === trimmingClipId);
    if (!clip) return;

    // Parse time input (supports MM:SS or HH:MM:SS)
    const timeSeconds = parseTimeInput(trimTimeInput);
    if (timeSeconds === null) {
      alert('Invalid time format. Please use MM:SS or HH:MM:SS');
      return;
    }

    const newClips = clips.map(c => {
      if (c.id !== trimmingClipId) return c;
      
      if (trimType === 'start') {
        const newStart = Math.max(0, Math.min(timeSeconds, c.end - 0.1));
        return { ...c, start: newStart, originalStart: c.originalStart ?? c.start, originalEnd: c.originalEnd ?? c.end };
      } else {
        const newEnd = Math.min(videoDuration, Math.max(timeSeconds, c.start + 0.1));
        return { ...c, end: newEnd, originalStart: c.originalStart ?? c.start, originalEnd: c.originalEnd ?? c.end };
      }
    });

    setClips(newClips);
    addToHistory(newClips);
    
    // Regenerate .srt for the trimmed clip if subtitles exist
    const trimmedClip = newClips.find(c => c.id === trimmingClipId);
    if (trimmedClip && subtitleEntries.length > 0) {
      // Note: Regenerating would require re-calling Whisper API
      // For now, we'll just filter/adjust existing subtitle times if needed
      const filteredEntries = subtitleEntries.filter(entry => 
        entry.start >= trimmedClip.start && entry.end <= trimmedClip.end
      );
      if (filteredEntries.length > 0) {
        setSubtitleEntries(filteredEntries);
      }
    }
    
    // Seek to the new trim point
    if (trimType === 'start') {
      handleSeek(trimmedClip?.start || 0);
    } else {
      handleSeek(trimmedClip?.end || 0);
    }

    // Close trim dialog
    setTrimmingClipId(null);
    setTrimType(null);
    setTrimTimeInput('');
  };

  const handleCancelTrim = () => {
    setTrimmingClipId(null);
    setTrimType(null);
    setTrimTimeInput('');
  };

  const parseTimeInput = (input: string): number | null => {
    // Remove whitespace
    const cleaned = input.trim();
    
    // Try MM:SS format
    const mmssMatch = cleaned.match(/^(\d+):(\d{2})$/);
    if (mmssMatch) {
      const minutes = parseInt(mmssMatch[1]);
      const seconds = parseInt(mmssMatch[2]);
      if (seconds >= 60) return null;
      return minutes * 60 + seconds;
    }
    
    // Try HH:MM:SS format
    const hhmmssMatch = cleaned.match(/^(\d+):(\d{2}):(\d{2})$/);
    if (hhmmssMatch) {
      const hours = parseInt(hhmmssMatch[1]);
      const minutes = parseInt(hhmmssMatch[2]);
      const seconds = parseInt(hhmmssMatch[3]);
      if (minutes >= 60 || seconds >= 60) return null;
      return hours * 3600 + minutes * 60 + seconds;
    }
    
    // Try just seconds
    const secondsOnly = parseInt(cleaned);
    if (!isNaN(secondsOnly) && secondsOnly >= 0) {
      return secondsOnly;
    }
    
    return null;
  };

  const handleUndo = () => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      setHistoryIndex(newIndex);
      setClips([...history[newIndex].clips]);
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const newIndex = historyIndex + 1;
      setHistoryIndex(newIndex);
      setClips([...history[newIndex].clips]);
    }
  };

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const hexToRgb = (hex: string): { r: number; g: number; b: number } | null => {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
      r: parseInt(result[1], 16),
      g: parseInt(result[2], 16),
      b: parseInt(result[3], 16)
    } : null;
  };

  const wrapTextToLines = (text: string, maxCharsPerLine: number = 32): string => {
    // If text already has line breaks, preserve them (from SRT format)
    if (text.includes('\n')) {
      return text;
    }
    
    if (text.length <= maxCharsPerLine) {
      return text;
    }

    const words = text.split(' ');
    const lines: string[] = [];
    let currentLine = '';

    for (const word of words) {
      if (currentLine.length === 0) {
        currentLine = word;
      } else {
        const testLine = currentLine + ' ' + word;
        if (testLine.length <= maxCharsPerLine) {
          currentLine = testLine;
        } else {
          // Current line is full, start a new one
          lines.push(currentLine);
          currentLine = word;
        }
      }
    }

    if (currentLine.length > 0) {
      lines.push(currentLine);
    }

    return lines.join('\n');
  };

  const wrapSubtitleText = (text: string, maxCharsPerLine: number = 42): string => {
    if (text.length <= maxCharsPerLine) {
      return text;
    }

    const words = text.split(' ');
    
    // If it's a single word that's too long, break it
    if (words.length === 1) {
      const mid = Math.floor(text.length / 2);
      return `${text.substring(0, mid)}\n${text.substring(mid)}`;
    }

    // Build two lines, trying to balance them
    let firstLine = '';
    let secondLine = '';
    
    // Try to split roughly in the middle
    const targetBreak = Math.floor(words.length / 2);
    
    // Build first line up to target break point
    for (let i = 0; i < targetBreak; i++) {
      if (i === 0) {
        firstLine = words[i];
      } else {
        const testLine = `${firstLine} ${words[i]}`;
        if (testLine.length <= maxCharsPerLine) {
          firstLine = testLine;
        } else {
          break;
        }
      }
    }
    
    // Build second line with remaining words
    const startIndex = firstLine.split(' ').length;
    secondLine = words.slice(startIndex).join(' ');
    
    // If second line is still too long, try to break it better
    if (secondLine.length > maxCharsPerLine) {
      // Try to find a better break point
      let bestBreak = targetBreak;
      let minDiff = Infinity;
      
      for (let i = Math.max(1, targetBreak - 3); i <= Math.min(words.length - 1, targetBreak + 3); i++) {
        const line1 = words.slice(0, i).join(' ');
        const line2 = words.slice(i).join(' ');
        const diff = Math.abs(line1.length - line2.length);
        
        if (line1.length <= maxCharsPerLine && line2.length <= maxCharsPerLine && diff < minDiff) {
          minDiff = diff;
          bestBreak = i;
        }
      }
      
      firstLine = words.slice(0, bestBreak).join(' ');
      secondLine = words.slice(bestBreak).join(' ');
    }
    
    // If first line is empty, just use the original text
    if (!firstLine) {
      return text;
    }
    
    return secondLine ? `${firstLine}\n${secondLine}` : firstLine;
  };

  const handleExport = async () => {
    if (!videoFile) {
      alert('Please upload a video first');
      return;
    }

    // If there are clips, use the first clip's time range, otherwise use full video
    const clip = clips.length > 0 ? clips[0] : null;
    const startTime = clip ? clip.start : 0;
    const endTime = clip ? clip.end : videoDuration;
    
    if (endTime <= startTime) {
      alert('Invalid time range for export');
      return;
    }

    setIsExporting(true);
    try {
      const startTimeStr = formatTime(startTime);
      const endTimeStr = formatTime(endTime);

      const formData = new FormData();
      formData.append('videoFile', videoFile, videoFile.name || 'video.mp4');
      formData.append('startTime', startTimeStr);
      formData.append('endTime', endTimeStr);
      formData.append('aspectRatio', currentAspectRatio || '16:9'); // Use current aspect ratio if available

      // Always include subtitles if available (even if empty, the API handles it)
      if (subtitleEntries.length > 0) {
        // Filter subtitles to only include those within the export time range
        const exportSubtitles = subtitleEntries
          .filter(sub => sub.start < endTime && sub.end > startTime)
          .map(sub => ({
            id: sub.id,
            start: sub.start,
            end: sub.end,
            text: sub.text
          }));
        
        if (exportSubtitles.length > 0) {
          console.log(`Exporting with ${exportSubtitles.length} subtitles`);
          formData.append('subtitles', JSON.stringify(exportSubtitles));
          // Include global style separately with video dimensions for percentage calculations
          formData.append('globalStyle', JSON.stringify({
            position: globalSubtitleStyle.position,
            fontSize: globalSubtitleStyle.fontSize, // Keep as pixels for backward compat, convert in API
            color: globalSubtitleStyle.color
          }));
          // Include video dimensions for accurate percentage calculations
          formData.append('videoDimensions', JSON.stringify(previewVideoDimensions));
        } else {
          console.log('No subtitles within export time range');
        }
      } else {
        console.log('No subtitles to export');
      }

      // Use the export-with-subtitles endpoint (it works with or without subtitles)
      const response = await fetch('/api/video/export-with-subtitles', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: 'Failed to export' }));
        throw new Error(error.details || error.error || 'Failed to export');
      }

      const blob = await response.blob();
      if (blob.size === 0) {
        throw new Error('Exported video file is empty');
      }
      
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      
      // Check if subtitles were actually included in export
      const exportSubtitles = subtitleEntries.filter(sub => sub.start < endTime && sub.end > startTime);
      const hasSubtitles = exportSubtitles.length > 0;
      const subtitleSuffix = hasSubtitles ? '_with_subs' : '';
      const aspectRatioSuffix = currentAspectRatio && currentAspectRatio !== '16:9' ? `_${currentAspectRatio.replace(':', 'x')}` : '';
      
      a.download = `exported${subtitleSuffix}${aspectRatioSuffix}_${videoFile.name.replace(/\.[^/.]+$/, '')}_${startTimeStr.replace(/:/g, '-')}_to_${endTimeStr.replace(/:/g, '-')}.mp4`;
      a.href = url;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      
      const subtitleCount = exportSubtitles.length;
      alert(`Video exported successfully${hasSubtitles ? ` with ${subtitleCount} subtitle${subtitleCount !== 1 ? 's' : ''} burnt in` : ''}!`);
    } catch (error: any) {
      console.error('Error exporting video:', error);
      alert(`Error exporting video: ${error.message || 'Unknown error'}`);
    } finally {
      setIsExporting(false);
    }
  };

  const getClipPosition = (clip: VideoClip): { left: number; width: number } => {
    if (!videoDuration || !timelineRef.current) return { left: 0, width: 0 };
    const timelineWidth = timelineRef.current.offsetWidth;
    const pixelsPerSecond = timelineWidth / videoDuration;
    return {
      left: (clip.start * pixelsPerSecond),
      width: ((clip.end - clip.start) * pixelsPerSecond)
    };
  };

  const timeStringToSeconds = (timeStr: string): number => {
    const parts = timeStr.split(':').map(Number);
    if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    } else if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    return 0;
  };

  // Load clip from sessionStorage if opened from clip page
  useEffect(() => {
    const loadClipFromSession = async () => {
      if (typeof window === 'undefined') return;
      
      const clipDataStr = sessionStorage.getItem('openClipInEditor');
      if (!clipDataStr) return;
      
      try {
        const clipData = JSON.parse(clipDataStr);
        console.log('Loading clip from sessionStorage:', clipData);
        
        // Clear the sessionStorage so it doesn't reload on refresh
        sessionStorage.removeItem('openClipInEditor');
        
        // Store available aspect ratios and S3 keys for switching
        if (clipData.videoS3Keys) {
          const availableRatios = Object.keys(clipData.videoS3Keys) as ('16:9' | '9:16' | '1:1')[];
          setAvailableAspectRatios(availableRatios.length > 0 ? availableRatios : ['16:9']);
          setClipVideoS3Keys(clipData.videoS3Keys);
          setCurrentAspectRatio(clipData.aspectRatio || availableRatios[0] || '16:9');
        } else {
          // Try to get from AWS to find available ratios
          try {
            const clips = await getClipsFromAWS(clipData.contentId);
            const foundClip = clips.find((c: any) => c.id === clipData.clipId);
            if (foundClip && foundClip.videoS3Keys) {
              const availableRatios = Object.keys(foundClip.videoS3Keys) as ('16:9' | '9:16' | '1:1')[];
              setAvailableAspectRatios(availableRatios.length > 0 ? availableRatios : ['16:9']);
              setClipVideoS3Keys(foundClip.videoS3Keys);
              setCurrentAspectRatio(clipData.aspectRatio || availableRatios[0] || '16:9');
            }
          } catch (error) {
            console.error('Error loading clip metadata from AWS:', error);
          }
        }
        
        // Load the clip similar to handleSelectClipFromDAM
        let videoUrlToUse: string | null = null;
        let videoFileToUse: File | null = null;

        // Try to get video from S3
        if (clipData.videoS3Keys) {
          const primaryRatio = clipData.aspectRatio || '16:9';
          const s3Key = clipData.videoS3Keys[primaryRatio] || 
                       Object.values(clipData.videoS3Keys)[0] as string;
          
          if (s3Key) {
            try {
              videoUrlToUse = await getVideoUrlFromS3(s3Key);
              if (videoUrlToUse) {
                // Download the video to create a File object
                const response = await fetch(videoUrlToUse);
                const blob = await response.blob();
                videoFileToUse = new File([blob], `${clipData.clipTitle}.mp4`, { type: 'video/mp4' });
              }
            } catch (error) {
              console.error('Error downloading video from S3:', error);
            }
          }
        }

        // If no S3 video, try to get from IndexedDB or fetch from AWS
        if (!videoUrlToUse && clipVideoS3Keys) {
          const primaryRatio = currentAspectRatio;
          const s3Key = clipVideoS3Keys[primaryRatio] || 
                       Object.values(clipVideoS3Keys)[0] as string;
          
          if (s3Key) {
            try {
              videoUrlToUse = await getVideoUrlFromS3(s3Key);
              if (videoUrlToUse) {
                const response = await fetch(videoUrlToUse);
                const blob = await response.blob();
                videoFileToUse = new File([blob], `${clipData.clipTitle}.mp4`, { type: 'video/mp4' });
              }
            } catch (error) {
              console.error('Error downloading video from S3:', error);
            }
          }
        }
        
        if (!videoUrlToUse) {
          try {
            // Try to get clips from AWS to find the video
            const clips = await getClipsFromAWS(clipData.contentId);
            const foundClip = clips.find((c: any) => c.id === clipData.clipId);
            
            if (foundClip && foundClip.videoS3Keys) {
              const primaryRatio = currentAspectRatio;
              const s3Key = foundClip.videoS3Keys[primaryRatio] || 
                           Object.values(foundClip.videoS3Keys)[0] as string;
              
              if (s3Key) {
                videoUrlToUse = await getVideoUrlFromS3(s3Key);
                if (videoUrlToUse) {
                  const response = await fetch(videoUrlToUse);
                  const blob = await response.blob();
                  videoFileToUse = new File([blob], `${clipData.clipTitle}.mp4`, { type: 'video/mp4' });
                }
              }
            }
          } catch (error) {
            console.error('Error loading clip from AWS:', error);
          }
        }

        if (!videoUrlToUse) {
          alert('Video file not found for this clip. Please ensure the clip has been uploaded.');
          return;
        }

        // Set video URL and file
        setVideoUrl(videoUrlToUse);
        if (videoFileToUse) {
          setVideoFile(videoFileToUse);
        }

        // Parse start and end times
        const startSeconds = timeStringToSeconds(clipData.startTime);
        const endSeconds = timeStringToSeconds(clipData.endTime);
        
        // Wait for video to load, then set up the clip
        const video = videoRef.current;
        if (video) {
          const setupClip = () => {
            // Create a clip for the time range
            const clip: VideoClip = {
              id: 'clip-1',
              start: startSeconds,
              end: endSeconds,
              name: clipData.clipTitle || 'Clip',
              originalStart: startSeconds,
              originalEnd: endSeconds
            };
            
            setClips([clip]);
            setSelectedClipId(clip.id);
            addToHistory([clip]);
            
            // Seek to start of clip
            video.currentTime = startSeconds;
          };
          
          if (video.readyState >= 2) {
            // Video metadata already loaded
            setupClip();
          } else {
            video.addEventListener('loadedmetadata', setupClip, { once: true });
          }
        }
      } catch (error) {
        console.error('Error loading clip from sessionStorage:', error);
        sessionStorage.removeItem('openClipInEditor');
      }
    };
    
    loadClipFromSession();
  }, []); // Only run once on mount

  // Check if there's unsaved work
  const hasUnsavedWork = () => {
    return !!(videoUrl || subtitleEntries.length > 0 || clips.length > 0);
  };

  // Handle browser navigation (closing tab, refreshing, etc.)
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedWork()) {
        e.preventDefault();
        e.returnValue = ''; // Chrome requires returnValue to be set
        return ''; // For older browsers
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    // Intercept clicks on navigation links
    const handleClick = (e: MouseEvent) => {
      if (!hasUnsavedWork()) return;
      
      const target = e.target as HTMLElement;
      const link = target.closest('a[href]') as HTMLAnchorElement;
      if (link && link.href) {
        const url = new URL(link.href);
        const currentUrl = new URL(window.location.href);
        
        // Only intercept if navigating to a different page
        if (url.pathname !== currentUrl.pathname) {
          e.preventDefault();
          e.stopPropagation();
          setShowLeaveWarning(true);
          setPendingNavigation(url.pathname + url.search);
        }
      }
    };

    document.addEventListener('click', handleClick, true); // Use capture phase

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('click', handleClick, true);
    };
  }, [videoUrl, subtitleEntries.length, clips.length]);

  // Track initial mount
  useEffect(() => {
    isMountedRef.current = true;
  }, []);

  // Detect pathname changes (navigation away from editor)
  useEffect(() => {
    // Only check after initial mount to avoid false positives
    if (!isMountedRef.current) return;
    
    if (pathname !== '/add-subtitles' && hasUnsavedWork()) {
      // User navigated away, show warning
      setShowLeaveWarning(true);
      setPendingNavigation(pathname);
      // Navigate back to editor
      router.replace('/add-subtitles');
    }
  }, [pathname, router, videoUrl, subtitleEntries.length, clips.length]);

  const handleConfirmLeave = () => {
    setShowLeaveWarning(false);
    if (pendingNavigation) {
      // Clear all work
      setVideoFile(null);
      setVideoUrl(null);
      setSubtitleEntries([]);
      setClips([]);
      setHistory([]);
      setHistoryIndex(-1);
      setCurrentTime(0);
      setVideoDuration(0);
      
      // Navigate
      if (pendingNavigation === 'back') {
        router.back();
      } else if (pendingNavigation.startsWith('http')) {
        window.location.href = pendingNavigation;
      } else {
        router.push(pendingNavigation);
      }
      setPendingNavigation(null);
    }
  };

  const handleCancelLeave = () => {
    setShowLeaveWarning(false);
    setPendingNavigation(null);
  };

  const loadDAMClips = async () => {
    setIsLoadingClips(true);
    try {
      const allClips: DAMClip[] = [];

      // Load clips from mock data
      for (const [movieId, clips] of Object.entries(mockClipsByMovie)) {
        const movie = await getMovieById(movieId);
        if (movie) {
          for (const clip of clips) {
            allClips.push({
              ...clip,
              contentId: movieId,
              movieTitle: movie.title,
            });
          }
        }
      }

      // Load clips from AWS
      try {
        const awsContent = await getAllContentFromAWS();
        for (const content of awsContent) {
          const awsClips = await getClipsFromAWS(content.id);
          for (const clip of awsClips) {
            allClips.push({
              id: clip.id,
              title: clip.title,
              startTime: clip.startTime || '00:00:00',
              endTime: clip.endTime || '00:00:00',
              duration: clip.duration || '0s',
              thumbnail: clip.thumbnail || '/api/placeholder/300/169',
              aspectRatio: clip.aspectRatio || '16:9',
              availableAspectRatios: clip.availableAspectRatios || [clip.aspectRatio || '16:9'],
              tags: clip.tags || [],
              actorsInScene: clip.actorsInScene || [],
              description: clip.description,
              season: clip.season,
              episode: clip.episode,
              episodeTitle: clip.episodeTitle,
              createdAt: clip.createdAt || new Date().toISOString(),
              contentId: content.id,
              movieTitle: content.title,
              videoS3Keys: clip.videoS3Keys,
            });
          }
        }
      } catch (error) {
        console.error('Error loading clips from AWS:', error);
      }

      setDamClips(allClips);
    } catch (error) {
      console.error('Error loading DAM clips:', error);
    } finally {
      setIsLoadingClips(false);
    }
  };

  const handleSelectClipFromDAM = async (damClip: DAMClip) => {
    try {
      setIsLoadingClips(true);
      
      // Get video URL from S3
      let videoUrlToUse: string | null = null;
      let videoFileToUse: File | null = null;

      if (damClip.videoS3Keys) {
        // Try to get video from S3
        const primaryRatio = damClip.aspectRatio || '16:9';
        const s3Key = damClip.videoS3Keys[primaryRatio] || 
                     (damClip.availableAspectRatios?.[0] && damClip.videoS3Keys[damClip.availableAspectRatios[0]]);
        
        if (s3Key) {
          videoUrlToUse = await getVideoUrlFromS3(s3Key);
          if (videoUrlToUse) {
            // Download the video to create a File object
            try {
              const response = await fetch(videoUrlToUse);
              const blob = await response.blob();
              videoFileToUse = new File([blob], `${damClip.title}.mp4`, { type: 'video/mp4' });
            } catch (error) {
              console.error('Error downloading video:', error);
            }
          }
        }
      }

      // If no S3 video, try IndexedDB (for mock clips)
      if (!videoUrlToUse) {
        const clipKey = `${damClip.contentId}-${damClip.id}-${damClip.aspectRatio || '16:9'}`;
        const legacyKey = `${damClip.contentId}-${damClip.id}`;
        
        // Try to get from IndexedDB (this would need to be implemented)
        // For now, we'll use the video URL directly
      }

      if (!videoUrlToUse) {
        alert('Video file not found for this clip. Please ensure the clip has been uploaded.');
        setIsLoadingClips(false);
        return;
      }

      // Set video URL and file
      setVideoUrl(videoUrlToUse);
      if (videoFileToUse) {
        setVideoFile(videoFileToUse);
      }

      // Store clip info to initialize after video loads
      const startSeconds = timeStringToSeconds(damClip.startTime);
      const endSeconds = timeStringToSeconds(damClip.endTime);
      const clipInfo = { startSeconds, endSeconds, title: damClip.title };

      // Wait for video metadata to load
      const initializeClip = () => {
        const video = videoRef.current;
        if (video && video.duration && video.duration > 0) {
          const actualStart = Math.max(0, Math.min(clipInfo.startSeconds, video.duration));
          const actualEnd = Math.min(video.duration, Math.max(clipInfo.endSeconds, actualStart + 0.1));
          
          const newClip = {
            id: 'clip-1',
            start: actualStart,
            end: actualEnd,
            name: clipInfo.title,
            originalStart: actualStart,
            originalEnd: actualEnd
          };
          setClips([newClip]);
          addToHistory([newClip]);
          setCurrentTime(actualStart);
          video.removeEventListener('loadedmetadata', initializeClip);
        }
      };

      // Listen for video metadata
      const video = videoRef.current;
      if (video) {
        if (video.readyState >= 1) {
          // Metadata already loaded
          initializeClip();
        } else {
          video.addEventListener('loadedmetadata', initializeClip);
        }
      } else {
        // Video ref not ready yet, wait a bit
        setTimeout(() => {
          const video = videoRef.current;
          if (video) {
            if (video.readyState >= 1) {
              initializeClip();
            } else {
              video.addEventListener('loadedmetadata', initializeClip);
            }
          }
        }, 100);
      }

      setShowClipBrowser(false);
      setClips([]);
      setHistory([]);
      setHistoryIndex(-1);
    } catch (error: any) {
      console.error('Error loading clip from DAM:', error);
      alert(`Error loading clip: ${error.message || 'Unknown error'}`);
    } finally {
      setIsLoadingClips(false);
    }
  };

  const filteredDAMClips = damClips.filter(clip => 
    clip.title.toLowerCase().includes(clipSearchQuery.toLowerCase()) ||
    clip.movieTitle.toLowerCase().includes(clipSearchQuery.toLowerCase()) ||
    clip.tags?.some(tag => tag.toLowerCase().includes(clipSearchQuery.toLowerCase()))
  );

  const formatSrtTime = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 1000);
    return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')},${ms.toString().padStart(3, '0')}`;
  };

  const generateSrtWithWhisper = async (startSeconds: number, endSeconds: number) => {
    if (!videoFile || !videoUrl) {
      alert('No video file available for transcription');
      return;
    }

    setIsGeneratingSrt(true);
    
    try {
      // Create a trimmed video file for the specific clip if needed
      let fileToTranscribe = videoFile;
      
      // If we're transcribing a specific clip (not the full video), we need to extract that portion
      // For now, we'll transcribe the full video and filter the results
      // In a production environment, you might want to extract just the clip portion first
      
      const formData = new FormData();
      formData.append('videoFile', fileToTranscribe);

      const response = await fetch('/api/transcribe', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to transcribe video');
      }

      const data = await response.json();
      
      // Parse the SRT content or transcript data
      if (data.srt) {
        // Parse SRT format
        parseSrtToEntries(data.srt, startSeconds, endSeconds);
      } else if (data.transcript) {
        // Parse JSON transcript format
        parseTranscriptToEntries(data.transcript, startSeconds, endSeconds);
      } else {
        throw new Error('No transcript data received');
      }
    } catch (error: any) {
      console.error('Error generating subtitles:', error);
      alert(`Error generating subtitles: ${error.message || 'Unknown error'}`);
    } finally {
      setIsGeneratingSrt(false);
    }
  };

  const parseSrtToEntries = (srtText: string, clipStart: number, clipEnd: number) => {
    const entries: Array<{ id: string; start: number; end: number; text: string; template?: string }> = [];
    
    // More robust SRT parsing - split by pattern: number, timestamp line, text, blank line
    // Handle both \n\n and \r\n\r\n line endings
    const normalizedSrt = srtText.replace(/\r\n/g, '\n');
    
    // Split by double newlines (SRT format separator)
    const blocks = normalizedSrt.split(/\n\s*\n/).filter(block => block.trim().length > 0);
    
    console.log(`Parsing ${blocks.length} SRT blocks`);
    
    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i].trim();
      if (!block) continue;
      
      const lines = block.split('\n').map(line => line.trim()).filter(line => line.length > 0);
      if (lines.length < 2) continue;
      
      // Find the timestamp line (format: HH:MM:SS,mmm --> HH:MM:SS,mmm)
      let timeLineIndex = -1;
      let timeMatch = null;
      
      for (let j = 0; j < lines.length; j++) {
        const timeMatchTest = lines[j].match(/(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})/);
        if (timeMatchTest) {
          timeLineIndex = j;
          timeMatch = timeMatchTest;
          break;
        }
      }
      
      if (!timeMatch || timeLineIndex === -1) {
        console.warn(`No timestamp found in block ${i + 1}:`, lines);
        continue;
      }
      
      // Parse timestamps
      const startHours = parseInt(timeMatch[1]);
      const startMinutes = parseInt(timeMatch[2]);
      const startSecs = parseInt(timeMatch[3]);
      const startMs = parseInt(timeMatch[4]);
      const startSeconds = startHours * 3600 + startMinutes * 60 + startSecs + startMs / 1000;
      
      const endHours = parseInt(timeMatch[5]);
      const endMinutes = parseInt(timeMatch[6]);
      const endSecs = parseInt(timeMatch[7]);
      const endMs = parseInt(timeMatch[8]);
      const endSeconds = endHours * 3600 + endMinutes * 60 + endSecs + endMs / 1000;
      
      // Get text (all lines after timestamp line)
      const textLines = lines.slice(timeLineIndex + 1);
      const text = textLines.join('\n').trim();
      
      if (!text) continue;
      
      // Include all subtitles, but adjust times if they're outside clip range
      let adjustedStart = startSeconds;
      let adjustedEnd = endSeconds;
      
      // If subtitle overlaps with clip range, include it
      if (startSeconds < clipEnd && endSeconds > clipStart) {
        // Adjust times to clip boundaries if needed
        if (adjustedStart < clipStart) adjustedStart = clipStart;
        if (adjustedEnd > clipEnd) adjustedEnd = clipEnd;
        
        entries.push({
          id: `subtitle-${i + 1}-${Date.now()}`,
          start: adjustedStart,
          end: adjustedEnd,
          text: text, // Preserve line breaks from SRT (32 char lines)
          template: 'default'
        });
      }
    }
    
    // Sort entries by start time
    entries.sort((a, b) => a.start - b.start);
    
    console.log(`Parsed ${entries.length} subtitle entries from SRT`);
    
    setSubtitleEntries(entries);
    setSrtContent(srtText);
  };

  const parseTranscriptToEntries = (transcript: any, clipStart: number, clipEnd: number) => {
    const entries: Array<{ id: string; start: number; end: number; text: string; template?: string }> = [];
    
    if (transcript.words && Array.isArray(transcript.words)) {
      // Group words into subtitle segments with 32 char limit per line
      let currentSegment: { words: any[]; start: number; end: number } | null = null;
      const maxDuration = 5; // Max 5 seconds per subtitle
      const maxCharsPerLine = 32; // SRT standard: 32 characters per line
      const maxLines = 2; // Max 2 lines per subtitle
      
      for (const word of transcript.words) {
        if (!currentSegment) {
          currentSegment = {
            words: [word],
            start: word.start,
            end: word.end
          };
        } else {
          const segmentText = currentSegment.words.map(w => w.word).join(' ');
          const duration = word.start - currentSegment.start;
          
          // Check if adding this word would exceed limits
          const newText = segmentText + ' ' + word.word;
          const wrappedLines = wrapTextToLines(newText, maxCharsPerLine).split('\n');
          const wouldExceedChars = wrappedLines.some(line => line.length > maxCharsPerLine);
          const wouldExceedLines = wrappedLines.length > maxLines;
          
          if (!wouldExceedChars && !wouldExceedLines && duration < maxDuration) {
            // Add word to current segment
            currentSegment.words.push(word);
            currentSegment.end = word.end;
          } else {
            // Save current segment with proper line wrapping
            if (currentSegment.start < clipEnd && currentSegment.end > clipStart) {
              const segmentText = currentSegment.words.map(w => w.word).join(' ');
              const wrappedText = wrapTextToLines(segmentText, maxCharsPerLine);
              
              let adjustedStart = Math.max(currentSegment.start, clipStart);
              let adjustedEnd = Math.min(currentSegment.end, clipEnd);
              
              if (adjustedStart < adjustedEnd) {
                entries.push({
                  id: `subtitle-${Date.now()}-${entries.length}`,
                  start: adjustedStart,
                  end: adjustedEnd,
                  text: wrappedText, // Text wrapped to 32 chars per line
                  template: 'default'
                });
              }
            }
            currentSegment = {
              words: [word],
              start: word.start,
              end: word.end
            };
          }
        }
      }
      
      // Add final segment
      if (currentSegment && currentSegment.start < clipEnd && currentSegment.end > clipStart) {
        const segmentText = currentSegment.words.map(w => w.word).join(' ');
        const wrappedText = wrapTextToLines(segmentText, maxCharsPerLine);
        
        let adjustedStart = Math.max(currentSegment.start, clipStart);
        let adjustedEnd = Math.min(currentSegment.end, clipEnd);
        
        if (adjustedStart < adjustedEnd) {
          entries.push({
            id: `subtitle-${Date.now()}-${entries.length}`,
            start: adjustedStart,
            end: adjustedEnd,
            text: wrappedText,
            template: 'default'
          });
        }
      }
    } else if (transcript.segments && Array.isArray(transcript.segments)) {
      // Use segments if available
      for (const segment of transcript.segments) {
        if (segment.start < clipEnd && segment.end > clipStart) {
          const wrappedText = wrapTextToLines(segment.text || '', 32);
          let adjustedStart = Math.max(segment.start, clipStart);
          let adjustedEnd = Math.min(segment.end, clipEnd);
          
          if (adjustedStart < adjustedEnd) {
            entries.push({
              id: `subtitle-${Date.now()}-${entries.length}`,
              start: adjustedStart,
              end: adjustedEnd,
              text: wrappedText,
              template: 'default'
            });
          }
        }
      }
    }
    
    // Sort entries by start time
    entries.sort((a, b) => a.start - b.start);
    
    setSubtitleEntries(entries);
    
    // Generate SRT content with proper formatting
    let srtContent = '';
    entries.forEach((entry, index) => {
      srtContent += `${index + 1}\n`;
      srtContent += `${formatSrtTime(entry.start)} --> ${formatSrtTime(entry.end)}\n`;
      srtContent += `${entry.text}\n\n`; // entry.text already has line breaks for 32 char lines
    });
    setSrtContent(srtContent);
  };

  const updateSubtitleText = (id: string, newText: string) => {
    const updatedEntries = subtitleEntries.map(entry => 
      entry.id === id ? { ...entry, text: newText } : entry
    );
    setSubtitleEntries(updatedEntries);
    
    // Update SRT content
    let srtContent = '';
    updatedEntries.forEach((entry, index) => {
      srtContent += `${index + 1}\n`;
      srtContent += `${formatSrtTime(entry.start)} --> ${formatSrtTime(entry.end)}\n`;
      srtContent += `${entry.text}\n\n`;
    });
    setSrtContent(srtContent);
  };

  const addManualSubtitle = () => {
    if (!videoUrl || videoDuration === 0) return;
    
    const startTime = currentTime;
    const endTime = Math.min(videoDuration, currentTime + 3); // Default 3 second duration
    
    const newSubtitle = {
      id: `subtitle-${Date.now()}`,
      start: startTime,
      end: endTime,
      text: 'New subtitle',
      template: 'default'
    };
    
    const updatedEntries = [...subtitleEntries, newSubtitle].sort((a, b) => a.start - b.start);
    setSubtitleEntries(updatedEntries);
    setSelectedSubtitleId(newSubtitle.id);
    setEditingSubtitleId(newSubtitle.id);
    
    // Update SRT content
    let srtContent = '';
    updatedEntries.forEach((entry, index) => {
      srtContent += `${index + 1}\n`;
      srtContent += `${formatSrtTime(entry.start)} --> ${formatSrtTime(entry.end)}\n`;
      srtContent += `${entry.text}\n\n`;
    });
    setSrtContent(srtContent);
  };

  const updateSubtitleTime = (id: string, type: 'start' | 'end', time: number) => {
    const updatedEntries = subtitleEntries.map(entry => {
      if (entry.id === id) {
        if (type === 'start') {
          return { ...entry, start: Math.max(0, Math.min(time, entry.end - 0.1)) };
        } else {
          return { ...entry, end: Math.min(videoDuration, Math.max(time, entry.start + 0.1)) };
        }
      }
      return entry;
    });
    setSubtitleEntries(updatedEntries);
    
    // Update SRT content
    let srtContent = '';
    updatedEntries.forEach((entry, index) => {
      srtContent += `${index + 1}\n`;
      srtContent += `${formatSrtTime(entry.start)} --> ${formatSrtTime(entry.end)}\n`;
      srtContent += `${entry.text}\n\n`;
    });
    setSrtContent(srtContent);
  };

  // Update global subtitle style (applies to all subtitles)
  const updateGlobalSubtitleStyle = (style: Partial<{
    position: 'bottom' | 'top' | 'center';
    fontSize: number;
    color: string;
    template?: string;
  }>) => {
    setGlobalSubtitleStyle(prev => ({ ...prev, ...style }));
  };

  const handleDeleteVideo = () => {
    // Reset all video-related state
    setVideoFile(null);
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
    }
    setVideoUrl(null);
    setVideoDuration(0);
    setCurrentTime(0);
    setIsPlaying(false);
    setPlaybackRate(1.0);
    setClips([]);
    setSelectedClipId(null);
    setHistory([]);
    setHistoryIndex(-1);
    setSrtContent('');
    setSubtitleEntries([]);
    setEditingSubtitleId(null);
    setVideoZoom(1.0);
    setTrimmingClipId(null);
    setTrimType(null);
    setTrimTimeInput('');
    
    // Pause video if playing
    const video = videoRef.current;
    if (video) {
      video.pause();
    }
    
    setShowDeleteConfirm(false);
  };

  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      <Sidebar />
      <SecondarySidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="px-6 py-3 border-b border-[#2a2a2a] flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => {
                if (hasUnsavedWork()) {
                  setShowLeaveWarning(true);
                  setPendingNavigation('back');
                } else {
                  router.back();
                }
              }}
              className="text-gray-400 hover:text-white transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
              </svg>
            </button>
            <h1 className="text-lg font-semibold text-white">Studio 3.0</h1>
            {videoFile && (
              <span className="text-xs text-gray-400">{videoFile.name}</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button 
              onClick={handleUndo}
              disabled={historyIndex <= 0}
              className={`p-2 hover:bg-[#2a2a2a] rounded transition-colors ${historyIndex <= 0 ? 'opacity-50 cursor-not-allowed' : ''}`}
              title="Undo"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-400">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 15L3 9m0 0l6-6M3 9h12a6 6 0 010 12h-3" />
              </svg>
            </button>
            <button 
              onClick={handleRedo}
              disabled={historyIndex >= history.length - 1}
              className={`p-2 hover:bg-[#2a2a2a] rounded transition-colors ${historyIndex >= history.length - 1 ? 'opacity-50 cursor-not-allowed' : ''}`}
              title="Redo"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-400">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 15l6-6m0 0l-6-6m6 6H9a6 6 0 000 12h3" />
              </svg>
            </button>
            <button className="px-4 py-2 bg-[#171717] border border-[#2a2a2a] hover:border-[#404040] text-white text-sm rounded-lg transition-colors">
              Share
            </button>
            <button 
              onClick={handleExport}
              disabled={isExporting || !videoFile}
              className={`px-4 py-2 bg-white text-black text-sm rounded-lg hover:bg-gray-100 transition-colors font-medium ${isExporting || !videoFile ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              {isExporting ? 'Exporting...' : 'Export'}
            </button>
            <button className="p-2 hover:bg-[#2a2a2a] rounded transition-colors">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-400">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.75a.75.75 0 110-1.5.75.75 0 010 1.5zM12 12.75a.75.75 0 110-1.5.75.75 0 010 1.5zM12 18.75a.75.75 0 110-1.5.75.75 0 010 1.5z" />
              </svg>
            </button>
          </div>
        </div>

        <div className="flex-1 flex overflow-hidden">
          {/* Left Panel - Clips List */}
          <div className="w-80 border-r border-[#2a2a2a] bg-[#171717] flex flex-col">
            <div className="p-4 border-b border-[#2a2a2a]">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  {!videoUrl ? (
                    <>
                      <button 
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3 py-1.5 bg-[#2a2a2a] hover:bg-[#404040] text-white text-xs rounded transition-colors flex items-center gap-2"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5m0 0l-4.5-4.5M12 16.5l4.5 4.5" />
                        </svg>
                        Upload Video
                      </button>
                      <button 
                        onClick={() => {
                          setShowClipBrowser(true);
                          if (damClips.length === 0) {
                            loadDAMClips();
                          }
                        }}
                        className="px-3 py-1.5 bg-[#2a2a2a] hover:bg-[#404040] text-white text-xs rounded transition-colors flex items-center gap-2"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12.75V12A2.25 2.25 0 014.5 9.75h15A2.25 2.25 0 0121.75 12v.75m-8.69-6.44l-2.12-2.12a1.5 1.5 0 00-1.061-.44H4.5A2.25 2.25 0 002.25 6v12a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9a2.25 2.25 0 00-2.25-2.25h-5.379a1.5 1.5 0 01-1.06-.44z" />
                        </svg>
                        Select from DAM
                      </button>
                    </>
                  ) : (
                    <button 
                      onClick={() => setShowDeleteConfirm(true)}
                      className="p-1.5 bg-[#2a2a2a] hover:bg-red-500/20 text-gray-400 hover:text-red-400 rounded transition-colors flex items-center justify-center"
                      title="Delete video and reset timeline"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                      </svg>
                    </button>
                  )}
                </div>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>
            <div className="flex-1 overflow-y-auto p-4 [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-[#0f0f0f] [&::-webkit-scrollbar-thumb]:bg-[#2a2a2a] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:hover:bg-[#404040]">
              {videoUrl && (
                <button
                  onClick={addManualSubtitle}
                  className="w-full mb-3 px-3 py-2 bg-[#2a2a2a] hover:bg-[#404040] text-white text-xs rounded transition-colors flex items-center justify-center gap-2"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                  Add Subtitle
                </button>
              )}
              {subtitleEntries.length > 0 ? (
                <div className="space-y-2">
                  {subtitleEntries.map((entry, index) => (
                    <div
                      key={entry.id}
                      onClick={() => {
                        if (editingSubtitleId !== entry.id) {
                          handleSeek(entry.start);
                          setSelectedSubtitleId(entry.id);
                        }
                      }}
                      className={`p-3 rounded border transition-colors cursor-pointer ${
                        editingSubtitleId === entry.id
                          ? 'bg-[#2a2a2a] border-blue-500'
                          : 'bg-[#0f0f0f] border-[#2a2a2a] hover:border-[#404040]'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex-shrink-0 w-8 h-8 rounded bg-[#2a2a2a] flex items-center justify-center text-xs text-gray-400">
                          {index + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <input
                              type="text"
                              value={formatTime(entry.start)}
                              onChange={(e) => {
                                const time = parseTimeInput(e.target.value);
                                if (time !== null) {
                                  updateSubtitleTime(entry.id, 'start', time);
                                }
                              }}
                              onClick={(e) => e.stopPropagation()}
                              onFocus={(e) => e.stopPropagation()}
                              className="w-16 px-1 py-0.5 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-[10px] text-gray-400 text-center focus:outline-none focus:border-blue-500"
                              placeholder="0:00"
                            />
                            <span className="text-[10px] text-gray-500">→</span>
                            <input
                              type="text"
                              value={formatTime(entry.end)}
                              onChange={(e) => {
                                const time = parseTimeInput(e.target.value);
                                if (time !== null) {
                                  updateSubtitleTime(entry.id, 'end', time);
                                }
                              }}
                              onClick={(e) => e.stopPropagation()}
                              onFocus={(e) => e.stopPropagation()}
                              className="w-16 px-1 py-0.5 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-[10px] text-gray-400 text-center focus:outline-none focus:border-blue-500"
                              placeholder="0:00"
                            />
                          </div>
                          {editingSubtitleId === entry.id ? (
                            <textarea
                              value={entry.text}
                              onChange={(e) => updateSubtitleText(entry.id, e.target.value)}
                              onBlur={() => setEditingSubtitleId(null)}
                              onClick={(e) => e.stopPropagation()}
                              onFocus={(e) => e.stopPropagation()}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setEditingSubtitleId(null);
                                }
                                // Allow Enter for line breaks, Shift+Enter to finish editing
                                if (e.key === 'Enter' && e.shiftKey) {
                                  setEditingSubtitleId(null);
                                }
                              }}
                              className="w-full px-2 py-1 bg-[#171717] border border-[#404040] rounded text-sm text-white focus:outline-none focus:border-blue-500 resize-y min-h-[2.5rem]"
                              rows={Math.max(2, entry.text.split('\n').length)}
                              autoFocus
                              placeholder="Type subtitle text. Press Enter for new line, Shift+Enter or click away to finish."
                            />
                          ) : (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingSubtitleId(entry.id);
                                setSelectedSubtitleId(entry.id);
                                handleSeek(entry.start);
                              }}
                              className={`w-full text-left text-sm transition-colors whitespace-pre-wrap ${
                                selectedSubtitleId === entry.id
                                  ? 'text-blue-400 font-medium'
                                  : 'text-white hover:text-gray-300'
                              }`}
                            >
                              {entry.text || <span className="text-gray-500 italic">Click to add subtitle text</span>}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          {/* Center Panel - Video Player */}
          <div className="flex-1 flex flex-col bg-[#0f0f0f]">
            <div 
              className="flex-1 flex items-center justify-center p-8"
              onDrop={handleDrop}
              onDragOver={handleDragOver}
            >
              <div className="w-full max-w-4xl aspect-video bg-black rounded-lg overflow-hidden border border-[#2a2a2a] relative">
                {videoUrl ? (
                  <div className="w-full h-full flex items-center justify-center overflow-hidden relative">
                    <video
                      ref={videoRef}
                      src={videoUrl}
                      className="w-full h-full object-contain transition-transform duration-200"
                      style={{ transform: `scale(${videoZoom})` }}
                      controls={false}
                    />
                    {/* Burnt-in Subtitles Overlay */}
                    {getCurrentSubtitle() && (() => {
                      const subtitle = getCurrentSubtitle()!;
                      
                      // Get container dimensions (video element)
                      const videoElement = videoRef.current;
                      // Use actual video dimensions if available, otherwise fall back to defaults
                      const containerWidth = videoElement?.clientWidth || videoElement?.videoWidth || previewVideoDimensions.width || 1920;
                      const containerHeight = videoElement?.clientHeight || videoElement?.videoHeight || previewVideoDimensions.height || 1080;
                      
                      // Ensure we have valid dimensions
                      const safeWidth = containerWidth > 0 ? containerWidth : 1920;
                      const safeHeight = containerHeight > 0 ? containerHeight : 1080;
                      const referenceHeight = previewVideoDimensions.height > 0 ? previewVideoDimensions.height : 1080;
                      
                      // Convert legacy pixel-based style to percentage-based config
                      const styleConfig: SubtitleStyleConfig = {
                        position: globalSubtitleStyle.position,
                        fontSizePercent: fontSizeToPercent(globalSubtitleStyle.fontSize, referenceHeight),
                        color: globalSubtitleStyle.color,
                        verticalMarginPercent: marginToPercent(32, referenceHeight), // 32px = bottom-8
                        maxWidthPercent: 80,
                        lineHeight: 1.4,
                        fontWeight: 'normal'
                      };
                      
                      // Get unified style for preview
                      const previewStyle = getPreviewStyle(styleConfig, safeWidth, safeHeight);
                      
                      // SRT format already has line breaks at 32 chars, preserve them
                      // If no line breaks, auto-wrap to 32 chars for display
                      const displayText = subtitle.text.includes('\n') 
                        ? subtitle.text 
                        : wrapTextToLines(subtitle.text, 32);
                      
                      return (
                        <div 
                          className="absolute flex justify-center pointer-events-none z-10 px-4"
                          style={{
                            ...previewStyle.position,
                            width: '100%'
                          }}
                        >
                          <p 
                            className="text-center whitespace-pre-wrap break-words"
                            style={{ 
                              color: previewStyle.color,
                              fontSize: previewStyle.fontSize,
                              maxWidth: previewStyle.maxWidth,
                              lineHeight: previewStyle.lineHeight,
                              fontWeight: previewStyle.fontWeight
                            }}
                          >
                            {displayText}
                          </p>
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="text-center">
                      <div className="w-20 h-20 bg-white/10 rounded-full flex items-center justify-center mx-auto mb-4">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-10 h-10 text-white">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.986V5.653z" />
                        </svg>
                      </div>
                      <p className="text-sm text-gray-400">Video Player</p>
                      <p className="text-xs text-gray-500 mt-2">Upload a video to get started</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
            {/* Playback Controls */}
            <div className="px-8 pb-6">
              <div className="flex items-center justify-center gap-4">
                <button 
                  onClick={() => {
                    const video = videoRef.current;
                    if (video && videoUrl) {
                      const newRate = Math.max(0.25, playbackRate - 0.25);
                      video.playbackRate = newRate;
                      setPlaybackRate(newRate);
                    }
                  }}
                  disabled={!videoUrl}
                  className={`p-2 hover:bg-[#2a2a2a] rounded transition-colors ${!videoUrl ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-400">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v17.25m0 0c-1.472 0-2.882.265-4.185.75M12 20.25c1.472 0 2.882.265 4.185.75M18.75 4.97A48.224 48.224 0 0012 4.5c-2.291 0-4.545.16-6.75.47m13.5 0c1.01.143 2.01.317 3 .52m-3-.52l2.62 10.726c.122.499-.106 1.028-.533 1.389a11.99 11.99 0 01-2.287.437c-.535.027-1.06.04-1.57.04-2.291 0-4.545-.16-6.75-.47m0 0A48.667 48.667 0 003 12.75c0 1.01.143 2.01.317 3M6.75 4.97l-2.62 10.726c-.122.499.106 1.028.533 1.389a11.99 11.99 0 002.287.437c.535.027 1.06.04 1.57.04 2.291 0 4.545-.16 6.75-.47m0 0A48.224 48.224 0 0118 15.75c-1.01-.143-2.01-.317-3-.52m3 .52l-2.62-10.726c-.122-.499-.106-1.028.533-1.389a11.99 11.99 0 012.287-.437c.535-.027 1.06-.04 1.57-.04 2.291 0 4.545.16 6.75.47" />
                  </svg>
                </button>
                <span className="text-sm text-gray-400 min-w-[3rem] text-center">{playbackRate.toFixed(2)}x</span>
                <button 
                  onClick={() => {
                    const video = videoRef.current;
                    if (video && videoUrl) {
                      const newRate = Math.min(2, playbackRate + 0.25);
                      video.playbackRate = newRate;
                      setPlaybackRate(newRate);
                    }
                  }}
                  disabled={!videoUrl}
                  className={`p-2 hover:bg-[#2a2a2a] rounded transition-colors ${!videoUrl ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-400">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 16.811c0 .864-.933 1.405-1.683.977l-7.108-4.062a1.125 1.125 0 010-1.953l7.108-4.062A1.125 1.125 0 0121 8.688v8.123zM11.25 16.811c0 .864-.933 1.405-1.683.977l-7.108-4.062a1.125 1.125 0 010-1.953L9.567 7.71a1.125 1.125 0 011.683.977v8.123z" />
                  </svg>
                </button>
                <button 
                  onClick={togglePlayPause}
                  disabled={!videoUrl}
                  className={`w-12 h-12 bg-white rounded-full flex items-center justify-center hover:bg-gray-100 transition-colors ${!videoUrl ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  {isPlaying ? (
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6 text-black">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25v13.5m-7.5-13.5v13.5" />
                    </svg>
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6 text-black">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.986V5.653z" />
                    </svg>
                  )}
                </button>
                <button 
                  onClick={() => {
                    const video = videoRef.current;
                    if (video && videoUrl) {
                      const selectedClip = selectedClipId ? clips.find(c => c.id === selectedClipId) : null;
                      let newTime = video.currentTime - 5;
                      
                      if (selectedClip) {
                        newTime = Math.max(selectedClip.start, newTime);
                      } else {
                        newTime = Math.max(0, newTime);
                      }
                      
                      video.currentTime = newTime;
                      setCurrentTime(newTime);
                    }
                  }}
                  disabled={!videoUrl}
                  className={`p-2 hover:bg-[#2a2a2a] rounded transition-colors ${!videoUrl ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-400">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 8.688c0-.864.933-1.405 1.683-.977l7.108 4.062a1.125 1.125 0 010 1.953l-7.108 4.062A1.125 1.125 0 013 16.81V8.688zM12.75 8.688c0-.864.933-1.405 1.683-.977l7.108 4.062a1.125 1.125 0 010 1.953l-7.108 4.062a1.125 1.125 0 01-1.683-.977V8.688z" />
                  </svg>
                </button>
                <span className="text-sm text-gray-400 min-w-[6rem] text-center">
                  {(() => {
                    const selectedClip = selectedClipId ? clips.find(c => c.id === selectedClipId) : null;
                    if (selectedClip) {
                      return `${formatTime(currentTime)} / ${formatTime(selectedClip.end)} (clip)`;
                    }
                    return `${formatTime(currentTime)} / ${formatTime(videoDuration)}`;
                  })()}
                </span>
              </div>
            </div>
          </div>

          {/* Right Panel - Editing Tools */}
          <div className="w-80 border-l border-[#2a2a2a] bg-[#171717] flex flex-col">
            <div className="p-4 border-b border-[#2a2a2a]">
              <h2 className="text-sm font-semibold text-white mb-4">Editing Tools</h2>
              <div className="space-y-3">
                {/* Aspect Ratio Switcher - only show if clip has multiple aspect ratios */}
                {availableAspectRatios.length > 1 && clipVideoS3Keys && (
                  <div>
                    <label className="text-xs text-gray-400 mb-2 block">Aspect Ratio</label>
                    <div className="flex gap-1">
                      {availableAspectRatios.map((ratio) => (
                        <button
                          key={ratio}
                          onClick={async () => {
                            if (ratio === currentAspectRatio || isLoadingAspectRatio) return;
                            
                            setIsLoadingAspectRatio(true);
                            try {
                              const s3Key = clipVideoS3Keys[ratio];
                              if (!s3Key) {
                                alert(`Video not available for ${ratio} aspect ratio`);
                                return;
                              }
                              
                              const videoUrl = await getVideoUrlFromS3(s3Key);
                              if (!videoUrl) {
                                alert(`Failed to load video for ${ratio} aspect ratio`);
                                return;
                              }
                              
                              // Download the video to create a File object
                              const response = await fetch(videoUrl);
                              const blob = await response.blob();
                              const videoFile = new File([blob], `clip_${ratio}.mp4`, { type: 'video/mp4' });
                              
                              // Update video URL and file
                              // Clean up old URL if it was a blob URL
                              if (videoUrl && videoUrl.startsWith('blob:')) {
                                URL.revokeObjectURL(videoUrl);
                              }
                              
                              setVideoUrl(videoUrl);
                              setVideoFile(videoFile);
                              setCurrentAspectRatio(ratio);
                              
                              // Preserve current time position if possible
                              const video = videoRef.current;
                              if (video && video.duration > 0) {
                                const currentTime = video.currentTime;
                                // Wait for new video to load, then seek to same position
                                const seekAfterLoad = () => {
                                  if (video.duration > 0) {
                                    video.currentTime = Math.min(currentTime, video.duration);
                                    video.removeEventListener('loadedmetadata', seekAfterLoad);
                                  }
                                };
                                video.addEventListener('loadedmetadata', seekAfterLoad);
                              }
                            } catch (error) {
                              console.error('Error switching aspect ratio:', error);
                              alert(`Failed to switch to ${ratio} aspect ratio`);
                            } finally {
                              setIsLoadingAspectRatio(false);
                            }
                          }}
                          disabled={isLoadingAspectRatio}
                          className={`flex-1 px-2 py-1.5 text-xs rounded transition-colors font-medium ${
                            currentAspectRatio === ratio
                              ? 'bg-blue-600 text-white'
                              : 'bg-[#2a2a2a] text-gray-300 hover:bg-[#404040]'
                          } ${isLoadingAspectRatio ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>
                    {isLoadingAspectRatio && (
                      <p className="text-[10px] text-gray-500 mt-1">Loading...</p>
                    )}
                  </div>
                )}
                {/* Tools Grid */}
                <div>
                  {activeTool ? (
                    <>
                      <div className="flex items-center justify-between mb-3">
                        <label className="text-xs text-gray-400">
                          {activeTool === 'trim' ? 'Trim Video' : 
                           activeTool === 'sharpen' ? 'Sharpen Video' :
                           activeTool === 'thumbnail' ? 'Generate Thumbnail' :
                           activeTool === 'auto-subs' ? 'Auto Subs' :
                           activeTool === 'resizer' ? 'Video Resizer' :
                           activeTool === 'srt' ? 'Generate .SRT' : 'Tools'}
                        </label>
                        <button
                          onClick={() => setActiveTool(null)}
                          className="text-xs text-gray-400 hover:text-white transition-colors flex items-center gap-1"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3 h-3">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
                          </svg>
                          Back
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {activeTool === 'trim' && (
                          <>
                            <button
                              onClick={() => {
                                if (clips.length > 0) {
                                  const clip = clips[0];
                                  handleTrimStart(clip.id);
                                }
                              }}
                              disabled={!videoUrl || videoDuration === 0 || clips.length === 0}
                              className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                              title="Trim Start"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                              </svg>
                              <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Trim Start</span>
                            </button>
                            <button
                              onClick={() => {
                                if (clips.length > 0) {
                                  const clip = clips[0];
                                  handleTrimEnd(clip.id);
                                }
                              }}
                              disabled={!videoUrl || videoDuration === 0 || clips.length === 0}
                              className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                              title="Trim End"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                              </svg>
                              <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Trim End</span>
                            </button>
                            <button
                              onClick={() => {
                                // TODO: Set trim points at current time
                                alert('Set trim points feature coming soon');
                              }}
                              disabled={!videoUrl || videoDuration === 0}
                              className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                              title="Set Trim Points"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                              </svg>
                              <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Set Points</span>
                            </button>
                            <button
                              onClick={() => {
                                // TODO: Clear trim points
                                alert('Clear trim points feature coming soon');
                              }}
                              disabled={!videoUrl || videoDuration === 0}
                              className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                              title="Clear Trim"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                              </svg>
                              <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Clear Trim</span>
                            </button>
                          </>
                        )}
                        {activeTool === 'sharpen' && (
                          <>
                            <button
                              onClick={() => {
                                alert('Sharpen video feature coming soon');
                              }}
                              disabled={!videoUrl || videoDuration === 0}
                              className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                              title="Apply Sharpen"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
                              </svg>
                              <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Apply</span>
                            </button>
                            <button
                              onClick={() => {
                                alert('Sharpen intensity feature coming soon');
                              }}
                              disabled={!videoUrl || videoDuration === 0}
                              className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                              title="Intensity"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281z" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              </svg>
                              <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Intensity</span>
                            </button>
                          </>
                        )}
                        {activeTool === 'thumbnail' && (
                          <>
                            <button
                              onClick={() => {
                                alert('Generate thumbnail at current time feature coming soon');
                              }}
                              disabled={!videoUrl || videoDuration === 0}
                              className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                              title="At Current Time"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                              <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">At Current</span>
                            </button>
                            <button
                              onClick={() => {
                                alert('Generate thumbnail at middle feature coming soon');
                              }}
                              disabled={!videoUrl || videoDuration === 0}
                              className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                              title="At Middle"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
                              </svg>
                              <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">At Middle</span>
                            </button>
                            <button
                              onClick={() => {
                                alert('Custom timestamp feature coming soon');
                              }}
                              disabled={!videoUrl || videoDuration === 0}
                              className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                              title="Custom Time"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                              <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Custom Time</span>
                            </button>
                          </>
                        )}
                        {activeTool === 'auto-subs' && (
                          <>
                            <button
                              onClick={() => {
                                if (clips.length > 0) {
                                  const clip = clips[0];
                                  generateSrtWithWhisper(clip.start, clip.end);
                                } else if (videoDuration > 0) {
                                  generateSrtWithWhisper(0, videoDuration);
                                }
                              }}
                              disabled={!videoUrl || videoDuration === 0 || isGeneratingSrt}
                              className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                              title="Generate Auto"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 18v-5.25m0 0a6.01 6.01 0 001.5-.189m-1.5.189a6.01 6.01 0 01-1.5-.189m3.75 7.378a12.06 12.06 0 01-4.5 0m4.5 0a12.05 12.05 0 003.5-.655M8.25 19.44l1.5-1.5m0 0l3-3m-3 3l-3-3m9 0V9.75m0 0a6.01 6.01 0 00-1.5-.189m1.5.189a6.01 6.01 0 01-1.5-.189" />
                              </svg>
                              <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Generate</span>
                            </button>
                            <button
                              onClick={() => {
                                alert('Auto subs settings feature coming soon');
                              }}
                              disabled={!videoUrl || videoDuration === 0}
                              className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                              title="Settings"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281z" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              </svg>
                              <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Settings</span>
                            </button>
                          </>
                        )}
                        {activeTool === 'resizer' && (
                          <>
                            {/* 9x16 (Vertical/Portrait) */}
                            <button
                              onClick={() => {
                                alert('Resize to 9x16 feature coming soon');
                              }}
                              disabled={!videoUrl || videoDuration === 0}
                              className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                              title="9x16 (Portrait)"
                            >
                              <span className="text-xs text-gray-300 group-hover:text-white font-medium">9x16</span>
                              <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Portrait</span>
                            </button>
                            
                            {/* 1x1 (Square) */}
                            <button
                              onClick={() => {
                                alert('Resize to 1x1 feature coming soon');
                              }}
                              disabled={!videoUrl || videoDuration === 0}
                              className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                              title="1x1 (Square)"
                            >
                              <span className="text-xs text-gray-300 group-hover:text-white font-medium">1x1</span>
                              <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Square</span>
                            </button>
                            
                            {/* 4x5 */}
                            <button
                              onClick={() => {
                                alert('Resize to 4x5 feature coming soon');
                              }}
                              disabled={!videoUrl || videoDuration === 0}
                              className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                              title="4x5"
                            >
                              <span className="text-xs text-gray-300 group-hover:text-white font-medium">4x5</span>
                              <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">4:5 Ratio</span>
                            </button>
                            
                            {/* Custom */}
                            <button
                              onClick={() => {
                                setShowCustomResize(true);
                              }}
                              disabled={!videoUrl || videoDuration === 0}
                              className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                              title="Custom Size"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                              </svg>
                              <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Custom</span>
                            </button>
                          </>
                        )}
                        {activeTool === 'srt' && (
                          <>
                            <button
                              onClick={() => {
                                if (clips.length > 0) {
                                  const clip = clips[0];
                                  generateSrtWithWhisper(clip.start, clip.end);
                                } else if (videoDuration > 0) {
                                  generateSrtWithWhisper(0, videoDuration);
                                }
                              }}
                              disabled={!videoUrl || videoDuration === 0 || isGeneratingSrt}
                              className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                              title="Generate .SRT"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                              </svg>
                              <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Generate</span>
                            </button>
                            <button
                              onClick={() => {
                                if (srtContent) {
                                  const blob = new Blob([srtContent], { type: 'text/plain' });
                                  const url = URL.createObjectURL(blob);
                                  const a = document.createElement('a');
                                  a.href = url;
                                  a.download = 'subtitles.srt';
                                  document.body.appendChild(a);
                                  a.click();
                                  document.body.removeChild(a);
                                  URL.revokeObjectURL(url);
                                }
                              }}
                              disabled={!srtContent}
                              className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                              title="Download .SRT"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5m0 0l-4.5 4.5m4.5-4.5l4.5 4.5" />
                              </svg>
                              <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Download</span>
                            </button>
                          </>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <label className="text-xs text-gray-400 mb-3 block">Tools</label>
                      <div className="grid grid-cols-2 gap-2">
                        {/* Generate .SRT */}
                        <button
                          onClick={() => setActiveTool('srt')}
                          disabled={!videoUrl || videoDuration === 0}
                          className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                          title="Generate .SRT"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                          </svg>
                          <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Generate .SRT</span>
                        </button>

                        {/* Sharpen video */}
                        <button
                          onClick={() => setActiveTool('sharpen')}
                          disabled={!videoUrl || videoDuration === 0}
                          className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                          title="Sharpen video"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" />
                          </svg>
                          <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Sharpen video</span>
                        </button>

                        {/* Generate thumbnail */}
                        <button
                          onClick={() => setActiveTool('thumbnail')}
                          disabled={!videoUrl || videoDuration === 0}
                          className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                          title="Generate thumbnail"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                            <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
                          </svg>
                          <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Generate thumbnail</span>
                        </button>

                        {/* Auto Subs */}
                        <button
                          onClick={() => setActiveTool('auto-subs')}
                          disabled={!videoUrl || videoDuration === 0}
                          className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                          title="Auto Subs"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                          </svg>
                          <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Auto Subs</span>
                        </button>

                        {/* Video resizer */}
                        <button
                          onClick={() => setActiveTool('resizer')}
                          disabled={!videoUrl || videoDuration === 0}
                          className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                          title="Video resizer"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                          </svg>
                          <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Video resizer</span>
                        </button>

                        {/* Trim video */}
                        <button
                          onClick={() => setActiveTool('trim')}
                          disabled={!videoUrl || videoDuration === 0}
                          className="aspect-square bg-[#0f0f0f] hover:bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                          title="Trim video"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-300 group-hover:text-white">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
                          </svg>
                          <span className="text-[10px] text-gray-400 group-hover:text-gray-300 text-center px-1">Trim video</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
                {selectedClipId && (() => {
                  const selectedClip = clips.find(c => c.id === selectedClipId);
                  if (!selectedClip) return null;
                  return (
                    <div className="pt-3 border-t border-[#2a2a2a]">
                      <label className="text-xs text-gray-400 mb-2 block">Trim Clip</label>
                      <div className="space-y-2">
                        <button
                          onClick={() => handleTrimStart(selectedClip.id)}
                          className="w-full text-xs px-3 py-2 bg-[#2a2a2a] hover:bg-[#404040] text-gray-300 rounded transition-colors"
                        >
                          Trim Start
                        </button>
                        <button
                          onClick={() => handleTrimEnd(selectedClip.id)}
                          className="w-full text-xs px-3 py-2 bg-[#2a2a2a] hover:bg-[#404040] text-gray-300 rounded transition-colors"
                        >
                          Trim End
                        </button>
                        {trimmingClipId === selectedClip.id && trimType && (
                          <div className="mt-2 p-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded">
                            <div className="text-xs text-gray-400 mb-2">
                              Enter new {trimType === 'start' ? 'start' : 'end'} time (MM:SS or HH:MM:SS):
                            </div>
                            <div className="flex gap-2 mb-2">
                              <input
                                type="text"
                                value={trimTimeInput}
                                onChange={(e) => setTrimTimeInput(e.target.value)}
                                placeholder={trimType === 'start' ? formatTime(selectedClip.start) : formatTime(selectedClip.end)}
                                className="flex-1 px-2 py-1 bg-[#2a2a2a] border border-[#404040] rounded text-xs text-white focus:outline-none focus:border-blue-500"
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    handleApplyTrim();
                                  } else if (e.key === 'Escape') {
                                    handleCancelTrim();
                                  }
                                }}
                                autoFocus
                              />
                            </div>
                            <div className="flex gap-2">
                              <button
                                onClick={handleApplyTrim}
                                className="flex-1 px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white text-xs rounded transition-colors"
                              >
                                Apply
                              </button>
                              <button
                                onClick={handleCancelTrim}
                                className="flex-1 px-2 py-1 bg-[#2a2a2a] hover:bg-[#404040] text-gray-300 text-xs rounded transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                            <div className="text-[10px] text-gray-500 mt-2">
                              Current: {trimType === 'start' ? formatTime(selectedClip.start) : formatTime(selectedClip.end)}
                            </div>
                            <button
                              onClick={() => {
                                setTrimTimeInput(formatTime(currentTime));
                              }}
                              className="text-[10px] text-blue-400 hover:text-blue-300 mt-1"
                            >
                              Use current playhead time
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Panel - Timeline */}
        <div className="h-64 border-t border-[#2a2a2a] bg-[#171717] overflow-hidden flex flex-col">
          <div className="px-6 py-3 border-b border-[#2a2a2a] flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="text-xs text-gray-400">Timeline</div>
            </div>
          </div>
          <div className="flex-1 overflow-x-auto px-6 py-4 [&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar-track]:bg-[#0f0f0f] [&::-webkit-scrollbar-thumb]:bg-[#2a2a2a] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:hover:bg-[#404040]" ref={timelineRef} onClick={handleTimelineClick}>
            {videoDuration > 0 ? (
              <div className="relative h-full" style={{ minWidth: `${videoDuration * 100}px` }}>
                {/* Frame markers background */}
                <div className="absolute top-0 left-0 right-0 h-full">
                  {(() => {
                    const fps = 24;
                    const frameTime = 1 / fps;
                    const totalFrames = Math.ceil(videoDuration * fps);
                    const markers: JSX.Element[] = [];
                    
                    // Major markers (every second) - full height
                    for (let i = 0; i <= Math.ceil(videoDuration); i++) {
                      const time = i;
                      const leftPercent = (time / videoDuration) * 100;
                      markers.push(
                        <div key={`major-${i}`} className="absolute top-0 bottom-0" style={{ left: `${leftPercent}%` }}>
                          <div className="w-px h-full bg-[#2a2a2a]"></div>
                        </div>
                      );
                    }
                    
                    // Minor markers (every frame)
                    for (let frame = 0; frame <= totalFrames; frame++) {
                      const time = frame * frameTime;
                      if (time > videoDuration) break;
                      const leftPercent = (time / videoDuration) * 100;
                      const isSecond = frame % fps === 0;
                      const isHalfSecond = frame % (fps / 2) === 0;
                      
                      if (!isSecond) {
                        markers.push(
                          <div key={`frame-${frame}`} className="absolute top-0" style={{ left: `${leftPercent}%` }}>
                            <div className={`w-px ${isHalfSecond ? 'h-8 bg-[#1a1a1a]' : 'h-4 bg-[#0f0f0f]'}`}></div>
                          </div>
                        );
                      }
                    }
                    
                    return markers;
                  })()}
                </div>
                
                {/* Time labels */}
                <div className="absolute top-0 left-0 right-0 h-8 flex items-end pb-1">
                  {Array.from({ length: Math.ceil(videoDuration) + 1 }).map((_, i) => {
                    const time = i;
                    if (time > videoDuration) return null;
                    return (
                      <div key={i} className="absolute" style={{ left: `${(time / videoDuration) * 100}%`, transform: 'translateX(-50%)' }}>
                        <span className="text-[10px] text-gray-500 font-mono whitespace-nowrap">{formatTime(time)}</span>
                      </div>
                    );
                  })}
                </div>
                
                {/* Video track with clips */}
                <div className="absolute top-8 left-0 right-0 h-16">
                  {clips.map((clip) => {
                    const { left, width } = getClipPosition(clip);
                    return (
                      <div
                        key={clip.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedClipId(clip.id);
                          handleSeek(clip.start);
                          // Ensure video is within clip bounds
                          const video = videoRef.current;
                          if (video && videoUrl) {
                            if (video.currentTime < clip.start || video.currentTime > clip.end) {
                              video.currentTime = clip.start;
                              setCurrentTime(clip.start);
                            }
                          }
                        }}
                        className={`absolute h-full rounded border-2 cursor-pointer transition-colors ${
                          selectedClipId === clip.id
                            ? 'bg-blue-500/20 border-blue-500'
                            : 'bg-[#2a2a2a] border-[#404040] hover:border-[#505050]'
                        }`}
                        style={{ left: `${left}px`, width: `${width}px` }}
                      >
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="text-[10px] text-white truncate px-1">{clip.name}</span>
                        </div>
                      </div>
                    );
                  })}
                  
                  {/* Playhead indicator - frame-accurate */}
                  <div
                    className="absolute top-0 bottom-0 w-px bg-white z-20 pointer-events-none shadow-lg"
                    style={{ 
                      left: `${(currentTime / videoDuration) * 100}%`,
                      boxShadow: '0 0 4px rgba(255, 255, 255, 0.5)'
                    }}
                  >
                    {/* Playhead handle */}
                    <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-3 h-3 bg-white rounded-sm border border-gray-400 shadow-md"></div>
                    {/* Playhead line */}
                    <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-white"></div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center h-full">
                <p className="text-sm text-gray-400">Upload a video to see the timeline</p>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Clip Browser Modal */}
      {showClipBrowser && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
          <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg w-full max-w-4xl max-h-[80vh] flex flex-col">
            <div className="p-4 border-b border-[#2a2a2a] flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">Select Clip from DAM</h2>
              <button
                onClick={() => setShowClipBrowser(false)}
                className="text-gray-400 hover:text-white transition-colors"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-4 border-b border-[#2a2a2a]">
              <input
                type="text"
                placeholder="Search clips by title, movie, or tags..."
                value={clipSearchQuery}
                onChange={(e) => setClipSearchQuery(e.target.value)}
                className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#404040]"
              />
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {isLoadingClips ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-gray-400">Loading clips...</div>
                </div>
              ) : filteredDAMClips.length === 0 ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-gray-400">No clips found</div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredDAMClips.map((clip) => (
                    <button
                      key={`${clip.contentId}-${clip.id}`}
                      onClick={() => handleSelectClipFromDAM(clip)}
                      disabled={isLoadingClips}
                      className="bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg p-4 text-left hover:border-[#404040] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <div className="aspect-video bg-gradient-to-br from-[#2a2a2a] to-[#1a1a1a] rounded mb-3 flex items-center justify-center">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-12 h-12 text-gray-600">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.986V5.653z" />
                        </svg>
                      </div>
                      <h3 className="text-sm font-medium text-white mb-1">{clip.title}</h3>
                      <p className="text-xs text-gray-400 mb-2">{clip.movieTitle}</p>
                      <div className="flex items-center gap-2 text-xs text-gray-500">
                        <span>{clip.startTime}</span>
                        <span>-</span>
                        <span>{clip.endTime}</span>
                        <span className="ml-auto">{clip.duration}</span>
                      </div>
                      {clip.tags && clip.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {clip.tags.slice(0, 3).map((tag, idx) => (
                            <span key={idx} className="text-[10px] px-1.5 py-0.5 bg-[#2a2a2a] text-gray-400 rounded">
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
          <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg w-full max-w-md">
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 bg-red-500/20 rounded-full flex items-center justify-center">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6 text-red-400">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-white">Delete Video?</h3>
                  <p className="text-sm text-gray-400">This will remove the video from the timeline</p>
                </div>
              </div>
              <p className="text-sm text-gray-300 mb-6">
                Are you sure you want to delete the current video? This will reset the timeline and remove all clips, subtitles, and editing progress. This action cannot be undone.
              </p>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="flex-1 px-4 py-2 bg-[#2a2a2a] hover:bg-[#404040] text-white text-sm rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteVideo}
                  className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm rounded-lg transition-colors font-medium"
                >
                  Yes, Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Custom Resize Modal */}
      {showCustomResize && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
          <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg w-full max-w-md">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-white">Custom Video Size</h3>
                <button
                  onClick={() => {
                    setShowCustomResize(false);
                    setCustomWidth('');
                    setCustomHeight('');
                  }}
                  className="text-gray-400 hover:text-white transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <p className="text-sm text-gray-400 mb-4">
                Enter custom dimensions for the video resize
              </p>
              <div className="space-y-4">
                <div>
                  <label className="text-xs text-gray-400 mb-2 block">Width (px)</label>
                  <input
                    type="number"
                    value={customWidth}
                    onChange={(e) => setCustomWidth(e.target.value)}
                    placeholder="e.g., 1920"
                    className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white text-sm focus:outline-none focus:border-[#404040]"
                    min="1"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-400 mb-2 block">Height (px)</label>
                  <input
                    type="number"
                    value={customHeight}
                    onChange={(e) => setCustomHeight(e.target.value)}
                    placeholder="e.g., 1080"
                    className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-white text-sm focus:outline-none focus:border-[#404040]"
                    min="1"
                  />
                </div>
                <div className="flex items-center gap-3 pt-2">
                  <button
                    onClick={() => {
                      setShowCustomResize(false);
                      setCustomWidth('');
                      setCustomHeight('');
                    }}
                    className="flex-1 px-4 py-2 bg-[#2a2a2a] hover:bg-[#404040] text-white text-sm rounded-lg transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      if (customWidth && customHeight) {
                        const width = parseInt(customWidth);
                        const height = parseInt(customHeight);
                        if (width > 0 && height > 0) {
                          alert(`Resize to ${width}x${height} feature coming soon`);
                          setShowCustomResize(false);
                          setCustomWidth('');
                          setCustomHeight('');
                        } else {
                          alert('Please enter valid dimensions');
                        }
                      } else {
                        alert('Please enter both width and height');
                      }
                    }}
                    disabled={!customWidth || !customHeight}
                    className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded-lg transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Resize
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Leave Warning Modal */}
      {showLeaveWarning && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
          <div className="bg-[#171717] border border-[#2a2a2a] rounded-lg w-full max-w-md">
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 bg-yellow-500/20 rounded-full flex items-center justify-center">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6 text-yellow-400">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-white">Unsaved Changes</h3>
                  <p className="text-sm text-gray-400">You have unsaved work</p>
                </div>
              </div>
              <p className="text-sm text-gray-300 mb-6">
                If you leave now, all your work will be erased. This includes your video, subtitles, clips, and all editing progress. This action cannot be undone.
              </p>
              <div className="flex items-center gap-3">
                <button
                  onClick={handleCancelLeave}
                  className="flex-1 px-4 py-2 bg-[#2a2a2a] hover:bg-[#404040] text-white text-sm rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmLeave}
                  className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm rounded-lg transition-colors font-medium"
                >
                  Yes, Leave
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
