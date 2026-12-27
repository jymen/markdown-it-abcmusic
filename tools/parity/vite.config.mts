// The app's own Vite config (its `$lib` and `$utils` aliases), with this folder allowed outside its root.
// Expects the AbcMusicStudio checkout beside this repository.
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import appConfig from "../../../AbcMusicStudioSvelte/vite.config.ts";

const app = resolve(dirname(fileURLToPath(import.meta.url)), "../../../AbcMusicStudioSvelte");

export default async (env: Parameters<Extract<typeof appConfig, (...args: never[]) => unknown>>[0]) => {
  const config = typeof appConfig === "function" ? await appConfig(env) : appConfig;
  return { ...config, root: app, server: { ...(config.server ?? {}), fs: { strict: false } } };
};
