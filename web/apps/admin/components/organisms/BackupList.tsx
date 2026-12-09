import { Button, Icon } from "@agent-os/ui";
import { Fragment, type ReactNode, useId, useState } from "react";
import type { BackupPage, BackupRow } from "../../api/backups";
import { describeFailure } from "../../api/failure";
import { cadenceLabel } from "../atoms/cadence";
import { formatMinute, localClock } from "../atoms/clock";
import { formatBytes } from "../atoms/size";
import { EmptyLine } from "../molecules/EmptyLine";
import { FailureAlert } from "../molecules/FailureAlert";
import { ActionMenu } from "./ActionMenu";
import { DeleteBackupDialog } from "./DeleteBackupDialog";
import { ReadSection, type ReadState } from "./ReadSection";

/** 표의 열 머리. 마지막 열은 글자 없이 줄 끝의 메뉴 단추가 서서 화면 읽기 프로그램에만 이름이 있다. */
const COLUMNS = [
  { name: "백업 날짜", align: "text-left" },
  { name: "실행 주기", align: "text-left" },
  { name: "크기", align: "text-right" },
  { name: "상태", align: "text-left" },
] as const;

const HEAD_CELL = "h-row border-b border-border px-3 text-small font-medium text-text-muted";

/** 백업 중인 행이 있을 때 '지금 백업' 아래에 서는 한 줄. 새로 고침이 끝났는지 아는 길이다. */
const RUNNING_NOTE = "백업 중이다. 끝나면 새로 고친다.";

/** 화면의 쓰기 둘. 응답 뒤에 목록을 다시 읽는 것은 훅의 일이다. */
export interface BackupListActions {
  /** '지금 백업'. */
  readonly start: () => Promise<void>;
  /** 이름의 백업이나 실패의 기록을 지운다. */
  readonly remove: (name: string) => Promise<void>;
}

interface BackupListProps extends ReadState<readonly BackupPage[]> {
  readonly actions: BackupListActions;
  /** 다음 쪽을 더 읽는다. */
  readonly onMore: () => void;
  /**
   * 열린 모양을 사진에 남기려는 스토리가 args 로 준다. 사진 비교는 클릭하기 전의 그림이다. 화면(pages)은 쓰지 않는다
   * (`.claude/rules/web-design.md`).
   */
  readonly preview?: {
    /** 이 이름의 줄 끝 메뉴를 연 채 그린다. */
    readonly openMenuOf?: string;
    /** 이 이름의 백업 삭제 확인 창을 연 채 그린다. */
    readonly deleting?: string;
  };
}

/** 행이 어떻게 만들어졌는지의 글. 머리 정보를 읽지 못한 행은 만든 방법을 모른다. */
function triggerLabel(trigger: BackupRow["trigger"]): string {
  if (trigger === null) {
    return "알 수 없다";
  }
  switch (trigger.kind) {
    case "now":
      return "지금 백업";
    case "command":
      return "서버 명령";
    case "schedule":
      return cadenceLabel(trigger.cron, trigger.timezone);
  }
}

/**
 * 백업 목록(`GET /backups`, ops-backup-upgrade 명세 "화면"). 요약 줄(백업 수, 크기의 합, 디스크에 남은 자리) 아래에 행이 서버가
 * 준 차례 그대로(최근 것부터) 서고, 화면이 다시 정렬하지 않는다. 다음 쪽이 있으면 "더 보기"가 선다. 열은 백업 날짜, 실행
 * 주기, 크기, 상태, 동작이고 본문 칸이 `split` 이상이면 표, 미만이면 가로줄로 나눈 목록이다(계정 목록과 같은 갈래). 시각은
 * 이 브라우저의 시간대다.
 *
 * '지금 백업'은 머리의 "새로 고침" 곁에 선다. 불러오는 중, 읽지 못함, 목록에 백업 중인 행이 있을 때 막힌다. 백업 중인 행이
 * 있을 때만 그 아래에 안내 한 줄이 선다. 백업 중인 것이 끝났는지는 화면이 스스로 다시 읽지 않고 머리의 "새로 고침"으로 안다.
 * 읽지 못함 화면에는 "다시 읽기" 단추가 없다(읽기 골격 `ReadSection`이 그렇다).
 *
 * 줄 끝의 메뉴는 "삭제" 하나이고 백업 중인 행에는 메뉴가 없다. 지우기는 확인 창이 먼저 열린다.
 */
