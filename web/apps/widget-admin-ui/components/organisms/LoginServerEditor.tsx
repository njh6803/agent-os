// 로그인 서버 등록 화면과 항목 하나를 고치는 화면의 몸(portal-login-admin 티켓 07·08·09, 완성 화면 `mk-new.dc.html`, `mk-item.dc.html`,
// `mk-save-failed.dc.html`, `mk-rename.dc.html`, `mk-dialogs.dc.html`). 머리, 회사에 등록할 주소 상자, 칸, 저장 띠, 확인 창을 엮는다. 양식의 상태와 그것을 바꾸는 규칙은
// `lib/login-server-form/state.ts` 가 들고, 이 부품은 그것을 화면에 잇고 "등록"·"저장"·"새로 불러오기"를 누르면 받은 처리기로 요청을
// 일으킨다. 서버에 직접 묻지 않는다(층 규칙). `server` 가 있으면 그 항목을 고치고 없으면 등록한다. 양식은 처음 받은 값으로만 서므로
// 새로 불러온 값으로 다시 세우는 것은 쓰는 쪽이 `key` 를 바꿔 한다(`LoginServerPage`).
//
// 고치는 화면의 "저장"은 이름이나 로그인이 풀리는 칸을 고쳤으면 먼저 창으로 묻는다(`saveConfirmationOf`). "취소"하면 요청이 나가지
// 않고 고친 값이 남는다. 머리의 "더 보기"에서 지우기를 누르면 지우기 창을 띄운다.
//
// 저장이 되지 못하면 양식은 그대로이고(비밀 값도 남는다) 까닭은 저장 띠의 글과 칸 아래의 오류로 보인다. 거절이면 첫 오류 칸에 포커스가
// 간다. 바뀐 칸이 있는 채로 다른 곳으로 가는 링크를 누르면 사이트 화면과 같은 확인 창이 한 번 묻는다. 저장이 되면 비밀 값을 버린다.
import Link from "next/link";
import { useEffect, useReducer, useRef, useState } from "react";
import type {
  DeleteLoginServerResult,
  LoginServer,
  RegisterLoginServerResult,
  SaveLoginServerResult,
} from "../../api/operator";
import { useLeaveGuard } from "../../hooks/leaveGuard";
import { useUnsavedHold } from "../../hooks/unsaved";
import {
  endsLogins,
  saveConfirmationOf,
  type SaveConfirmation,
} from "../../lib/login-server-form/confirmation";
import {
  createOf,
  updateOf,
  type LoginServerCreate,
  type LoginServerUpdate,
} from "../../lib/login-server-form/form";
import {
  changedOf,
  initialLoginServerState,
  reduce,
  rejectedOf,
  secretViewOf,
  type LoginServerNotSaved,
  type LoginServerPreview,
} from "../../lib/login-server-form/state";
import type { LoginServerField } from "../../lib/login-server-form/violations";
import { LOGIN_SERVERS_PATH } from "../../lib/paths";
import { LoginServerSaveBar } from "../molecules/LoginServerSaveBar";
import { LeaveDialog } from "./LeaveDialog";
import { LoginServerDeleteDialog } from "./LoginServerDeleteDialog";
import { LoginServerFields } from "./LoginServerFields";
import { LoginServerHeader } from "./LoginServerHeader";
import { RegistrationAddresses, type AddressesRead } from "./RegistrationAddresses";
import { SaveConfirmDialog } from "./SaveConfirmDialog";

type LoginServerEditorProps = {
  /** 회사에 등록할 주소의 틀을 읽는 일의 지금 상태. */
  readonly addresses: AddressesRead;
  /** 처음 상태를 고쳐 그린다. 화면(pages)은 쓰지 않는다. 사진에 펼친 모양이나 거절된 모양을 남기려는 스토리가 쓴다. */
  readonly preview?: LoginServerPreview;
} & (
  | {
      readonly server?: undefined;
      /** 등록을 보낸다. 되면 쓰는 쪽(`NewLoginServerPage`)이 그 항목의 화면으로 보낸다. */
      readonly onRegister: (body: LoginServerCreate) => Promise<RegisterLoginServerResult>;
    }
  | {
      /** 고치는 항목의 저장해 둔 값. */
      readonly server: LoginServer;
      /** 고치기를 보낸다. 이름이 바뀌었으면 쓰는 쪽이 새 이름의 화면으로 옮긴다. */
      readonly onSave: (body: LoginServerUpdate) => Promise<SaveLoginServerResult>;
      /** "새로 불러오기". 새 값을 읽었으면 쓰는 쪽이 이 화면을 다시 세운다. */
      readonly onReload: () => Promise<void>;
      /** 지우기를 보낸다. 지워졌으면 쓰는 쪽이 목록으로 옮긴다. */
      readonly onDelete: (saveNumber: string) => Promise<DeleteLoginServerResult>;
    }
);

