import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The web app runs on :5174 and proxies /api to the API on :4000, so the browser
// sees one origin (no CORS, session cookie just works).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:4000' },
  },
});