export function BackupList({ actions, onMore, preview, ...read }: BackupListProps) {
  const clock = localClock();
  const [starting, setStarting] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  // 확인 창이 든 정보는 창을 열 때 잡아 둔다. 지우기가 404 를 받거나 다른 읽기로 그 행이 목록에서 빠져도 창이 말없이 닫히지
  // 않고, 서버의 글이 창 안에 선다.
  const [deleting, setDeleting] = useState<DeleteTarget | null>(() => {
    const row = read.data
      ?.flatMap((page) => page.backups)
      .find((candidate) => candidate.name === preview?.deleting);
    return row === undefined ? null : { name: row.name, details: detailsOf(clock, row) };
  });

  const running =
    read.error === undefined &&
    (read.data?.some((page) => page.backups.some((row) => row.status === "running")) ?? false);
  const blocked = read.data === undefined || read.error !== undefined || running;

  /** '지금 백업'을 누른다. 가는 동안 다시 받지 않고, 실패하면 목록 위에 알린다. */
  async function start(): Promise<void> {
    if (starting) {
      return;
    }
    setStarting(true);
    setFailure(null);
    try {
      await actions.start();
    } catch (cause) {
      setFailure(cause);
    } finally {
      setStarting(false);
    }
  }

  const failureText = failure === null ? null : describeFailure(failure);
  // 확인 창은 읽기 골격 밖에 둔다(계정 목록의 창과 같다). 골격 안에 두면 지우기가 거절된 직후 목록을 다시 읽다 실패할 때
  // 창이 거절의 글과 함께 통째로 사라지고, 읽기가 되살아나면 빈 창이 다시 뜬다.
  return (
    <>
      <ReadSection
        title="백업"
        description={`Agent OS 쪽(플러그인 폴더, 트레이스, Agent OS 데이터베이스)을 백업한다. 복원은 서버에서 명령으로 한다. 시각은 이 브라우저의 시간대(${clock.resolvedOptions().timeZone})로 적었다.`}
        {...read}
        loadingLabel="백업 목록을 불러오는 중"
        failureTitle="백업 목록을 읽지 못했다"
        actions={
          <Button
            disabled={blocked && !starting}
            loading={starting}
            onClick={() => {
              void start();
            }}
          >
            지금 백업
          </Button>
        }
        actionNote={running ? RUNNING_NOTE : undefined}
        above={
          failureText === null ? null : (
            <FailureAlert
              title="백업을 시작하지 못했다"
              message={failureText.message}
              requestId={failureText.requestId}
            />
          )
        }
      >
        {(pages) => {
          const rows = pages.flatMap((page) => page.backups);
          const summary = pages[0]?.summary;
          const nextCursor = pages.at(-1)?.next_cursor ?? null;
          const handlers: RowHandlers = {
            openMenuOf: preview?.openMenuOf ?? null,
            onDelete: (row) => {
              setDeleting({ name: row.name, details: detailsOf(clock, row) });
            },
          };
          return (
            <>
              <BackupSection
                rows={rows}
                count={summary?.count ?? rows.length}
                line={
                  summary === undefined || rows.length === 0
                    ? null
                    : `모두 ${String(summary.count)}개, ${formatBytes(summary.total_bytes)}. 백업 볼륨이 든 디스크에 남은 자리 ${formatBytes(summary.free_bytes)}. 최근 것부터 보인다.`
                }
                clock={clock}
                handlers={handlers}
                more={
                  nextCursor === null ? null : (
                    <div className="flex justify-center">
                      <Button variant="secondary" disabled={read.isValidating} onClick={onMore}>
                        더 보기
                      </Button>
                    </div>
                  )
                }
              />
              <p className="flex items-start gap-2 text-small text-text-muted">
                <span className="flex shrink-0 pt-1">
                  <Icon name="info" size="14" />
                </span>
                위젯 쪽(위젯 설정)은 이 화면이 백업하지 않는다. 서버에서 위젯 쪽 백업 명령으로 따로
                백업한다. 배포 안내를 본다.
              </p>
            </>
          );
        }}
      </ReadSection>
      {deleting === null ? null : (
        <DeleteBackupDialog
          details={deleting.details}
          onConfirm={() => actions.remove(deleting.name)}
          onClose={() => {
            setDeleting(null);
          }}
        />
      )}
    </>
  );
}

interface RowHandlers {
  /** 처음부터 메뉴를 연 줄의 이름. 스토리만 준다. */
  readonly openMenuOf: string | null;
  readonly onDelete: (row: BackupRow) => void;
}

/** 확인 창에 보일 그 행의 정보. 목록의 칸과 같은 글이다. */
function detailsOf(clock: Intl.DateTimeFormat, row: BackupRow) {
  return {
    date: formatMinute(clock, row.started_at),
    cadence: triggerLabel(row.trigger),
    size: row.size_bytes === null ? null : formatBytes(row.size_bytes),
  };
}

/** 지우려고 확인 창을 연 백업. 이름과, 창을 연 때의 행 정보다. */
interface DeleteTarget {
  readonly name: string;
  readonly details: ReturnType<typeof detailsOf>;
}

interface BackupSectionProps {
  readonly rows: readonly BackupRow[];
  readonly count: number;
  readonly line: string | null;
  readonly clock: Intl.DateTimeFormat;
  readonly handlers: RowHandlers;
  readonly more: ReactNode;
}

