// 사이트 화면의 "로그인 서버" 칸(portal-login-admin 티켓 10). 브라우저 기본 `<select>` 를 여기서 짓는다. 디자인 시스템에 고르는 칸이 없어
// (ADR 0026) 앱이 짓고, 앱 사이에 부품을 가져다 쓰지 않는다. 모양과 치수는 글 입력(`TextField`)에 맞춘다. 첫 항목은 "고르지 않음"이고 그
// 아래가 등록한 이름이다.
//
// 목록을 받는 중이거나 받지 못했으면 쓸 수 없는 칸에 지금 값이 보인다. 값은 양식이 들고 있어 다른 칸을 저장하면 그대로 간다. 지금 값이
// 받은 목록에 없어도(그사이 지워졌거나 이름이 바뀌었거나, 목록이 앞서 읽어 둔 것이다) 그 이름을 이름의 차례에 끼워 고를 거리에 두어,
// 화면이 다른 값을 고른 것처럼 보이지 않게 한다.
// 저장을 보내는 동안에는 고른 값이 바뀌지 않는다. `disabled` 로 막으면 포커스가 있던 칸이 포커스를 잃는다.
//
// 도움말 뒤에는 주소를 채우지 못하는 까닭이 선다(티켓 11). 화면이 한 일과 주소가 맞지 않는다는 글은 이 칸 아래에 `SitePanels` 가 둔다.
import { Icon } from "@agent-os/ui";
import { useId, type ReactNode } from "react";
import type { LoginServerChoices } from "../../lib/site-form/form";
import { ChangedMark } from "../atoms/ChangedMark";
import { TextLink } from "./TextLink";

interface LoginServerFieldProps {
  readonly choices: LoginServerChoices;
  /** 고른 로그인 서버의 이름. 고르지 않았으면 null. */
  readonly value: string | null;
  readonly changed: boolean;
  /** 값을 바꾸지 못한다. 저장을 보내는 동안이다. */
  readonly locked: boolean;
  /** 있으면 오류 상태이고 이 글이 도움말의 자리에 보인다. */
  readonly error: string | null;
  readonly onChange: (value: string | null) => void;
}

const CONTROL =
  "block h-control w-full min-w-0 rounded-m border px-3 text-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

type State = "live" | "invalid" | "disabled";

const STATE_CLASS = {
  live: "border-border-control bg-bg-raised text-text hover:border-text-muted",
  invalid: "border-danger bg-bg-raised text-text",
  disabled: "cursor-not-allowed border-border bg-bg-disabled text-text-disabled",
} satisfies Record<State, string>;

type Addresses = Extract<LoginServerChoices, { readonly kind: "ready" }>["addresses"];

/** 로그인 주소와 로그아웃 주소를 채우지 못하는 까닭. 채울 수 있으면 null. */
function unfillableOf(addresses: Addresses): string | null {
  if (addresses === null) {
    return "위젯 테스트 페이지의 서버가 답하지 않아 로그인 주소와 로그아웃 주소를 채우지 못한다.";
  }
  return addresses.accepted_by_sites
    ? null
    : "위젯 테스트 페이지의 주소가 https://로 시작하지 않아 로그인 주소와 로그아웃 주소를 채우지 않는다.";
}

/** 칸 아래의 도움말. 받는 중에는 없다. */
function helpOf(choices: LoginServerChoices): ReactNode {
  switch (choices.kind) {
    case "loading":
      return null;
    case "failed":
      return "로그인 서버의 목록을 받아 오지 못했다. 다른 칸은 고치고 저장할 수 있다.";
    case "ready": {
      if (choices.servers.length === 0) {
        return (
          <>
            등록된 로그인 서버가 없다.{" "}
            <TextLink href="/new-login-server" placement="sentence">
              로그인 서버를 먼저 등록한다
            </TextLink>
            .
          </>
        );
      }
      const unfillable = unfillableOf(choices.addresses);
      return (
        <>
          이 사이트의 로그인을 맡길 로그인 서버를 고른다.{" "}
          <TextLink href="/login-servers" placement="sentence">
            로그인 서버
          </TextLink>{" "}
          화면에 등록한 것이 나온다. 고르면 &quot;로그인과 로그아웃&quot; 탭의 로그인 주소와
          로그아웃 주소가 비어 있을 때 채워진다.
          {unfillable === null ? null : ` ${unfillable}`}
        </>
      );
    }
  }
}

export function LoginServerField({
  choices,
  value,
  changed,
  locked,
  error,
  onChange,
}: LoginServerFieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const listed = choices.kind === "ready" ? choices.servers.map((server) => server.name) : [];
  const names = value === null || listed.includes(value) ? listed : [...listed, value].sort();
  const disabled = choices.kind !== "ready";
  const state: State = disabled ? "disabled" : error === null ? "live" : "invalid";
  const note = error ?? helpOf(choices);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex min-w-0 flex-col gap-2">
        <label htmlFor={id} className="text-small font-medium text-text">
          로그인 서버
          {changed ? <ChangedMark /> : null}
        </label>
        <select
          id={id}
          data-field="login_server"
          value={value ?? ""}
          disabled={disabled}
          aria-invalid={error === null ? undefined : true}
          aria-describedby={note === null ? undefined : noteId}
          onChange={(event) => {
            if (!locked) {
              onChange(event.currentTarget.value === "" ? null : event.currentTarget.value);
            }
          }}
          className={`${CONTROL} ${STATE_CLASS[state]}`}
        >
          <option value="">고르지 않음</option>
          {names.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {note === null ? null : (
        // 글에 링크가 섞여 있어, 아이콘과 나란히 놓는 줄 안에서 글 전체를 한 덩어리(`span`)로 둔다.
        <p
          id={noteId}
          className={`flex items-center gap-1 text-small ${error === null ? "text-text-muted" : "text-danger"}`}
        >
          {error === null ? null : <Icon name="circle-x" size="14" />}
          <span>{note}</span>
        </p>
      )}
    </div>
  );
}
