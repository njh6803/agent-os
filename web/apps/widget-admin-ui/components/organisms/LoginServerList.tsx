// 로그인 서버의 목록(portal-login-admin 티켓 06, 명세 "로그인 서버의 목록 화면", 그림 Main, mk-list-empty, mk-list-m). 서버가
// 이름의 차례로 답한 줄을 그대로 보인다. 쪽을 나누지 않고 찾기도 거르기도 없다. 본문 칸이 `split` 이상이면 표, 미만이면 항목마다
// 카드다.
//
// - 비밀 값을 다시 넣어야 하는 항목이 있으면 표 위에 경고 알림 **하나**가 그 이름을 모두 든다. 서명 키를 바꾼 직후에는 모든 항목이
//   그 상태라 항목마다 세우면 목록이 밀려난다. "확인하지 못함"만 있을 때는 알림을 세우지 않는다(고칠 것이 로그인 서버가 아니다).
// - 받는 중, 받지 못했을 때, "새로 고침"은 사이트 목록(`SiteList`)과 같다.
import { Alert, Button, Card, Icon, type IconName, Progress } from "@agent-os/ui";
import { Fragment, useId } from "react";
import type { LoginServer } from "../../api/operator";
import { loginServerPath, NEW_LOGIN_SERVER_PATH, sitePath } from "../../lib/paths";
import { CardField, CardFields } from "../molecules/CardField";
import { LastChanged } from "../molecules/LastChanged";
import { PrimaryLink } from "../molecules/PrimaryLink";
import { TextLink } from "../molecules/TextLink";
import { ReadFailure } from "./ReadFailure";

/** 비밀 값 상태의 화면 글과 아이콘. 상태를 색만으로 보이지 않으려고 아이콘 모양과 글자를 함께 쓴다. */
const SECRET_STATE = {
  set: { label: "설정됨", icon: "circle-check", tone: "text-success" },
  must_reenter: { label: "다시 넣어야 함", icon: "triangle-alert", tone: "text-warning" },
  unknown: { label: "확인하지 못함", icon: "circle-minus", tone: "text-text-muted" },
} as const satisfies Record<
  LoginServer["secret_state"],
  { readonly label: string; readonly icon: IconName; readonly tone: string }
>;

const HEAD_CELL =
  "h-row border-b border-border px-3 text-left text-small font-medium whitespace-nowrap text-text-muted";
// 이름 칸은 글자 중간에서 접지 않는다. `wrap-anywhere` 를 걸면 표가 이 칸을 글자 하나 너비까지 좁혀 짧은 이름도 두 줄이 된다.
const NAME_CELL = "h-row border-b border-border px-3";
const CELL = `${NAME_CELL} wrap-anywhere`;
const MONO = "font-mono text-mono";

interface LoginServerListProps {
  /** 서버가 답한 항목들. 아직 받지 못했으면 undefined 다. */
  readonly data: readonly LoginServer[] | undefined;
  /** 마지막 읽기의 실패. 없으면 undefined 다. */
  readonly error: unknown;
  readonly isValidating: boolean;
  readonly onRefresh: () => void;
}

export function LoginServerList({ data, error, isValidating, onRefresh }: LoginServerListProps) {
  const titleId = useId();
  const shown = data !== undefined || error !== undefined;
  const refreshing = shown && isValidating;
  return (
    <section aria-labelledby={titleId} className="flex max-w-content flex-col gap-6">
      <header className="flex flex-col gap-3 @split:flex-row @split:items-start @split:justify-between @split:gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-2">
            <h1 id={titleId} className="text-title">
              로그인 서버
            </h1>
            {error === undefined && data !== undefined ? (
              <span className="text-body text-text-muted">{data.length}</span>
            ) : null}
          </div>
          <p className="text-body text-text-muted">
            위젯 테스트 페이지에서 로그인할 때 쓰는 회사의 로그인 서버를 등록해 둔다. 사이트마다 이
            가운데 하나를 골라 쓴다.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button variant="secondary" loading={refreshing} onClick={onRefresh}>
            새로 고침
          </Button>
          <PrimaryLink href={NEW_LOGIN_SERVER_PATH}>로그인 서버 등록</PrimaryLink>
        </div>
      </header>
      {shown ? null : <Progress label="로그인 서버 목록을 불러오는 중" />}
      {error === undefined ? null : (
        <ReadFailure title="로그인 서버 목록을 읽지 못했다" cause={error} />
      )}
      {error !== undefined || data === undefined ? null : data.length === 0 ? (
        <Empty />
      ) : (
        <>
          <ReenterNotice loginServers={data} />
          <LoginServerTable loginServers={data} />
          <LoginServerCards loginServers={data} />
        </>
      )}
    </section>
  );
}

