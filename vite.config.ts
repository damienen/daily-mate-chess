import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { devvit } from '@devvit/start/vite';

export default defineConfig({
  plugins: [
    react(),
    tailwind(),
    devvit({
      client: {
        build: {
          rollupOptions: {
            // Replaces devvit's client onwarn, so it keeps its protobufjs rule too. ui-sdk's React modules start
            // with "use client" for server-rendering frameworks, which means nothing in this client bundle.
            onwarn(warning, warn) {
              if (warning.code === 'EVAL' && (warning.id ?? '').includes('node_modules/@protobufjs/inquire')) return;
              if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && warning.message.includes('@ui-sdk/')) return;
              warn(warning);
            },
          },
        },
      },
    }),
  ],
});
