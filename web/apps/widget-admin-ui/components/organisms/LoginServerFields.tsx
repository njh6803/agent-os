// 로그인 서버 양식의 칸(portal-login-admin 티켓 07·08, 완성 화면 `mk-new.dc.html`, `mk-item-more.dc.html`). 이름, 회사에서 받은 값 셋,
// 접힌 "나머지 설정"이 화면의 차례로 선다. "나머지 설정"은 접힌 채로 지금 값을 한 문장으로 말하고, 거절된 칸이 그 안에 있으면 펼친다
// (상태의 일이다). 값을 바꾸는 규칙은 `lib/login-server-form/state.ts` 가 든다. 저장해 둔 항목을 고치는 화면은 비밀 값이 상태를 보이는
// 칸(`SecretField`)이다.
import { Icon } from "@agent-os/ui";
import { useId } from "react";
import type { LoginServerFieldKey, LoginServerForm } from "../../lib/login-server-form/form";
import type { SecretView } from "../../lib/login-server-form/state";
import { durationText, moreSummary } from "../../lib/login-server-form/summary";
import type { LoginServerErrors, LoginServerField } from "../../lib/login-server-form/violations";
import type { Choice } from "../../lib/site-form/choices";
import { MinutesField } from "../molecules/MinutesField";
import { RadioGroup } from "../molecules/RadioGroup";
import { SecretField } from "../molecules/SecretField";
import { SiteTextField } from "../molecules/SiteTextField";

const SESSION_CHOICES: readonly Choice<LoginServerForm["session"]>[] = [
  { value: "fixed", name: "정한 시간 동안", description: "로그인한 때부터 센다.", isDefault: true },
  {
    value: "id_token",
    name: "로그인 서버가 정한 시간까지",
    description: "로그인 서버가 보낸 ID 토큰의 만료 시각을 따른다.",
  },
];

const LOGOUT_CHOICES: readonly Choice<LoginServerForm["logout"]>[] = [
  {
    value: "local",
    name: "위젯 테스트 페이지에서만",
    description: "회사의 로그인 서버에는 로그인된 채로 남는다.",
    isDefault: true,
  },
  {
    value: "login_server",
    name: "로그인 서버에서도 함께",
    description:
      '회사의 다른 서비스에서도 로그아웃될 수 있다. 위의 등록할 주소가 하나 늘어난다. 이 로그인 서버를 쓰는 사이트에서는 "로그아웃을 부르는 방법"이 "새 창으로 열기"여야 한다.',
  },
];

const CLIENT_AUTH_CHOICES: readonly Choice<LoginServerForm["client_auth"]>[] = [
  {
    value: "basic",
    name: "요청의 머리에 싣는다",
    description: "로그인 서버의 설정에 client_secret_basic이라고 적혀 있다.",
    isDefault: true,
  },
  {
    value: "post",
    name: "요청의 본문에 싣는다",
    description: "로그인 서버의 설정에 client_secret_post라고 적혀 있다.",
  },
];

interface LoginServerFieldsProps {
  readonly form: LoginServerForm;
  readonly changed: ReadonlySet<LoginServerFieldKey>;
  readonly errors: LoginServerErrors;
  /** 저장을 보내는 동안이다. */
  readonly locked: boolean;
  readonly moreOpen: boolean;
  readonly onEdit: (patch: Partial<LoginServerForm>) => void;
  readonly onToggleMore: () => void;
  /** 저장해 둔 항목의 비밀 값 칸. 없으면 등록이라 빈 입력이 처음부터 선다. */
  readonly secret?: {
    readonly view: SecretView;
    readonly onOpen: () => void;
    readonly onCancel: () => void;
  };
}

