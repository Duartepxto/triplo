import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { certificate, savePictures } from './garagem/servidor.ts'

export default defineConfig(({ mode }) => ({
  plugins: [react(), savePictures()],
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.cert/**', '**/fotografias/**'] },
    // Without live reload: a game on the phone must not start over because a file was saved.
    ...(mode === 'telemovel' && { host: true, port: 5190, strictPort: true, hmr: false, https: certificate() }),
  },
}))
