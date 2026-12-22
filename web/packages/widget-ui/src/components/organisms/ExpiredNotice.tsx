// 만료 알림의 세 모양(widget-login-state 명세 "만료 알림과 되돌려 놓는 질문", 디자인 `mk-08`과 `ch-expiry-1~3`). 위젯 앱의 부품이고
// 디자인 시스템에는 올리지 않는다. 어느 모양으로 보일지는 위젯 설정의 `expiry_notice_style` 이 정하고, 부르는 쪽(WidgetScreen)이 고른다.
//
// - 카드(`ExpiredCard`): 대화 끝, 마지막 출력 아래에 선다. 지난 대화와 적어 둔 질문이 그대로 보이고 보내기만 막힌다. 단추는 보조
//   "로그인 없이 계속", 주 "다시 로그인" 순이다.
// - 덮는 상자(`ExpiredOverlay`): 덮개(organisms/Overlay) 안에 선다. 위에서 아래로 아이콘, 제목, 본문, 폭을 채운 주 단추 "다시
//   로그인", 보조 단추 "로그인 없이 계속"이다. 덮인 동안 지난 대화와 입력창은 보이지 않는다.
// - 띠(`ExpiredBand`): 입력창 위에 선다. 제목에만 마침표가 붙고 본문은 첫 문장 하나로 줄며 둘째 문장과 단추 아래 흐린 글이 없다.
//
// 본문의 첫 문장은 로그인 주소가 없으면 "이 사이트에서 다시 로그인한 뒤 이 창으로 돌아와 주세요."가 대신하고, 그때는 "다시
// 로그인"이 없다(사이트가 로그인을 자기 페이지에서 맡는 경우다). 둘째 문장 "적어 둔 질문은 입력창에 남아 있습니다."는 카드와
// 덮는 상자에만 있고 입력창에 글이 있을 때만 보인다. "로그인 없이 계속"은 사이트가 `anonymous: true` 로 답했을 때만 있다.
// 아이콘은 글 옆의 꾸밈이라 화면 읽기 프로그램에서 숨는다(Icon 이 숨긴다). 경고는 색만이 아니라 아이콘 모양과 제목으로도 말한다.
import { Button, Icon } from "@agent-os/ui";
import {
  EXPIRED_ANONYMOUS_LABEL,
  EXPIRED_ANONYMOUS_NOTE,
  EXPIRED_BODY,
  EXPIRED_BODY_BAND,
  EXPIRED_KEPT,
  EXPIRED_TITLE,
  EXPIRED_WITHOUT_URL,
} from "../../lib/login";
import { LoginNote, type LoginButton } from "./Login";

/** 덮는 상자 모양의 덮개 이름이자 보이는 제목. */
export const EXPIRED_OVERLAY_TITLE = EXPIRED_TITLE;

/** "로그인 없이 계속" 단추 하나. */
export interface AnonymousButton {
  /** 까닭 `continue-anonymous` 를 실은 물음의 답을 기다리는 중이다. 단추가 불러오는 중이 되고 누름을 무시한다. */
  readonly busy: boolean;
  readonly onPress: () => void;
}

export interface ExpiredNoticeProps {
  /** "다시 로그인" 단추. null 이면 로그인 주소가 없어 단추 없이 글만 선다. */
  readonly login: LoginButton | null;
  /** "로그인 없이 계속". null 이면 사이트가 익명 계속을 허락하지 않아(`anonymous: true` 가 아니다) 그리지 않는다. */
  readonly anonymous: AnonymousButton | null;
  /** 입력창에 되돌려 놓은 질문(글)이 있다. 둘째 문장이 보인다. 띠 모양은 이 값을 읽지 않는다. */
  readonly kept: boolean;
}

/** 본문의 글. 첫 문장과, 있으면 둘째 문장이다. */
function sentences({ login, kept }: ExpiredNoticeProps): readonly string[] {
  const first = login === null ? EXPIRED_WITHOUT_URL : EXPIRED_BODY;
  return kept ? [first, EXPIRED_KEPT] : [first];
}