export function LoginServerFields({
  form,
  changed,
  errors,
  locked,
  moreOpen,
  onEdit,
  onToggleMore,
  secret,
}: LoginServerFieldsProps) {
  const moreId = useId();
  const receivedId = useId();
  const errorOf = (field: LoginServerField) => errors.get(field) ?? null;
  return (
    <div className="flex flex-col gap-6">
      <div className="max-w-form">
        <SiteTextField
          field="name"
          label="이름"
          value={form.name}
          changed={changed.has("name")}
          locked={locked}
          autoComplete="off"
          help="영문 소문자로 시작하고 영문 소문자, 숫자, 하이픈을 2~63자로 쓴다. 등록할 주소에 이 이름이 들어간다."
          error={errorOf("name")}
          onChange={(name) => {
            onEdit({ name });
          }}
        />
      </div>
      <fieldset aria-describedby={receivedId} className="flex min-w-0 flex-col gap-4">
        <legend className="p-0 text-body font-semibold">회사에서 받은 값</legend>
        <p id={receivedId} className="text-small text-text-muted">
          회사의 로그인 서버에 위젯 테스트 페이지를 등록하면 담당자가 알려 주는 값 셋이다.
        </p>
        <div className="flex max-w-form flex-col gap-6">
          <SiteTextField
            field="issuer"
            label="로그인 서버 주소 (Issuer)"
            value={form.issuer}
            changed={changed.has("issuer")}
            locked={locked}
            autoComplete="off"
            placeholder="https://"
            help="https://로 시작한다. 회사에서 받은 주소를 글자 그대로 넣는다."
            error={errorOf("issuer")}
            onChange={(issuer) => {
              onEdit({ issuer });
            }}
          />
          <SiteTextField
            field="client_id"
            label="클라이언트 식별자 (Client ID)"
            value={form.client_id}
            changed={changed.has("client_id")}
            locked={locked}
            autoComplete="off"
            error={errorOf("client_id")}
            onChange={(client_id) => {
              onEdit({ client_id });
            }}
          />
          {secret === undefined ? (
            <SiteTextField
              field="client_secret"
              label="비밀 값 (Client Secret)"
              type="password"
              value={form.client_secret}
              changed={changed.has("client_secret")}
              locked={locked}
              autoComplete="new-password"
              help="암호화해 저장하고 다시 보여 주지 않는다."
              error={errorOf("client_secret")}
              onChange={(client_secret) => {
                onEdit({ client_secret });
              }}
            />
          ) : (
            <SecretField
              view={secret.view}
              value={form.client_secret}
              changed={changed.has("client_secret")}
              locked={locked}
              error={errorOf("client_secret")}
              onChange={(client_secret) => {
                onEdit({ client_secret });
              }}
              onOpen={secret.onOpen}
              onCancel={secret.onCancel}
            />
          )}
        </div>
      </fieldset>
      <section className="flex max-w-content flex-col gap-1 border-t border-border pt-4">
        <button
          type="button"
          aria-expanded={moreOpen}
          aria-controls={moreId}
          onClick={onToggleMore}
          className="-ml-2 inline-flex h-control w-fit items-center gap-2 rounded-m px-2 text-body font-semibold hover:bg-bg-hover active:bg-bg-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        >
          <span className={`inline-flex${moreOpen ? "" : " -rotate-90"}`}>
            <Icon name="chevron-down" size="16" />
          </span>
          나머지 설정
        </button>
        <p className="text-small text-text-muted">{moreSummary(form)}</p>
        <div id={moreId} hidden={!moreOpen}>
          <div className="mt-4 flex max-w-form flex-col gap-6">
            <RadioGroup
              field="session"
              legend="로그인을 유지하는 시간"
              choices={SESSION_CHOICES}
              value={form.session}
              changed={changed.has("session") || changed.has("session_minutes")}
              locked={locked}
              onChange={(session) => {
                onEdit({ session });
              }}
              after={(value) =>
                value === "fixed" && form.session === "fixed" ? (
                  <MinutesField
                    value={form.session_minutes}
                    locked={locked}
                    help={`${durationText(form.session_minutes)}43200분(30일)까지 넣는다.`}
                    error={errorOf("session_minutes")}
                    onChange={(session_minutes) => {
                      onEdit({ session_minutes });
                    }}
                  />
                ) : null
              }
            />
            <RadioGroup
              field="logout"
              legend="로그아웃"
              choices={LOGOUT_CHOICES}
              value={form.logout}
              changed={changed.has("logout")}
              locked={locked}
              onChange={(logout) => {
                onEdit({ logout });
              }}
            />
            <SiteTextField
              field="subject_claim"
              label="사람을 구별하는 값의 이름 (Subject Claim)"
              value={form.subject_claim}
              changed={changed.has("subject_claim")}
              locked={locked}
              autoComplete="off"
              help="로그인 서버가 알려 주는 사람 정보 가운데 사람마다 다른 값이다. 고치면 로그인해 있던 사람의 로그인이 풀린다."
              error={errorOf("subject_claim")}
              onChange={(subject_claim) => {
                onEdit({ subject_claim });
              }}
            />
            <SiteTextField
              field="scopes"
              label="로그인 서버에 요청할 정보 (Scopes)"
              value={form.scopes}
              changed={changed.has("scopes")}
              locked={locked}
              autoComplete="off"
              help="빈칸으로 가른다. openid는 꼭 들어 있어야 한다."
              error={errorOf("scopes")}
              onChange={(scopes) => {
                onEdit({ scopes });
              }}
            />
            <RadioGroup
              field="client_auth"
              legend="비밀 값을 보내는 방법"
              choices={CLIENT_AUTH_CHOICES}
              value={form.client_auth}
              changed={changed.has("client_auth")}
              locked={locked}
              onChange={(client_auth) => {
                onEdit({ client_auth });
              }}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
