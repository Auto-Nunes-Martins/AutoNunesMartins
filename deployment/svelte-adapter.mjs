// The Fly image and local builds keep the Node adapter, even after merging V2.
import node from '@sveltejs/adapter-node';
import vercel from '@sveltejs/adapter-vercel';

export const onVercel = process.env.VERCEL === '1';

export function adapter() {
  if (!onVercel) return node();
  // Public photo/avatar links stay relative. Only server functions get the API binding.
  process.env.PUBLIC_BACKEND_URL = '';
  process.env.PUBLIC_WEBSITE_URL = process.env.VERCEL_URL
    ? 'https://' + process.env.VERCEL_URL
    : '';
  return vercel({ runtime: 'nodejs22.x' });
}
