// "백업 예약" 구역(ops-backup-upgrade 명세 "화면", 그림 ui-schedules, bk-mobile). 제목과 개수, 보조 단추 "예약 생성", 예약 표다.
// 열은 주기, 시간대, 다음 실행, 보관 수, 상태, 마지막 실행 시간, 마지막 종료 시간, 끝 열의 메뉴(수정, 삭제)다. 본문 칸이
// `split` 이상이면 표, 미만이면 가로줄로 나눈 목록이고 둘을 함께 그려 CSS 로 하나를 숨긴다(백업 목록과 같은 갈래).
//
// 주기 칸은 켜고 끄는 스위치이고 스위치의 라벨이 예약의 주기다("매일 03:00"). 그 아래에 cron 표현식이 서고, 고르는 칸으로 다시 지을
// 수 없는 표현식에는 '직접 적기'가 붙는다. 사람 말로 풀지 않는다(`atoms/cadence`). 다음 실행은 그 예약의 시간대로, 마지막 실행과
// 종료는 이 브라우저의 시간대로 적는다. 꺼진 예약의 다음 실행은 "꺼져 있다"이고, 제때 돌지 않은 예약은 다음 실행 칸에 경고
// 아이콘과 돌지 않은 시각("04:30에 돌지 않았다")이 선다. 예약이 하나도 없으면 표 대신 아이콘, 제목, 설명, 주 단추를 둔 칸이 선다.
import { Button, Icon, Switch } from "@agent-os/ui";
import { useId } from "react";
import type { BackupSchedule } from "../../api/backups";
import { cadenceLabel, readCron } from "../atoms/cadence";
import { formatClockTime, formatMinute, zoneClock } from "../atoms/clock";
import { BackupStatus } from "../molecules/BackupStatus";
import { ActionMenu } from "./ActionMenu";

const COLUMNS = [
  { name: "주기", align: "text-left" },
  { name: "시간대", align: "text-left" },
  { name: "다음 실행", align: "text-left" },
  { name: "보관 수", align: "text-right" },
  { name: "상태", align: "text-left" },
  { name: "마지막 실행 시간", align: "text-left" },
  { name: "마지막 종료 시간", align: "text-left" },
] as const;

const HEAD_CELL = "h-row border-b border-border px-3 text-small font-medium text-text-muted";

/** 표와 목록이 줄마다 부르는 처리기. */
export interface ScheduleHandlers {
  readonly onCreate: () => void;
  readonly onEdit: (schedule: BackupSchedule) => void;
  readonly onDelete: (schedule: BackupSchedule) => void;
  readonly onToggle: (schedule: BackupSchedule, enabled: boolean) => void;
  /** 처음부터 메뉴를 연 줄의 예약 식별자. 스토리만 준다. */
  readonly openMenuOf: string | null;
}

interface BackupSchedulesProps {
  readonly schedules: readonly BackupSchedule[];
  /** 이 브라우저의 시간대로 시각을 적는 시계. */
  readonly clock: Intl.DateTimeFormat;
  readonly handlers: ScheduleHandlers;
}

export function BackupSchedules({ schedules, clock, handlers }: BackupSchedulesProps) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 id={titleId} className="text-body font-semibold">
            백업 예약
          </h2>
          <span className="text-body text-text-muted">{schedules.length}</span>
        </div>
        {schedules.length === 0 ? null : (
          <Button variant="secondary" onClick={handlers.onCreate}>
            예약 생성
          </Button>
        )}
      </div>
      {schedules.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-m border border-border p-6">
          <div className="flex flex-col gap-1">
            <p className="flex items-center gap-2 text-body font-medium">
              <span className="flex text-text-muted">
                <Icon name="database-backup" size="20" />
              </span>
              백업 예약이 없다
            </p>
            <p className="text-body text-text-muted">
              예약을 생성하면 정한 때마다 백업하고 최근 몇 개만 보관한다.
            </p>
          </div>
          <Button onClick={handlers.onCreate}>예약 생성</Button>
        </div>
      ) : (
        <>
          <ScheduleTable schedules={schedules} clock={clock} handlers={handlers} />
          <ScheduleLines
            schedules={schedules}
            clock={clock}
            handlers={handlers}
            titleId={titleId}
          />
        </>
      )}
    </section>
  );
}

interface RowsProps {
  readonly schedules: readonly BackupSchedule[];
  readonly clock: Intl.DateTimeFormat;
  readonly handlers: ScheduleHandlers;
}

/** 줄 하나가 보이는 글. 표와 목록이 같은 글을 쓴다. */
function lineOf(schedule: BackupSchedule, clock: Intl.DateTimeFormat) {
  const zone = zoneClock(schedule.timezone);
  return {
    cadence: cadenceLabel(schedule.cron, schedule.timezone),
    custom: readCron(schedule.cron) === null,
    next: schedule.next_run === null ? null : formatMinute(zone, schedule.next_run),
    missed:
      schedule.missed_at === null
        ? null
        : `${formatClockTime(zone, schedule.missed_at)}에 돌지 않았다`,
    started: schedule.last === null ? "" : formatMinute(clock, schedule.last.started_at),
    finished:
      schedule.last === null || schedule.last.finished_at === null
        ? ""
        : formatMinute(clock, schedule.last.finished_at),
  };
}

