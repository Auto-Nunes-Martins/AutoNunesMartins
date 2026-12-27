import { adapter, onVercel } from '../../deployment/svelte-adapter.mjs';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter(),
    paths: { base: onVercel ? '/crm' : process.env.CRM_BASE_PATH || '' },
    alias: {
      $components: 'src/lib/components',
      $lib: 'src/lib',
    },
  },
};

export default config;
