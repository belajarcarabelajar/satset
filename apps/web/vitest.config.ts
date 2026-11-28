import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      'virtual:pwa-register': path.resolve(__dirname, './test_init/pwaRegisterMock.ts'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    server: {
      deps: {
        inline: ['zod'],
      },
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'text-summary', 'json-summary'],
      include: ['src/lib/**/*.ts', 'src/utils/**/*.ts'],
      exclude: [
        'src/**/__tests__/**',
        'src/**/**.test.{ts,tsx}',
        // Infrastructure — depend on browser APIs / service workers
        'src/lib/db.ts',
        'src/lib/queryClient.ts',
        'src/lib/pwaRegister.ts',
        'src/lib/backgroundSync.ts',
        'src/lib/vitals.ts',
        'src/lib/breakpoints.ts',
        'src/lib/guideContent.ts',
        'src/lib/appVersion.ts',
        'src/lib/offlineCleanup.ts',
        // Integration-heavy: depend on the API client / IndexedDB
        'src/lib/syncManager.ts',
        'src/lib/sessionGuard.ts',
        'src/lib/pwaNotesQueue.ts',
        'src/lib/fileImport.ts',
        'src/lib/conflictResolver.ts',
        // AI API wrappers — require external API mocking
        'src/utils/aiContentUtils.ts',
        'src/utils/labelGenerator.ts',
        'src/utils/summaryGenerator.ts',
        'src/utils/titleGenerator.ts',
        'src/utils/writingAssistantGenerator.ts',
      ],
      thresholds: {
        branches: 70,
        functions: 80,
        lines: 80,
      },
    },
  },
});
