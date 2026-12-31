import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_');
  const allowedHosts = (env.VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS ?? '')
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean);

  return {
    plugins: [react()],
    base: './',
    server: {
      host: '0.0.0.0',
      port: 3000,
      ...(allowedHosts.length ? { allowedHosts } : {}),
    },
  };
});
