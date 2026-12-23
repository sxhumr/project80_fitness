// Vercel function entry. It serves every /api/* request through the compiled Express app.
// `npm run build` compiles src/ (and the shared package) before Vercel bundles this file.
export { default } from '../dist/vercel.js'
