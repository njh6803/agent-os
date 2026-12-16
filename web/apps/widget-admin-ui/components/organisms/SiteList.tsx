// 사이트 목록(portal-admin 티켓 06, 명세 "사이트 목록", 그림 Main, mk-sites-empty, mk-sites-m). 서버가 답한 줄을 답한 차례
// 그대로 보인다. 쪽을 나누지 않고 찾기도 거르기도 없다. 본문 칸이 `split` 이상이면 표, 미만이면 사이트마다 카드다(가로로 밀지 않는다).
//
// - 위젯 이름이 비어 있으면 에이전트의 이름을 흐리게 보인다. 위젯이 그때 에이전트의 이름을 그리기 때문이다.
// - 위젯 테스트 페이지 칸은 담지 않았으면 흐린 "담지 않음", 담았으면 신원 확인 방식이다. 열리지 않는 사이트의 표시는 티켓 16이 더한다.
// - 바꾼 기록이 없는 줄은 마지막으로 바꾼 때와 계정 칸이 비어 보인다.
// - 받는 중에는 진행 표시, 이미 보인 것을 다시 받는 중에는 "새로 고침"이 불러오는 중이 되고 보인 줄을 지우지 않는다. 다시 읽다
//   실패하면 보인 줄을 지우고 실패만 보인다. 운영자가 옛 값을 믿지 않게 한다(관리 화면 앱의 읽기 골격과 같다).
import { Alert, Button, Card, Icon, Progress } from "@agent-os/ui";
import Link from "next/link";
import { type ReactNode, useId } from "react";
import type { SiteSummary } from "../../api/operator";
import { describeFailure } from "../../api/failure";
import { formatMinute } from "../../lib/clock";
import { PrimaryLink } from "../molecules/PrimaryLink";

/** 신원 확인 방식의 화면 이름. 계약의 값 셋에 하나씩 맞는다. */
const ASSURANCE_LABEL = {
  anonymous: "익명",
  login: "로그인",
  both: "둘 다",
} as const satisfies Record<NonNullable<SiteSummary["assurance"]>, string>;

const HEAD_CELL =
  "h-row border-b border-border px-3 text-left text-small font-medium whitespace-nowrap text-text-muted";
const CELL = "h-row border-b border-border px-3 wrap-anywhere";
const MONO = "font-mono text-mono";
const MUTED = "text-text-muted";

interface SiteListProps {
  /** 서버가 답한 줄들. 아직 받지 못했으면 undefined 다. */
  readonly data: readonly SiteSummary[] | undefined;
  /** 마지막 읽기의 실패. 없으면 undefined 다. */
  readonly error: unknown;
  readonly isValidating: boolean;
  readonly onRefresh: () => void;
}

export function SiteList({ data, error, isValidating, onRefresh }: SiteListProps) {
  const titleId = useId();
  const shown = data !== undefined || error !== undefined;
  const refreshing = shown && isValidating;
  return (
    <section aria-labelledby={titleId} className="flex max-w-content flex-col gap-6">
      <header className="flex flex-col gap-3 @split:flex-row @split:items-start @split:justify-between @split:gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-2">
            <h1 id={titleId} className="text-title">
              사이트
            </h1>
            {error === undefined && data !== undefined ? (
              <span className="text-body text-text-muted">{data.length}</span>
            ) : null}
          </div>
          <p className="text-body text-text-muted">
            위젯을 붙이는 사이트마다 위젯 설정을 둔다. 위젯 테스트 페이지에 담는 사이트는 위젯
            테스트 페이지 설정도 둔다.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button variant="secondary" loading={refreshing} onClick={onRefresh}>
            새로 고침
          </Button>
          <PrimaryLink href="/new">사이트 등록</PrimaryLink>
        </div>
      </header>
      {shown ? null : <Progress label="사이트 목록을 불러오는 중" />}
      {error === undefined ? null : <ReadFailure cause={error} />}
      {error !== undefined || data === undefined ? null : data.length === 0 ? (
        <Empty />
      ) : (
        <>
          <SiteTable sites={data} />
          <SiteCards sites={data} />
        </>
      )}
    </section>
  );
}

function ReadFailure({ cause }: { readonly cause: unknown }) {
  const { message, requestId } = describeFailure(cause);
  return (
    <Alert tone="danger" title="사이트 목록을 읽지 못했다">
      <div className="flex flex-col gap-1">
        <span className="whitespace-pre-wrap">{message}</span>
        {requestId === null ? null : (
          <span>
            추적 식별자: <code className="font-mono text-mono wrap-anywhere">{requestId}</code>
          </span>
        )}
      </div>
    </Alert>
  );
}

/** 처음 배포한 직후처럼 등록한 사이트가 없을 때. */
function Empty() {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col items-center gap-3 border-t border-border px-6 py-8 text-center"
    >
      <span className="inline-flex text-text-muted">
        <Icon name="list" size="20" />
      </span>
      <h2 id={titleId} className="text-body font-semibold">
        등록된 사이트가 없다
      </h2>
      <p className="max-w-panel text-body text-text-muted">
        사이트를 등록하면 그 사이트 이름을 적은 위젯이 위젯 설정을 받아 간다. 위젯 테스트 페이지도
        사이트를 담기 전에는 &apos;등록된 사이트가 없습니다&apos;만 보인다.
      </p>
      <div className="mt-2">
        <PrimaryLink href="/new">사이트 등록</PrimaryLink>
      </div>
    </section>
  );
}

