// 백업 목록(ops-backup-upgrade 티켓 10, 화면 디자인 bk-list, bk-list-m). 틀 없이 그리고, 미리보기의 데코레이터가 본문 칸과
// 같은 컨테이너를 두른다. 넓은 폭(admin-storybook-wide)에서는 표, 좁은 폭(admin-storybook-narrow)에서는 가로줄로 나눈
// 목록이다. 그 갈래는 사진만이 아니라 위치와 역할로 본다(계정 목록의 스토리와 같은 까닭이다).
//
// 시각 글자는 시간대에 따라 달라 play 가 글자를 단언하지 않는다. 사진은 Asia/Seoul 로 찍힌다. '지금 백업'의 막힘과 409,
// 지우기의 확인 창을 지나는 행동은 페이지 시험(pages/BackupsPage.test)이 본다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, within } from "storybook/test";
import type { BackupPage, BackupRow, BackupSchedule } from "../../api/backups";
import { RequestFailure } from "../../api/failure";
import { EmptyLine } from "../molecules/EmptyLine";
import { BackupList } from "./BackupList";

/** 넓은 폭의 프로젝트인가(`wide` 이상). */
function isWideProject(): boolean {
  const wide = getComputedStyle(document.documentElement).getPropertyValue("--breakpoint-wide");
  return window.matchMedia(`(min-width: ${wide.trim()})`).matches;
}

/** 보이는 갈래 하나를 돌려준다. 역할 조회는 숨은 갈래를 넘으므로 폭에 따라 표나 목록을 고른다. */
function shownIn(region: HTMLElement): HTMLElement {
  const inside = within(region);
  return isWideProject() ? inside.getByRole("table") : inside.getByRole("list");
}

const SCHEDULE_ID = "7d3c1f0e-0000-4000-8000-000000000001";

const ROWS: readonly BackupRow[] = [
  {
    name: "agent-os-backup-20261201T030000Z",
    started_at: "2026-12-01T03:00:00Z",
    finished_at: "2026-12-01T03:00:05Z",
    trigger: {
      kind: "schedule",
      cron: "0 3 * * *",
      timezone: "Asia/Seoul",
      schedule_id: SCHEDULE_ID,
      scheduled_for: "2026-12-01T03:00:00Z",
    },
    size_bytes: null,
    status: "failed",
    reason: "데이터베이스에 연결하지 못했다(postgres:5432, 연결 거부).",
  },
  {
    name: "agent-os-backup-20261130T030000Z",
    started_at: "2026-11-30T03:00:00Z",
    finished_at: "2026-11-30T03:02:10Z",
    trigger: {
      kind: "schedule",
      cron: "0 3 * * *",
      timezone: "Asia/Seoul",
      schedule_id: SCHEDULE_ID,
      scheduled_for: "2026-11-30T03:00:00Z",
    },
    size_bytes: 48_600_000,
    status: "succeeded",
    reason: null,
  },
  {
    name: "agent-os-backup-20261129T061500Z",
    started_at: "2026-11-29T06:15:00Z",
    finished_at: "2026-11-29T06:17:30Z",
    trigger: { kind: "now" },
    size_bytes: 47_900_000,
    status: "succeeded",
    reason: null,
  },
  {
    name: "agent-os-backup-20261128T000000Z",
    started_at: "2026-11-28T00:00:00Z",
    finished_at: "2026-11-28T00:01:40Z",
    trigger: { kind: "command" },
    size_bytes: 1_200_000_000,
    status: "succeeded",
    reason: null,
  },
];

/** 방금 시작한 백업. 머리 정보가 아직 없어 크기가 비어 있다. */
const RUNNING: BackupRow = {
  name: "agent-os-backup-20261201T120800Z",
  started_at: "2026-12-01T12:08:00Z",
  finished_at: null,
  trigger: { kind: "now" },
  size_bytes: null,
  status: "running",
  reason: null,
};

function pageOf(rows: readonly BackupRow[], count = rows.length, next: string | null = null) {
  return [
    {
      backups: [...rows],
      summary: { count, total_bytes: 1_100_000_000, free_bytes: 18_400_000_000 },
      next_cursor: next,
    },
  ] satisfies readonly BackupPage[];
}

