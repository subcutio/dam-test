/**
 * API Route: /api/video/export-with-subtitles
 * 
 * Uses ffmpeg to cut a video segment and burn subtitles into it.
 * 
 * POST body:
 * {
 *   videoFile: File (multipart/form-data),
 *   startTime: string (e.g., "0:05:30"),
 *   endTime: string (e.g., "0:06:45"),
 *   aspectRatio: "16:9" | "9:16" | "1:1",
 *   subtitles: string (JSON array of subtitle entries)
 * }
 */

import { NextRequest, NextResponse } from 'next/server';
import { getASSStyle, fontSizeToPercent, marginToPercent, type SubtitleStyleConfig } from '@/lib/subtitleStyle';
import path from 'path';

interface SubtitleEntry {
  id: string;
  start: number;
  end: number;
  text: string;
}

interface GlobalSubtitleStyle {
  position: 'bottom' | 'top' | 'center';
  fontSize: number; // Pixel value, will be converted to percentage
  color: string;
}

interface VideoDimensions {
  width: number;
  height: number;
}

export async function POST(request: NextRequest) {
  let inputPath: string | null = null;
  let outputPath: string | null = null;

  try {
    const formData = await request.formData();
    const videoFile = formData.get('videoFile') as File;
    const startTime = formData.get('startTime') as string;
    const endTime = formData.get('endTime') as string;
    const aspectRatio = formData.get('aspectRatio') as '16:9' | '9:16' | '1:1';
    const subtitlesJson = formData.get('subtitles') as string;
    const globalStyleJson = formData.get('globalStyle') as string;
    const videoDimensionsJson = formData.get('videoDimensions') as string;

    if (!videoFile || !startTime || !endTime || !aspectRatio) {
      return NextResponse.json(
        { error: 'Missing required parameters' },
        { status: 400 }
      );
    }

    // Parse subtitle entries
    let subtitleEntries: SubtitleEntry[] = [];
    if (subtitlesJson) {
      try {
        subtitleEntries = JSON.parse(subtitlesJson);
      } catch (e) {
        console.warn('Failed to parse subtitles JSON, continuing without subtitles');
      }
    }

    // Parse global style
    let globalStyle: GlobalSubtitleStyle = {
      position: 'bottom',
      fontSize: 18,
      color: '#ffffff'
    };
    if (globalStyleJson) {
      try {
        globalStyle = JSON.parse(globalStyleJson);
        console.log('Parsed global style:', JSON.stringify(globalStyle));
      } catch (e) {
        console.warn('Failed to parse global style JSON, using defaults', e);
      }
    } else {
      console.warn('No globalStyleJson provided, using defaults');
    }
    
    // Parse video dimensions (for percentage calculations)
    let referenceDimensions: VideoDimensions = { width: 1920, height: 1080 };
    if (videoDimensionsJson) {
      try {
        referenceDimensions = JSON.parse(videoDimensionsJson);
        console.log('Parsed video dimensions:', JSON.stringify(referenceDimensions));
      } catch (e) {
        console.warn('Failed to parse video dimensions JSON, using defaults', e);
      }
    } else {
      console.warn('No videoDimensionsJson provided, using defaults');
    }
    
    console.log(`Export request: ${subtitleEntries.length} subtitle entries, globalStyle: ${JSON.stringify(globalStyle)}, referenceDimensions: ${JSON.stringify(referenceDimensions)}`);

    // Convert time strings to seconds for ffmpeg
    const startSeconds = timeToSeconds(startTime);
    const endSeconds = timeToSeconds(endTime);
    let duration = endSeconds - startSeconds;

    if (duration <= 0) {
      return NextResponse.json(
        { error: 'Invalid time range: end time must be after start time' },
        { status: 400 }
      );
    }

    // Save uploaded file temporarily
    const buffer = await videoFile.arrayBuffer();
    const fs = await import('fs/promises');
    const path = await import('path');
    const os = await import('os');
    const { spawn } = await import('child_process');

    const tmpDir = os.tmpdir();
    const timestamp = Date.now();
    inputPath = path.join(tmpDir, `input_${timestamp}.mp4`);
    outputPath = path.join(tmpDir, `output_${timestamp}.mp4`);

    try {
      // Write input file
      await fs.writeFile(inputPath, Buffer.from(buffer));
      
      // Probe video to get dimensions FIRST (needed for ASS file generation)
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      let videoWidth: number = 1920;
      let videoHeight: number = 1080;
      
      try {
        const dimensionResult = await execAsync(`ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of default=noprint_wrappers=1 "${inputPath}"`, {
          maxBuffer: 1024 * 1024
        });
        const dimensionMatch = dimensionResult.stdout.match(/width=(\d+)\s+height=(\d+)/);
        if (dimensionMatch) {
          videoWidth = parseInt(dimensionMatch[1]);
          videoHeight = parseInt(dimensionMatch[2]);
        }
      } catch (probeError) {
        console.warn('Could not probe video dimensions, using defaults');
      }
      
      // Prepare subtitles - try using subtitles filter with SRT file first (simpler, more reliable)
      // If that fails, fall back to drawtext filters
      let drawtextFilters: string[] = [];
      let subtitlePath: string | null = null;
      
      if (subtitleEntries.length > 0) {
        // Adjust subtitle times relative to clip start
        const adjustedSubtitles = subtitleEntries
          .filter(sub => sub.start < endSeconds && sub.end > startSeconds)
          .map((sub) => {
            const adjustedStart = Math.max(0, sub.start - startSeconds);
            const adjustedEnd = Math.min(duration, sub.end - startSeconds);
            return {
              ...sub,
              start: adjustedStart,
              end: adjustedEnd
            };
          })
          .filter(sub => sub.start < sub.end && sub.end <= duration); // Ensure within video duration

        if (adjustedSubtitles.length > 0) {
          // Generate ASS file with proper styling (more reliable than SRT + force_style)
          const os = await import('os');
          const tmpDir = os.tmpdir();
          const timestamp = Date.now();
          
          // Convert to percentage-based config for styling
          const styleConfig: SubtitleStyleConfig = {
            position: globalStyle.position,
            fontSizePercent: fontSizeToPercent(globalStyle.fontSize, referenceDimensions.height),
            color: globalStyle.color,
            verticalMarginPercent: marginToPercent(32, referenceDimensions.height),
            maxWidthPercent: 80,
            lineHeight: 1.4,
            fontWeight: 'normal'
          };
          
          // Calculate font size and margin to match preview exactly
          const calculatedFontSize = Math.max(12, Math.round((videoHeight * styleConfig.fontSizePercent) / 100));
          const marginPx = Math.max(0, Math.round((videoHeight * styleConfig.verticalMarginPercent) / 100));
          const alignment = styleConfig.position === 'top' ? 8 : (styleConfig.position === 'center' ? 5 : 2);
          
          // Convert color to BGR format for ASS
          const colorBGR = hexToBGR(styleConfig.color);
          
          // Generate ASS file with styling
          subtitlePath = path.join(tmpDir, `subtitles_${timestamp}.ass`);
          
          let assContent = `[Script Info]
Title: Exported Subtitles
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,${calculatedFontSize},&H${colorBGR},&H${colorBGR},&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,${alignment},10,10,${marginPx},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
          
          // Add each subtitle
          adjustedSubtitles.forEach((sub) => {
            const startTime = formatASSTime(sub.start);
            const endTime = formatASSTime(sub.end);
            // Escape ASS special characters
            const escapedText = sub.text
              .replace(/\\/g, '\\\\')
              .replace(/{/g, '\\{')
              .replace(/}/g, '\\}');
            assContent += `Dialogue: 0,${startTime},${endTime},Default,,0,0,0,,${escapedText}\n`;
          });
          
          await fs.writeFile(subtitlePath, assContent, 'utf-8');
          console.log(`✅ Generated ASS file with ${adjustedSubtitles.length} subtitles: ${subtitlePath}`);
          console.log(`📐 Styling (matching preview): Font=${calculatedFontSize}px, Color=${styleConfig.color}, Position=${styleConfig.position}, Margin=${marginPx}px`);
          
          // Get ASS style for positioning calculations (for drawtext fallback)
          const assStyle = getASSStyle(styleConfig, videoWidth, videoHeight);
          
          // Generate drawtext filters as fallback (if subtitles filter doesn't work)
          adjustedSubtitles.forEach((sub, index) => {
            // Validate subtitle data
            if (!sub.text || typeof sub.text !== 'string') {
              console.warn(`Skipping subtitle ${index}: invalid or missing text`);
              return;
            }
            
            if (typeof sub.start !== 'number' || isNaN(sub.start) || sub.start < 0) {
              console.warn(`Skipping subtitle ${index}: invalid start time ${sub.start}`);
              return;
            }
            
            if (typeof sub.end !== 'number' || isNaN(sub.end) || sub.end <= sub.start) {
              console.warn(`Skipping subtitle ${index}: invalid end time ${sub.end} (must be > start ${sub.start})`);
              return;
            }
            
            // Escape text for drawtext - need to escape special characters properly
            // Replace newlines with space for single-line rendering
            let textForDrawtext = sub.text.replace(/\n/g, ' ').trim();
            
            // Ensure text is not empty after processing
            if (!textForDrawtext || textForDrawtext.length === 0) {
              console.warn(`Skipping subtitle ${index}: empty text after processing`);
              return;
            }
            
            // Escape for drawtext filter text parameter
            // In drawtext, text is in single quotes, so we need to escape:
            // - Single quotes: ' becomes \'
            // - Backslashes: \ becomes \\
            // - Colons and equals don't need escaping when inside single quotes
            const escapedText = textForDrawtext
              .replace(/\\/g, '\\\\')  // Escape backslashes first
              .replace(/'/g, "\\'");   // Escape single quotes
            
            // Ensure escaped text is not empty
            if (!escapedText || escapedText.length === 0) {
              console.warn(`Skipping subtitle ${index}: empty text after escaping`);
              return;
            }
            
            // Convert hex color to drawtext format (0xRRGGBB)
            const hexColor = assStyle.color.replace('#', '');
            const fontColor = `0x${hexColor}`;
            
            // Calculate position expressions for drawtext
            // x and y are from top-left corner
            let xExpr: string;
            let yExpr: string;
            
            if (styleConfig.position === 'center') {
              xExpr = '(w-text_w)/2'; // Center horizontally
              yExpr = '(h-text_h)/2'; // Center vertically
            } else if (styleConfig.position === 'top') {
              xExpr = '(w-text_w)/2'; // Center horizontally
              yExpr = `${marginPx}`; // Distance from top
            } else {
              // bottom - position from bottom edge
              xExpr = '(w-text_w)/2'; // Center horizontally
              yExpr = `h-text_h-${marginPx}`; // From bottom: h - text_height - margin
            }
            
            // Build drawtext filter with stroke and shadow for visibility
            // CRITICAL: When using spawn(), the filter string is passed directly to FFmpeg
            // The enable parameter format: enable='between(t,start,end)'
            // Commas inside single quotes do NOT need escaping - single quotes protect them
            // Ensure start and end are valid numbers
            const startTime = typeof sub.start === 'number' && !isNaN(sub.start) ? sub.start : 0;
            const endTime = typeof sub.end === 'number' && !isNaN(sub.end) ? sub.end : startTime + 1;
            
            if (endTime <= startTime) {
              console.warn(`Skipping subtitle with invalid time range: ${startTime} to ${endTime}`);
              return;
            }
            
            const enableExpr = `between(t,${startTime},${endTime})`;
            
            // Build drawtext filter - ensure all values are valid
            // Parameters: fontsize, fontcolor, x, y, text, enable, borderw, bordercolor, shadowx, shadowy, shadowcolor
            // Text is in single quotes to handle spaces and special chars
            // Enable expression is in single quotes - commas inside are protected
            // This is the correct syntax for FFmpeg when using spawn()
            const fontSize = Math.max(12, Math.min(200, assStyle.fontSize)); // Clamp font size
            const drawtextFilter = `drawtext=fontsize=${fontSize}:fontcolor=${fontColor}:x=${xExpr}:y=${yExpr}:text='${escapedText}':enable='${enableExpr}':borderw=2:bordercolor=0x000000:shadowx=1:shadowy=1:shadowcolor=0x000000`;
            
            // Log the filter for debugging
            if (index === 0) {
              console.log(`Sample drawtext filter (first 200 chars): ${drawtextFilter.substring(0, 200)}...`);
              console.log(`Enable expression: ${enableExpr}`);
            }
            
            drawtextFilters.push(drawtextFilter);
            console.log(`Generated drawtext filter ${index + 1}/${adjustedSubtitles.length} for time ${sub.start}-${sub.end}s`);
            console.log(`  Text: "${textForDrawtext.substring(0, 50)}${textForDrawtext.length > 50 ? '...' : ''}"`);
            console.log(`  Position: ${styleConfig.position}, Font: ${assStyle.fontSize}px, Color: ${fontColor}`);
          });
          
          console.log(`Generated ${drawtextFilters.length} drawtext filters for subtitles`);
        } else {
          console.warn('No subtitles after filtering for time range');
        }
      } else {
        console.warn(`No subtitles to export: entries=${subtitleEntries.length}, globalStyle=${!!globalStyle}`);
      }

      // Calculate crop dimensions
      let cropFilter = '';
      if (aspectRatio === '9:16') {
        const targetWidth = Math.floor(videoHeight * 9 / 16);
        const cropWidth = Math.min(targetWidth, videoWidth);
        cropFilter = `crop=${cropWidth}:${videoHeight}:(iw-${cropWidth})/2:0`;
      } else if (aspectRatio === '1:1') {
        const cropSize = Math.min(videoWidth, videoHeight);
        cropFilter = `crop=${cropSize}:${cropSize}:(iw-${cropSize})/2:(ih-${cropSize})/2`;
      }

      // Build ffmpeg filter chain
      // IMPORTANT: Apply cropping first, then drawtext subtitles (so subtitles are on cropped video)
      let videoFilters: string[] = [];
      
      // Apply crop first if needed
      if (cropFilter) {
        videoFilters.push(cropFilter);
      }

      // Use ASS file with subtitles filter (styling is already built into the ASS file)
      if (subtitlePath) {
        // ASS file already has all styling built in, just use it directly
        const escapedPath = subtitlePath.replace(/'/g, "\\'");
        const subtitlesFilter = `subtitles='${escapedPath}'`;
        videoFilters.push(subtitlesFilter);
        console.log(`✅ Using subtitles filter with ASS file: ${subtitlePath}`);
      } else if (drawtextFilters.length > 0) {
        // Fallback to drawtext filters if no SRT file
        videoFilters.push(...drawtextFilters);
        console.log(`Added ${drawtextFilters.length} drawtext filters to video filter chain`);
      } else {
        console.warn('No subtitle filters generated - subtitles will not be rendered!');
        if (subtitleEntries.length > 0) {
          throw new Error(`CRITICAL: Expected ${subtitleEntries.length} subtitle entries but generated 0 filters. Subtitle rendering will fail!`);
        }
      }

      // Build filter chain
      // For multiple drawtext filters, we need to be careful with syntax
      // If we have crop + multiple drawtext, we can chain with commas
      // But if the chain is too complex, FFmpeg might fail
      const vfString = videoFilters.length > 0 ? videoFilters.join(',') : null;

      if (!vfString) {
        throw new Error('CRITICAL: No video filters generated. Cannot proceed with export.');
      }

      // Validate filter string for common syntax errors
      if (vfString.includes("''") || vfString.match(/text=''/) || vfString.match(/enable=''/) || vfString.match(/text='[^']*'[^:]/)) {
        console.error('⚠️ WARNING: Filter string may have syntax errors');
        console.error(`Filter string: ${vfString.substring(0, 500)}`);
      }
      
      // Check if filter string is too long (FFmpeg has limits)
      if (vfString.length > 100000) {
        console.warn(`⚠️ Filter string is very long (${vfString.length} chars), this might cause issues`);
      }

      // Build ffmpeg arguments
      // CRITICAL: For complex filter chains with multiple drawtext filters,
      // we might need to use -filter_complex instead of -vf
      // But first, let's try -vf with proper escaping
      let ffmpegArgs: string[] = [
        '-y',
        '-ss', startSeconds.toString(),
        '-i', inputPath,
        '-t', duration.toString(),
      ];
      
      // Use -vf for filter chains
      // When using spawn(), the filter string is passed as a single argument
      // FFmpeg will parse it directly - no shell interpretation
      if (vfString) {
        ffmpegArgs.push('-vf', vfString);
      } else {
        throw new Error('No video filter string generated');
      }

      // Log the full command for debugging (truncate output path for readability)
      const cmdForLog = ffmpegArgs.map((arg, idx) => {
        if (idx > 0 && ffmpegArgs[idx - 1] === '-vf') {
          return `[FILTER_STRING_${vfString.length}_chars]`;
        }
        if (arg === outputPath) {
          return '[OUTPUT_PATH]';
        }
        return arg;
      }).join(' ');
      console.log(`FFmpeg command: ffmpeg ${cmdForLog}`);
      console.log(`Video filter chain (${videoFilters.length} total, ${drawtextFilters.length} drawtext):`);
      console.log(`  Full filter string length: ${vfString.length} chars`);
      if (drawtextFilters.length > 0) {
        console.log(`  First drawtext filter (complete): ${drawtextFilters[0]}`);
        if (drawtextFilters.length > 1) {
          console.log(`  Second drawtext filter (complete): ${drawtextFilters[1]}`);
        }
      }
      
      // Write filter string to a temp file for debugging
      const filterDebugPath = path.join(path.dirname(outputPath), `filter_debug_${Date.now()}.txt`);
      try {
        await fs.writeFile(filterDebugPath, vfString);
        console.log(`  Filter string saved to: ${filterDebugPath}`);
      } catch (e) {
        console.warn('Could not write filter debug file:', e);
      }

      ffmpegArgs.push(
        '-c:v', 'libx264',
        '-crf', '23', // Good quality (not lossless for faster processing)
        '-preset', 'medium',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-movflags', '+faststart',
        outputPath
      );

      // Verify drawtext filter is available before proceeding
      try {
        const { exec } = await import('child_process');
        const { promisify } = await import('util');
        const execAsync = promisify(exec);
        const filterCheck = await execAsync('ffmpeg -filters 2>&1 | grep -i "drawtext"', { maxBuffer: 1024 * 1024 });
        if (filterCheck.stdout && filterCheck.stdout.trim().length > 0) {
          console.log('✅ drawtext filter verified in FFmpeg');
          console.log(`   Filter info: ${filterCheck.stdout.trim().split('\n')[0]}`);
        } else {
          throw new Error('CRITICAL: drawtext filter not found. FFmpeg must be compiled with libfreetype support.');
        }
      } catch (filterError: any) {
        if (filterError.message && filterError.message.includes('CRITICAL')) {
          throw filterError;
        }
        // If grep fails (no match), that's also an error
        if (filterError.code === 1 || (filterError.stdout && filterError.stdout.trim().length === 0)) {
          throw new Error('CRITICAL: drawtext filter not available in FFmpeg. Install FFmpeg with libfreetype support.');
        }
        console.warn('⚠️ Could not verify drawtext filter:', filterError.message || filterError);
      }
      
      // Validate filter string before passing to FFmpeg
      if (vfString) {
        // Check for common syntax errors
        if (vfString.includes("''") || vfString.match(/enable=''/) || vfString.match(/text=''/)) {
          console.error('❌ CRITICAL: Filter string has syntax errors - empty quotes detected');
          console.error(`Problematic filter: ${vfString.substring(0, 500)}`);
          throw new Error('Filter syntax error: empty quotes in filter string');
        }
        
        // Log first complete filter for debugging
        if (drawtextFilters.length > 0) {
          console.log('📝 First drawtext filter (complete):');
          console.log(`   ${drawtextFilters[0]}`);
        }
      }

      // Execute ffmpeg
      await new Promise<void>((resolve, reject) => {
        console.log(`Executing ffmpeg with ${ffmpegArgs.length} arguments`);
        const ffmpeg = spawn('ffmpeg', ffmpegArgs);
        let stderr = '';
        let stdout = '';
        
        ffmpeg.stderr.on('data', (data) => {
          const output = data.toString();
          stderr += output;
          if (output.includes('time=')) {
            console.log(`FFmpeg progress: ${output.trim()}`);
          }
          // Immediately detect filter errors
          if (output.includes('No such filter') || output.includes('Filter not found') || output.includes('Invalid filter') || output.includes('Unknown filter')) {
            const errorMsg = `FFmpeg filter error: ${output.trim()}`;
            console.error(`❌ ${errorMsg}`);
            console.error(`🔍 Filter string that caused error (first 2000 chars):`);
            console.error(vfString ? vfString.substring(0, 2000) : 'null');
            console.error(`🔍 First drawtext filter:`);
            if (drawtextFilters.length > 0) {
              console.error(drawtextFilters[0]);
            }
            // Don't reject immediately - let it finish to get full error message
          }
        });
        
        ffmpeg.stdout.on('data', (data) => {
          stdout += data.toString();
        });
        
        ffmpeg.on('close', async (code) => {
          console.log(`FFmpeg exited with code: ${code}`);
          
          await new Promise(resolve => setTimeout(resolve, 1000));
          
          if (!outputPath) {
            reject(new Error('Output path not set'));
            return;
          }
          
          try {
            const stats = await fs.stat(outputPath);
            console.log(`Output file size: ${stats.size} bytes`);
            if (stats.size > 0) {
              resolve();
            } else {
              if (code !== 0) {
                const errorLines = stderr.split('\n').filter(line => 
                  line.includes('Error') || 
                  line.includes('Invalid') || 
                  line.includes('failed') ||
                  line.includes('cannot')
                );
                const errorMsg = errorLines.length > 0 
                  ? errorLines.join('; ') 
                  : stderr.slice(-1000);
                reject(new Error(`FFmpeg failed: ${errorMsg}`));
              } else {
                reject(new Error('FFmpeg completed but created empty output file'));
              }
            }
          } catch (statError) {
            const errorLines = stderr.split('\n').filter(line => 
              line.includes('Error') || 
              line.includes('Invalid') || 
              line.includes('failed') ||
              line.includes('cannot')
            );
            const errorMsg = errorLines.length > 0 
              ? errorLines.join('; ') 
              : stderr.slice(-1000);
            reject(new Error(`FFmpeg failed: ${errorMsg}`));
          }
        });
        
        ffmpeg.on('error', (error) => {
          reject(new Error(`Failed to start ffmpeg: ${error.message}`));
        });
      });

      // Read output file
      const outputBuffer = await fs.readFile(outputPath);

      // Clean up temporary files
      await fs.unlink(inputPath).catch(() => {});
      await fs.unlink(outputPath).catch(() => {});
      if (subtitlePath) {
        await fs.unlink(subtitlePath).catch(() => {});
      }
      if (subtitlePath) {
        await fs.unlink(subtitlePath).catch(() => {});
      }

      // Return the processed video file
      return new NextResponse(outputBuffer, {
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Disposition': `attachment; filename="exported_${startTime.replace(/:/g, '-')}_to_${endTime.replace(/:/g, '-')}.mp4"`,
        },
      });
    } catch (error) {
      // Clean up on error
      await fs.unlink(inputPath).catch(() => {});
      await fs.unlink(outputPath).catch(() => {});
      throw error;
    }

  } catch (error) {
    console.error('Error processing video export with subtitles:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    return NextResponse.json(
      { 
        error: 'Failed to export video with subtitles', 
        details: errorMessage
      },
      { status: 500 }
    );
  }
}

function timeToSeconds(timeStr: string): number {
  const parts = timeStr.split(':').map(Number);
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  } else if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  } else if (parts.length === 1) {
    return parts[0];
  }
  return 0;
}

function formatSRTTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const milliseconds = Math.floor((seconds % 1) * 1000);
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')},${milliseconds.toString().padStart(3, '0')}`;
}

function formatASSTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const centiseconds = Math.floor((seconds % 1) * 100);
  return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${centiseconds.toString().padStart(2, '0')}`;
}

function hexToBGR(hex: string): string {
  // Convert #ffffff to BGR format &Hffffff
  const hexColor = hex.replace('#', '');
  if (hexColor.length === 6) {
    // Convert RGB to BGR
    const r = hexColor.substring(0, 2);
    const g = hexColor.substring(2, 4);
    const b = hexColor.substring(4, 6);
    return `&H${b}${g}${r}`;
  }
  return '&Hffffff'; // Default white
}

function getAlignment(position?: 'bottom' | 'top' | 'center'): number {
  // ASS alignment: 2=bottom center, 8=top center, 5=middle center
  if (position === 'top') return 8;
  if (position === 'center') return 5;
  return 2; // bottom (default)
}

function generateASSFile(
  subtitles: Array<SubtitleEntry & { start: number; end: number }>, 
  videoWidth: number, 
  videoHeight: number, 
  globalStyle: GlobalSubtitleStyle,
  referenceDimensions: VideoDimensions
): string {
  // ASS file header with style that matches preview (no outline, white text)
  // Outline=0 means no outline, BorderStyle=1 means outline style
  let assContent = `[Script Info]
Title: Exported Subtitles
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,18,&Hffffff,&Hffffff,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,2,10,10,10,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  // Convert legacy pixel-based style to percentage-based config
  // Use reference dimensions to convert pixels to percentages
  const styleConfig: SubtitleStyleConfig = {
    position: globalStyle.position,
    fontSizePercent: fontSizeToPercent(globalStyle.fontSize, referenceDimensions.height),
    color: globalStyle.color,
    verticalMarginPercent: marginToPercent(32, referenceDimensions.height), // 32px margin
    maxWidthPercent: 80,
    lineHeight: 1.4,
    fontWeight: 'normal'
  };
  
  // Add each subtitle with unified styling
  subtitles.forEach((sub) => {
    // Get ASS style using unified percentage-based calculations
    const assStyle = getASSStyle(styleConfig, videoWidth, videoHeight);
    
    // Escape special characters in subtitle text
    const escapedText = sub.text
      .replace(/\\/g, '\\\\')
      .replace(/{/g, '\\{')
      .replace(/}/g, '\\}');
    
    // Create style override for this subtitle
    // \an = alignment, \fs = font size, \c = color
    // \bord = outline width (set to 0 for no outline)
    // \3c = outline color (set to transparent)
    // \pos(x,y) = absolute position
    const colorBGR = hexToBGR(assStyle.color);
    let styleOverrides = `{\\an${assStyle.alignment}\\fs${assStyle.fontSize}\\c${colorBGR}\\bord0\\3c&H00000000\\pos(${assStyle.x},${assStyle.y})}`;
    
    // ASS event format: Dialogue: 0,start,end,Default,,0,0,marginV,,text
    // When using \pos, marginV is ignored but we set it to 0
    assContent += `Dialogue: 0,${formatASSTime(sub.start)},${formatASSTime(sub.end)},Default,,0,0,0,,${styleOverrides}${escapedText}\n`;
  });

  return assContent;
}

