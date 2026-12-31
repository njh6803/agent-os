// 평가 메뉴의 첫 화면(answer-eval 티켓 16). 그림 여섯에 스토리 하나씩이다: `List`(Main), `Sets`(home-a-sets), `Empty`(empty),
// `DeleteConfirm`(delete), `Viewer`(viewer), 그리고 `home-m` 은 따로 두지 않고 `List` 를 좁은 폭(320)으로도 찍는 사진이 그
// 그림이다. 틀 없이 그리고, 미리보기의 데코레이터가 본문 칸과 같은 컨테이너를 두른다.
//
// 시각 글자는 시간대에 따라 달라 play 가 글자를 단언하지 않는다. 사진은 Asia/Seoul 로 찍힌다. 쓰기의 막힘과 409, 권한의
// 행동은 페이지 시험(pages/EvalsPage*.test)이 본다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, within } from "storybook/test";
import type { Evaluation, EvaluationPage, EvaluationSet } from "../../api/evaluations";
import { RequestFailure } from "../../api/failure";
import { EvaluationHome } from "./EvaluationHome";

/** 넓은 폭의 프로젝트인가(`wide` 이상). */
function isWideProject(): boolean {
  const wide = getComputedStyle(document.documentElement).getPropertyValue("--breakpoint-wide");
  return window.matchMedia(`(min-width: ${wide.trim()})`).matches;
}

/** 보이는 갈래 하나를 돌려준다. 역할 조회는 숨은 갈래를 넘으므로 폭에 따라 표나 목록을 고른다. */
function shownIn(region: HTMLElement, name: string): HTMLElement {
  const inside = within(region);
  return isWideProject() ? inside.getByRole("table", { name }) : inside.getByRole("list", { name });
}

const SET_ID = "22222222-0000-4000-8000-000000000001";

function row(id: number, changes: Partial<Evaluation>): Evaluation {
  return {
    id: `11111111-0000-4000-8000-00000000000${String(id)}`,
    set_id: SET_ID,
    set_name: "공개 문서 질문",
    version: 3,
    agent: "assistant",
    model: "gpt-oss-20b",
    judge_model: null,
    rounds: 1,
    state: "finished",
    interruption: null,
    ahead: null,
    started_at: "2026-12-22T07:04:00Z",
    started_by: "kim.dev",
    slot_count: 155,
    finished_count: 155,
    failed_count: 0,
    criterion_count: 50,
    retry_runs: 0,
    retry_verdicts: 0,
    has_approved_tools: false,
    accuracy: null,
    ...changes,
  };
}

const RUNNING = row(1, {
  state: "running",
  model: "gemma-4-26b",
  started_at: "2026-12-23T06:32:00Z",
  finished_count: 24,
  failed_count: 1,
});

const QUEUED = row(2, {
  set_name: "범위 밖 질문",
  version: 2,
  state: "queued",
  ahead: 1,
  started_at: "2026-12-23T06:36:00Z",
  slot_count: 16,
  finished_count: 0,
  criterion_count: 16,
});

const REST: readonly Evaluation[] = [
  row(3, {
    failed_count: 3,
    retry_runs: 3,
    retry_verdicts: 1,
    accuracy: { correct: 39, counted: 49, unjudged: 1 },
  }),
  row(4, {
    model: "claude-opus-5",
    started_at: "2026-12-21T05:20:00Z",
    failed_count: 1,
    accuracy: { correct: 46, counted: 50, unjudged: 0 },
  }),
  row(5, {
    version: 2,
    state: "interrupted",
    interruption: "restored",
    started_at: "2026-12-19T00:41:00Z",
    slot_count: 150,
    finished_count: 88,
  }),
  row(6, {
    set_name: "도구 호출 확인",
    version: 1,
    agent: "calc",
    model: "claude-opus-5",
    started_at: "2026-12-18T08:05:00Z",
    slot_count: 12,
    finished_count: 12,
    criterion_count: 0,
  }),
];

const SETS: readonly EvaluationSet[] = [
  {
    id: SET_ID,
    name: "공개 문서 질문",
    version: 3,
    item_count: 155,
    criterion_count: 50,
    saved_at: "2026-12-20T01:12:00Z",
    saved_by: "kim.dev",
    evaluation_count: 4,
    has_reading: true,
  },
  {
    id: "22222222-0000-4000-8000-000000000002",
    name: "범위 밖 질문",
    version: 2,
    item_count: 18,
    criterion_count: 18,
    saved_at: "2026-12-19T04:40:00Z",
    saved_by: "ops-lead",
    evaluation_count: 1,
    has_reading: true,
  },
  {
    id: "22222222-0000-4000-8000-000000000003",
    name: "도구 호출 확인",
    version: 1,
    item_count: 12,
    criterion_count: 0,
    saved_at: "2026-12-18T07:51:00Z",
    saved_by: "kim.dev",
    evaluation_count: 1,
    has_reading: false,
  },
];

function pageOf(
  changes: Partial<EvaluationPage> = {},
  rest: readonly Evaluation[] = REST,
): readonly EvaluationPage[] {
  return [
    {
      worker_running: true,
      total: rest.length + 2,
      active: [RUNNING, QUEUED],
      evaluations: [...rest],
      next_cursor: null,
      ...changes,
    },
  ];
}

