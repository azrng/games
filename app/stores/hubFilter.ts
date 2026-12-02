/*
 * 大厅筛选状态：年龄 / 设备两档 + 滚动位置，持久化键与形状与静态线一致（app_game_hub_filters，CON-GH002）。
 * 非法取值按「全部」兜底；存储不可用时静默降级为不持久化。
 */
import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import { buildGameKey, safeGetJSON, safeSetJSON } from "@/lib/storage";
import { AGE_TABS, DEVICE_TABS, type AgeFilter, type DeviceFilter } from "@/lib/catalog";

export interface FilterPrefs {
  age: AgeFilter;
  device: DeviceFilter;
  scrollY: number;
}

const FILTERS_KEY = buildGameKey("hub", "filters");

function normalizeAge(value: unknown): AgeFilter {
  return AGE_TABS.some((tab) => tab.value === value) ? (value as AgeFilter) : "all";
}

function normalizeDevice(value: unknown): DeviceFilter {
  return DEVICE_TABS.some((tab) => tab.value === value) ? (value as DeviceFilter) : "all";
}

export function loadFilterPrefs(): FilterPrefs {
  const saved = safeGetJSON<Partial<FilterPrefs>>(FILTERS_KEY);
  return {
    age: normalizeAge(saved?.age),
    device: normalizeDevice(saved?.device),
    scrollY: typeof saved?.scrollY === "number" && saved.scrollY > 0 ? saved.scrollY : 0,
  };
}

interface HubFilterStore extends FilterPrefs {
  setAge: (age: AgeFilter) => void;
  setDevice: (device: DeviceFilter) => void;
}

export const useHubFilterStore = create<HubFilterStore>()(
  immer((set) => ({
    ...loadFilterPrefs(),
    setAge: (age) =>
      set((state) => {
        state.age = age;
      }),
    setDevice: (device) =>
      set((state) => {
        state.device = device;
      }),
  })),
);

/* 筛选变化与离开页面前写入；scrollY 取当前实际滚动位置（与静态线 pagehide 时机语义一致） */
export function saveFilterPrefs(): void {
  const { age, device } = useHubFilterStore.getState();
  safeSetJSON(FILTERS_KEY, {
    age,
    device,
    scrollY: typeof window !== "undefined" ? window.scrollY || 0 : 0,
  });
}
