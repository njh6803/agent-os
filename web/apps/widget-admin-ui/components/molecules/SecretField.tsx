// 저장해 둔 항목의 비밀 값 칸(portal-login-admin 티켓 08, 완성 화면 `mk-secret-states.dc.html`). 저장한 값은 다시 보이지 않으므로 평소에는
// 상태(설정됨, 확인하지 못함)와 "바꾸기"가 서고, 열리면 빈 가린 입력이 선다. 열린 까닭(명세 "비밀 값 칸")과 "그만두기"가 있는지는 쓰는
// 쪽(`secretViewOf`)이 정해 넘긴다.
//
// "바꾸기"를 누르면 입력으로, "그만두기"를 누르면 "바꾸기"로 포커스가 간다. 칸이 스스로 열릴 때(주소나 식별자를 고쳤을 때)는 옮기지
// 않는다. 운영자는 고치던 칸에 있어야 한다. 그래서 누른 때에만 옮길 곳을 적어 두고 모양이 바뀐 뒤 옮긴다.
import { Button } from "@agent-os/ui";
import { useEffect, useId, useRef } from "react";
import type { SecretView } from "../../lib/login-server-form/state";
import { SecretStateMark } from "./SecretStateMark";
import { SiteTextField } from "./SiteTextField";

const LABEL = "비밀 값 (Client Secret)";

const CLOSED_HELP = {
  set: "저장한 값은 다시 보여 주지 않는다.",
  must_reenter: null,
  unknown:
    "위젯 테스트 페이지의 서버가 답하지 않아 쓸 수 있는 값인지 확인하지 못했다. 저장해 둔 값은 그대로 있다.",
} as const;

const OPEN_HELP = {
  change: "저장하면 앞의 값은 사라진다. 그만두면 지금 값을 그대로 쓴다.",
  connection: "로그인 서버 주소나 클라이언트 식별자를 고치면 비밀 값도 새로 넣어야 저장된다.",
  reenter:
    "저장해 둔 값을 풀지 못한다. 위젯 테스트 페이지의 서명 키가 바뀌면 이렇게 된다. 회사에서 받은 값을 다시 넣는다.",
} as const;

interface SecretFieldProps {
  readonly view: SecretView;
  readonly value: string;
  readonly changed: boolean;
  /** 저장을 보내거나 새로 읽는 동안이다. */
  readonly locked: boolean;
  readonly error: string | null;
  readonly onChange: (value: string) => void;
  /** "바꾸기"를 눌렀다. */
  readonly onOpen: () => void;
  /** "그만두기"를 눌렀다. 넣은 값을 버린다. */
  readonly onCancel: () => void;
}

export function SecretField({
  view,
  value,
  changed,
  locked,
  error,
  onChange,
  onOpen,
  onCancel,
}: SecretFieldProps) {
  const labelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const focusNext = useRef<"input" | "button" | null>(null);

  useEffect(() => {
    const target = focusNext.current;
    if (target === null) {
      return;
    }
    focusNext.current = null;
    const element = root.current?.querySelector(target);
    if (element instanceof HTMLElement) {
      element.focus();
    }
  }, [view.kind]);

  return (
    <div ref={root} className="flex min-w-0 flex-col gap-1">
      {view.kind === "closed" ? (
        <>
          <span id={labelId} className="text-small font-medium text-text">
            {LABEL}
          </span>
          <div
            role="group"
            aria-labelledby={labelId}
            className="flex min-h-control items-center justify-between gap-3 rounded-m border border-border py-1 pr-1 pl-3 text-body"
          >
            <SecretStateMark state={view.state} />
            <Button
              variant="secondary"
              aria-label="바꾸기: 비밀 값"
              disabled={locked}
              onClick={() => {
                focusNext.current = "input";
                onOpen();
              }}
            >
              바꾸기
            </Button>
          </div>
          <p className="text-small text-text-muted">{CLOSED_HELP[view.state]}</p>
        </>
      ) : (
        <>
          {view.mark === null ? null : (
            <p className="mb-1 text-body">
              <SecretStateMark state={view.mark} />
            </p>
          )}
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <SiteTextField
                field="client_secret"
                label={LABEL}
                type="password"
                autoComplete="new-password"
                value={value}
                changed={changed}
                locked={locked}
                help={OPEN_HELP[view.help]}
                error={error}
                onChange={onChange}
              />
            </div>
            {view.help === "change" ? (
              <div className="pt-6">
                <Button
                  variant="secondary"
                  aria-label="그만두기: 비밀 값 바꾸기"
                  disabled={locked}
                  onClick={() => {
                    focusNext.current = "button";
                    onCancel();
                  }}
                >
                  그만두기
                </Button>
              </div>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
