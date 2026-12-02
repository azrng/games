/*
 * 筛选 Tab 组：胶囊样式与计数徽标，视觉对齐静态线 custom.css。
 * 计数由父组件按「本维度独立计数（另一维度取当前选中值）」的口径传入（静态线已确认口径）。
 */
import { cn } from "cn";

interface TabDef<T extends string> {
  value: T;
  label: string;
}

interface FilterTabsProps<T extends string> {
  ariaLabel: string;
  tabs: ReadonlyArray<TabDef<T>>;
  current: T;
  counts: Record<T, number>;
  onChange: (value: T) => void;
}

export function FilterTabs<T extends string>({ ariaLabel, tabs, current, counts, onChange }: FilterTabsProps<T>) {
  return (
    <div className="flex flex-wrap justify-center gap-2" role="tablist" aria-label={ariaLabel}>
      {tabs.map((tab) => {
        const selected = tab.value === current;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.value)}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold",
              "transition-colors duration-(--app-transition) hover:border-border-strong hover:text-foreground",
              selected
                ? "border-primary bg-primary text-primary-foreground hover:border-primary hover:text-primary-foreground"
                : "border-border bg-secondary text-muted-foreground",
            )}
          >
            <span>{tab.label}</span>
            <span className="text-xs font-medium opacity-75">{counts[tab.value]}</span>
          </button>
        );
      })}
    </div>
  );
}