/** 비밀 값을 다시 넣어야 하는 항목의 이름을 모두 드는 경고 알림. 그런 항목이 없으면 아무것도 서지 않는다. */
function ReenterNotice({ loginServers }: { readonly loginServers: readonly LoginServer[] }) {
  const names = loginServers
    .filter((server) => server.secret_state === "must_reenter")
    .map((server) => server.name);
  if (names.length === 0) {
    return null;
  }
  return (
    <Alert tone="warning" title="비밀 값을 다시 넣어야 하는 로그인 서버가 있다">
      <p className="wrap-anywhere">
        <Names names={names} hrefOf={loginServerPath} />: 저장해 둔 비밀 값을 풀지 못한다. 위젯
        테스트 페이지의 서명 키가 바뀌면 이렇게 된다. 비밀 값을 다시 넣을 때까지 이 로그인 서버로는
        로그인하지 못한다.
      </p>
    </Alert>
  );
}

/** 이름들을 ", " 로 이어 적고 이름마다 링크를 건다. */
function Names({
  names,
  hrefOf,
}: {
  readonly names: readonly string[];
  readonly hrefOf: (name: string) => string;
}) {
  return (
    <>
      {names.map((name, index) => (
        <Fragment key={name}>
          {index === 0 ? null : ", "}
          <span className={MONO}>
            <TextLink href={hrefOf(name)}>{name}</TextLink>
          </span>
        </Fragment>
      ))}
    </>
  );
}

/** 처음 배포한 직후처럼 등록한 로그인 서버가 없을 때. 이것이 언제 필요한지 말한다. */
function Empty() {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col items-center gap-3 border-t border-border px-6 py-8 text-center"
    >
      <span className="inline-flex text-text-muted">
        <Icon name="lock" size="20" />
      </span>
      <h2 id={titleId} className="text-body font-semibold">
        등록된 로그인 서버가 없다
      </h2>
      <p className="max-w-panel text-body text-text-muted">
        익명으로만 질문을 받는 사이트에는 필요 없다. 로그인한 사람의 질문을 위젯 테스트 페이지에서
        시험하려면 회사의 로그인 서버를 하나 등록하고, 사이트에서 그것을 고른다.
      </p>
      <div className="mt-2">
        <PrimaryLink href={NEW_LOGIN_SERVER_PATH}>로그인 서버 등록</PrimaryLink>
      </div>
    </section>
  );
}

function SecretState({ state }: { readonly state: LoginServer["secret_state"] }) {
  const { label, icon, tone } = SECRET_STATE[state];
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`inline-flex ${tone}`}>
        <Icon name={icon} size="16" />
      </span>
      {label}
    </span>
  );
}

/** 쓰는 사이트의 이름들. 없으면 흐린 "없음"이다. */
function UsedBy({ sites }: { readonly sites: readonly string[] }) {
  if (sites.length === 0) {
    return <span className="text-text-muted">없음</span>;
  }
  return <Names names={sites} hrefOf={sitePath} />;
}

const COLUMNS = ["이름", "로그인 서버 주소", "비밀 값", "쓰는 사이트", "마지막으로 바꾼 때"];

/** 넓은 갈래. 칸에 세로줄 없이 줄 사이에 옅은 가로줄이다. */
function LoginServerTable({ loginServers }: { readonly loginServers: readonly LoginServer[] }) {
  return (
    <div className="hidden overflow-x-auto @split:block">
      <table className="w-full border-collapse text-table">
        <thead>
          <tr>
            {COLUMNS.map((column) => (
              <th key={column} scope="col" className={HEAD_CELL}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loginServers.map((server) => (
            <tr key={server.name} className="hover:bg-bg-hover">
              <th scope="row" className={`${NAME_CELL} ${MONO} text-left font-regular`}>
                <TextLink href={loginServerPath(server.name)}>{server.name}</TextLink>
              </th>
              <td className={`${CELL} ${MONO}`}>{server.issuer}</td>
              <td className={`${CELL} whitespace-nowrap`}>
                <SecretState state={server.secret_state} />
              </td>
              <td className={CELL}>
                <UsedBy sites={server.sites} />
              </td>
              <td className={`${CELL} ${MONO} whitespace-nowrap`}>
                <LastChanged at={server.last_changed_at} by={server.last_changed_by} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 좁은 갈래. 항목마다 카드이고 첫 줄에 이름과 로그인 서버 주소, 그 아래에 비밀 값, 쓰는 사이트, 마지막으로 바꾼 때다. */
function LoginServerCards({ loginServers }: { readonly loginServers: readonly LoginServer[] }) {
  return (
    <ul aria-label="로그인 서버" className="flex flex-col gap-3 @split:hidden">
      {loginServers.map((server) => (
        <li key={server.name}>
          <Card as="article" padding="3">
            <div className="flex flex-col">
              <span className={`${MONO} font-medium wrap-anywhere`}>
                <TextLink href={loginServerPath(server.name)}>{server.name}</TextLink>
              </span>
              <span className={`${MONO} wrap-anywhere`}>{server.issuer}</span>
            </div>
            <CardFields>
              <CardField term="비밀 값">
                <SecretState state={server.secret_state} />
              </CardField>
              <CardField term="쓰는 사이트">
                <UsedBy sites={server.sites} />
              </CardField>
              <CardField term="마지막으로 바꾼 때">
                <span className={MONO}>
                  <LastChanged at={server.last_changed_at} by={server.last_changed_by} />
                </span>
              </CardField>
            </CardFields>
          </Card>
        </li>
      ))}
    </ul>
  );
}
