import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relative asset paths so the built folder can be zipped and uploaded to a game portal.
  base: './',
  plugins: [react()],
});
