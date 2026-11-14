import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
export default defineConfig({ root: import.meta.dirname, cacheDir: process.env.TEMP + '/c6/vitecache', plugins: [react(), tailwind()], server: { port: 5199, strictPort: true } });
