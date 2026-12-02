/*
 * 平台大厅：品牌区 + 年龄/设备两组筛选 Tab + 游戏卡片网格。
 * 行为对齐静态线 app.js：包含式筛选、Tab 按本维度独立计数、筛选与滚动位置持久化。
 */
import { useEffect, useMemo, useState } from "react";
import { FilterTabs } from "@/components/common/FilterTabs";
import { GameCard } from "@/components/common/GameCard";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  AGE_TABS,
  CatalogError,
  DEVICE_TABS,
  getCatalog,
  type AgeFilter,
  type AgeTabValue,
  type DeviceFilter,
  type DeviceTabValue,
  type GameEntry,
} from "@/lib/catalog";
import { loadFilterPrefs, saveFilterPrefs, useHubFilterStore } from "@/stores/hubFilter";

const BASE_URL = import.meta.env.BASE_URL;

function countGames(catalog: GameEntry[], age: AgeFilter, device: DeviceFilter): number {
  return catalog.filter(
    (game) => (age === "all" || game.age === age || game.age === "all") && (device === "all" || game.device === device || game.device === "all"),
  ).length;
}

export default function LobbyPage() {
  const age = useHubFilterStore((state) => state.age);
  const device = useHubFilterStore((state) => state.device);
  const setAge = useHubFilterStore((state) => state.setAge);
  const setDevice = useHubFilterStore((state) => state.setDevice);

  /* 切换 Tab 立即持久化（与静态线一致），离开页面由 pagehide 兜底记录滚动位置 */
  const handleAgeChange = (value: AgeFilter) => {
    setAge(value);
    saveFilterPrefs();
  };
  const handleDeviceChange = (value: DeviceFilter) => {
    setDevice(value);
    saveFilterPrefs();
  };

  const [catalog, setCatalog] = useState<GameEntry[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  /* 目录数据缺失时可重试（重建目录缓存读取），异常回错误态（DES-GH004） */
  useEffect(() => {
    try {
      setCatalog(getCatalog());
      setLoadFailed(false);
    } catch (error) {
      if (error instanceof CatalogError) setLoadFailed(true);
      else throw error;
    }
  }, [retryTick]);

  /* 离开页面前记录筛选与滚动位置（pagehide 与静态线一致，跳转与 bfcache 均触发） */
  useEffect(() => {
    window.addEventListener("pagehide", saveFilterPrefs);
    return () => window.removeEventListener("pagehide", saveFilterPrefs);
  }, []);

  /* 首次渲染出卡片后恢复上次浏览位置（筛选恢复在 store 初始化完成） */
  useEffect(() => {
    if (!catalog) return;
    const { scrollY } = loadFilterPrefs();
    if (scrollY > 0) window.scrollTo(0, scrollY);
  }, [catalog]);

  const visibleGames = useMemo(
    () =>
      (catalog ?? []).filter(
        (game) =>
          (age === "all" || game.age === age || game.age === "all") &&
          (device === "all" || game.device === device || game.device === "all"),
      ),
    [catalog, age, device],
  );

  const ageCounts = useMemo(() => {
    const source = catalog ?? [];
    return Object.fromEntries(
      AGE_TABS.map((tab) => [tab.value, countGames(source, tab.value as AgeFilter, device)]),
    ) as Record<AgeTabValue, number>;
  }, [catalog, device]);

  const deviceCounts = useMemo(() => {
    const source = catalog ?? [];
    return Object.fromEntries(
      DEVICE_TABS.map((tab) => [tab.value, countGames(source, age, tab.value as DeviceFilter)]),
    ) as Record<DeviceTabValue, number>;
  }, [catalog, age]);

  if (loadFailed) {
    return (
      <main className="mx-auto flex max-w-[1320px] flex-col items-center gap-4 px-6 py-24 text-center">
        <p className="m-0 text-sm text-muted-foreground">游戏目录加载失败</p>
        <Button onClick={() => setRetryTick((tick) => tick + 1)}>刷新重试</Button>
      </main>
    );
  }

  return (
    <div className="mx-auto max-w-[1320px] px-6 pt-10 pb-[60px] max-[640px]:px-4 max-[640px]:pt-6 max-[640px]:pb-10">
      <header className="mb-10 text-center max-[640px]:mb-6">
        <div className="mb-3 flex items-center justify-center gap-4">
          <img
            src={`${BASE_URL}src/img/game.svg`}
            alt="游戏平台图标"
            className="size-14 rounded-md bg-accent p-2.5 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--primary)_8%,transparent)]"
          />
          <div>
            <p className="m-0 mb-1 text-xs font-bold tracking-[0.08em] uppercase text-muted-foreground">Game Hub</p>
            <h1 className="m-0 text-[28px] leading-tight font-bold max-[640px]:text-2xl">游戏平台</h1>
          </div>
        </div>
        <p className="m-0 text-[15px] text-muted-foreground">选择一款游戏开始游玩</p>
      </header>

      <div className="mb-3 flex flex-wrap justify-center gap-x-7 gap-y-2 max-[640px]:mb-2.5 max-[640px]:gap-x-4 max-[640px]:gap-y-1.5">
        <FilterTabs
          ariaLabel="按年龄筛选游戏"
          tabs={AGE_TABS}
          current={age}
          counts={ageCounts}
          onChange={handleAgeChange}
        />
        <FilterTabs
          ariaLabel="按设备筛选游戏"
          tabs={DEVICE_TABS}
          current={device}
          counts={deviceCounts}
          onChange={handleDeviceChange}
        />
      </div>

      <div
        className="mt-4 grid gap-3.5 grid-cols-[repeat(auto-fill,minmax(215px,1fr))] max-[640px]:mt-3 max-[640px]:grid-cols-2 max-[640px]:gap-3 max-[360px]:grid-cols-1"
        role="list"
        aria-label="游戏列表"
      >
        {catalog === null ? (
          /* 目录读取前一帧的骨架占位（同步导入正常不出现，保留态定义覆盖异常场景） */
          Array.from({ length: 10 }, (_, index) => (
            <div key={index} className="flex flex-col overflow-hidden rounded-md border border-border/90 bg-card">
              <Skeleton className="h-[92px] rounded-none" />
              <div className="flex flex-col gap-1.5 p-3">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-3 w-4/5" />
                <Skeleton className="h-3 w-3/5" />
              </div>
            </div>
          ))
        ) : visibleGames.length === 0 ? (
          <p className="col-span-full m-0 py-12 text-center text-sm text-muted-foreground">
            该分类下暂无游戏，看看其他分类吧
          </p>
        ) : (
          visibleGames.map((game) => <GameCard key={game.slug} game={game} />)
        )}
      </div>
    </div>
  );
}
