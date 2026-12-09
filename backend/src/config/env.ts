import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";

// Путь одинаково работает из src/config и из dist/config, независимо от cwd.
try {
  loadEnvFile(fileURLToPath(new URL("../../.env", import.meta.url)));
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}

function requiredUrl(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Не задана переменная окружения ${name}.`);
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`Переменная ${name} должна содержать корректный URL.`);
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error(`Переменная ${name} должна содержать HTTP(S) URL.`);
  }
  return url.href;
}

export const env = {
  inshortsApiUrl: requiredUrl("INSHORTS_API_URL"),
  mymemoryApiUrl: requiredUrl("MYMEMORY_API_URL"),
  astrowayApiUrl: requiredUrl("ASTROWAY_API_URL"),
  astrowaySourceUrl: requiredUrl("ASTROWAY_SOURCE_URL"),
  mymemoryEmail: process.env.MYMEMORY_EMAIL?.trim(),
};
