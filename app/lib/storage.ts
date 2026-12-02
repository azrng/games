/*
 * localStorage 统一封装：键名约定与静态线 src/js/store.js 对齐（CON-GH002）。
 * 所有存储读写失败（隐私模式、配额等）一律静默降级为不持久化，不中断页面功能。
 */

const APP_PREFIX = "app";

export function buildGameKey(slug: string, field: string): string {
  return `${APP_PREFIX}_game_${slug}_${field}`;
}

export function buildKey(name: string): string {
  return `${APP_PREFIX}${name}`;
}

export function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* 存储不可用时跳过持久化 */
  }
}

export function safeRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* 同上 */
  }
}

export function safeGetJSON<T>(key: string): T | null {
  const raw = safeGet(key);
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function safeSetJSON(key: string, value: unknown): void {
  safeSet(key, JSON.stringify(value));
}

export function getGameValue(slug: string, field: string, fallbackValue: string): string {
  const value = safeGet(buildGameKey(slug, field));
  return value === null ? fallbackValue : value;
}

export function setGameValue(slug: string, field: string, value: string): void {
  safeSet(buildGameKey(slug, field), value);
}

export function getGameJSON<T>(slug: string, field: string): T | null {
  return safeGetJSON<T>(buildGameKey(slug, field));
}

export function setGameJSON(slug: string, field: string, value: unknown): void {
  safeSetJSON(buildGameKey(slug, field), value);
}

export function removeGameValue(slug: string, field: string): void {
  safeRemove(buildGameKey(slug, field));
}

/*
 * 旧键迁移读取：优先新键；缺失时按序读取旧键（app_<legacyKey>），读到即迁移写入新键。
 * 语义与静态线 store.js 的 getGameValueWithLegacy 一致（2048 最高分旧键 app_bestScore）。
 */
export function getGameValueWithLegacy(
  slug: string,
  field: string,
  legacyKeys: string[],
  fallbackValue: string,
): string {
  const value = safeGet(buildGameKey(slug, field));
  if (value !== null) return value;

  for (const legacyKey of legacyKeys) {
    const legacyValue = safeGet(buildKey(legacyKey));
    if (legacyValue !== null) {
      safeRemove(buildKey(legacyKey));
      setGameValue(slug, field, legacyValue);
      return legacyValue;
    }
  }

  return fallbackValue;
}
