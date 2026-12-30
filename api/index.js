// Vercel runs the whole backend as this one function (see vercel.json).
// apps/api/dist/vercel.mjs is created during the build by "npm run build:vercel".
export { default } from "../apps/api/dist/vercel.mjs";
