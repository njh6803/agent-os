// 입력창 아래 줄(widget-login-state 명세 "고지"와 "문의 링크", 디자인 mk-03·ch-notice-1·ch-contact-1). 왼쪽에 고지의 짧은 줄의
// 글과 글자 단추 "고지 전문"이 서고, 오른쪽 끝에 문의 링크가 선다. 짧은 줄과 전문이 둘 다 있으면 글과 단추, 전문만 있으면
// 단추만, 짧은 줄만 있으면 글만이고, 둘 다 없으면 고지가 없다. 고지를 확인했는지와 상관없이 늘 선다. 다만 로그인 모드
// 사이트의 로그인 전에는 화면(WidgetScreen)이 고지를 넘기지 않아 문의 링크만 혼자 한 줄에 서고, 로그인하면 고지 줄의 오른쪽
// 끝으로 옮겨 선다. 고지도 문의 링크도 없으면 줄이 없다.
//
// - 고지는 이름 "고지"의 묶음(`role="group"`)이다. 문의 링크는 그 묶음 밖의 오른쪽 끝에 서고 줄어들지 않는다. 고지가 감기면
//   남는 폭 안에서 감기고, 펼친 전문도 그 폭 안에 선다. 고지가 없으면 링크 하나만 선 줄이다.
// - 단추는 전문을 보이는 법(위젯 설정의 `notice_full_style`)마다 다르게 알린다. 펼침(`inline`)과 카드(`card`)는 누를 때마다
//   펼치고 접는 단추라 `aria-expanded` 로 알리고, 덮개(`overlay`)는 대화상자를 연다고 알린다. 펼침일 때만 이 줄 안에 전문이
//   펼쳐진다. 덮개와 카드는 화면이 따로 세운다(WidgetScreen).
import { useId } from "react";
import { ContactLink } from "../molecules/ContactLink";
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
  /** 문의 링크의 주소. null 이면 링크가 없다. */
  readonly contactUrl: string | null;
}

export function NoticeLine({
  summary,
  paragraphs,
  style,
  open,
  onToggle,
  contactUrl,
}: NoticeLineProps) {
  const spread = useId();
  const notice = summary !== null || paragraphs !== null;
  if (!notice && contactUrl === null) {
    return null;
  }
  const inline = style === "inline";
  return (
    <div
      className={`flex shrink-0 items-baseline gap-3 border-t border-border px-4 py-2 text-small text-text-muted ${notice ? "" : "justify-end"}`}
    >
      {notice ? (
        <div role="group" aria-label="고지" className="flex min-w-0 flex-1 flex-col gap-2">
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
      ) : null}
      {contactUrl === null ? null : <ContactLink href={contactUrl} />}
    </div>
  );
}
