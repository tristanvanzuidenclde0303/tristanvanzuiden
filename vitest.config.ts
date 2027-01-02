import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'node',
          environment: 'node',
          globals: true,
          include: ['packages/{types,agent-core,skills,providers}/test/**/*.test.ts', 'apps/api/test/**/*.test.ts'],
        },
      },
      {
        plugins: [react()],
        test: {
          name: 'dom',
          environment: 'jsdom',
          globals: true,
          setupFiles: ['./vitest.setup.ts'],
          include: ['packages/ui/test/**/*.test.tsx', 'apps/dashboard/test/**/*.test.tsx'],
        },
      },
    ],
  },
});
