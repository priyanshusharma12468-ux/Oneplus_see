import { Buffer } from 'node:buffer';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    apply: 'serve',
  },
  plugins: [react(), {
    name: 'offline-assets',
    enforce:'post',
    generateBundle(_,bundle){
      const assets=Object.keys(bundle).filter(file=>file.startsWith('assets/') && /\.(js|mjs|css|wasm|woff2)$/.test(file));
      this.emitFile({type:'asset',fileName:'offline-assets.json',source:JSON.stringify(assets.map(file=>'/'+file))});
    },
  }, {
    name: 'protect-browser-config',
    configResolved({env}) {
      for (const [name,value] of Object.entries(env)) {
        if (!name.startsWith('VITE_') || !value) continue;
        const token = String(value);
        let role;
        if (token.startsWith('eyJ')) {
          try { role = JSON.parse(Buffer.from(token.split('.')[1], 'base64url')).role; }
          catch { /* Not a JWT */ }
        }
        if (/SECRET|SERVICE_ROLE|PRIVATE_KEY|(?:OPENAI|GEMINI|GOOGLE)_API_KEY/i.test(name) ||
            /^(sb_secret_|sk-|AIza)/.test(token) || role==='service_role') {
          throw new Error('Private credentials must stay on the server. Remove ' + name + ' from browser config.');
        }
      }
    },
  }],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
});
