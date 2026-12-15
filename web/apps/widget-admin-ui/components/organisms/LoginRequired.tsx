// "로그인이 필요하다" 화면의 한 칸(portal-admin 티켓 04, 그림 mk-login, mk-login-states). 이 화면은 로그인을 받지 않는다. 계정은
// 관리 화면의 것이라 "관리 화면에서 로그인"으로 관리 화면을 새 탭으로 열고, 거기서 로그인한 뒤 이 탭으로 돌아오면 다시 확인한다.
// 서버 요청은 하지 않는다. 다시 확인은 처리기(`onRecheck`)를 받아 부른다.
//
// 상태는 넷이다. 알림이 가른다. 글과 배치는 그림(mk-login, mk-login-states)을 그대로 따른다. 알림은 제목 위에 서고, 단추는 카드
// 안에서 오른쪽으로 정렬해 "다시 확인"이 앞, "관리 화면에서 로그인"이 뒤다.
// - `signed-out`: 알림 없이 안내와 로그인 링크, 다시 확인.
// - `expired`: 이 탭에서 로그인이 한 번 확인된 뒤 끊겼다. "로그인이 끝났다" 알림이 함께 선다.
// - `unverified`: 위젯 관리 서버가 로그인을 확인하지 못했다. 로그인하지 않은 것과 다르다. 알림과 다시 확인만 있고 로그인 링크는
//   없다(로그인한 사람에게 로그인하라고 하지 않으려는 것이다).
// - `insecure`: 브라우저가 이 페이지를 보안 맥락으로 보지 않아 로그인 쿠키를 쓸 수 없다. 요청을 보내지 않으므로 다시 확인도 없다.
import { Alert, Button, Card } from "@agent-os/ui";
import { NewTabMark } from "../molecules/NewTabMark";

export type LoginRequiredState = "signed-out" | "expired" | "unverified" | "insecure";

interface LoginRequiredProps {
  readonly state: LoginRequiredState;
  /** 관리 화면의 주소. 아직 모르면 null 이라 링크를 두지 않는다. */
  readonly adminLink: string | null;
  /** 다시 확인하는 중이다. 이미 보인 화면은 그대로 두고 단추만 불러오는 중이 된다. */
  readonly rechecking: boolean;
  readonly onRecheck: () => void;
}

// 주 버튼과 같은 모양의 링크다. 링크는 버튼 컴포넌트로 지을 수 없어 같은 클래스를 쓴다(admin-style 의 로그인 틀과 같은 어림).
const LOGIN_LINK =
  "inline-flex h-control items-center justify-center gap-2 whitespace-nowrap rounded-m border border-transparent bg-primary px-3 text-body font-medium text-on-primary hover:bg-primary-hover active:bg-primary-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

export function LoginRequired({ state, adminLink, rechecking, onRecheck }: LoginRequiredProps) {
  const canLogIn = state === "signed-out" || state === "expired";
  return (
    <>
      {state === "expired" ? (
        <Alert title="로그인이 끝났다" tone="info">
          오래 쓰지 않았거나 관리 화면에서 로그아웃했다. 관리 화면에서 다시 로그인한다.
        </Alert>
      ) : null}
      {state === "unverified" ? (
        <Alert title="로그인을 확인하지 못했다" tone="warning">
          위젯 관리 화면은 로그인을 Agent OS 서버에 물어 확인하는데 그 서버가 답하지 않는다. 서버가
          다시 뜬 뒤 다시 확인한다.
        </Alert>
      ) : null}
      {state === "insecure" ? (
        <Alert title="이 주소에서는 로그인할 수 없다" tone="warning">
          로그인은 https 주소나 이 서버 자신(<span className="font-mono text-mono">localhost</span>
          )에서만 된다.
        </Alert>
      ) : null}
      <div className="flex flex-col gap-2">
        <h1 className="text-title wrap-anywhere">로그인이 필요하다</h1>
        <p className="text-body text-text-muted">
          위젯 관리 화면은 Agent OS 관리 화면에 로그인한 운영자 계정으로 들어온다. 관리 화면에서
          로그인한 뒤 이 탭으로 돌아온다.
        </p>
      </div>
      {state === "insecure" ? null : (
        <Card padding="4">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button variant="secondary" loading={rechecking} onClick={onRecheck}>
                다시 확인
              </Button>
              {canLogIn && adminLink !== null ? (
                <a
                  href={adminLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={LOGIN_LINK}
                >
                  관리 화면에서 로그인
                  <NewTabMark />
                </a>
              ) : null}
            </div>
            {canLogIn ? (
              <p className="text-small text-text-muted">
                이 탭으로 돌아오면 로그인을 다시 확인한다.
              </p>
            ) : null}
          </div>
        </Card>
      )}
    </>
  );
}
