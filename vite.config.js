import {readFileSync} from 'node:fs';
import { Buffer } from 'node:buffer';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    apply: 'serve',
  },
  plugins: [react(), {
    // Keep shared layout and theme rules with the document even when a mobile
    // browser misses a stylesheet request. Route styles still load on demand.
    name: 'luminous-shell-styles',
    generateBundle(){ this.emitFile({type:'asset',fileName:'version.json',source:readFileSync(new URL('./shared/version.json',import.meta.url))}); },
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        let included = false;
        const result = html.replace(/<link\b[^>]*\brel="stylesheet"[^>]*>/g, tag => {
          const path = tag.match(/\bhref="\/([^"]+)"/)?.[1];
          const sheet = bundle?.[path];
          if (sheet?.type !== 'asset') return tag;
          const css = Buffer.from(sheet.source).toString('utf8');
          if (!css.includes('--font-sans:')) return tag;
          if (/<\/style/i.test(css)) throw Error('Invalid shell stylesheet');
          included = true;
          return `<style data-luminous-shell>${css}</style>`;
        });
        if (!included) throw Error('Missing shared Luminous styles in production HTML');
        return result;
      },
    },
  }, {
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
