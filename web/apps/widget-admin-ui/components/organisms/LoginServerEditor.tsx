// 로그인 서버 등록 화면의 몸(portal-login-admin 티켓 07, 완성 화면 `mk-new.dc.html`, `mk-save-failed.dc.html`). 머리, 회사에 등록할 주소
// 상자, 칸, 저장 띠를 엮는다. 양식의 상태와 그것을 바꾸는 규칙은 `lib/login-server-form/state.ts` 가 들고, 이 부품은 그것을 화면에 잇고
// "등록"을 누르면 받은 처리기(`onRegister`)로 요청을 일으킨다. 서버에 직접 묻지 않는다(층 규칙).
//
// 저장이 되지 못하면 양식은 그대로이고(비밀 값도 남는다) 까닭은 저장 띠의 글과 칸 아래의 오류로 보인다. 거절이면 첫 오류 칸에 포커스가
// 간다. 적은 값이 있는 채로 다른 곳으로 가는 링크를 누르면 사이트 화면과 같은 확인 창이 한 번 묻는다. 저장이 되면 비밀 값을 버린다.
import Link from "next/link";
import { useEffect, useReducer, useRef } from "react";
import type { RegisterLoginServerResult } from "../../api/operator";
import { useLeaveGuard } from "../../hooks/leaveGuard";
import { useUnsavedHold } from "../../hooks/unsaved";
import { createOf, type LoginServerCreate } from "../../lib/login-server-form/form";
import {
  changedOf,
  initialLoginServerState,
  reduce,
  rejectedOf,
  type LoginServerNotSaved,
  type LoginServerPreview,
} from "../../lib/login-server-form/state";
import type { LoginServerField } from "../../lib/login-server-form/violations";
import { LOGIN_SERVERS_PATH } from "../../lib/paths";
import { LoginServerSaveBar } from "../molecules/LoginServerSaveBar";
import { LeaveDialog } from "./LeaveDialog";
import { LoginServerFields } from "./LoginServerFields";
import { RegistrationAddresses, type AddressesRead } from "./RegistrationAddresses";

interface LoginServerEditorProps {
  /** 회사에 등록할 주소의 틀을 읽는 일의 지금 상태. */
  readonly addresses: AddressesRead;
  /** 등록을 보낸다. 되면 쓰는 쪽(`NewLoginServerPage`)이 그 항목의 화면으로 보낸다. */
  readonly onRegister: (body: LoginServerCreate) => Promise<RegisterLoginServerResult>;
  /** 처음 상태를 고쳐 그린다. 화면(pages)은 쓰지 않는다. 사진에 펼친 모양이나 거절된 모양을 남기려는 스토리가 쓴다. */
  readonly preview?: LoginServerPreview;
}

function notSavedOf(
  result: Exclude<RegisterLoginServerResult, { readonly kind: "saved" }>,
): LoginServerNotSaved {
  switch (result.kind) {
    case "rejected":
      return rejectedOf(result.violations);
    case "portal-unavailable":
    case "signed-out":
    case "failed":
      return { kind: result.kind };
  }
}

/** 요청한 칸에 포커스를 둔다. 칸은 `data-field` 로 찾는다. 거절될 수 있는 칸은 모두 입력 하나다(`ERROR_FIELDS`). */
function focusOn(root: HTMLElement | null, field: LoginServerField): void {
  const control = root?.querySelector(`[data-field="${field}"]`);
  if (control instanceof HTMLElement) {
    control.focus();
  }
}

export function LoginServerEditor({ addresses, onRegister, preview }: LoginServerEditorProps) {
  const [state, dispatch] = useReducer(reduce, preview, initialLoginServerState);
  const root = useRef<HTMLDivElement>(null);
  const changed = changedOf(state);
  const guard = useLeaveGuard(changed.size);
  // 바뀜이 있는 동안 로그인이 끝나도 문이 이 화면을 로그인 화면으로 바꾸지 않게 붙잡아 둔다.
  useUnsavedHold(changed.size);

  // 거절된 첫 칸에 포커스를 옮긴다. 접힌 칸은 같은 렌더에서 펼쳐지므로 그려진 뒤에 찾는다.
  useEffect(() => {
    if (state.focus !== null) {
      focusOn(root.current, state.focus);
      dispatch({ type: "focus-handled" });
    }
  }, [state.focus]);

  async function save(): Promise<void> {
    dispatch({ type: "save-started" });
    const result = await onRegister(createOf(state.form));
    dispatch(
      result.kind === "saved"
        ? { type: "saved" }
        : { type: "not-saved", outcome: notSavedOf(result) },
    );
  }

  return (
    <div ref={root} className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <Link
          href={LOGIN_SERVERS_PATH}
          className="w-fit rounded-s text-small text-text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        >
          로그인 서버 목록
        </Link>
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-title wrap-anywhere">로그인 서버 등록</h1>
          <p className="text-small text-text-muted">
            이름을 정해 주소를 회사에 전하고, 회사에서 받은 값을 넣는다.
          </p>
        </div>
      </header>
      <RegistrationAddresses read={addresses} name={state.form.name} logout={state.form.logout} />
      <LoginServerFields
        form={state.form}
        changed={changed}
        errors={state.errors}
        locked={state.saving}
        moreOpen={state.moreOpen}
        onEdit={(patch) => {
          dispatch({ type: "edit", patch });
        }}
        onToggleMore={() => {
          dispatch({ type: "toggle-more" });
        }}
      />
      <LoginServerSaveBar
        errorCount={state.errors.size}
        notice={state.notice}
        saving={state.saving}
        onSave={() => {
          void save();
        }}
      />
      {guard.asking ? (
        <LeaveDialog changedCount={changed.size} onStay={guard.stay} onLeave={guard.leave} />
      ) : null}
    </div>
  );
}
