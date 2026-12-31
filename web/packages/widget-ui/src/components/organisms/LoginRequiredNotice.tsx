// 로그인 요구로 끝난 질문 아래의 안내(step-up-login 명세 "위젯의 로그인 안내", 디자인 `mk-01`, `mk-03`, `mk-04`). 실패 알림 대신
// 서는 것이라 위험 색을 쓰지 않는다. 만료 알림 카드처럼 위젯의 부품이고 디자인 시스템에는 올리지 않는다.
//
// - 모양은 둘이다. 로그인 안내(`login`)는 자물쇠 아이콘과 제목이고, 다시 보낼 질문이 있으면(`resend`) 본문과 단추가 붙는다.
//   단추를 그리지 않을 때(위젯이 스스로 로그인 단추를 그리는 동안)도 본문은 남는다. 답할 수 없는 질문 안내(`unanswerable`)는 정보
//   아이콘과 제목뿐이다.
// - 안내에는 도구 이름, 실행 식별자, "다시 보내기", 기록 안내문을 두지 않는다. 고장이 아니라 운영자에게 알릴 것이 없고,
//   로그인하지 않고 다시 보내면 같은 결과가 나온다.
// - 화면 읽기 프로그램이 읽는 카드의 이름은 로그인 카드의 "로그인 안내"와 겹치지 않는다. 둘이 한 화면에 설 수 있다.
// - 카드는 포커스를 옮기지 않고 카드 자체는 live 영역이 아니다(로그인 안내의 단추 앞 문장만 `LoginNote` 가 읽히게 둔다).
//   제목을 읽는 일은 화면의 숨긴 읽기 영역이 맡는다.
// - 단추나 링크에 포커스가 있는데 그것이 사라지면 `onFocusLost` 를 부른다. 옮길 곳은 화면(pages/WidgetScreen)이 정한다.
import { Button, Icon, type IconName } from "@agent-os/ui";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  LOGIN_NOTICE_BODY,
  LOGIN_NOTICE_BUTTON,
  LOGIN_NOTICE_NAME,
  LOGIN_NOTICE_TITLE,
  UNANSWERABLE_NAME,
  UNANSWERABLE_TITLE,
} from "../../lib/login";
import { LoginNote, type LoginButton } from "./Login";

/** 로그인 안내의 단추. 단추의 글은 고정이라 부르는 쪽이 주지 않는다. */
export type NoticeButton = Omit<LoginButton, "label">;

/** 로그인 주소가 있는 위젯이 걸린 질문의 안내에 주는 것. `button` 이 null 이면 제목과 본문만 남는다. */
export interface NoticeLogin {
  readonly button: NoticeButton | null;
}

export type LoginRequiredNoticeProps = { readonly onFocusLost?: (root: ParentNode) => void } & (
  | { readonly kind: "unanswerable" }
  | {
      readonly kind: "login";
      /**
       * 로그인한 뒤 다시 보낼 질문이 있을 때의 본문과 단추. null 이면 제목만 그린다. 단추의 글은 고정이라 부르는 쪽이 주지 않고,
       * 단추가 null 이면 본문만 남는다.
       */
      readonly resend: { readonly button: NoticeButton | null } | null;
    }
);

/**
 * 안의 것이 사라질 때 포커스를 쥐고 있었으면 알린다. 지워지는 노드의 정리는 DOM 에서 떼기 전에 돌아 `activeElement` 가 아직
 * 그것이다. `contents` 라 배치에 끼지 않는다.
 */
function FocusHolder({
  onLost,
  children,
}: {
  readonly onLost: ((root: ParentNode) => void) | undefined;
  readonly children: ReactNode;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const latest = useRef(onLost);
  useLayoutEffect(() => {
    latest.current = onLost;
  });
  useLayoutEffect(() => {
    const element = holder.current;
    return () => {
      const root = element?.getRootNode();
      if (
        element !== null &&
        (root instanceof Document || root instanceof ShadowRoot) &&
        element.contains(root.activeElement)
      ) {
        latest.current?.(root);
      }
    };
  }, []);
  return (
    <div ref={holder} className="contents">
      {children}
    </div>
  );
}

function Card({
  name,
  icon,
  title,
  children = null,
}: {
  readonly name: string;
  readonly icon: IconName;
  readonly title: string;
  readonly children?: React.ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={name}
      className="flex flex-col gap-3 rounded-m border border-border p-4"
    >
      <div className="flex items-start gap-2">
        {/* 제목이 두 줄이 되어도 아이콘이 첫 줄의 가운데에 선다. */}
        <span className="flex h-lh shrink-0 items-center text-body text-text-muted">
          <Icon name={icon} size="16" />
        </span>
        <span className="text-body font-semibold">{title}</span>
      </div>
      {children}
    </div>
  );
}

export function LoginRequiredNotice(props: LoginRequiredNoticeProps) {
  if (props.kind === "unanswerable") {
    return <Card name={UNANSWERABLE_NAME} icon="info" title={UNANSWERABLE_TITLE} />;
  }
  const { resend } = props;
  return (
    <Card name={LOGIN_NOTICE_NAME} icon="lock" title={LOGIN_NOTICE_TITLE}>
      {resend === null ? null : (
        <>
          <p className="text-body">{LOGIN_NOTICE_BODY}</p>
          {resend.button === null ? null : (
            <FocusHolder onLost={props.onFocusLost}>
              <LoginNote window={resend.button.window} url={resend.button.url} />
              <div className="grid">
                <Button
                  variant="primary"
                  data-login-press="true"
                  disabled={resend.button.disabled === true}
                  onClick={resend.button.onPress}
                >
                  {LOGIN_NOTICE_BUTTON}
                </Button>
              </div>
            </FocusHolder>
          )}
        </>
      )}
    </Card>
  );
}
