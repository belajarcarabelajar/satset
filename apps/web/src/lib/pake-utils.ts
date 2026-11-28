/**
 * Utility functions for adapting the web application when running inside
 * a Tauri-based desktop wrapper like Pake.
 */

declare global {
  interface Window {
    __TAURI__?: unknown;
  }
}

/**
 * Detects if the application is running inside a Tauri environment.
 * @returns boolean True if running in Tauri, false otherwise.
 */
export const isTauri = (): boolean => {
  // Check for the injection of the __TAURI__ object on the window
  return typeof window !== 'undefined' && window.__TAURI__ !== undefined;
};

/**
 * Centralized helper for downloading Blobs.
 * Currently uses standard web APIs, but provides a single integration point
 * if Tauri-specific filesystem APIs are needed in the future.
 * 
 * @param blob The Blob to download
 * @param filename The desired filename
 */
export const downloadBlob = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  
  // Append to body is required in some browsers
  document.body.appendChild(link);
  link.click();
  
  // Cleanup
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
