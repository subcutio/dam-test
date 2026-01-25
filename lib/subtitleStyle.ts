/**
 * Unified Subtitle Style Configuration
 * All sizing and positioning uses percentages relative to video resolution
 * This ensures preview and export match pixel-for-pixel
 */

export interface SubtitleStyleConfig {
  // Position: 'bottom' | 'top' | 'center'
  position: 'bottom' | 'top' | 'center';
  
  // Font size as percentage of video height (e.g., 2.0 = 2% of video height)
  fontSizePercent: number;
  
  // Text color (hex format)
  color: string;
  
  // Vertical margin as percentage of video height (e.g., 8.0 = 8% from edge)
  verticalMarginPercent: number;
  
  // Max width as percentage of video width (e.g., 80 = 80% of video width)
  maxWidthPercent: number;
  
  // Line height multiplier (e.g., 1.4)
  lineHeight: number;
  
  // Font weight (normal or bold)
  fontWeight: 'normal' | 'bold';
}

// Default style configuration
export const DEFAULT_SUBTITLE_STYLE: SubtitleStyleConfig = {
  position: 'bottom',
  fontSizePercent: 1.67, // ~18px at 1080p (18/1080 = 1.67%)
  color: '#ffffff',
  verticalMarginPercent: 2.96, // ~32px at 1080p (32/1080 = 2.96%)
  maxWidthPercent: 80,
  lineHeight: 1.4,
  fontWeight: 'normal'
};

/**
 * Convert percentage-based style to pixel values for preview rendering
 */
export function getPreviewStyle(
  config: SubtitleStyleConfig,
  containerWidth: number,
  containerHeight: number
): {
  fontSize: string;
  color: string;
  maxWidth: string;
  lineHeight: number;
  fontWeight: string;
  position: {
    top?: string;
    bottom?: string;
    left: string;
    right: string;
    transform?: string;
  };
} {
  // Ensure we have valid dimensions
  const safeHeight = containerHeight > 0 ? containerHeight : 1080;
  const safeWidth = containerWidth > 0 ? containerWidth : 1920;
  
  const fontSizePx = Math.max(12, (safeHeight * config.fontSizePercent) / 100); // Minimum 12px
  const marginPx = Math.max(0, (safeHeight * config.verticalMarginPercent) / 100);
  const maxWidthPx = (safeWidth * config.maxWidthPercent) / 100;

  let position: {
    top?: string;
    bottom?: string;
    left: string;
    right: string;
    transform?: string;
  } = {
    left: '0',
    right: '0'
  };

  if (config.position === 'top') {
    position.top = `${marginPx}px`;
  } else if (config.position === 'center') {
    position.top = '50%';
    position.transform = 'translateY(-50%)';
  } else {
    // bottom
    position.bottom = `${marginPx}px`;
  }

  return {
    fontSize: `${fontSizePx}px`,
    color: config.color,
    maxWidth: `${maxWidthPx}px`,
    lineHeight: config.lineHeight,
    fontWeight: config.fontWeight,
    position
  };
}

/**
 * Convert percentage-based style to ASS format for FFmpeg export
 */
export function getASSStyle(
  config: SubtitleStyleConfig,
  videoWidth: number,
  videoHeight: number
): {
  fontSize: number;
  color: string;
  alignment: number;
  x: number;
  y: number;
  maxWidth: number;
} {
  // Font size in pixels (ASS uses pixels)
  const fontSize = Math.round((videoHeight * config.fontSizePercent) / 100);
  
  // Position calculation
  const marginPx = Math.round((videoHeight * config.verticalMarginPercent) / 100);
  const maxWidthPx = Math.round((videoWidth * config.maxWidthPercent) / 100);
  
  // ASS alignment: 2=bottom center, 8=top center, 5=middle center
  let alignment: number;
  let x: number;
  let y: number;
  
  x = Math.floor(videoWidth / 2); // Always center horizontally
  
  if (config.position === 'top') {
    alignment = 8;
    y = marginPx;
  } else if (config.position === 'center') {
    alignment = 5;
    y = Math.floor(videoHeight / 2);
  } else {
    // bottom
    alignment = 2;
    y = videoHeight - marginPx;
  }

  return {
    fontSize,
    color: config.color,
    alignment,
    x,
    y,
    maxWidth: maxWidthPx
  };
}

/**
 * Convert legacy pixel-based fontSize to percentage
 */
export function fontSizeToPercent(fontSizePx: number, referenceHeight: number = 1080): number {
  return (fontSizePx / referenceHeight) * 100;
}

/**
 * Convert legacy pixel-based margin to percentage
 */
export function marginToPercent(marginPx: number, referenceHeight: number = 1080): number {
  return (marginPx / referenceHeight) * 100;
}