/** 주기 칸의 스위치. 라벨이 주기이고, 누르면 켜짐을 바꾼다. 서버가 거절하면 쓰는 쪽이 알리고 다시 읽은 값으로 돌아온다. */
function CadenceSwitch({
  schedule,
  cadence,
  handlers,
}: {
  readonly schedule: BackupSchedule;
  readonly cadence: string;
  readonly handlers: ScheduleHandlers;
}) {
  return (
    <Switch
      label={cadence}
      checked={schedule.enabled}
      onChange={(checked) => {
        handlers.onToggle(schedule, checked);
      }}
    />
  );
}

/** 스위치 아래의 표현식 한 줄. 고르는 칸으로 다시 지을 수 없는 표현식에는 '직접 적기'가 붙는다. */
function CronLine({ cron, custom }: { readonly cron: string; readonly custom: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <span className="font-mono text-mono text-text-muted">{cron}</span>
      {custom ? <span className="text-small text-text-muted">직접 적기</span> : null}
    </span>
  );
}

/** 다음 실행 칸. 꺼진 예약은 "꺼져 있다", 제때 돌지 않은 예약은 경고 아이콘과 돌지 않은 시각, 그 밖에는 다음 실행 시각이다. */
function NextRun({
  schedule,
  next,
  missed,
}: {
  readonly schedule: BackupSchedule;
  readonly next: string | null;
  readonly missed: string | null;
}) {
  if (!schedule.enabled) {
    return <span className="text-text-muted">꺼져 있다</span>;
  }
  if (missed !== null) {
    return (
      <span className="flex items-center gap-1 text-warning">
        <Icon name="triangle-alert" size="14" />
        {missed}
      </span>
    );
  }
  return next === null ? null : <span className="font-mono text-mono">{next}</span>;
}

/** 줄 끝의 메뉴. 수정과 삭제다. */
function RowMenu({
  schedule,
  cadence,
  handlers,
}: {
  readonly schedule: BackupSchedule;
  readonly cadence: string;
  readonly handlers: ScheduleHandlers;
}) {
  return (
    <ActionMenu
      label={`${cadence} 예약의 동작`}
      items={[
        {
          label: "수정",
          run: () => {
            handlers.onEdit(schedule);
          },
        },
        {
          label: "삭제",
          separated: true,
          run: () => {
            handlers.onDelete(schedule);
          },
        },
      ]}
      busy={false}
      initiallyOpen={handlers.openMenuOf === schedule.id}
    />
  );
}

/** 넓은 갈래. 칸에 세로줄 없이 행 사이에 옅은 가로줄이다(백업 목록의 표와 같다). */
function ScheduleTable({ schedules, clock, handlers }: RowsProps) {
  return (
    <table className="hidden w-full border-collapse text-table @split:table">
      <caption className="sr-only">백업 예약</caption>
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
        {schedules.map((schedule) => {
          const line = lineOf(schedule, clock);
          return (
            <tr key={schedule.id} className="border-b border-border">
              <td className="px-3 py-2">
                <div className="flex flex-col gap-1">
                  <CadenceSwitch schedule={schedule} cadence={line.cadence} handlers={handlers} />
                  <CronLine cron={schedule.cron} custom={line.custom} />
                </div>
              </td>
              <td className="px-3 text-text-muted">{schedule.timezone}</td>
              <td className="px-3">
                <NextRun schedule={schedule} next={line.next} missed={line.missed} />
              </td>
              <td className="px-3 text-right">{schedule.keep}개</td>
              <td className="px-3">
                {schedule.last === null ? null : <BackupStatus status={schedule.last.status} />}
              </td>
              <td className="px-3 font-mono text-mono whitespace-nowrap">{line.started}</td>
              <td className="px-3 font-mono text-mono whitespace-nowrap">{line.finished}</td>
              <td className="px-2 text-right">
                <RowMenu schedule={schedule} cadence={line.cadence} handlers={handlers} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** 좁은 갈래. 가로줄로 나눈 목록이다. 첫 줄에 주기의 스위치와 메뉴 단추, 그 아래에 표현식, 시간대, 다음 실행, 보관 수, 마지막 실행이 선다. */
function ScheduleLines({
  schedules,
  clock,
  handlers,
  titleId,
}: RowsProps & { readonly titleId: string }) {
  return (
    <ul
      aria-labelledby={titleId}
      className="m-0 flex list-none flex-col border-t border-border p-0 @split:hidden"
    >
      {schedules.map((schedule) => {
        const line = lineOf(schedule, clock);
        return (
          <li key={schedule.id} className="flex flex-col gap-2 border-b border-border py-3">
            <div className="flex items-start gap-2">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <CadenceSwitch schedule={schedule} cadence={line.cadence} handlers={handlers} />
                <CronLine cron={schedule.cron} custom={line.custom} />
              </div>
              <RowMenu schedule={schedule} cadence={line.cadence} handlers={handlers} />
            </div>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-text-muted">
              <span>{schedule.timezone}</span>
              <span>{schedule.keep}개 보관</span>
            </p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small">
              <span className="text-text-muted">다음 실행</span>
              <NextRun schedule={schedule} next={line.next} missed={line.missed} />
            </p>
            {schedule.last === null ? null : (
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small">
                <BackupStatus status={schedule.last.status} />
                <span className="font-mono text-mono text-text-muted">{line.started}</span>
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