/** 사이트 이름이 가리키는 화면. 이름의 글자는 주소의 한 조각으로 부호화한다. */
function siteHref(name: string): string {
  return `/sites/${encodeURIComponent(name)}`;
}

function SiteName({ name }: { readonly name: string }) {
  return (
    <Link
      href={siteHref(name)}
      className="rounded-s text-accent hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
    >
      {name}
    </Link>
  );
}

/** 위젯 이름 칸의 글과 흐림. 위젯 이름이 비면 에이전트의 이름을 흐리게 보이고, 그것도 비면 비어 보인다. */
function widgetNameOf(site: SiteSummary): { readonly text: string; readonly muted: boolean } {
  if (site.heading !== null) {
    return { text: site.heading, muted: false };
  }
  return { text: site.agent ?? "", muted: true };
}

/** 위젯 테스트 페이지 칸의 글과 흐림. */
function portalOf(site: SiteSummary): { readonly text: string; readonly muted: boolean } {
  if (!site.portal_enabled) {
    return { text: "담지 않음", muted: true };
  }
  return { text: site.assurance === null ? "" : ASSURANCE_LABEL[site.assurance], muted: false };
}

/** 마지막으로 바꾼 때와 계정. 바꾼 기록이 없는 줄은 비어 보인다. */
function ChangedAt({ site }: { readonly site: SiteSummary }) {
  if (site.last_changed_at === null) {
    return null;
  }
  return (
    <>
      {formatMinute(site.last_changed_at)}
      {site.last_changed_by === null ? null : (
        <>
          {" "}
          <span className={MUTED}>{site.last_changed_by}</span>
        </>
      )}
    </>
  );
}

const COLUMNS = [
  "사이트 이름",
  "위젯 이름",
  "에이전트",
  "위젯 테스트 페이지",
  "마지막으로 바꾼 때",
];

/** 넓은 갈래. 칸에 세로줄 없이 줄 사이에 옅은 가로줄이다. */
function SiteTable({ sites }: { readonly sites: readonly SiteSummary[] }) {
  return (
    // 바깥 틀이 넓은 갈래의 보임을 정하고, 마지막 칸이 줄을 바꾸지 않아 긴 계정 이름이 나오면 표만 가로로 민다(디자인 원본도 같다).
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
          {sites.map((site) => {
            const widgetName = widgetNameOf(site);
            const portal = portalOf(site);
            return (
              <tr key={site.name} className="hover:bg-bg-hover">
                <td className={`${CELL} ${MONO}`}>
                  <SiteName name={site.name} />
                </td>
                <td className={`${CELL}${widgetName.muted ? ` ${MUTED}` : ""}`}>
                  {widgetName.text}
                </td>
                <td className={`${CELL} ${MONO}`}>{site.agent}</td>
                <td className={`${CELL}${portal.muted ? ` ${MUTED}` : ""}`}>{portal.text}</td>
                <td className={`${CELL} ${MONO} whitespace-nowrap`}>
                  <ChangedAt site={site} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Field({ term, children }: { readonly term: string; readonly children: ReactNode }) {
  return (
    <div className="table-row">
      <dt className="table-cell pr-3 text-small whitespace-nowrap text-text-muted">{term}</dt>
      <dd className="table-cell text-table wrap-anywhere">{children}</dd>
    </div>
  );
}

/** 좁은 갈래. 사이트마다 카드이고 첫 줄에 이름과 위젯 이름, 그 아래에 에이전트, 위젯 테스트 페이지, 마지막으로 바꾼 때다. */
function SiteCards({ sites }: { readonly sites: readonly SiteSummary[] }) {
  return (
    <ul aria-label="사이트" className="flex flex-col gap-3 @split:hidden">
      {sites.map((site) => {
        const widgetName = widgetNameOf(site);
        const portal = portalOf(site);
        return (
          <li key={site.name}>
            <Card as="article" padding="3">
              <div className="flex flex-col">
                <span className={`${MONO} font-medium wrap-anywhere`}>
                  <SiteName name={site.name} />
                </span>
                <span className={`text-body wrap-anywhere${widgetName.muted ? ` ${MUTED}` : ""}`}>
                  {widgetName.text}
                </span>
              </div>
              <dl className="table w-fit border-separate border-spacing-y-1">
                <Field term="에이전트">
                  <span className={MONO}>{site.agent}</span>
                </Field>
                <Field term="위젯 테스트 페이지">
                  <span className={portal.muted ? MUTED : undefined}>{portal.text}</span>
                </Field>
                <Field term="마지막으로 바꾼 때">
                  <span className={MONO}>
                    <ChangedAt site={site} />
                  </span>
                </Field>
              </dl>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
