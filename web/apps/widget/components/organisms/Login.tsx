// 로그인 상태의 화면 부품(widget-login-state 명세 "로그인 상태의 화면"과 "새 창 로그인과 돌아온 신호"). 위젯 앱의 부품이고
// 디자인 시스템에는 올리지 않는다(명세 "새 부품을 두는 자리"). 원천은 디자인 폴더의 `mk-04`(줄), `mk-13`(점), `ch-gate-1~3`
// (로그인 전 모양 셋)이다.
//
// - 줄(`LoginLine`): 위쪽 띠 아래에 선다. 로그인하지 않았으면 "로그인하지 않음"과 로그인 단추(잠긴 화면에서는 단추 없이 글만),
//   로그인했으면 형광 초록 점과 이름이다. 이름은 글자 그대로 한 줄이고 넘치면 말줄임이다. 점은 꾸밈이라 화면 읽기
//   프로그램에 숨기고 로그인했다는 것은 이름이나 "로그인됨"이 말한다.
// - 로그인 전 모양 셋: 대화 안의 카드(`LoginCard`), 입력 자리를 단추로 바꾸는 바닥(`LoginBar`), 첫 화면 안내 안의 단추
//   (`LoginIntro`). 입력창이 남는 둘(카드, 안내 안의 단추)의 막힌 입력창 문구는 부르는 쪽이 정한다.
// - 로그인 단추를 누른 뒤의 안내(`LoginNote`): 창을 열었으면 "새 창에서 로그인한 뒤 이 창으로 돌아와 주세요.", 열지 못했으면
//   "새 창을 열지 못했습니다."와 로그인 페이지로 가는 링크다. 링크는 새 탭으로 열고 연결을 끊는다(`rel="noopener"`). 위젯이 그
//   창의 손잡이를 들 수 없어 연결을 둘 까닭이 없다.
// - 로그인한 줄의 "로그아웃" 단추(widget-login-state 티켓 08): 로그아웃 주소가 있을 때만 이름 오른쪽에 선다. 이름이 길면
//   이름이 말줄임으로 줄고 단추는 줄지 않는다. 창 없이 부르는 동안은 불러오는 중이다. 새 창으로 여는 사이트는 로그인과 같은
//   안내(`LogoutNote`)가 줄 아래에 선다. 글만 다르다("로그아웃", "로그아웃 페이지 열기").
import { Button, Icon } from "@agent-os/ui";
import type { LoginWindow } from "../../lib/login";
import type { LogoutWindow } from "../../lib/logout";

/** 로그인 단추 하나. 줄과 로그인 전 모양이 같은 단추를 그린다. */
export interface LoginButton {
  readonly label: string;
  /** 주소의 검사를 지난 로그인 주소. 열지 못했을 때의 링크가 쓴다. */
  readonly url: string;
  readonly window: LoginWindow;
  readonly onPress: () => void;
  /** 쓸 수 없다. URL 방식의 창이 물을 곳을 잃은 화면의 안내 단추가 쓴다(줄은 `frozen` 으로 한꺼번에 막는다). */
  readonly disabled?: boolean;
}

/** 새 창을 연 뒤의 안내 한 줄. 로그인과 로그아웃이 글만 달리 쓴다. 창을 열었으면 안내, 열지 못했으면 새 탭 링크다. */
function WindowNote({
  window,
  url,
  opened,
  link,
}: {
  readonly window: LoginWindow;
  readonly url: string;
  readonly opened: string;
  readonly link: string;
}) {
  if (window === "idle") {
    return null;
  }
  return (
    <p role="status" className="text-small text-text-muted">
      {window === "opened" ? (
        opened
      ) : (
        <>
          새 창을 열지 못했습니다.{" "}
          <a
            href={url}
            target="_blank"
            rel="noopener"
            className="rounded-s text-accent underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            {link}
          </a>
        </>
      )}
    </p>
  );
}

export function LoginNote({ window, url }: { readonly window: LoginWindow; readonly url: string }) {
  return (
    <WindowNote
      window={window}
      url={url}
      opened="새 창에서 로그인한 뒤 이 창으로 돌아와 주세요."
      link="로그인 페이지 열기"
    />
  );
}

/** 이름 줄의 로그아웃 단추 하나. */
export interface LogoutButton {
  /** 주소의 검사를 지난 로그아웃 주소. 열지 못했을 때의 링크가 쓴다. */
  readonly url: string;
  readonly window: LogoutWindow;
  /** 창 없이 부른 요청을 기다리는 중이다. */
  readonly busy: boolean;
  readonly onPress: () => void;
}

export function LogoutNote({
  window,
  url,
}: {
  readonly window: LogoutWindow;
  readonly url: string;
}) {
  return (
    <WindowNote
      window={window}
      url={url}
      opened="새 창에서 로그아웃한 뒤 이 창으로 돌아와 주세요."
      link="로그아웃 페이지 열기"
    />
  );
}