function notSavedOf(
  result: Exclude<RegisterLoginServerResult | SaveLoginServerResult, { readonly kind: "saved" }>,
): LoginServerNotSaved {
  switch (result.kind) {
    case "rejected":
      return rejectedOf(result.violations);
    case "conflict":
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

/** 지우기 창에 저장해 둔 값(이름, 쓰는 사이트, 저장 번호)을 넘긴다. */
function DeleteAsked({
  server,
  onDelete,
  onCancel,
}: {
  readonly server: LoginServer;
  readonly onDelete: (saveNumber: string) => Promise<DeleteLoginServerResult>;
  readonly onCancel: () => void;
}) {
  return (
    <LoginServerDeleteDialog
      name={server.name}
      sites={server.sites}
      onDelete={() => onDelete(server.save_number)}
      onCancel={onCancel}
    />
  );
}

export function LoginServerEditor(props: LoginServerEditorProps) {
  const [state, dispatch] = useReducer(reduce, null, () =>
    initialLoginServerState(props.preview, props.server ?? null),
  );
  const [reloading, setReloading] = useState(false);
  const [confirmation, setConfirmation] = useState<SaveConfirmation | null>(null);
  const [deleteAsked, setDeleteAsked] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const changed = changedOf(state);
  const guard = useLeaveGuard(changed.size);
  // 바뀜이 있는 동안 로그인이 끝나도 문이 이 화면을 로그인 화면으로 바꾸지 않게 붙잡아 둔다.
  useUnsavedHold(changed.size);
  const secretView = secretViewOf(state);
  const locked = state.saving || reloading;
  // 쓰는 사이트는 사이트 화면에서 바뀌고 이 항목의 저장 번호는 그대로라, 화면이 설 때나 저장할 때 받아 둔 값(`state.server`)이 아니라
  // 화면이 지금 읽은 값을 따른다. 캐시의 옛 값으로 선 화면이 새 값을 받은 뒤에도 옛 사이트를 말하면 지울 수 있는 항목을 지울 수 없다고
  // 한다.
  const sites = props.server?.sites ?? [];

  // 거절된 첫 칸에 포커스를 옮긴다. 접힌 칸은 같은 렌더에서 펼쳐지므로 그려진 뒤에 찾는다.
  useEffect(() => {
    if (state.focus !== null) {
      focusOn(root.current, state.focus);
      dispatch({ type: "focus-handled" });
    }
  }, [state.focus]);

  // 고치는 화면에서 저장하거나 되돌려 저장 띠가 사라지면 누르던 단추도 함께 사라져 포커스가 문서 맨 앞으로 간다. 그때는 제목으로 옮긴다.
  const showBar = state.server === null || changed.size > 0;
  const barWas = useRef(showBar);
  useEffect(() => {
    if (barWas.current && !showBar && document.activeElement === document.body) {
      root.current?.querySelector("h1")?.focus();
    }
    barWas.current = showBar;
  }, [showBar]);

  async function save(): Promise<void> {
    dispatch({ type: "save-started" });
    if (props.server === undefined) {
      const result = await props.onRegister(createOf(state.form));
      dispatch(
        result.kind === "saved"
          ? { type: "saved" }
          : { type: "not-saved", outcome: notSavedOf(result) },
      );
      return;
    }
    const current = state.server ?? props.server;
    const result = await props.onSave(updateOf(state.form, current.save_number));
    dispatch(
      result.kind === "saved"
        ? { type: "saved", server: result.detail.login_server }
        : { type: "not-saved", outcome: notSavedOf(result) },
    );
  }

  // 고치는 저장은 이름이나 로그인이 풀리는 칸을 고쳤으면 먼저 묻는다. 등록은 묻지 않는다.
  function askOrSave(): void {
    const asked = state.server === null ? null : saveConfirmationOf(state.saved, state.form);
    if (asked === null) {
      void save();
    } else {
      setConfirmation(asked);
    }
  }

  async function reload(): Promise<void> {
    if (reloading || props.server === undefined) {
      return;
    }
    setReloading(true);
    try {
      await props.onReload();
    } finally {
      setReloading(false);
    }
  }

  return (
    <div ref={root} className="flex flex-col gap-6">
      {state.server === null ? (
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
      ) : (
        <LoginServerHeader
          name={state.server.name}
          sites={sites}
          changedAt={state.server.last_changed_at}
          changedBy={state.server.last_changed_by}
          onDelete={() => {
            setDeleteAsked(true);
          }}
        />
      )}
      <RegistrationAddresses
        read={props.addresses}
        name={state.form.name}
        logout={state.form.logout}
      />
      <LoginServerFields
        form={state.form}
        changed={changed}
        errors={state.errors}
        locked={locked}
        moreOpen={state.moreOpen}
        onEdit={(patch) => {
          dispatch({ type: "edit", patch });
        }}
        onToggleMore={() => {
          dispatch({ type: "toggle-more" });
        }}
        secret={
          secretView === null
            ? undefined
            : {
                view: secretView,
                onOpen: () => {
                  dispatch({ type: "open-secret" });
                },
                onCancel: () => {
                  dispatch({ type: "close-secret" });
                },
              }
        }
      />
      {showBar ? (
        <LoginServerSaveBar
          errorCount={state.errors.size}
          notice={state.notice}
          saving={state.saving}
          onSave={askOrSave}
          edit={
            state.server === null
              ? undefined
              : {
                  changedCount: changed.size,
                  endsLogins: endsLogins(state.saved, state.form),
                  reloading,
                  onRevert: () => {
                    dispatch({ type: "revert" });
                  },
                  onReload: () => {
                    void reload();
                  },
                }
          }
        />
      ) : null}
      {confirmation !== null && state.server !== null ? (
        <SaveConfirmDialog
          confirmation={confirmation}
          form={state.form}
          sites={sites}
          addresses={props.addresses}
          onCancel={() => {
            setConfirmation(null);
          }}
          onSave={() => {
            setConfirmation(null);
            void save();
          }}
        />
      ) : null}
      {deleteAsked && state.server !== null && props.server !== undefined ? (
        <DeleteAsked
          server={{ ...state.server, sites }}
          onDelete={props.onDelete}
          onCancel={() => {
            setDeleteAsked(false);
          }}
        />
      ) : null}
      {guard.asking ? (
        <LeaveDialog changedCount={changed.size} onStay={guard.stay} onLeave={guard.leave} />
      ) : null}
    </div>
  );
}