const meta = {
  title: "organisms/EvaluationHome",
  component: EvaluationHome,
  args: {
    data: pageOf(),
    error: undefined,
    isValidating: false,
    onRefresh: fn(),
    onMore: fn(),
    onOpenStart: fn(),
    onCompare: fn(),
    sets: { data: SETS, error: undefined },
    tab: "evaluations",
    onTabChange: fn(),
    permissions: { manage: true, decideApprovals: true },
    actions: {
      stop: fn(async () => {}),
      resume: fn(async () => {}),
      retry: fn(async () => {}),
      remove: fn(async () => {}),
      removeSet: fn(async () => {}),
    },
    upload: {
      check: fn(() => Promise.reject(new Error("이 스토리는 파일을 고르지 않는다"))),
      save: fn(async () => {}),
    },
    createSet: fn(() => Promise.reject(new Error("이 스토리는 평가 세트를 만들지 않는다"))),
    onOpenSet: fn(),
  },
} satisfies Meta<typeof EvaluationHome>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 평가 탭(그림 Main, 좁은 폭은 home-m). 도는 것과 기다리는 것이 위에 서고 나머지가 최근 것부터 선다. */
export const List: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent(/^평가$/);
    await expect(canvas.getByRole("tab", { name: "평가 6" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const shown = shownIn(canvasElement, "평가");
    await expect(within(shown).getByText("앞에 1개")).toBeVisible();
    await expect(within(shown).getByText("백업을 복원했다")).toBeVisible();
    await expect(within(shown).getByText("판정 없음 1개")).toBeVisible();
    await expect(within(shown).getByText("판정 기준 없음")).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "더 보기" })).toBeNull();
  },
};

/** 평가 세트 탭(그림 home-a-sets). */
export const Sets: Story = {
  args: { tab: "sets" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("tab", { name: "평가 세트 3" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(canvas.getByText("저장할 때마다 판이 오르고 옛 판은 남는다.")).toBeVisible();
    const shown = shownIn(canvasElement, "평가 세트");
    await expect(within(shown).getByText("없음")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "파일 올리기" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "평가 세트 생성" })).toBeVisible();
  },
};

/** 평가 세트도 평가도 없다(그림 empty). 탭은 없고 파일 올리기와 평가 세트 생성 단추만 선다. */
export const Empty: Story = {
  args: {
    data: [{ worker_running: true, total: 0, active: [], evaluations: [], next_cursor: null }],
    sets: { data: [], error: undefined },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 2, name: "평가 세트가 없다" })).toBeVisible();
    await expect(canvas.queryByRole("tab")).toBeNull();
    await expect(canvas.getAllByRole("button")).toHaveLength(2);
    await expect(canvas.getByRole("button", { name: "파일 올리기" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "평가 세트 생성" })).toBeVisible();
  },
};

/** 삭제 확인 창(그림 delete). 중단된 평가를 지운다. */
export const DeleteConfirm: Story = {
  args: { preview: { deleting: "11111111-0000-4000-8000-000000000005" } },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = body.getByRole("dialog", { name: "평가를 삭제한다" });
    await expect(within(dialog).getByText("중단됨, 150개 가운데 88개가 끝났다")).toBeVisible();
    await expect(within(dialog).getByRole("button", { name: "평가 삭제" })).toBeVisible();
  },
};

/** '평가 관리' 권한이 없는 계정(그림 viewer). 지금은 두 단계가 모두 이 권한을 가져 만들 수 없는 계정이다. */
export const Viewer: Story = {
  args: { permissions: { manage: false, decideApprovals: false } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText("보기 권한만 있어 평가를 시작하거나 고칠 수 없다. 결과는 볼 수 있다."),
    ).toBeVisible();
    await expect(canvas.queryByRole("button", { name: /의 동작$/ })).toBeNull();
    await expect(canvas.getByRole("button", { name: "새로 고침" })).toBeVisible();
  },
};

/** worker가 떠 있지 않다(그림 run-stopped 의 (나)). 기다리는 평가의 수를 알린다. */
export const WorkerAbsent: Story = {
  args: {
    data: pageOf({ worker_running: false, active: [QUEUED, { ...QUEUED, id: "b", ahead: 2 }] }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("평가를 돌리는 worker가 떠 있지 않다")).toBeVisible();
    await expect(
      canvas.getByText("기다리는 평가 2개는 worker를 띄우면 차례로 돈다."),
    ).toBeVisible();
  },
};

/** 줄 끝 메뉴가 열린 모양. 다시 할 것이 있는 끝난 평가다. */
export const MenuOpen: Story = {
  args: { preview: { openMenuOf: "11111111-0000-4000-8000-000000000003" } },
  play: async ({ canvasElement }) => {
    const shown = shownIn(canvasElement, "평가");
    const menu = within(shown).getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["견주기", "실패한 항목 다시 돌리기(실행 3개, 판정 1개)", "삭제"]);
  },
};

/** 다크 모드의 목록. */
export const Dark: Story = {
  globals: { mode: "dark" },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("heading", { level: 1 })).toHaveTextContent(
      /^평가$/,
    );
  },
};

/** 목록을 읽지 못했다. 보인 것은 지우고 실패만 보인다. */
export const ReadFailed: Story = {
  args: { data: undefined, error: new RequestFailure(null, null) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("평가 목록을 읽지 못했다");
    await expect(canvas.queryByRole("table")).toBeNull();
    await expect(canvas.queryByRole("tab")).toBeNull();
  },
};
