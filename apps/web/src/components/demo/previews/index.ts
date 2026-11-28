/**
 * @file index.ts
 * @description Barrel re-export for all feature preview components used on the
 * demo and landing pages. Import from this file to access any preview component
 * without specifying individual file paths.
 *
 * Exports:
 * - {@link FeaturePreviewDashboard}
 * - {@link FeaturePreviewNoteEditor}
 * - {@link FeaturePreviewAudioRecording}
 * - {@link FeaturePreviewObsidianSync}
 * - {@link FeaturePreviewTelegramIntegration}
 * - {@link FeaturePreviewStats}
 *
 * @module components/demo/previews
 */

export { default as FeaturePreviewDashboard } from './FeaturePreviewDashboard';
export { default as FeaturePreviewNoteEditor } from './FeaturePreviewNoteEditor';
export { default as FeaturePreviewAudioRecording } from './FeaturePreviewAudioRecording';
export { default as FeaturePreviewObsidianSync } from './FeaturePreviewObsidianSync';
export { default as FeaturePreviewTelegramIntegration } from './FeaturePreviewTelegramIntegration';
export { default as FeaturePreviewStats } from './FeaturePreviewStats';