/**
 * 로그인 단추와 그 뒤의 안내, 익명 단추 둘. 로그인 단추는 로그인 단추와 같은 길이라(07) 누르면 부르는 쪽이 창을 연다. 누른
 * 처리가 스스로 토큰을 물으므로 위젯 틀의 "안을 눌렀다" 물음이 겹치지 않게 표시를 단다(`data-login-press`).
 */
function Buttons({
  login,
  anonymous,
  order,
}: {
  readonly login: LoginButton | null;
  readonly anonymous: AnonymousButton | null;
  /** 보조가 먼저인 모양(카드, 띠)과 주가 먼저인 모양(덮는 상자). */
  readonly order: "secondary-first" | "primary-first";
}) {
  const primary =
    login === null ? null : (
      <Button variant="primary" data-login-press="true" onClick={login.onPress}>
        {login.label}
      </Button>
    );
  const secondary =
    anonymous === null ? null : (
      <Button
        variant="secondary"
        data-login-press="true"
        loading={anonymous.busy}
        onClick={anonymous.onPress}
      >
        {EXPIRED_ANONYMOUS_LABEL}
      </Button>
    );
  return order === "secondary-first" ? (
    <>
      {secondary}
      {primary}
    </>
  ) : (
    <>
      {primary}
      {secondary}
    </>
  );
}

function Warning({ size }: { readonly size: "16" | "20" }) {
  return (
    <span className="flex text-warning">
      <Icon name="triangle-alert" size={size} />
    </span>
  );
}

export function ExpiredCard(props: ExpiredNoticeProps) {
  const { login, anonymous } = props;
  const hasButtons = login !== null || anonymous !== null;
  return (
    <div className="shrink-0 p-4">
      <div
        role="group"
        aria-label="로그인 시간 만료"
        className="flex flex-col gap-3 rounded-m border border-border p-4"
      >
        <div className="flex items-center gap-2">
          <Warning size="16" />
          <span className="text-body font-semibold">{EXPIRED_TITLE}</span>
        </div>
        <p className="text-body">{sentences(props).join(" ")}</p>
        {login === null ? null : <LoginNote window={login.window} url={login.url} />}
        {hasButtons ? (
          <div className="grid gap-2">
            <Buttons login={login} anonymous={anonymous} order="secondary-first" />
          </div>
        ) : null}
        {anonymous === null ? null : (
          <p className="text-small text-text-muted">{EXPIRED_ANONYMOUS_NOTE}</p>
        )}
      </div>
    </div>
  );
}

export function ExpiredOverlay(props: ExpiredNoticeProps) {
  const { login, anonymous } = props;
  const hasButtons = login !== null || anonymous !== null;
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center gap-3 px-4 py-6">
      <Warning size="20" />
      <h2 className="text-title font-semibold">{EXPIRED_OVERLAY_TITLE}</h2>
      <p className="text-body">{sentences(props).join(" ")}</p>
      {login === null ? null : <LoginNote window={login.window} url={login.url} />}
      {hasButtons ? (
        <div className="mt-2 grid gap-2">
          <Buttons login={login} anonymous={anonymous} order="primary-first" />
        </div>
      ) : null}
      {anonymous === null ? null : (
        <p className="text-small text-text-muted">{EXPIRED_ANONYMOUS_NOTE}</p>
      )}
    </div>
  );
}

export function ExpiredBand({ login, anonymous }: ExpiredNoticeProps) {
  const hasButtons = login !== null || anonymous !== null;
  return (
    <div role="status" className="flex shrink-0 flex-col gap-2 border-t border-border px-4 py-2">
      <div className="flex items-center gap-2">
        <Warning size="16" />
        <span className="text-small font-semibold">{EXPIRED_TITLE}.</span>
      </div>
      <p className="text-small text-text-muted">
        {login === null ? EXPIRED_WITHOUT_URL : EXPIRED_BODY_BAND}
      </p>
      {login === null ? null : <LoginNote window={login.window} url={login.url} />}
      {hasButtons ? (
        <div className="flex justify-end gap-2">
          <Buttons login={login} anonymous={anonymous} order="secondary-first" />
        </div>
      ) : null}
    </div>
  );
}
