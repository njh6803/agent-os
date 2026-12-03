// 입력창 아래의 고지 줄(widget-login-state 명세 "고지", 디자인 mk-03·ch-notice-1). 왼쪽에 짧은 줄의 글과 글자 단추 "고지 전문"이
// 선다. 짧은 줄과 전문이 둘 다 있으면 글과 단추, 전문만 있으면 단추만, 짧은 줄만 있으면 글만이고, 둘 다 없으면 줄이 없다.
// 고지를 확인했는지와 상관없이 늘 선다(로그인 전의 예외는 뒤 티켓이 짓는다).
//
// - 이름 "고지"의 묶음(`role="group"`)이다.
// - 단추는 전문을 보이는 법(위젯 설정의 `notice_full_style`)마다 다르게 알린다. 펼침(`inline`)과 카드(`card`)는 누를 때마다
//   펼치고 접는 단추라 `aria-expanded` 로 알리고, 덮개(`overlay`)는 대화상자를 연다고 알린다. 펼침일 때만 이 줄 안에 전문이
//   펼쳐진다. 덮개와 카드는 화면이 따로 세운다(WidgetScreen).
import { useId } from "react";
import { NoticeText } from "../molecules/NoticeText";
import { TextButton } from "../molecules/TextButton";
import type { NoticeFullStyle } from "../../lib/widgetSettings";

export interface NoticeLineProps {
  /** 짧은 줄의 글. null 이면 글을 그리지 않는다. */
  readonly summary: string | null;
  /** 전문의 문단. null 이면 "고지 전문" 단추가 없다. */
  readonly paragraphs: readonly string[] | null;
  readonly style: NoticeFullStyle;
  /** 전문이 보이는 중이다(펼쳤거나 덮개나 카드가 서 있다). */
  readonly open: boolean;
  readonly onToggle: () => void;
}

export function NoticeLine({ summary, paragraphs, style, open, onToggle }: NoticeLineProps) {
  const spread = useId();
  if (summary === null && paragraphs === null) {
    return null;
  }
  const inline = style === "inline";
  return (
    <div
      role="group"
      aria-label="고지"
      className="flex shrink-0 flex-col gap-2 border-t border-border px-4 py-2 text-small text-text-muted"
    >
      <p>
        {summary === null ? null : `${summary} `}
        {paragraphs === null ? null : (
          <TextButton
            onClick={onToggle}
            expanded={style === "overlay" ? undefined : open}
            controls={inline && open ? spread : undefined}
            popup={style === "overlay"}
          >
            고지 전문
          </TextButton>
        )}
      </p>
      {inline && open && paragraphs !== null ? (
        <NoticeText paragraphs={paragraphs} placement="inline" id={spread} />
      ) : null}
    </div>
  );
}