/** 매일 03:00 예약. 마지막 실행은 실패했다. */
const DAILY: BackupSchedule = {
  id: SCHEDULE_ID,
  cron: "0 3 * * *",
  timezone: "Asia/Seoul",
  keep: 14,
  enabled: true,
  next_run: "2026-12-01T18:00:00Z",
  last: {
    started_at: "2026-11-30T18:00:00Z",
    finished_at: "2026-11-30T18:00:05Z",
    status: "failed",
    reason: "데이터베이스에 연결하지 못했다(postgres:5432, 연결 거부).",
  },
  missed_at: null,
};

/** 매주 일요일 04:30 예약. 마지막 실행은 성공했다. */
const WEEKLY: BackupSchedule = {
  id: "7d3c1f0e-0000-4000-8000-000000000002",
  cron: "30 4 * * 0",
  timezone: "Asia/Seoul",
  keep: 8,
  enabled: true,
  next_run: "2026-12-05T19:30:00Z",
  last: {
    started_at: "2026-11-28T19:30:00Z",
    finished_at: "2026-11-28T19:31:00Z",
    status: "succeeded",
    reason: null,
  },
  missed_at: null,
};

/** 6시간마다 도는 예약. 고르는 칸으로 지을 수 없어 표현식과 '직접 적기'로 보이고, 꺼져 있다. */
const SIX_HOURLY: BackupSchedule = {
  id: "7d3c1f0e-0000-4000-8000-000000000003",
  cron: "0 */6 * * *",
  timezone: "UTC",
  keep: 4,
  enabled: false,
  next_run: null,
  last: {
    started_at: "2026-11-20T21:00:00Z",
    finished_at: "2026-11-20T21:01:00Z",
    status: "succeeded",
    reason: null,
  },
  missed_at: null,
};

const SCHEDULES: readonly BackupSchedule[] = [DAILY, WEEKLY, SIX_HOURLY];

const schedulesOf = (rows: readonly BackupSchedule[]) => ({ data: rows, error: undefined });

const meta = {
  title: "organisms/BackupList",
  component: BackupList,
  args: {
    data: pageOf(ROWS, 23, "agent-os-backup-20261128T000000Z"),
    error: undefined,
    isValidating: false,
    onRefresh: fn(),
    onMore: fn(),
    schedules: schedulesOf(SCHEDULES),
    warning: null,
    actions: {
      start: fn(async () => {}),
      remove: fn(async () => {}),
      schedules: {
        create: fn(() => Promise.resolve({ kind: "saved" as const })),
        update: fn(() => Promise.resolve({ kind: "saved" as const })),
        setEnabled: fn(async () => {}),
        remove: fn(async () => {}),
        preview: fn(() => Promise.resolve({ kind: "runs" as const, runs: [] })),
      },
    },
  },
} satisfies Meta<typeof BackupList>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * 기본 목록. 요약 줄 아래에 최근 것부터 행이 서고, 다음 쪽이 있어 "더 보기"가 있다. 넓은 폭은 표(열 머리가 `<th
 * scope="col">`)이고 좁은 폭은 가로줄 목록이다. 실패한 행은 까닭이 아래 줄에 선다.
 */
export const List: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent(/^백업$/);
    const region = canvas.getByRole("region", { name: "백업 목록" });
    const shown = shownIn(region);
    await expect(shown).toBeVisible();
    if (isWideProject()) {
      const heads = within(shown).getAllByRole("columnheader");
      await expect(heads.map((head) => head.textContent)).toEqual([
        "백업 날짜",
        "실행 주기",
        "크기",
        "상태",
        "동작",
      ]);
    } else {
      await expect(within(shown).getAllByRole("listitem")).toHaveLength(4);
    }
    await expect(within(shown).getAllByText(/^매일 03:00/)).toHaveLength(2);
    await expect(within(shown).getByText(/데이터베이스에 연결하지 못했다/)).toBeVisible();
    await expect(canvas.getByText(/^모두 23개, 1\.1 GB\./)).toBeVisible();
    await expect(canvas.getByRole("button", { name: "지금 백업" })).toBeEnabled();
    await expect(canvas.getByRole("button", { name: "더 보기" })).toBeVisible();
    await expect(canvas.queryByText("백업 중이다. 끝나면 새로 고친다.")).toBeNull();
  },
};

