'use client';

import { useState, useEffect } from 'react';
import { getVideoFile, getTranscript, storeTranscript } from '@/lib/uploadContent';

interface VideoToolsPanelProps {
  type: 'movie' | 'clip';
  availableAspectRatios?: ('16:9' | '9:16' | '1:1')[];
  selectedAspectRatio?: '16:9' | '9:16' | '1:1';
  onAspectRatioChange?: (ratio: '16:9' | '9:16' | '1:1') => void;
  onPreviewChange?: (preview: { start: string; end: string; aspectRatio: '16:9' | '9:16' | '1:1' } | null) => void;
  onSubtitlesChange?: (settings: {
    enabled: boolean;
    position: 'bottom' | 'top' | 'center';
    style: 'default' | 'bold' | 'outline';
    fontSize: 'small' | 'medium' | 'large';
    animation: 'none' | 'fade' | 'slide' | 'typewriter';
    fontFamily: 'default' | 'sans' | 'serif' | 'mono';
    height: number;
    strokeWidth: number;
    strokeColor: string;
    textColor: string;
    backgroundColor: string;
    backgroundOpacity: number;
  } | null) => void;
  tags?: string[];
  description?: string;
  contentId?: string; // ID of the content (for fetching video file from IndexedDB)
  videoFile?: File; // Optional: direct video file reference
  videoRef?: React.RefObject<HTMLVideoElement>; // Video element ref for seeking
}

