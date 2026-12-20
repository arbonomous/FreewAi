import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name: 'freewai-public-origin',
    transformIndexHtml(html) {
      const origin = new URL(process.env.FREEWAI_PUBLIC_ORIGIN || 'https://freewai.cloud.run').origin;
      return html.replaceAll('https://freewai.cloud.run', origin);
    },
  }],
});
