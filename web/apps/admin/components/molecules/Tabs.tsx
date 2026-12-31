// 화면 안의 탭(answer-eval 명세 "화면", 그림 Main·home-a-sets·run-b). 수가 있으면 글자 옆에 서고, 고른 탭은 아래 2px 줄과
// 굵은 글자다.
// 방향 글쇠로 옮기면 그 탭이 곧바로 고른 것이 되고(WAI-ARIA 탭 패턴의 자동 활성), 고른 탭만 Tab 순서에 든다. 고른 탭은
// 쓰는 쪽이 든다(화면은 주소의 질의에 적는다).
import { type KeyboardEvent, useRef } from "react";

export interface TabItem<K extends string> {
  readonly key: K;
  readonly label: string;
  /** 없으면 글자만 선다. */
  readonly count?: number;
}

interface TabsProps<K extends string> {
  /** 탭 목록의 이름. */
  readonly label: string;
  readonly items: readonly TabItem<K>[];
  readonly selected: K;
  readonly onSelect: (key: K) => void;
  /** 탭이 가리키는 본문 칸의 id. 본문은 쓰는 쪽이 `role="tabpanel"` 로 세우고 `aria-labelledby` 로 `tabId` 를 가리킨다. */
  readonly panelId: string;
  /** 탭의 id 앞글. `tabId(idPrefix, key)` 가 그 id 다. */
  readonly idPrefix: string;
}

export function tabId(idPrefix: string, key: string): string {
  return `${idPrefix}-tab-${key}`;
}

const STATE = {
  selected: "border-text font-medium text-text",
  other: "border-transparent font-regular text-text-muted hover:text-text",
} as const satisfies Record<"selected" | "other", string>;

export function Tabs<K extends string>({
  label,
  items,
  selected,
  onSelect,
  panelId,
  idPrefix,
}: TabsProps<K>) {
  const buttons = useRef(new Map<K, HTMLButtonElement>());

  /** 방향 글쇠와 Home·End 로 옮긴다. 끝에서는 반대쪽 끝으로 돈다. 조합 글쇠(Alt+왼쪽은 뒤로 가기)는 브라우저에 맡긴다. */
  function onKeyDown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    const at = items.findIndex((item) => item.key === selected);
    const target = targetOf(event.key, at, items.length);
    const item = target === null ? undefined : items[target];
    if (item === undefined) {
      return;
    }
    event.preventDefault();
    onSelect(item.key);
    buttons.current.get(item.key)?.focus();
  }

  return (
    <div role="tablist" aria-label={label} className="flex gap-4 border-b border-border">
      {items.map((item) => {
        const current = item.key === selected;
        return (
          <button
            key={item.key}
            ref={(element) => {
              if (element === null) {
                buttons.current.delete(item.key);
              } else {
                buttons.current.set(item.key, element);
              }
            }}
            type="button"
            role="tab"
            id={tabId(idPrefix, item.key)}
            aria-selected={current}
            aria-controls={panelId}
            tabIndex={current ? 0 : -1}
            onClick={() => {
              onSelect(item.key);
            }}
            onKeyDown={onKeyDown}
            className={`-mb-px h-control border-b-2 px-1 text-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${STATE[current ? "selected" : "other"]}`}
          >
            {item.label}
            {item.count === undefined ? null : (
              <>
                {" "}
                <span className={current ? "text-text-muted" : undefined}>{item.count}</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** 누른 글쇠가 가리키는 탭의 차례. 옮기는 글쇠가 아니면 null 이다. */
function targetOf(key: string, at: number, count: number): number | null {
  switch (key) {
    case "ArrowRight":
      return (at + 1) % count;
    case "ArrowLeft":
      return (at - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}
