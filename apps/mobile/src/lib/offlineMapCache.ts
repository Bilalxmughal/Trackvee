import * as FileSystem from 'expo-file-system/legacy';

const CACHE_DIR = `${FileSystem.cacheDirectory}map-tiles/`;

function tileFilePath(z: number, x: number, y: number): string {
  return `${CACHE_DIR}${z}_${x}_${y}.png`;
}

export async function ensureCacheDir() {
  const info = await FileSystem.getInfoAsync(CACHE_DIR);
  if (!info.exists) await FileSystem.makeDirectoryAsync(CACHE_DIR, { intermediates: true });
}

export function localTileUri(z: number, x: number, y: number): string {
  return `file://${tileFilePath(z, x, y).replace('file://', '')}`;
}

export async function isTileCached(z: number, x: number, y: number): Promise<boolean> {
  try {
    const info = await FileSystem.getInfoAsync(tileFilePath(z, x, y));
    return info.exists && (info as any).size > 0;
  } catch { return false; }
}

export async function getCacheSize(): Promise<{ count: number; bytes: number }> {
  try {
    await ensureCacheDir();
    const files = await FileSystem.readDirectoryAsync(CACHE_DIR);
    let bytes = 0;
    for (const f of files) {
      const info = await FileSystem.getInfoAsync(`${CACHE_DIR}${f}`);
      if (info.exists) bytes += (info as any).size ?? 0;
    }
    return { count: files.length, bytes };
  } catch { return { count: 0, bytes: 0 }; }
}

export async function clearCache(): Promise<void> {
  try {
    await FileSystem.deleteAsync(CACHE_DIR, { idempotent: true });
  } catch {}
}
