// 사이트 화면의 탭 줄(portal-admin 티켓 07, 완성 화면 `ch-form-4.dc.html`). 고른 탭은 글자를 굵게 하고 아래에 2px 선을 긋는다. 바뀐
// 칸이 든 탭 이름 뒤에는 그 칸 수가 흐리게 선다. 오류가 든 탭은 바뀐 칸 수 대신 위험 아이콘과 오류 칸 수가 선다(티켓 08).
// 좁은 폭에서 탭이 넘치면 줄이 옆으로 밀린다.
//
// 키보드는 탭 패턴을 따른다. 탭 줄은 고른 탭 하나로만 들어가고(`tabIndex`가 고른 탭만 0이다), 좌우 화살표 키가 옆 탭을 고르며
// 포커스도 함께 옮긴다. 처음·끝 키는 첫 탭과 마지막 탭이다. 탭을 고르는 것은 화면을 떠나는 것이 아니라서 양식의 값은 그대로다.
//
// 탭이 가리키는 패널은 쓰는 쪽이 `${idPrefix}-panel` 이라는 `id` 로 그리고 `aria-labelledby` 를 `${idPrefix}-tab-<탭>` 으로 단다.
import { Icon } from "@agent-os/ui";
import { useRef } from "react";
import type { KeyboardEvent } from "react";

export interface TabItem<Id extends string> {
  readonly id: Id;
  readonly label: string;
  /** 그 탭의 바뀐 칸 수. 0 이면 보이지 않는다. */
  readonly count: number;
  /** 그 탭의 오류 칸 수. 0 보다 크면 바뀐 칸 수 대신 위험 아이콘과 이 수가 선다. */
  readonly errorCount?: number;
}

interface TabBarProps<Id extends string> {
  readonly items: readonly TabItem<Id>[];
  readonly selected: Id;
  readonly onSelect: (id: Id) => void;
  /** 탭과 패널의 `id` 를 짓는 머리. */
  readonly idPrefix: string;
  /** 탭 줄의 이름. */
  readonly label: string;
}

/** 탭의 `id`. 패널이 `aria-labelledby` 로 가리킨다. */
export function tabId(idPrefix: string, id: string): string {
  return `${idPrefix}-tab-${id}`;
}

/** 패널의 `id`. */
export function panelId(idPrefix: string): string {
  return `${idPrefix}-panel`;
}

export function TabBar<Id extends string>({
  items,
  selected,
  onSelect,
  idPrefix,
  label,
}: TabBarProps<Id>) {
  const refs = useRef(new Map<Id, HTMLButtonElement>());

  function move(to: number): void {
    const target = items[(to + items.length) % items.length];
    if (target === undefined) {
      return;
    }
    onSelect(target.id);
    refs.current.get(target.id)?.focus();
  }

  function onKeyDown(event: KeyboardEvent, at: number): void {
    switch (event.key) {
      case "ArrowRight":
        move(at + 1);
        break;
      case "ArrowLeft":
        move(at - 1);
        break;
      case "Home":
        move(0);
        break;
      case "End":
        move(items.length - 1);
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex gap-4 overflow-x-auto border-b border-border"
    >
      {items.map((item, at) => {
        const current = item.id === selected;
        return (
          <button
            key={item.id}
            ref={(element) => {
              if (element === null) {
                refs.current.delete(item.id);
              } else {
                refs.current.set(item.id, element);
              }
            }}
            id={tabId(idPrefix, item.id)}
            type="button"
            role="tab"
            aria-selected={current}
            aria-controls={panelId(idPrefix)}
            tabIndex={current ? 0 : -1}
            onClick={() => {
              onSelect(item.id);
            }}
            onKeyDown={(event) => {
              onKeyDown(event, at);
            }}
            className={`relative -mb-px h-control shrink-0 whitespace-nowrap border-b-2 px-1 text-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${
              current
                ? "border-accent font-medium text-text"
                : "border-transparent text-text-muted hover:text-text"
            }`}
          >
            {item.label}
            {(item.errorCount ?? 0) > 0 ? (
              <>
                {" "}
                {/* 위험 아이콘과 수는 눈에만 보이고 화면 읽기 프로그램에는 "오류 칸 N개"를 한 덩이로 읽힌다. */}
                <span
                  aria-hidden="true"
                  className="inline-flex items-center gap-1 align-middle font-regular text-danger"
                >
                  <Icon name="circle-x" size="14" />
                  {item.errorCount}
                </span>
                <span className="sr-only">오류 칸 {item.errorCount}개</span>
              </>
            ) : item.count === 0 ? null : (
              <>
                {" "}
                {/* 눈에는 수만, 화면 읽기 프로그램에는 "바뀐 칸 N개"를 한 덩이로 읽힌다(나눠 두면 이름 계산이 공백을 자른다). */}
                <span aria-hidden="true" className="font-regular text-text-muted">
                  {item.count}
                </span>
                <span className="sr-only">바뀐 칸 {item.count}개</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}