export default function VideoToolsPanel({ type, availableAspectRatios, selectedAspectRatio, onAspectRatioChange, onPreviewChange, onSubtitlesChange, tags, description, contentId, videoFile, videoRef }: VideoToolsPanelProps) {
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [timestampCuts, setTimestampCuts] = useState<Array<{ 
    id: string; 
    start: string; 
    end: string;
    selectedSizes: ('16:9' | '9:16' | '1:1')[];
    previewSize?: '16:9' | '9:16' | '1:1';
  }>>([{ id: '1', start: '', end: '', selectedSizes: [] }]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Array<{ time: string; text: string }>>([]);
  const [showTranscript, setShowTranscript] = useState(false);
  const [transcriptEntries, setTranscriptEntries] = useState<Array<{ start: number; end: number; text: string; timeString: string; rawText: string }>>([]);
  const [autoSubtitlesEnabled, setAutoSubtitlesEnabled] = useState(false);
  const [subtitlePosition, setSubtitlePosition] = useState<'bottom' | 'top' | 'center'>('bottom');
  const [subtitleStyle, setSubtitleStyle] = useState<'default' | 'bold' | 'outline'>('default');
  const [subtitleFontSize, setSubtitleFontSize] = useState<'small' | 'medium' | 'large'>('medium');
  const [subtitleAnimation, setSubtitleAnimation] = useState<'none' | 'fade' | 'slide' | 'typewriter'>('fade');
  const [subtitleFontFamily, setSubtitleFontFamily] = useState<'default' | 'sans' | 'serif' | 'mono'>('default');
  const [subtitleHeight, setSubtitleHeight] = useState<number>(50); // Percentage from bottom
  const [subtitleStrokeWidth, setSubtitleStrokeWidth] = useState<number>(2);
  const [subtitleStrokeColor, setSubtitleStrokeColor] = useState<string>('#000000');
  const [subtitleTextColor, setSubtitleTextColor] = useState<string>('#FFFFFF');
  const [subtitleBackgroundColor, setSubtitleBackgroundColor] = useState<string>('#000000');
  const [subtitleBackgroundOpacity, setSubtitleBackgroundOpacity] = useState<number>(0);
  const [isGeneratingSubtitles, setIsGeneratingSubtitles] = useState(false);
  const [hasTranscript, setHasTranscript] = useState(false);
  const [aiClipCount, setAiClipCount] = useState('3');
  const [aiClips, setAiClips] = useState<Array<{ 
    start: string; 
    end: string; 
    score: number;
    selectedSizes: ('16:9' | '9:16' | '1:1')[];
    previewSize?: '16:9' | '9:16' | '1:1';
  }>>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [previewedAiClipIndex, setPreviewedAiClipIndex] = useState<number | null>(null);
  const [resizerSelectedSizes, setResizerSelectedSizes] = useState<('16:9' | '9:16' | '1:1')[]>([]);
  const [resizerPreviewSize, setResizerPreviewSize] = useState<'16:9' | '9:16' | '1:1' | undefined>(undefined);

  // Parse SRT format to subtitle entries
  const parseSRT = (srtText: string): Array<{ start: number; end: number; text: string; timeString: string; rawText: string }> => {
    const entries: Array<{ start: number; end: number; text: string; timeString: string; rawText: string }> = [];
    const blocks = srtText.trim().split(/\n\s*\n/);
    
    for (const block of blocks) {
      const lines = block.trim().split('\n');
      if (lines.length < 3) continue;
      
      // Parse timecode (format: HH:MM:SS,mmm --> HH:MM:SS,mmm)
      const timecode = lines[1];
      const match = timecode.match(/(\d{2}):(\d{2}):(\d{2}),(\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2}),(\d{3})/);
      if (!match) continue;
      
      const startTime = 
        parseInt(match[1]) * 3600 + 
        parseInt(match[2]) * 60 + 
        parseInt(match[3]) + 
        parseInt(match[4]) / 1000;
      
      const endTime = 
        parseInt(match[5]) * 3600 + 
        parseInt(match[6]) * 60 + 
        parseInt(match[7]) + 
        parseInt(match[8]) / 1000;
      
      // Get subtitle text (lines 2 onwards) - preserve line breaks
      const rawText = lines.slice(2).join('\n').trim();
      const text = rawText.replace(/\n/g, ' '); // For search, use single line
      
      // Format time string for display (HH:MM:SS or MM:SS)
      const hours = parseInt(match[1]);
      const minutes = parseInt(match[2]);
      const seconds = parseInt(match[3]);
      const timeString = hours > 0 
        ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
        : `${minutes}:${String(seconds).padStart(2, '0')}`;
      
      if (rawText) {
        entries.push({ start: startTime, end: endTime, text, timeString, rawText });
      }
    }
    
    return entries;
  };

  // Check if transcript exists and load it when contentId changes
  useEffect(() => {
    const loadTranscript = async () => {
      if (contentId) {
        // First check mock transcripts for mock movies
        if (!contentId.startsWith('uploaded-')) {
          try {
            const { mockTranscripts } = await import('@/data/mockTranscripts');
            const mockTranscript = mockTranscripts[contentId];
            if (mockTranscript) {
              // Convert mock transcript (words array) to transcriptEntries format
              const entries: Array<{ start: number; end: number; text: string; timeString: string; rawText: string }> = [];
              
              if (mockTranscript.words && Array.isArray(mockTranscript.words)) {
                // Group words into segments (similar to SRT entries)
                let currentSegment: any[] = [];
                let segmentStart = 0;
                
                for (let i = 0; i < mockTranscript.words.length; i++) {
                  const word = mockTranscript.words[i];
                  if (currentSegment.length === 0) {
                    segmentStart = word.start || 0;
                  }
                  currentSegment.push(word);
                  
                  // Create entry every ~5 seconds or at punctuation
                  const shouldBreak = 
                    (word.end - segmentStart) >= 5 ||
                    (word.word && /[.!?]/.test(word.word)) ||
                    i === mockTranscript.words.length - 1;
                  
                  if (shouldBreak && currentSegment.length > 0) {
                    const segmentEnd = word.end || segmentStart + 5;
                    const text = currentSegment.map((w: any) => w.word || '').join(' ');
                    const startSeconds = segmentStart;
                    const endSeconds = segmentEnd;
                    
                    const hours = Math.floor(startSeconds / 3600);
                    const minutes = Math.floor((startSeconds % 3600) / 60);
                    const secs = Math.floor(startSeconds % 60);
                    const timeString = hours > 0 
                      ? `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
                      : `${minutes}:${secs.toString().padStart(2, '0')}`;
                    
                    entries.push({
                      start: startSeconds,
                      end: endSeconds,
                      text: text.trim(),
                      timeString,
                      rawText: text.trim(),
                    });
                    
                    currentSegment = [];
                  }
                }
              }
              
              if (entries.length > 0) {
                setHasTranscript(true);
                setTranscriptEntries(entries);
                console.log('✅ Loaded mock transcript:', entries.length, 'entries');
                return;
              }
            }
          } catch (error) {
            console.log('No mock transcript found or error loading:', error);
          }
        }
        
        // For clips, try both base ID (without aspect ratio) and with aspect ratio
        // since older transcripts might have been stored with aspect ratio
        let transcriptContentIds: string[] = [contentId];
        if (type === 'clip' && contentId) {
          // Remove aspect ratio suffix (e.g., "-16:9", "-9:16", "-1:1")
          const baseId = contentId.replace(/-(16:9|9:16|1:1)$/, '');
          transcriptContentIds = [baseId, contentId]; // Try base first, then with aspect ratio
          console.log('Loading transcript for clip, trying IDs:', transcriptContentIds);
        } else {
          console.log('Loading transcript for contentId:', contentId);
        }
        
        let transcript = null;
        for (const id of transcriptContentIds) {
          transcript = await getTranscript(id);
          if (transcript && transcript.srt) {
            console.log('✅ Found transcript with ID:', id);
            break;
          }
        }
        
        if (transcript && transcript.srt) {
          setHasTranscript(true);
          const parsed = parseSRT(transcript.srt);
          setTranscriptEntries(parsed);
          console.log('✅ Loaded transcript:', parsed.length, 'entries');
        } else {
          console.log('❌ No transcript found or SRT is empty');
          setHasTranscript(false);
          setTranscriptEntries([]);
        }
      } else {
        console.log('No contentId provided');
        setHasTranscript(false);
        setTranscriptEntries([]);
      }
    };
    loadTranscript();
  }, [contentId, type]);

  // Generate subtitles using Whisper API
  const handleGenerateSubtitles = async () => {
    if (!contentId) {
      alert('No video file available for transcription');
      return;
    }

    setIsGeneratingSubtitles(true);
    try {
      // Get video file from IndexedDB
      const videoFile = await getVideoFile(contentId);
      if (!videoFile) {
        alert('Could not retrieve video file. Please ensure the video is uploaded.');
        setIsGeneratingSubtitles(false);
        return;
      }

      console.log('Generating subtitles for:', videoFile.name, 'Size:', (videoFile.size / (1024 * 1024)).toFixed(2), 'MB');

      // Create FormData to send to transcription API
      const formData = new FormData();
      formData.append('videoFile', videoFile);

      // Call transcription API
      const response = await fetch('/api/transcribe', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to generate subtitles');
      }

      const result = await response.json();
      console.log('Subtitles generated successfully');

      // Store transcript in IndexedDB
      // For clips, store with base clip ID (without aspect ratio) since audio is the same for all aspect ratios
      // This way, one transcript works for all aspect ratios (16:9, 9:16, 1:1) of the same clip
      // For movies, use the contentId as-is
      if (result.srt && result.transcript) {
        // Extract base clip ID if this is a clip (remove aspect ratio suffix)
        let transcriptContentId = contentId;
        if (type === 'clip' && contentId) {
          // Remove aspect ratio suffix (e.g., "-16:9", "-9:16", "-1:1")
          transcriptContentId = contentId.replace(/-(16:9|9:16|1:1)$/, '');
          console.log('💾 Storing transcript for clip with base ID:', transcriptContentId, '(original:', contentId, ')');
          console.log('   This transcript will be shared across all aspect ratios for this clip');
        }
        await storeTranscript(transcriptContentId, result.srt, result.transcript);
        
        // Immediately parse and display the transcript
        const parsed = parseSRT(result.srt);
        setTranscriptEntries(parsed);
        setHasTranscript(true);
        console.log('✅ Transcript stored and parsed:', parsed.length, 'entries');
        alert('Subtitles generated successfully!');
      } else {
        throw new Error('Invalid response from transcription API');
      }
    } catch (error) {
      console.error('Error generating subtitles:', error);
      alert(`Failed to generate subtitles: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setIsGeneratingSubtitles(false);
    }
  };

  const handleAddCut = () => {
    const newId = String(Date.now());
    setTimestampCuts([...timestampCuts, { id: newId, start: '', end: '', selectedSizes: [] }]);
  };

  const handleRemoveCut = (id: string) => {
    if (timestampCuts.length > 1) {
      setTimestampCuts(timestampCuts.filter(cut => cut.id !== id));
    }
  };

  const handleUpdateCut = (id: string, field: 'start' | 'end', value: string) => {
    setTimestampCuts(timestampCuts.map(cut => 
      cut.id === id ? { ...cut, [field]: value } : cut
    ));
  };

  const handleToggleSize = (cutId: string, size: '16:9' | '9:16' | '1:1') => {
    setTimestampCuts(timestampCuts.map(cut => {
      if (cut.id === cutId) {
        const isSelected = cut.selectedSizes.includes(size);
        const newSizes = isSelected 
          ? cut.selectedSizes.filter(s => s !== size)
          : [...cut.selectedSizes, size];
        
        // If selecting a size, automatically preview it (if timestamps are filled)
        if (!isSelected && cut.start && cut.end) {
          onPreviewChange?.({ start: cut.start, end: cut.end, aspectRatio: size });
          return {
            ...cut,
            selectedSizes: newSizes,
            previewSize: size
          };
        }
        
        // If deselecting and only one size remains, automatically preview that one
        if (isSelected && newSizes.length === 1 && cut.start && cut.end) {
          onPreviewChange?.({ start: cut.start, end: cut.end, aspectRatio: newSizes[0] });
          return {
            ...cut,
            selectedSizes: newSizes,
            previewSize: newSizes[0]
          };
        }
        
        // If deselecting the currently previewed size and multiple sizes remain, preview the first remaining
        if (isSelected && cut.previewSize === size && newSizes.length > 0 && cut.start && cut.end) {
          onPreviewChange?.({ start: cut.start, end: cut.end, aspectRatio: newSizes[0] });
          return {
            ...cut,
            selectedSizes: newSizes,
            previewSize: newSizes[0]
          };
        }
        
        // If no sizes are selected, clear preview
        if (newSizes.length === 0) {
          onPreviewChange?.(null);
          return {
            ...cut,
            selectedSizes: newSizes,
            previewSize: undefined
          };
        }
        
        return {
          ...cut,
          selectedSizes: newSizes,
          previewSize: cut.previewSize
        };
      }
      return cut;
    }));
  };

  const handleSetPreviewSize = (cutId: string, size: '16:9' | '9:16' | '1:1') => {
    const updatedCuts = timestampCuts.map(cut => 
      cut.id === cutId ? { ...cut, previewSize: size } : cut
    );
    setTimestampCuts(updatedCuts);
    
    // Send preview to parent to update video player
    const cut = updatedCuts.find(c => c.id === cutId);
    if (cut && cut.start && cut.end) {
      onPreviewChange?.({ start: cut.start, end: cut.end, aspectRatio: size });
    }
  };

  const [exportingCut, setExportingCut] = useState<string | null>(null);
  const [exportingResize, setExportingResize] = useState<boolean>(false);

  const handleExportCut = async (cutId: string, size: '16:9' | '9:16' | '1:1') => {
    const cut = timestampCuts.find(c => c.id === cutId);
    if (!cut || !cut.start || !cut.end) {
      alert('Please enter start and end times for the cut');
      return;
    }

    setExportingCut(cutId);

    try {
      // Get video file
      let file: File | null = null;
      if (videoFile) {
        file = videoFile;
      } else if (contentId) {
        file = await getVideoFile(contentId);
      }

      if (!file) {
        alert('Video file not found. Please ensure the video is uploaded.');
        setExportingCut(null);
        return;
      }

      // Validate file
      if (file.size === 0) {
        alert('Video file is empty. Please upload a valid video file.');
        setExportingCut(null);
        return;
      }

      console.log(`Exporting cut: ${cut.start} to ${cut.end}, size: ${size}, file: ${file.name} (${file.size} bytes)`);

      // Prepare form data
      const formData = new FormData();
      formData.append('videoFile', file, file.name || 'video.mp4');
      formData.append('startTime', cut.start);
      formData.append('endTime', cut.end);
      formData.append('aspectRatio', size);

      // Call API
      console.log('Calling /api/video/cut...');
      let response: Response;
      try {
        response = await fetch('/api/video/cut', {
          method: 'POST',
          body: formData,
        });
      } catch (fetchError) {
        console.error('Network error:', fetchError);
        setExportingCut(null);
        throw new Error('Failed to connect to server. Please ensure the development server is running.');
      }

      console.log(`Response status: ${response.status}, ok: ${response.ok}`);
      console.log(`Response headers:`, Object.fromEntries(response.headers.entries()));

      if (!response.ok) {
        // Try to get error message
        let errorMsg = 'Failed to export cut';
        try {
          const error = await response.json();
          errorMsg = error.details || error.error || errorMsg;
          const stderr = error.stderr ? `\n\nFFmpeg output:\n${error.stderr}` : '';
          errorMsg = `${errorMsg}${stderr}`;
        } catch (e) {
          errorMsg = `HTTP ${response.status}: ${response.statusText}`;
        }
        throw new Error(errorMsg);
      }

      // Check if response is actually a video file
      const contentType = response.headers.get('content-type');
      console.log(`Content-Type: ${contentType}`);
      
      if (!contentType || !contentType.includes('video')) {
        // Might be an error JSON instead
        const text = await response.text();
        console.error('Unexpected response:', text);
        try {
          const error = JSON.parse(text);
          throw new Error(error.details || error.error || 'Server returned an error instead of video file');
        } catch (e) {
          throw new Error('Server did not return a video file. Check server logs for details.');
        }
      }

      // Download the file directly to your Downloads folder
      const blob = await response.blob();
      console.log(`Blob created: ${blob.size} bytes, type: ${blob.type}`);
      
      if (blob.size === 0) {
        throw new Error('Downloaded file is empty. The video processing may have failed.');
      }
      
      const fileName = `cut_${cut.start.replace(/:/g, '-')}_to_${cut.end.replace(/:/g, '-')}_${size}.mp4`;
      
      // Create download link and trigger download
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName; // This tells the browser to download, not navigate
      link.setAttribute('download', fileName); // Ensure download attribute is set
      link.style.display = 'none';
      link.style.visibility = 'hidden';
      
      // Append to body, click, then remove
      document.body.appendChild(link);
      
      // Trigger the download
      link.click();
      
      // Clean up after download starts (give it time to initiate)
      setTimeout(() => {
        if (document.body.contains(link)) {
          document.body.removeChild(link);
        }
        window.URL.revokeObjectURL(url);
      }, 1000);
      
      console.log(`✅ Download started: ${fileName} (${blob.size} bytes) - File will be saved to your Downloads folder`);
    } catch (error) {
      console.error('Error exporting cut:', error);
      alert(error instanceof Error ? error.message : 'Failed to export cut. Please try again.');
    } finally {
      setExportingCut(null);
    }
  };

  const handleExportAllCuts = async () => {
    const validCuts = timestampCuts.filter(c => c.start && c.end && c.selectedSizes.length > 0);
    if (validCuts.length === 0) {
      alert('Please add at least one cut with start/end times and selected sizes');
      return;
    }

    // Export each cut in each selected size
    for (const cut of validCuts) {
      for (const size of cut.selectedSizes) {
        await handleExportCut(cut.id, size);
        // Small delay between exports to avoid overwhelming the server
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    }
  };

  const handleResizerToggleSize = (size: '16:9' | '9:16' | '1:1') => {
    const isSelected = resizerSelectedSizes.includes(size);
    const newSizes = isSelected 
      ? resizerSelectedSizes.filter(s => s !== size)
      : [...resizerSelectedSizes, size];
    
    // If selecting a size, automatically preview it
    if (!isSelected) {
      onPreviewChange?.({ start: '0:00', end: '0:00', aspectRatio: size });
      setResizerSelectedSizes(newSizes);
      setResizerPreviewSize(size);
      return;
    }
    
    // If deselecting and only one size remains, automatically preview that one
    if (isSelected && newSizes.length === 1) {
      onPreviewChange?.({ start: '0:00', end: '0:00', aspectRatio: newSizes[0] });
      setResizerSelectedSizes(newSizes);
      setResizerPreviewSize(newSizes[0]);
      return;
    }
    
    // If deselecting the currently previewed size and multiple sizes remain, preview the first remaining
    if (isSelected && resizerPreviewSize === size && newSizes.length > 0) {
      onPreviewChange?.({ start: '0:00', end: '0:00', aspectRatio: newSizes[0] });
      setResizerSelectedSizes(newSizes);
      setResizerPreviewSize(newSizes[0]);
      return;
    }
    
    // If no sizes are selected, clear preview
    if (newSizes.length === 0) {
      onPreviewChange?.(null);
      setResizerSelectedSizes(newSizes);
      setResizerPreviewSize(undefined);
      return;
    }
    
    setResizerSelectedSizes(newSizes);
  };

  const handleResizerSetPreviewSize = (size: '16:9' | '9:16' | '1:1') => {
    onPreviewChange?.({ start: '0:00', end: '0:00', aspectRatio: size });
    setResizerPreviewSize(size);
  };

  const handleResize = async (size: '16:9' | '9:16' | '1:1') => {
    // Immediately set loading state for visual feedback
    setExportingResize(true);

    try {
      // Get video file - this should be fast from IndexedDB
      let file: File | null = null;
      if (videoFile) {
        file = videoFile;
      } else if (contentId) {
        file = await getVideoFile(contentId);
      }

      if (!file) {
        alert('Video file not found. Please ensure the video is uploaded.');
        setExportingResize(false);
        return;
      }

      // Immediately prepare and send the request
      const formData = new FormData();
      formData.append('videoFile', file);
      formData.append('aspectRatio', size);

      // Call API - this will process with ffmpeg
      let response: Response;
      try {
        response = await fetch('/api/video/resize', {
          method: 'POST',
          body: formData,
        });
      } catch (fetchError) {
        console.error('Network error:', fetchError);
        throw new Error('Failed to connect to server. Please ensure the development server is running.');
      }

      if (!response.ok) {
        let error;
        try {
          error = await response.json();
        } catch {
          error = { error: `Server error: ${response.status} ${response.statusText}` };
        }
        const errorMsg = error.details || error.error || 'Failed to resize video';
        const stderr = error.stderr ? `\n\nFFmpeg output:\n${error.stderr}` : '';
        throw new Error(`${errorMsg}${stderr}`);
      }

      // Immediately trigger download when response is ready
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `resized_${size}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Error resizing video:', error);
      alert(error instanceof Error ? error.message : 'Failed to resize video. Please try again.');
    } finally {
      setExportingResize(false);
    }
  };

  const handleAiClipToggleSize = (clipIndex: number, size: '16:9' | '9:16' | '1:1') => {
    setAiClips(aiClips.map((clip, index) => {
      if (index === clipIndex) {
        const isSelected = clip.selectedSizes.includes(size);
        const newSizes = isSelected 
          ? clip.selectedSizes.filter(s => s !== size)
          : [...clip.selectedSizes, size];
        
        // If selecting a size, automatically preview it
        if (!isSelected) {
          onPreviewChange?.({ start: clip.start, end: clip.end, aspectRatio: size });
          setPreviewedAiClipIndex(clipIndex);
          return {
            ...clip,
            selectedSizes: newSizes,
            previewSize: size
          };
        }
        
        // If deselecting and only one size remains, automatically preview that one
        if (isSelected && newSizes.length === 1) {
          onPreviewChange?.({ start: clip.start, end: clip.end, aspectRatio: newSizes[0] });
          return {
            ...clip,
            selectedSizes: newSizes,
            previewSize: newSizes[0]
          };
        }
        
        // If deselecting the currently previewed size and multiple sizes remain, preview the first remaining
        if (isSelected && clip.previewSize === size && newSizes.length > 0) {
          onPreviewChange?.({ start: clip.start, end: clip.end, aspectRatio: newSizes[0] });
          return {
            ...clip,
            selectedSizes: newSizes,
            previewSize: newSizes[0]
          };
        }
        
        // If no sizes are selected, clear preview if this was the previewed clip
        if (newSizes.length === 0) {
          if (previewedAiClipIndex === clipIndex) {
            onPreviewChange?.(null);
            setPreviewedAiClipIndex(null);
          }
          return {
            ...clip,
            selectedSizes: newSizes,
            previewSize: undefined
          };
        }
        
        return {
          ...clip,
          selectedSizes: newSizes,
          previewSize: clip.previewSize
        };
      }
      return clip;
    }));
  };

  const handleAiClipSetPreviewSize = (clipIndex: number, size: '16:9' | '9:16' | '1:1') => {
    const clip = aiClips[clipIndex];
    if (clip) {
      onPreviewChange?.({ start: clip.start, end: clip.end, aspectRatio: size });
      setPreviewedAiClipIndex(clipIndex);
      setAiClips(aiClips.map((c, i) => 
        i === clipIndex ? { ...c, previewSize: size } : c
      ));
    }
  };

  const [exportingAiClip, setExportingAiClip] = useState<number | null>(null);

  const handleExportAiClip = async (clipIndex: number, size: '16:9' | '9:16' | '1:1') => {
    const clip = aiClips[clipIndex];
    if (!clip || !clip.start || !clip.end) {
      return;
    }

    setExportingAiClip(clipIndex);

    try {
      // Get video file
      let file: File | null = null;
      if (videoFile) {
        file = videoFile;
      } else if (contentId) {
        file = await getVideoFile(contentId);
      }

      if (!file) {
        alert('Video file not found. Please ensure the video is uploaded.');
        setExportingAiClip(null);
        return;
      }

      // Prepare form data
      const formData = new FormData();
      formData.append('videoFile', file);
      formData.append('startTime', clip.start);
      formData.append('endTime', clip.end);
      formData.append('aspectRatio', size);

      // Call API
      let response: Response;
      try {
        response = await fetch('/api/video/cut', {
          method: 'POST',
          body: formData,
        });
      } catch (fetchError) {
        console.error('Network error:', fetchError);
        setExportingAiClip(null);
        throw new Error('Failed to connect to server. Please ensure the development server is running.');
      }

      if (!response.ok) {
        const error = await response.json();
        const errorMsg = error.details || error.error || 'Failed to export AI clip';
        const stderr = error.stderr ? `\n\nFFmpeg output:\n${error.stderr}` : '';
        throw new Error(`${errorMsg}${stderr}`);
      }

      // Download the file
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ai_clip_${clipIndex + 1}_${clip.start.replace(/:/g, '-')}_to_${clip.end.replace(/:/g, '-')}_${size}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Error exporting AI clip:', error);
      alert(error instanceof Error ? error.message : 'Failed to export AI clip. Please try again.');
    } finally {
      setExportingAiClip(null);
    }
  };

  // Notify parent when subtitle settings change
  useEffect(() => {
    if (onSubtitlesChange) {
      if (autoSubtitlesEnabled) {
        onSubtitlesChange({
          enabled: true,
          position: subtitlePosition,
          style: subtitleStyle,
          fontSize: subtitleFontSize,
          animation: subtitleAnimation,
          fontFamily: subtitleFontFamily,
          height: subtitleHeight,
          strokeWidth: subtitleStrokeWidth,
          strokeColor: subtitleStrokeColor,
          textColor: subtitleTextColor,
          backgroundColor: subtitleBackgroundColor,
          backgroundOpacity: subtitleBackgroundOpacity
        });
      } else {
        onSubtitlesChange(null);
      }
    }
  }, [
    autoSubtitlesEnabled,
    subtitlePosition,
    subtitleStyle,
    subtitleFontSize,
    subtitleAnimation,
    subtitleFontFamily,
    subtitleHeight,
    subtitleStrokeWidth,
    subtitleStrokeColor,
    subtitleTextColor,
    subtitleBackgroundColor,
    subtitleBackgroundOpacity,
    onSubtitlesChange
  ]);

  const handleSearch = () => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    // Search through transcript entries
    const query = searchQuery.toLowerCase();
    const results: Array<{ time: string; text: string }> = [];

    transcriptEntries.forEach(entry => {
      if (entry.text.toLowerCase().includes(query)) {
        results.push({
          time: entry.timeString,
          text: entry.text
        });
      }
    });

    setSearchResults(results);
    console.log(`Found ${results.length} results for "${searchQuery}"`);
  };

  const handleTimestampClick = (time: string) => {
    // If videoRef is provided, seek directly to the timestamp
    if (videoRef?.current) {
      const timeParts = time.split(':');
      let totalSeconds = 0;
      
      if (timeParts.length === 2) {
        // Format: "M:SS" or "MM:SS"
        const minutes = parseInt(timeParts[0]);
        const seconds = parseInt(timeParts[1]);
        totalSeconds = minutes * 60 + seconds;
      } else if (timeParts.length === 3) {
        // Format: "H:MM:SS"
        const hours = parseInt(timeParts[0]);
        const minutes = parseInt(timeParts[1]);
        const seconds = parseInt(timeParts[2]);
        totalSeconds = hours * 3600 + minutes * 60 + seconds;
      } else {
        return;
      }
      
      videoRef.current.currentTime = totalSeconds;
      videoRef.current.play().catch(() => {});
      return;
    }
    
    // Fallback: Use preview cut (original behavior)
    const timeParts = time.split(':');
    let startTime: string;
    let endTime: string;
    
    if (timeParts.length === 2) {
      // Format: "M:SS" or "MM:SS"
      const minutes = parseInt(timeParts[0]);
      const seconds = parseInt(timeParts[1]);
      const totalSeconds = minutes * 60 + seconds;
      const startSeconds = Math.max(0, totalSeconds - 5);
      const endSeconds = totalSeconds + 5;
      
      const startM = Math.floor(startSeconds / 60);
      const startS = startSeconds % 60;
      const endM = Math.floor(endSeconds / 60);
      const endS = endSeconds % 60;
      
      startTime = `${startM}:${String(startS).padStart(2, '0')}`;
      endTime = `${endM}:${String(endS).padStart(2, '0')}`;
    } else if (timeParts.length === 3) {
      // Format: "H:MM:SS"
      const hours = parseInt(timeParts[0]);
      const minutes = parseInt(timeParts[1]);
      const seconds = parseInt(timeParts[2]);
      const totalSeconds = hours * 3600 + minutes * 60 + seconds;
      const startSeconds = Math.max(0, totalSeconds - 5);
      const endSeconds = totalSeconds + 5;
      
      const startH = Math.floor(startSeconds / 3600);
      const startM = Math.floor((startSeconds % 3600) / 60);
      const startS = startSeconds % 60;
      const endH = Math.floor(endSeconds / 3600);
      const endM = Math.floor((endSeconds % 3600) / 60);
      const endS = endSeconds % 60;
      
      startTime = `${startH}:${String(startM).padStart(2, '0')}:${String(startS).padStart(2, '0')}`;
      endTime = `${endH}:${String(endM).padStart(2, '0')}:${String(endS).padStart(2, '0')}`;
    } else {
      // Default fallback
      startTime = time;
      endTime = time;
    }
    
    // Preview the timestamp range on the main player
    onPreviewChange?.({ start: startTime, end: endTime, aspectRatio: '16:9' });
  };

  return (
    <div className="w-80 bg-[#171717] border-l border-[#2a2a2a] flex flex-col h-full overflow-y-auto">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#2a2a2a]">
        <h3 className="text-sm font-semibold text-white">Tools</h3>
      </div>

      {/* Available Aspect Ratios (for clips only) */}
      {type === 'clip' && (
        <div className="px-4 py-3 border-b border-[#2a2a2a] bg-[#0f0f0f]">
          <div className="text-xs text-gray-400 mb-2">Available Sizes</div>
          <div className="flex flex-wrap gap-2">
            {(['16:9', '9:16', '1:1'] as const).map((ratio) => {
              const isAvailable = availableAspectRatios?.includes(ratio) ?? false;
              const isSelected = selectedAspectRatio === ratio;
              
              return (
                <button
                  key={ratio}
                  onClick={() => {
                    if (isAvailable) {
                      onAspectRatioChange?.(ratio);
                      // Update preview to show this aspect ratio immediately
                      onPreviewChange?.({ start: '0:00', end: '0:00', aspectRatio: ratio });
                    }
                  }}
                  disabled={!isAvailable}
                  className={`px-3 py-1.5 border text-xs rounded transition-colors ${
                    !isAvailable
                      ? 'bg-[#0f0f0f] border-[#1a1a1a] text-gray-600 cursor-not-allowed opacity-50'
                      : isSelected
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-[#171717] border-[#2a2a2a] text-white hover:border-[#404040]'
                  }`}
                >
                  {ratio}
                </button>
              );
            })}
          </div>
          <div className="mt-2 text-xs text-gray-500">
            Click to switch view or download
          </div>
        </div>
      )}

      {/* Tools List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        {/* AI Cut */}
        <div className="border border-[#2a2a2a] rounded-lg overflow-hidden">
          <button
            onClick={() => {
              if (activeTool === 'ai-cut') {
                setActiveTool(null);
                onPreviewChange?.(null); // Clear preview when closing
                setPreviewedAiClipIndex(null);
              } else {
                setActiveTool('ai-cut');
              }
            }}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#2a2a2a] transition-colors"
          >
            <div className="flex items-center gap-3">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
                className="w-5 h-5 text-gray-400"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" />
              </svg>
              <span className="text-sm text-white">AI Cut</span>
            </div>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              className={`w-4 h-4 text-gray-400 transition-transform ${activeTool === 'ai-cut' ? 'rotate-180' : ''}`}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
            </svg>
          </button>
          {activeTool === 'ai-cut' && (
            <div className="px-4 py-4 space-y-4 bg-[#0f0f0f] border-t border-[#2a2a2a]">
              <div>
                <label className="block text-xs text-gray-400 mb-2">How many clips do you want?</label>
                <select
                  value={aiClipCount}
                  onChange={(e) => setAiClipCount(e.target.value)}
                  className="w-full px-3 py-2 bg-[#171717] border border-[#2a2a2a] rounded text-sm text-white focus:outline-none focus:border-[#404040]"
                >
                  <option value="1">1 clip</option>
                  <option value="2">2 clips</option>
                  <option value="3">3 clips</option>
                  <option value="5">5 clips</option>
                  <option value="10">10 clips</option>
                </select>
              </div>
              <button
                onClick={() => {
                  setIsGenerating(true);
                  // TODO: Call AI API to find best moments
                  setTimeout(() => {
                    // Mock results
                    const count = parseInt(aiClipCount);
                    setAiClips(Array.from({ length: count }).map((_, i) => ({
                      start: `0:${String(i + 1).padStart(2, '0')}:00`,
                      end: `0:${String(i + 1).padStart(2, '0')}:30`,
                      score: 90 + Math.floor(Math.random() * 10),
                      selectedSizes: [],
                      previewSize: undefined
                    })));
                    setIsGenerating(false);
                    setPreviewedAiClipIndex(null);
                  }, 2000);
                }}
                disabled={isGenerating}
                className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {isGenerating ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Finding best moments...</span>
                  </>
                ) : (
                  <>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={1.5}
                      stroke="currentColor"
                      className="w-4 h-4"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" />
                    </svg>
                    <span>Find Best Moments</span>
                  </>
                )}
              </button>
              {aiClips.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs text-gray-400">Found {aiClips.length} best moment(s):</div>
                  {aiClips.map((clip, index) => (
                    <div 
                      key={index} 
                      onClick={() => {
                        // If no sizes selected, preview in 16:9 by default
                        if (clip.selectedSizes.length === 0) {
                          onPreviewChange?.({ start: clip.start, end: clip.end, aspectRatio: '16:9' });
                          setPreviewedAiClipIndex(index);
                        }
                      }}
                      className={`p-3 bg-[#171717] border rounded-lg transition-all ${
                        previewedAiClipIndex === index 
                          ? 'border-blue-600 bg-[#1a1a2a]' 
                          : 'border-[#2a2a2a] hover:border-[#404040]'
                      } ${clip.selectedSizes.length === 0 ? 'cursor-pointer' : ''}`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div 
                          onClick={(e) => {
                            if (clip.selectedSizes.length === 0) {
                              e.stopPropagation();
                              onPreviewChange?.({ start: clip.start, end: clip.end, aspectRatio: '16:9' });
                              setPreviewedAiClipIndex(index);
                            }
                          }}
                          className={`text-sm font-medium text-white ${clip.selectedSizes.length === 0 ? 'cursor-pointer hover:text-blue-400' : ''}`}
                        >
                          Clip {index + 1}
                        </div>
                        <div className="text-xs text-blue-400">
                          {clip.score}% match
                        </div>
                      </div>
                      <div className="text-xs text-gray-400 mb-3">
                        {clip.start} - {clip.end}
                      </div>
                      {previewedAiClipIndex === index && clip.selectedSizes.length === 0 && (
                        <div className="text-xs text-blue-400 mb-3">
                          Previewing on player (16:9)
                        </div>
                      )}
                      
                      {/* Select Sizes */}
                      <div className="mb-3" onClick={(e) => e.stopPropagation()}>
                        <label className="block text-xs text-gray-400 mb-2">Select Sizes</label>
                        <div className="flex flex-wrap gap-2">
                          {(['16:9', '9:16', '1:1'] as const).map((size) => (
                            <button
                              key={size}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAiClipToggleSize(index, size);
                              }}
                              className={`px-3 py-1.5 text-xs rounded transition-colors ${
                                clip.selectedSizes.includes(size)
                                  ? 'bg-blue-600 border border-blue-600 text-white'
                                  : 'bg-[#0f0f0f] border border-[#2a2a2a] text-gray-400 hover:border-[#404040]'
                              }`}
                            >
                              {size}
                            </button>
                          ))}
                        </div>
                      </div>
                      
                      {/* Preview Section - Only show when 2+ sizes are selected */}
                      {clip.selectedSizes.length > 1 && (
                        <div className="mb-3" onClick={(e) => e.stopPropagation()}>
                          <label className="block text-xs text-gray-400 mb-2">Preview</label>
                          <div className="flex flex-wrap gap-2">
                            {clip.selectedSizes.map((size) => (
                              <button
                                key={size}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAiClipSetPreviewSize(index, size);
                                }}
                                className={`px-3 py-1.5 text-xs rounded transition-colors ${
                                  clip.previewSize === size
                                    ? 'bg-blue-600 border border-blue-600 text-white'
                                    : 'bg-[#0f0f0f] border border-[#2a2a2a] text-gray-400 hover:border-[#404040]'
                                }`}
                              >
                                Preview {size}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      {/* Export Individual Sizes */}
                      {clip.selectedSizes.length > 0 && (
                        <div className="space-y-1.5" onClick={(e) => e.stopPropagation()}>
                          {clip.selectedSizes.map((size) => (
                            <button
                              key={size}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleExportAiClip(index, size);
                              }}
                              className="w-full px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs rounded transition-colors"
                            >
                              Export {size}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Cut Timestamps */}
        <div className="border border-[#2a2a2a] rounded-lg overflow-hidden">
          <button
            onClick={() => {
              if (activeTool === 'cut') {
                setActiveTool(null);
                onPreviewChange?.(null); // Clear preview when closing
              } else {
                setActiveTool('cut');
              }
            }}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#2a2a2a] transition-colors"
          >
            <div className="flex items-center gap-3">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
                className="w-5 h-5 text-gray-400"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
              </svg>
              <span className="text-sm text-white">Cut Timestamps</span>
            </div>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              className={`w-4 h-4 text-gray-400 transition-transform ${activeTool === 'cut' ? 'rotate-180' : ''}`}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
            </svg>
          </button>
          {activeTool === 'cut' && (
            <div className="px-4 py-4 space-y-4 bg-[#0f0f0f] border-t border-[#2a2a2a]">
              <div className="space-y-4">
                {timestampCuts.map((cut, index) => (
                  <div key={cut.id} className="p-3 bg-[#171717] border border-[#2a2a2a] rounded-lg space-y-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-gray-400">Cut {index + 1}</span>
                      {timestampCuts.length > 1 && (
                        <button
                          onClick={() => handleRemoveCut(cut.id)}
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
                    <div>
                      <label className="block text-xs text-gray-400 mb-1">Start Time</label>
                      <input
                        type="text"
                        value={cut.start}
                        onChange={(e) => handleUpdateCut(cut.id, 'start', e.target.value)}
                        placeholder="1:30"
                        className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#404040]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-400 mb-1">End Time</label>
                      <input
                        type="text"
                        value={cut.end}
                        onChange={(e) => handleUpdateCut(cut.id, 'end', e.target.value)}
                        placeholder="1:55"
                        className="w-full px-3 py-2 bg-[#0f0f0f] border border-[#2a2a2a] rounded text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#404040]"
                      />
                    </div>
                    
                    {/* Aspect Ratio Selection */}
                    {cut.start && cut.end && (
                      <div>
                        <label className="block text-xs text-gray-400 mb-2">Select Sizes</label>
                        <div className="flex flex-wrap gap-2 mb-3">
                          {(['16:9', '9:16', '1:1'] as const).map((size) => (
                            <button
                              key={size}
                              onClick={() => handleToggleSize(cut.id, size)}
                              className={`px-3 py-1.5 text-xs rounded transition-colors ${
                                cut.selectedSizes.includes(size)
                                  ? 'bg-blue-600 border border-blue-600 text-white'
                                  : 'bg-[#0f0f0f] border border-[#2a2a2a] text-gray-400 hover:border-[#404040]'
                              }`}
                            >
                              {size}
                            </button>
                          ))}
                        </div>
                        
                        {/* Preview Section - Only show when 2+ sizes are selected */}
                        {cut.selectedSizes.length > 1 && (
                          <div>
                            <label className="block text-xs text-gray-400 mb-2">Preview</label>
                            <div className="flex flex-wrap gap-2 mb-3">
                              {cut.selectedSizes.map((size) => (
                                <button
                                  key={size}
                                  onClick={() => handleSetPreviewSize(cut.id, size)}
                                  className={`px-3 py-1.5 text-xs rounded transition-colors ${
                                    cut.previewSize === size
                                      ? 'bg-blue-600 border border-blue-600 text-white'
                                      : 'bg-[#0f0f0f] border border-[#2a2a2a] text-gray-400 hover:border-[#404040]'
                                  }`}
                                >
                                  Preview {size}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                        
                        {/* Export Individual Sizes */}
                        {cut.selectedSizes.length > 0 && (
                          <div className="space-y-1.5">
                            {cut.selectedSizes.map((size) => (
                              <button
                                key={size}
                                onClick={() => handleExportCut(cut.id, size)}
                                disabled={exportingCut === cut.id}
                                className="w-full px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white text-xs rounded transition-colors flex items-center justify-center gap-2"
                              >
                                {exportingCut === cut.id ? (
                                  <>
                                    <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                    <span>Processing...</span>
                                  </>
                                ) : (
                                  `Export ${size}`
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <button
                onClick={handleAddCut}
                className="w-full px-4 py-2 bg-[#2a2a2a] hover:bg-[#404040] text-white text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="w-4 h-4"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                </svg>
                Add Another Cut
              </button>
              <button
                onClick={handleExportAllCuts}
                disabled={exportingCut !== null}
                className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {exportingCut !== null ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Processing...</span>
                  </>
                ) : (
                  'Export & Download All Cuts'
                )}
              </button>
            </div>
          )}
        </div>

        {/* Video Resizer */}
        <div className="border border-[#2a2a2a] rounded-lg overflow-hidden">
          <button
            onClick={() => {
              if (activeTool === 'resize') {
                setActiveTool(null);
                onPreviewChange?.(null); // Clear preview when closing
              } else {
                setActiveTool('resize');
              }
            }}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#2a2a2a] transition-colors"
          >
            <div className="flex items-center gap-3">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
                className="w-5 h-5 text-gray-400"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
              </svg>
              <span className="text-sm text-white">Video Resizer</span>
            </div>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              className={`w-4 h-4 text-gray-400 transition-transform ${activeTool === 'resize' ? 'rotate-180' : ''}`}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
            </svg>
          </button>
          {activeTool === 'resize' && (
            <div className="px-4 py-4 space-y-4 bg-[#0f0f0f] border-t border-[#2a2a2a]">
              <div>
                <label className="block text-xs text-gray-400 mb-2">Select Sizes</label>
                <div className="flex flex-wrap gap-2 mb-3">
                  {(['16:9', '9:16', '1:1'] as const).map((size) => (
                    <button
                      key={size}
                      onClick={() => handleResizerToggleSize(size)}
                      className={`px-3 py-1.5 text-xs rounded transition-colors ${
                        resizerSelectedSizes.includes(size)
                          ? 'bg-blue-600 border border-blue-600 text-white'
                          : 'bg-[#0f0f0f] border border-[#2a2a2a] text-gray-400 hover:border-[#404040]'
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
                
                {/* Preview Section - Only show when 2+ sizes are selected */}
                {resizerSelectedSizes.length > 1 && (
                  <div>
                    <label className="block text-xs text-gray-400 mb-2">Preview</label>
                    <div className="flex flex-wrap gap-2 mb-3">
                      {resizerSelectedSizes.map((size) => (
                        <button
                          key={size}
                          onClick={() => handleResizerSetPreviewSize(size)}
                          className={`px-3 py-1.5 text-xs rounded transition-colors ${
                            resizerPreviewSize === size
                              ? 'bg-blue-600 border border-blue-600 text-white'
                              : 'bg-[#0f0f0f] border border-[#2a2a2a] text-gray-400 hover:border-[#404040]'
                          }`}
                        >
                          Preview {size}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                
                {/* Export Individual Sizes */}
                <div className="space-y-1.5">
                  {(['16:9', '9:16', '1:1'] as const).map((size) => (
                    <button
                      key={size}
                      onClick={() => {
                        // If size not selected, select it first, then export
                        if (!resizerSelectedSizes.includes(size)) {
                          handleResizerToggleSize(size);
                        }
                        // Export immediately
                        handleResize(size);
                      }}
                      disabled={exportingResize}
                      className={`w-full px-3 py-1.5 text-xs rounded transition-colors flex items-center justify-center gap-2 ${
                        resizerSelectedSizes.includes(size)
                          ? 'bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 text-white'
                          : 'bg-[#171717] border border-[#2a2a2a] hover:border-[#404040] text-gray-400 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed'
                      }`}
                    >
                      {exportingResize ? (
                        <>
                          <div className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                          <span>Processing...</span>
                        </>
                      ) : (
                        `Export ${size}`
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* View Transcript */}
        <div className="border border-[#2a2a2a] rounded-lg overflow-hidden">
          <button
            onClick={() => {
              setShowTranscript(!showTranscript);
              setActiveTool(activeTool === 'transcript' ? null : 'transcript');
            }}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#2a2a2a] transition-colors"
          >
            <div className="flex items-center gap-3">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
                className="w-5 h-5 text-gray-400"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
              </svg>
              <span className="text-sm text-white">View Transcript</span>
            </div>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              className={`w-4 h-4 text-gray-400 transition-transform ${activeTool === 'transcript' ? 'rotate-180' : ''}`}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
            </svg>
          </button>
          {activeTool === 'transcript' && (
            <div className="px-4 py-4 bg-[#0f0f0f] border-t border-[#2a2a2a]">
              {transcriptEntries.length > 0 ? (
                <div className="max-h-64 overflow-y-auto font-mono text-xs text-white whitespace-pre-wrap leading-relaxed">
                  {transcriptEntries.map((entry, index) => {
                    // Format timecode as HH:MM:SS,mmm --> HH:MM:SS,mmm
                    const formatSRTTime = (seconds: number): string => {
                      const hours = Math.floor(seconds / 3600);
                      const minutes = Math.floor((seconds % 3600) / 60);
                      const secs = Math.floor(seconds % 60);
                      const milliseconds = Math.floor((seconds % 1) * 1000);
                      return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')},${milliseconds.toString().padStart(3, '0')}`;
                    };
                    
                    const startTime = formatSRTTime(entry.start);
                    const endTime = formatSRTTime(entry.end);
                    
                    return `${index + 1}\n${startTime} --> ${endTime}\n${entry.rawText}\n\n`;
                  }).join('')}
                </div>
              ) : (
                <div className="text-xs text-gray-400 text-center py-4">
                  {contentId ? 'No transcript available. Generate subtitles first.' : 'No video file available.'}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Search Transcript */}
        <div className="border border-[#2a2a2a] rounded-lg overflow-hidden">
          <button
            onClick={() => setActiveTool(activeTool === 'search' ? null : 'search')}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#2a2a2a] transition-colors"
          >
            <div className="flex items-center gap-3">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
                className="w-5 h-5 text-gray-400"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
              </svg>
              <span className="text-sm text-white">Search Transcript</span>
            </div>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              className={`w-4 h-4 text-gray-400 transition-transform ${activeTool === 'search' ? 'rotate-180' : ''}`}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
            </svg>
          </button>
          {activeTool === 'search' && (
            <div className="px-4 py-4 space-y-4 bg-[#0f0f0f] border-t border-[#2a2a2a]">
              <div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    // Search as user types
                    if (e.target.value.trim()) {
                      const query = e.target.value.toLowerCase();
                      const results: Array<{ time: string; text: string }> = [];
                      transcriptEntries.forEach(entry => {
                        if (entry.text.toLowerCase().includes(query)) {
                          results.push({
                            time: entry.timeString,
                            text: entry.text
                          });
                        }
                      });
                      setSearchResults(results);
                    } else {
                      setSearchResults([]);
                    }
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  placeholder="Search for words..."
                  className="w-full px-3 py-2 bg-[#171717] border border-[#2a2a2a] rounded text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#404040]"
                />
              </div>
              {searchResults.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs text-gray-400">Found {searchResults.length} result(s):</div>
                  {searchResults.map((result, index) => (
                    <div key={index} className="p-2 bg-[#171717] border border-[#2a2a2a] rounded text-xs hover:border-[#404040] transition-colors">
                      <button
                        onClick={() => handleTimestampClick(result.time)}
                        className="text-blue-400 font-medium hover:text-blue-300 cursor-pointer transition-colors w-full text-left"
                      >
                        {result.time}
                      </button>
                      <div className="text-gray-300 mt-1">{result.text}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Auto Subtitles */}
        <div className="border border-[#2a2a2a] rounded-lg overflow-hidden">
          <button
            onClick={() => {
              if (activeTool === 'subtitles') {
                setActiveTool(null);
                onPreviewChange?.(null); // Clear preview when closing
              } else {
                setActiveTool('subtitles');
              }
            }}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#2a2a2a] transition-colors"
          >
            <div className="flex items-center gap-3">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
                className="w-5 h-5 text-gray-400"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379v1.432a4.5 4.5 0 011.5-.693 5.401 5.401 0 011.5.693V18.75M6 18.75a48.667 48.667 0 00-2.707-.227c-1.584-.233-2.707-1.626-2.707-3.228V6.741c0-1.602 1.123-2.995 2.707-3.228C3.75 3.226 4.872 3 6 3h6.75M6 18.75a48.667 48.667 0 012.707-.227c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018c0 1.602 1.123 2.995 2.707 3.228 1.129.166 2.27.293 3.423.379v1.432a4.5 4.5 0 011.5-.693 5.401 5.401 0 011.5.693V18.75M16.5 18.75h-1.5m-1.5 0h-1.5m0 0H12m-1.5 0H9m0 0H7.5m0 0h-1.5M12 3v18.75m0 0h.75M12 3h.75m-9 18.75h.75M12 3h.75m-9 18.75h.75M12 3v18.75m0 0h.75M12 3h.75m-9 18.75h.75M12 3v18.75m0 0h.75M12 3h.75m-9 18.75h.75" />
              </svg>
              <span className="text-sm text-white">Auto Subtitles</span>
            </div>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              className={`w-4 h-4 text-gray-400 transition-transform ${activeTool === 'subtitles' ? 'rotate-180' : ''}`}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
            </svg>
          </button>
          {activeTool === 'subtitles' && (
            <div className="px-4 py-4 space-y-4 bg-[#0f0f0f] border-t border-[#2a2a2a]">
              <div className="flex items-center justify-between">
                <div>
                  <label className="block text-sm text-white mb-1">Auto Subtitles</label>
                  <p className="text-xs text-gray-400">Automatically generate subtitles from transcript/SRT</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    className="sr-only peer"
                    checked={autoSubtitlesEnabled}
                    onChange={(e) => setAutoSubtitlesEnabled(e.target.checked)}
                  />
                  <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              {/* Generate Subtitles Button */}
              {type === 'clip' && contentId && (
                <div className="pt-2 border-t border-[#2a2a2a]">
                  {hasTranscript ? (
                    <div className="flex items-center gap-2 text-xs text-green-400">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={1.5}
                        stroke="currentColor"
                        className="w-4 h-4"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <span>Subtitles available</span>
                    </div>
                  ) : (
                    <button
                      onClick={handleGenerateSubtitles}
                      disabled={isGeneratingSubtitles}
                      className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
                    >
                      {isGeneratingSubtitles ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                          <span>Generating...</span>
                        </>
                      ) : (
                        <>
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={1.5}
                            stroke="currentColor"
                            className="w-4 h-4"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                          </svg>
                          <span>Generate Subtitles</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}

              {autoSubtitlesEnabled && (
                <>
                  <div>
                    <label className="block text-xs text-gray-400 mb-2">Position</label>
                    <div className="flex gap-2">
                      {(['bottom', 'top', 'center'] as const).map((pos) => (
                        <button
                          key={pos}
                          onClick={() => setSubtitlePosition(pos)}
                          className={`flex-1 px-3 py-1.5 text-xs rounded transition-colors capitalize ${
                            subtitlePosition === pos
                              ? 'bg-blue-600 border border-blue-600 text-white'
                              : 'bg-[#171717] border border-[#2a2a2a] text-gray-400 hover:border-[#404040]'
                          }`}
                        >
                          {pos}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-2">Style</label>
                    <div className="flex gap-2">
                      {(['default', 'bold', 'outline'] as const).map((style) => (
                        <button
                          key={style}
                          onClick={() => setSubtitleStyle(style)}
                          className={`flex-1 px-3 py-1.5 text-xs rounded transition-colors capitalize ${
                            subtitleStyle === style
                              ? 'bg-blue-600 border border-blue-600 text-white'
                              : 'bg-[#171717] border border-[#2a2a2a] text-gray-400 hover:border-[#404040]'
                          }`}
                        >
                          {style}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-2">Font Size</label>
                    <div className="flex gap-2">
                      {(['small', 'medium', 'large'] as const).map((size) => (
                        <button
                          key={size}
                          onClick={() => setSubtitleFontSize(size)}
                          className={`flex-1 px-3 py-1.5 text-xs rounded transition-colors capitalize ${
                            subtitleFontSize === size
                              ? 'bg-blue-600 border border-blue-600 text-white'
                              : 'bg-[#171717] border border-[#2a2a2a] text-gray-400 hover:border-[#404040]'
                          }`}
                        >
                          {size}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-2">Font Family</label>
                    <div className="flex gap-2">
                      {(['default', 'sans', 'serif', 'mono'] as const).map((font) => (
                        <button
                          key={font}
                          onClick={() => setSubtitleFontFamily(font)}
                          className={`flex-1 px-3 py-1.5 text-xs rounded transition-colors capitalize ${
                            subtitleFontFamily === font
                              ? 'bg-blue-600 border border-blue-600 text-white'
                              : 'bg-[#171717] border border-[#2a2a2a] text-gray-400 hover:border-[#404040]'
                          }`}
                        >
                          {font}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-2">Height: {subtitleHeight}%</label>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={subtitleHeight}
                      onChange={(e) => setSubtitleHeight(Number(e.target.value))}
                      className="w-full h-2 bg-[#171717] rounded-lg appearance-none cursor-pointer accent-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-2">Text Color</label>
                    <div className="flex gap-2 items-center">
                      <input
                        type="color"
                        value={subtitleTextColor}
                        onChange={(e) => setSubtitleTextColor(e.target.value)}
                        className="w-12 h-8 rounded border border-[#2a2a2a] cursor-pointer"
                      />
                      <input
                        type="text"
                        value={subtitleTextColor}
                        onChange={(e) => setSubtitleTextColor(e.target.value)}
                        className="flex-1 px-3 py-1.5 bg-[#171717] border border-[#2a2a2a] rounded text-xs text-white focus:outline-none focus:border-[#404040]"
                        placeholder="#FFFFFF"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-2">Stroke Width: {subtitleStrokeWidth}px</label>
                    <input
                      type="range"
                      min="0"
                      max="10"
                      value={subtitleStrokeWidth}
                      onChange={(e) => setSubtitleStrokeWidth(Number(e.target.value))}
                      className="w-full h-2 bg-[#171717] rounded-lg appearance-none cursor-pointer accent-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-2">Stroke Color</label>
                    <div className="flex gap-2 items-center">
                      <input
                        type="color"
                        value={subtitleStrokeColor}
                        onChange={(e) => setSubtitleStrokeColor(e.target.value)}
                        className="w-12 h-8 rounded border border-[#2a2a2a] cursor-pointer"
                      />
                      <input
                        type="text"
                        value={subtitleStrokeColor}
                        onChange={(e) => setSubtitleStrokeColor(e.target.value)}
                        className="flex-1 px-3 py-1.5 bg-[#171717] border border-[#2a2a2a] rounded text-xs text-white focus:outline-none focus:border-[#404040]"
                        placeholder="#000000"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-2">Background Color</label>
                    <div className="flex gap-2 items-center">
                      <input
                        type="color"
                        value={subtitleBackgroundColor}
                        onChange={(e) => setSubtitleBackgroundColor(e.target.value)}
                        className="w-12 h-8 rounded border border-[#2a2a2a] cursor-pointer"
                      />
                      <input
                        type="text"
                        value={subtitleBackgroundColor}
                        onChange={(e) => setSubtitleBackgroundColor(e.target.value)}
                        className="flex-1 px-3 py-1.5 bg-[#171717] border border-[#2a2a2a] rounded text-xs text-white focus:outline-none focus:border-[#404040]"
                        placeholder="#000000"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-2">Background Opacity: {subtitleBackgroundOpacity}%</label>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={subtitleBackgroundOpacity}
                      onChange={(e) => setSubtitleBackgroundOpacity(Number(e.target.value))}
                      className="w-full h-2 bg-[#171717] rounded-lg appearance-none cursor-pointer accent-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-2">Animation</label>
                    <div className="flex gap-2">
                      {(['none', 'fade', 'slide', 'typewriter'] as const).map((anim) => (
                        <button
                          key={anim}
                          onClick={() => setSubtitleAnimation(anim)}
                          className={`flex-1 px-3 py-1.5 text-xs rounded transition-colors capitalize ${
                            subtitleAnimation === anim
                              ? 'bg-blue-600 border border-blue-600 text-white'
                              : 'bg-[#171717] border border-[#2a2a2a] text-gray-400 hover:border-[#404040]'
                          }`}
                        >
                          {anim}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Tags */}
        <div className="border border-[#2a2a2a] rounded-lg overflow-hidden">
          <button
            onClick={() => setActiveTool(activeTool === 'tags' ? null : 'tags')}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#2a2a2a] transition-colors"
          >
            <div className="flex items-center gap-3">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
                className="w-5 h-5 text-gray-400"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 6h.008v.008H6V6z" />
              </svg>
              <span className="text-sm text-white">Tags</span>
            </div>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              className={`w-4 h-4 text-gray-400 transition-transform ${activeTool === 'tags' ? 'rotate-180' : ''}`}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
            </svg>
          </button>
          {activeTool === 'tags' && (
            <div className="px-4 py-4 space-y-4 bg-[#0f0f0f] border-t border-[#2a2a2a]">
              {description && (
                <div>
                  <label className="block text-xs text-gray-400 mb-2">Description</label>
                  <div className="p-3 bg-[#171717] border border-[#2a2a2a] rounded text-sm text-gray-300 leading-relaxed">
                    {description}
                  </div>
                </div>
              )}
              
              {tags && tags.length > 0 && (
                <div>
                  <label className="block text-xs text-gray-400 mb-2">Tags</label>
                  <div className="flex flex-wrap gap-2">
                    {tags.map((tag, index) => (
                      <span
                        key={index}
                        className="px-2.5 py-1.5 bg-[#171717] border border-[#2a2a2a] text-xs text-gray-300 rounded"
                      >
                        {tag.charAt(0).toUpperCase() + tag.slice(1)}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              
              {(!description && (!tags || tags.length === 0)) && (
                <div className="text-center py-4">
                  <p className="text-sm text-gray-400">No tags or description available</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