/** 백업 중인 행이 있다. '지금 백업'이 막히고 그 아래에 안내 한 줄이 서며, 그 행에는 메뉴가 없다. */
export const Running: Story = {
  args: { data: pageOf([RUNNING, ...ROWS], 24) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "지금 백업" })).toBeDisabled();
    await expect(canvas.getByText("백업 중이다. 끝나면 새로 고친다.")).toBeVisible();
    const shown = shownIn(canvas.getByRole("region", { name: "백업 목록" }));
    await expect(within(shown).getByText("백업 중")).toBeVisible();
    await expect(within(shown).getAllByRole("button", { name: /백업의 동작$/ })).toHaveLength(4);
  },
};

/** 줄 끝 메뉴가 열린 모양. 항목은 "삭제" 하나다. */
export const MenuOpen: Story = {
  args: { preview: { openMenuOf: "agent-os-backup-20261130T030000Z" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const shown = shownIn(canvas.getByRole("region", { name: "백업 목록" }));
    const menu = within(shown).getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["삭제"]);
  },
};

/** 백업이 하나도 없다. 요약 줄은 없고 빈 상태 한 줄이 선다. */
export const Empty: Story = {
  args: { data: pageOf([], 0) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("아직 백업이 없다.")).toBeVisible();
    const region = canvas.getByRole("region", { name: "백업 목록" });
    await expect(within(region).queryByRole("table")).toBeNull();
    await expect(canvas.getByRole("button", { name: "지금 백업" })).toBeEnabled();
  },
};

/** 다크 모드의 목록. 실패 행의 색, 상태 아이콘, 경고 알림이 쓰임새 토큰으로 풀린다. */
export const Dark: Story = {
  args: { data: pageOf([RUNNING, ...ROWS], 24), warning: "latest_failed" },
  globals: { mode: "dark" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent(/^백업$/);
    await expect(canvas.getByText("가장 최근 예약 백업이 실패했다")).toBeVisible();
  },
};

/**
 * 백업 예약 표. 주기 칸이 켜고 끄는 스위치이고(라벨이 주기), 그 아래에 cron 표현식이 선다. 고르는 칸으로 지을 수 없는
 * 표현식에는 '직접 적기'가 붙고 사람 말로 풀지 않는다. 넓은 폭은 열 머리가 `<th scope="col">`인 표, 좁은 폭은 가로줄 목록이다.
 * 꺼진 예약의 다음 실행은 "꺼져 있다"다.
 */
export const Schedules: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const region = canvas.getByRole("region", { name: "백업 예약" });
    const shown = shownIn(region);
    await expect(shown).toBeVisible();
    if (isWideProject()) {
      const heads = within(shown).getAllByRole("columnheader");
      await expect(heads.map((head) => head.textContent)).toEqual([
        "주기",
        "시간대",
        "다음 실행",
        "보관 수",
        "상태",
        "마지막 실행 시간",
        "마지막 종료 시간",
        "동작",
      ]);
    } else {
      await expect(within(shown).getAllByRole("listitem")).toHaveLength(3);
    }
    await expect(within(shown).getByRole("switch", { name: "매일 03:00" })).toBeChecked();
    await expect(
      within(shown).getByRole("switch", { name: "0 */6 * * * (UTC)" }),
    ).not.toBeChecked();
    await expect(within(shown).getByText("직접 적기")).toBeVisible();
    await expect(within(shown).getByText("꺼져 있다")).toBeVisible();
    await expect(within(region).getByRole("button", { name: "예약 생성" })).toBeVisible();
  },
};