/**
 * 로그인 상태 줄. `frozen` 은 줄 안의 단추를 단추마다가 아니라 줄 하나의 상태로 막는다(로그인 단추와 로그아웃 단추가 모두 이
 * 상태를 따른다). URL 방식의 창이 물을 곳을 잃은 화면이 켜고, 이름이나 "로그인하지 않음"은 앞서 받은 답대로 남는다.
 */
export type LoginLineProps = (
  | {
      readonly kind: "logged-out";
      /** null 이면 단추를 그리지 않는다(로그인해야 질문할 수 있는 화면은 단추를 모양 쪽에 둔다). */
      readonly button: LoginButton | null;
    }
  | {
      readonly kind: "signed-in";
      readonly name: string | null;
      /** 로그아웃 주소가 있을 때만 준다. 없거나 null 이면 단추를 그리지 않는다. */
      readonly logout?: LogoutButton | null;
    }
) & { readonly frozen?: boolean };

export function LoginLine(props: LoginLineProps) {
  const frozen = props.frozen === true;
  if (props.kind === "signed-in") {
    const { logout = null } = props;
    return (
      <div
        role="group"
        aria-label="로그인 상태"
        className="flex shrink-0 flex-col gap-1 border-b border-border py-2 pr-2 pl-4"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full bg-signed-in-dot shadow-signed-in-dot"
            />
            <span className="min-w-0 truncate text-body font-medium">
              {props.name ?? "로그인됨"}
            </span>
          </span>
          {logout === null ? null : (
            // 이름이 길어도 "로그아웃"은 줄지 않는다. 줄어드는 것은 이름이다.
            <span className="shrink-0">
              <Button
                variant="secondary"
                loading={logout.busy}
                disabled={frozen}
                onClick={logout.onPress}
              >
                로그아웃
              </Button>
            </span>
          )}
        </div>
        {logout === null ? null : <LogoutNote window={logout.window} url={logout.url} />}
      </div>
    );
  }
  const { button } = props;
  return (
    <div
      role="group"
      aria-label="로그인 상태"
      className="flex shrink-0 flex-col gap-1 border-b border-border py-2 pr-2 pl-4"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 flex-1 truncate text-small text-text-muted">로그인하지 않음</span>
        {button === null ? null : (
          <Button
            variant="secondary"
            data-login-press="true"
            disabled={frozen}
            onClick={button.onPress}
          >
            {button.label}
          </Button>
        )}
      </div>
      {button === null ? null : <LoginNote window={button.window} url={button.url} />}
    </div>
  );
}

const RECORDED = "로그인하면 질문과 출력이 그 계정과 함께 기록됩니다.";

/** 대화 안의 카드. 첫 화면 문장은 카드 아래에 선다. */
export function LoginCard({
  button,
  intro,
}: {
  readonly button: LoginButton;
  readonly intro: string | null;
}) {
  return (
    <div className="flex flex-col gap-4 p-4">
      <div
        role="group"
        aria-label="로그인 안내"
        className="flex flex-col gap-3 rounded-m border border-border p-4"
      >
        <div className="flex items-center gap-2">
          <Icon name="info" size="16" />
          <span className="text-body font-semibold">로그인해야 질문할 수 있습니다</span>
        </div>
        <p className="text-body">{RECORDED}</p>
        <LoginNote window={button.window} url={button.url} />
        <div className="grid">
          <Button
            variant="primary"
            data-login-press="true"
            disabled={button.disabled === true}
            onClick={button.onPress}
          >
            {button.label}
          </Button>
        </div>
      </div>
      {intro === null ? null : <p className="text-center text-body">{intro}</p>}
    </div>
  );
}

/** 입력 자리를 단추로 바꾸는 바닥. 입력창과 보내기가 서던 자리에 선다. */
export function LoginBar({ button }: { readonly button: LoginButton }) {
  return (
    <div className="flex shrink-0 flex-col gap-2 border-t border-border p-3">
      <p className="text-small text-text-muted">{RECORDED}</p>
      <LoginNote window={button.window} url={button.url} />
      <div className="grid">
        <Button
          variant="primary"
          data-login-press="true"
          disabled={button.disabled === true}
          onClick={button.onPress}
        >
          {button.label}
        </Button>
      </div>
    </div>
  );
}

/** 첫 화면 안내 안의 단추. */
export function LoginIntro({
  button,
  intro,
}: {
  readonly button: LoginButton;
  readonly intro: string | null;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 p-4 text-center">
      {intro === null ? null : <p className="text-body">{intro}</p>}
      <p className="text-small text-text-muted">로그인하면 질문할 수 있습니다.</p>
      <LoginNote window={button.window} url={button.url} />
      <div className="mt-2">
        <Button
          variant="primary"
          data-login-press="true"
          disabled={button.disabled === true}
          onClick={button.onPress}
        >
          {button.label}
        </Button>
      </div>
    </div>
  );
}
