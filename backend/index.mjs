// Vercel owns the HTTP listener. Do not start Fly's migrations or periodic workers here.
export { app as default } from './dist/lib/server/vercel.js';
