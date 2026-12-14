// 고지 전문의 글. 문단마다 글자 그대로 그린다(마크다운으로 읽지 않는다. lib/notice.ts). 놓이는 자리가 셋이다.
//
// - `inline`: 고지 줄 안의 펼침. 높이가 200px 까지이고 넘으면 칸 안에서 세로로 스크롤한다. 그 칸은 키보드로도 스크롤할 수
//   있어야 해서(axe 의 scrollable-region-focusable) 이름 있는 영역이고 포커스를 받는다.
// - `fill`: 덮개 안. 남는 높이를 채우고 넘치면 칸 안에서 스크롤한다. 단추는 이 칸 밖에 있어 늘 보인다. 같은 까닭으로
//   이름 있는 영역이고 포커스를 받는다.
// - `flow`: 대화 안의 카드. 자르지 않고 그대로 늘어나, 대화 자리의 스크롤에 맡긴다.
//
// 200px 은 공통 크기의 단계가 아니라 이 칸의 상한이라 인라인 `style` 로 준다. 영역 칸의 안쪽 여백(`p-1`)은 칸 안쪽으로
// 그려지는 포커스 링이 글자와 겹치지 않게 하려는 것이다.
import { useId } from "react";

export type NoticeTextPlacement = "inline" | "fill" | "flow";

/** 고지 줄 안의 펼침이 자라는 최대 높이(px). 명세 "고지"가 200px 로 정했다. */
export const INLINE_MAX_HEIGHT = 200;

export interface NoticeTextProps {
  readonly paragraphs: readonly string[];
  readonly placement: NoticeTextPlacement;
  /** 이름 있는 영역의 이름. `flow` 는 영역이 아니라 쓰지 않는다. */
  readonly label?: string;
  /** 펼침 단추가 `aria-controls` 로 가리킬 id. */
  readonly id?: string;
}

export function NoticeText({ paragraphs, placement, label = "고지 전문", id }: NoticeTextProps) {
  const fallback = useId();
  const items = paragraphs.map((paragraph, index) => (
    // 문단은 글이 바뀌면 통째로 바뀌고 자리가 곧 이름이다.
    <p
      key={index}
      className={`${placement === "inline" ? "text-small text-text" : "text-body"} whitespace-pre-wrap wrap-anywhere`}
    >
      {paragraph}
    </p>
  ));
  if (placement === "flow") {
    return (
      <div id={id ?? fallback} className="flex flex-col gap-3">
        {items}
      </div>
    );
  }
  return (
    <div
      id={id ?? fallback}
      role="region"
      aria-label={label}
      tabIndex={0}
      style={placement === "inline" ? { maxHeight: INLINE_MAX_HEIGHT } : undefined}
      className={`flex flex-col gap-3 overflow-y-auto p-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring ${placement === "fill" ? "min-h-0 flex-1" : ""}`}
    >
      {items}
    </div>
  );
}
