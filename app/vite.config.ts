import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Разрешаем открывать приложение через туннель cloudflared (для проверки в Telegram).
    allowedHosts: ['.trycloudflare.com'],
    // Слова загружает учитель через бота, они лежат в базе. На компьютере берём их с основного сайта.
    proxy: {
      '/api/words': { target: 'https://app-easy-english.vercel.app', changeOrigin: true },
    },
  },
});