/** 예약 줄 끝 메뉴가 열린 모양. 항목은 "수정"과 "삭제"이고 그 사이에 가르는 줄이 선다. */
export const ScheduleMenuOpen: Story = {
  args: { preview: { scheduleMenuOf: SCHEDULE_ID } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const shown = shownIn(canvas.getByRole("region", { name: "백업 예약" }));
    const menu = within(shown).getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["수정", "삭제"]);
  },
};

/** 처음 상태. 예약도 백업도 없다. 경고 알림과 아이콘, 제목, 설명, 주 단추를 둔 칸이 서고 표는 없다. */
export const FirstState: Story = {
  args: { data: pageOf([], 0), schedules: schedulesOf([]), warning: "no_schedules" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("백업 예약이 없다")).toHaveLength(2);
    await expect(
      canvas.getByText("예약을 생성하면 정한 때마다 백업하고 최근 몇 개만 보관한다."),
    ).toBeVisible();
    await expect(canvas.getAllByRole("button", { name: "예약 생성" })).toHaveLength(1);
    await expect(canvas.queryByRole("table")).toBeNull();
  },
};

/** 켜진 예약이 하나도 없다. 예약은 있으나 꺼져 있어 다음 실행이 모두 "꺼져 있다"이고 경고 알림이 선다. */
export const AllOff: Story = {
  args: {
    schedules: schedulesOf(SCHEDULES.map((row) => ({ ...row, enabled: false, next_run: null }))),
    warning: "none_enabled",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("켜진 백업 예약이 없다")).toBeVisible();
    const shown = shownIn(canvas.getByRole("region", { name: "백업 예약" }));
    await expect(within(shown).getAllByText("꺼져 있다")).toHaveLength(3);
  },
};

/** 제때 돌지 않은 예약. 다음 실행 칸에 경고 아이콘과 돌지 않은 시각이 서고 경고 알림이 선다. */
export const ScheduleMissed: Story = {
  args: {
    schedules: schedulesOf([
      { ...DAILY, last: WEEKLY.last },
      { ...WEEKLY, missed_at: "2026-12-05T19:30:00Z" },
      SIX_HOURLY,
    ]),
    warning: "missed",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("예약 백업이 제때 만들어지지 않았다")).toBeVisible();
    const shown = shownIn(canvas.getByRole("region", { name: "백업 예약" }));
    await expect(within(shown).getByText("04:30에 돌지 않았다")).toBeVisible();
  },
};

/** 가장 최근 예약 백업이 실패했다. 예약 표의 상태 칸이 실패이고 경고 알림이 선다. */
export const LatestFailed: Story = {
  args: { warning: "latest_failed" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("가장 최근 예약 백업이 실패했다")).toBeVisible();
    const shown = shownIn(canvas.getByRole("region", { name: "백업 예약" }));
    await expect(within(shown).getByText("실패")).toBeVisible();
  },
};

/** 목록을 읽지 못했다. 보인 목록은 지우고 실패만 보이며 '지금 백업'은 막힌다. "다시 읽기" 단추는 없다. */
export const ReadFailed: Story = {
  args: { data: undefined, error: new RequestFailure(null, null) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("백업 목록을 읽지 못했다");
    await expect(canvas.queryByRole("table")).toBeNull();
    await expect(canvas.queryByRole("button", { name: "다시 읽기" })).toBeNull();
    await expect(canvas.getByRole("button", { name: "지금 백업" })).toBeDisabled();
  },
};

/** 처음 불러오는 중. 0.3초를 넘기면 머리 아래에 진행 표시가 서고 '지금 백업'은 막힌다. */
export const Loading: Story = {
  args: { data: undefined, error: undefined, isValidating: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "지금 백업" })).toBeDisabled();
  },
};

/** 관리자 계정이 주소로 연 화면. 서버에 묻지 않고 이 한 줄만 보인다(화면은 pages/BackupsPage). */
export const BlockedForAdmin: Story = {
  render: () => (
    <EmptyLine icon="lock" iconSize="20">
      이 계정으로는 볼 수 없다
    </EmptyLine>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("이 계정으로는 볼 수 없다")).toBeVisible();
  },
};
