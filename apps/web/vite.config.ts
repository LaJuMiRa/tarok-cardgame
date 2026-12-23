import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Ohne die Adresse des Spielservers würde die Seite online laden, aber kein Tisch ginge auf
if (process.env.VERCEL && !process.env.VITE_SPIELSERVER) {
  throw new Error('In Vercel fehlt die Umgebungsvariable VITE_SPIELSERVER, z. B. https://tarok-server.NAME.workers.dev');
}

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } },
  },
});
