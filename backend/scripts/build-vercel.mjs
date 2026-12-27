import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { copyContactEmailLogo } from './copy-contact-email-logo.mjs';
import './copy-social-assets.mjs';

// Keep import.meta.url next to the codec worker and image assets, as in the Node build.
// Bundle workspace TypeScript without requiring Fly's custom Node export condition.
await copyContactEmailLogo();
await build({
  entryPoints: {
    vercel: 'src/app.ts',
    photoEncodingWorker: 'src/lib/server/photoEncodingWorker.ts',
  },
  outdir: 'dist/lib/server',
  alias: { '@anm/types': fileURLToPath(new URL('../../shared/types/src', import.meta.url)) },
  platform: 'node',
  target: 'node22',
  format: 'esm',
  bundle: true,
  packages: 'external',
});
