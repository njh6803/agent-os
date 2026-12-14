// 고지 전문을 보이는 두 모양의 안쪽(widget-login-state 명세 "고지", ADR 0064 이력 2026-11-16). 고지 줄의 "고지 전문"을 눌렀을 때
// 위젯 설정이 덮개로 보이기(`overlay`)나 대화 안의 카드로 보이기(`card`)를 골랐으면 선다. 펼침(`inline`)은 고지 줄이 그린다.
//
// - `NoticeFullOverlay`: 덮개(organisms/Overlay) 안. 제목 "고지 전문", 전문 칸, "닫기". 디자인 ch-notice-2.
// - `NoticeFullCard`: 대화 자리 끝의 테두리 카드. 아이콘과 제목 "고지 전문", 전문, "닫기". 디자인 ch-notice-3. 카드는 알림이
//   아니라 글이라 `role="group"` 이고 이름은 "고지 전문"이다. 대화와 함께 스크롤한다.
import { Button, Icon } from "@agent-os/ui";
import { useEffect, useRef } from "react";
import { NoticeText } from "../molecules/NoticeText";

/** 두 모양의 이름이자 보이는 제목. */
export const FULL_TITLE = "고지 전문";

export interface NoticeFullProps {
  readonly paragraphs: readonly string[];
  readonly onClose: () => void;
}

export function NoticeFullOverlay({ paragraphs, onClose }: NoticeFullProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 pt-6 pb-4">
      <h2 className="text-title font-semibold">{FULL_TITLE}</h2>
      <NoticeText paragraphs={paragraphs} placement="fill" />
      <Button variant="secondary" onClick={onClose}>
        닫기
      </Button>
    </div>
  );
}

export function NoticeFullCard({ paragraphs, onClose }: NoticeFullProps) {
  // 카드는 대화 끝에 서므로 대화가 길면 눌러도 화면 밖일 수 있다. 서면 카드가 포커스를 받아 화면 안으로 오고(포커스가 스크롤을
  // 따라온다), 화면 읽기 프로그램이 카드의 이름을 읽는다. 닫으면 포커스는 입력창으로 간다(WidgetScreen).
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    card.current?.focus();
  }, []);
  return (
    <div className="shrink-0 p-4">
      <div
        ref={card}
        role="group"
        aria-label={FULL_TITLE}
        tabIndex={-1}
        className="flex flex-col gap-3 rounded-m border border-border p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        <div className="flex items-center gap-2">
          <Icon name="info" size="16" />
          <span className="text-body font-semibold">{FULL_TITLE}</span>
        </div>
        <NoticeText paragraphs={paragraphs} placement="flow" />
        <Button variant="secondary" onClick={onClose}>
          닫기
        </Button>
      </div>
    </div>
  );
}