/** "백업 목록" 구역. 제목과 개수, 요약 줄, 행(표와 가로줄 목록 둘), 더 보기다. */
function BackupSection({ rows, count, line, clock, handlers, more }: BackupSectionProps) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <h2 id={titleId} className="text-body font-semibold">
            백업 목록
          </h2>
          <span className="text-body text-text-muted">{count}</span>
        </div>
        {line === null ? null : <p className="text-small text-text-muted">{line}</p>}
      </div>
      {rows.length === 0 ? (
        <EmptyLine icon="database-backup" iconSize="16">
          아직 백업이 없다.
        </EmptyLine>
      ) : (
        <>
          <BackupTable rows={rows} clock={clock} handlers={handlers} />
          <BackupLines rows={rows} clock={clock} handlers={handlers} titleId={titleId} />
        </>
      )}
      {more}
    </section>
  );
}

interface RowsProps {
  readonly rows: readonly BackupRow[];
  readonly clock: Intl.DateTimeFormat;
  readonly handlers: RowHandlers;
}

/** 행의 상태. 아이콘과 글자를 함께 쓴다. 백업 중의 아이콘은 돌지 않고 "백업 중" 글이 상태를 알린다. */
function Status({ status }: { readonly status: BackupRow["status"] }) {
  switch (status) {
    case "succeeded":
      return (
        <span className="flex items-center gap-1">
          <Icon name="circle-check" size="14" />
          성공
        </span>
      );
    case "failed":
      return (
        <span className="flex items-center gap-1 text-danger">
          <Icon name="circle-x" size="14" />
          실패
        </span>
      );
    case "running":
      return (
        <span className="flex items-center gap-1">
          <Icon name="loader-circle" size="14" />
          백업 중
        </span>
      );
  }
}

/** 줄 끝의 메뉴. 백업 중인 행은 지울 수 없어 메뉴가 없다. */
function RowMenu({
  row,
  date,
  handlers,
}: {
  readonly row: BackupRow;
  readonly date: string;
  readonly handlers: RowHandlers;
}) {
  return (
    <ActionMenu
      label={`${date} 백업의 동작`}
      items={
        row.status === "running"
          ? []
          : [
              {
                label: "삭제",
                run: () => {
                  handlers.onDelete(row);
                },
              },
            ]
      }
      busy={false}
      initiallyOpen={handlers.openMenuOf === row.name}
    />
  );
}

/** 넓은 갈래. 칸에 세로줄 없이 행 사이에 옅은 가로줄이다(계정 목록의 표와 같다). 실패한 행은 그 까닭이 아래 줄에 선다. */
function BackupTable({ rows, clock, handlers }: RowsProps) {
  return (
    <table className="hidden w-full border-collapse text-table @split:table">
      <caption className="sr-only">백업 목록</caption>
      <thead>
        <tr>
          {COLUMNS.map(({ name, align }) => (
            <th key={name} scope="col" className={`${HEAD_CELL} ${align}`}>
              {name}
            </th>
          ))}
          <th scope="col" className="h-row border-b border-border">
            <span className="sr-only">동작</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const date = formatMinute(clock, row.started_at);
          const edge = row.reason === null ? "border-b border-border" : "";
          return (
            <Fragment key={row.name}>
              <tr>
                <td className={`h-row px-3 font-mono text-mono whitespace-nowrap ${edge}`}>
                  {date}
                </td>
                <td className={`px-3 ${edge}`}>{triggerLabel(row.trigger)}</td>
                <td className={`px-3 text-right font-mono text-mono whitespace-nowrap ${edge}`}>
                  {row.size_bytes === null ? "" : formatBytes(row.size_bytes)}
                </td>
                <td className={`px-3 ${edge}`}>
                  <Status status={row.status} />
                </td>
                <td className={`px-2 text-right ${edge}`}>
                  <RowMenu row={row} date={date} handlers={handlers} />
                </td>
              </tr>
              {row.reason === null ? null : (
                <tr>
                  <td className="border-b border-border" />
                  <td
                    colSpan={4}
                    className="border-b border-border px-3 pb-2 text-small text-text-muted"
                  >
                    {row.reason}
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

/** 좁은 갈래. 가로줄로 나눈 목록이다. 첫 줄에 날짜와 상태와 메뉴 단추, 그 아래에 실행 주기와 크기, 실패한 행은 까닭이 선다. */
function BackupLines({ rows, clock, handlers, titleId }: RowsProps & { readonly titleId: string }) {
  return (
    <ul
      aria-labelledby={titleId}
      className="m-0 flex list-none flex-col border-t border-border p-0 @split:hidden"
    >
      {rows.map((row) => {
        const date = formatMinute(clock, row.started_at);
        const meta = [triggerLabel(row.trigger)];
        if (row.size_bytes !== null) {
          meta.push(formatBytes(row.size_bytes));
        }
        return (
          <li key={row.name} className="flex flex-col gap-1 border-b border-border py-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="font-mono text-mono">{date}</span>
                <span className="text-small text-text-muted wrap-anywhere">{meta.join(", ")}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-small">
                  <Status status={row.status} />
                </span>
                <RowMenu row={row} date={date} handlers={handlers} />
              </div>
            </div>
            {row.reason === null ? null : (
              <p className="text-small text-text-muted">{row.reason}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
