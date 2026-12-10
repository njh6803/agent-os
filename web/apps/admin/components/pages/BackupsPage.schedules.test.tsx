// 백업 화면의 예약 쪽(ops-backup-upgrade 티켓 11). 예약 표의 칸과 켜고 끄기, 지우기의 확인 창, 예약 창(주기와 cron 칸이 서로
// 따라 바뀌는 것, 입력이 멈춘 뒤의 미리 보기, 422 의 글이 서는 자리), 예약을 고칠 때 주기 칸을 다시 짓는 규칙, 시간대를 보존하는
// 것, 화면 머리의 경고 글과 메뉴 옆 세모가 이 화면의 행동이다. 주 이음매다. 화면을 그려 보고 HTTP 만 MSW 가 받는다.
//
// 본문 칸이 `split` 이상이면 표, 미만이면 가로줄 목록을 함께 그리고 CSS 로 하나를 숨기는데 jsdom 은 CSS 를 싣지 않아 둘이 다
// 있다. 그래서 줄과 메뉴는 표 안에서 찾는다. 이 파일의 이 브라우저 시간대는 America/New_York 이다(12월은 UTC-5). 예약의
// 시간대는 일부러 다른 Asia/Seoul(UTC+9)로 둔다.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, test } from "vitest";
import type { BackupSchedule, BackupWarning } from "../../api/backups";
import { api, envelope, network } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { signedIn } from "../../testing/session";
import { BackupsPage } from "./BackupsPage";

const BROWSER_ZONE = "America/New_York";

let counter = 0;

function schedule(overrides: Partial<BackupSchedule> = {}): BackupSchedule {
  counter += 1;
  return {
    id: `7d3c1f0e-0000-4000-8000-${String(counter).padStart(12, "0")}`,
    cron: "0 3 * * *",
    timezone: "Asia/Seoul",
    keep: 14,
    enabled: true,
    // 서울의 2026-12-02 03:00.
    next_run: "2026-12-01T18:00:00Z",
    last: {
      // 서울의 2026-12-01 03:00 에 시작했고 2분 걸렸다.
      started_at: "2026-11-30T18:00:00Z",
      finished_at: "2026-11-30T18:02:00Z",
      status: "succeeded",
      reason: null,
    },
    missed_at: null,
    ...overrides,
  };
}

interface Server {
  schedules: BackupSchedule[];
  /** 쓰기 요청의 메서드와 경로와 본문. 부른 차례다. */
  readonly writes: { readonly call: string; readonly body: unknown }[];
  /** 미리 보기 요청의 본문. */
  readonly previews: { readonly cron: string; readonly timezone: string }[];
  /** 예약 목록을 읽은 횟수. */
  reads: number;
}

interface ServeOptions {
  readonly warning?: BackupWarning | null;
  /** 미리 보기의 답. 기본은 서울의 새벽 3시 세 번이다. */
  readonly preview?: (body: { cron: string; timezone: string }) => Response;
  /** 만들기와 고치기의 답. 기본은 성공이다. */
  readonly save?: () => Response;
  readonly remove?: () => Response;
}

const THREE_RUNS = ["2026-12-01T18:00:00Z", "2026-12-02T18:00:00Z", "2026-12-03T18:00:00Z"];

function invalid(field: string, message: string): Response {
  return HttpResponse.json(
    {
      code: "validation_error",
      message: "요청이 맞지 않는다",
      request_id: "req-0422",
      violations: [{ field, message }],
    },
    { status: 422 },
  );
}

/** 예약과 경고를 돌려주고 쓰기를 적는 가짜 서버. 백업 목록은 비어 있다. */
function serve(initial: BackupSchedule[], options: ServeOptions = {}): Server {
  const server: Server = { schedules: initial, writes: [], previews: [], reads: 0 };
  const {
    warning = null,
    preview = () => HttpResponse.json({ runs: THREE_RUNS }),
    save = () => HttpResponse.json(schedule(), { status: 201 }),
    remove = () => new Response(null, { status: 204 }),
  } = options;
  network.use(
    http.get(api("/backup-status"), () => HttpResponse.json({ warning })),
    http.get(api("/backups"), () =>
      HttpResponse.json({
        backups: [],
        next_cursor: null,
        summary: { count: 0, total_bytes: 0, free_bytes: 18_400_000_000 },
      }),
    ),
    http.get(api("/backup-schedules"), () => {
      server.reads += 1;
      return HttpResponse.json({ schedules: server.schedules });
    }),
    http.post(api("/backup-schedules/preview"), async ({ request }) => {
      const body = previewBody(await request.json());
      server.previews.push(body);
      return preview(body);
    }),
    http.post(api("/backup-schedules"), async ({ request }) => {
      server.writes.push({ call: "create", body: await request.json() });
      return save();
    }),
    http.put(api("/backup-schedules/:id/enabled"), async ({ request, params }) => {
      const body = enabledBody(await request.json());
      server.writes.push({ call: `enabled ${String(params["id"])}`, body });
      server.schedules = server.schedules.map((row) =>
        row.id === params["id"] ? { ...row, enabled: body.enabled } : row,
      );
      return new Response(null, { status: 204 });
    }),
    http.put(api("/backup-schedules/:id"), async ({ request, params }) => {
      server.writes.push({ call: `update ${String(params["id"])}`, body: await request.json() });
      return save();
    }),
    http.delete(api("/backup-schedules/:id"), ({ params }) => {
      server.writes.push({ call: `delete ${String(params["id"])}`, body: null });
      const answer = remove();
      if (answer.status === 204) {
        server.schedules = server.schedules.filter((row) => row.id !== params["id"]);
      }
      return answer;
    }),
  );
  return server;
}

/** 본문이 `{ cron, timezone }` 이다. 아니면 시험이 틀린 것이라 던진다. */
function previewBody(value: unknown): { cron: string; timezone: string } {
  if (
    typeof value === "object" &&
    value !== null &&
    "cron" in value &&
    typeof value.cron === "string" &&
    "timezone" in value &&
    typeof value.timezone === "string"
  ) {
    return { cron: value.cron, timezone: value.timezone };
  }
  throw new Error("미리 보기의 본문이 { cron, timezone } 이 아니다");
}

/** 본문이 `{ enabled }` 이다. */
function enabledBody(value: unknown): { enabled: boolean } {
  if (
    typeof value === "object" &&
    value !== null &&
    "enabled" in value &&
    typeof value.enabled === "boolean"
  ) {
    return { enabled: value.enabled };
  }
  throw new Error("본문이 { enabled } 가 아니다");
}

/** 있어야 하는 값을 꺼낸다. 없으면 시험이 틀린 것이라 던진다. */
function defined<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error("기대한 요소가 없다");
  }
  return value;
}

/** 스위치(체크 칸)가 켜져 있는가. */
function isChecked(element: HTMLElement): boolean {
  if (!(element instanceof HTMLInputElement)) {
    throw new Error("체크 칸이 아니다");
  }
  return element.checked;
}

async function open() {
  signedIn({ tier: "system_admin", name: "ops-lead" });
  renderPage(<BackupsPage />);
  await screen.findByRole("heading", { level: 1, name: "백업" });
}

/** 예약 표. 백업 표가 없는 화면(백업이 하나도 없다)이라 표는 이것 하나다. */
async function scheduleTable(): Promise<HTMLElement> {
  return screen.findByRole("table", { name: "백업 예약" });
}

async function scheduleRows(): Promise<HTMLElement[]> {
  return within(await scheduleTable())
    .getAllByRole("row")
    .slice(1);
}

describe("예약 표", () => {
  test("예약마다 주기 스위치, 시간대, 다음 실행(그 예약의 시간대), 보관 수, 상태, 마지막 실행과 종료(이 브라우저의 시간대)가 보인다", async () => {
    serve([schedule()]);
    await open();

    const [row] = await scheduleRows();
    expect(row).toBeDefined();
    const line = within(defined(row));
    const toggle = line.getByRole("switch", { name: "매일 03:00" });
    expect(isChecked(toggle)).toBe(true);
    expect(line.getByText("0 3 * * *")).toBeDefined();
    expect(line.getByText("Asia/Seoul")).toBeDefined();
    // 다음 실행은 서울의 시계다. 이 브라우저(뉴욕)의 시계였다면 2026-12-01 13:00 이다.
    expect(line.getByText("2026-12-02 03:00")).toBeDefined();
    expect(line.getByText("14개")).toBeDefined();
    expect(line.getByText("성공")).toBeDefined();
    // 마지막 실행과 종료는 이 브라우저의 시계(뉴욕)다.
    expect(line.getByText("2026-11-30 13:00")).toBeDefined();
    expect(line.getByText("2026-11-30 13:02")).toBeDefined();
  });

  test("표 머리는 주기, 시간대, 다음 실행, 보관 수, 상태, 마지막 실행 시간, 마지막 종료 시간이다", async () => {
    serve([schedule()]);
    await open();

    const headers = within(await scheduleTable())
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent);
    expect(headers).toEqual([
      "주기",
      "시간대",
      "다음 실행",
      "보관 수",
      "상태",
      "마지막 실행 시간",
      "마지막 종료 시간",
      "동작",
    ]);
  });

  test("직접 적은 표현식은 스위치의 라벨이 표현식과 시간대 그대로이고 사람 말로 풀지 않는다", async () => {
    serve([schedule({ cron: "0 */6 * * *", timezone: "UTC" })]);
    await open();

    const [row] = await scheduleRows();
    const line = within(defined(row));
    expect(line.getByRole("switch", { name: "0 */6 * * * (UTC)" })).toBeDefined();
    expect(line.getByText("직접 적기")).toBeDefined();
    expect(line.queryByText(/6시간마다/)).toBeNull();
  });

  test("꺼진 예약은 스위치가 꺼져 있고 다음 실행 칸이 '꺼져 있다'이다", async () => {
    serve([schedule({ enabled: false, next_run: null })]);
    await open();

    const [row] = await scheduleRows();
    const line = within(defined(row));
    expect(isChecked(line.getByRole("switch"))).toBe(false);
    expect(line.getByText("꺼져 있다")).toBeDefined();
  });

  test("제때 돌지 않은 예약은 다음 실행 칸에 돌지 않은 시각이 그 예약의 시간대로 보인다", async () => {
    // 서울의 2026-12-06 04:30.
    serve([schedule({ cron: "30 4 * * 0", missed_at: "2026-12-05T19:30:00Z" })]);
    await open();

    const [row] = await scheduleRows();
    expect(within(defined(row)).getByText("04:30에 돌지 않았다")).toBeDefined();
  });

  test("마지막 실행이 실패이면 상태가 실패이고, 아직 돈 적이 없으면 상태가 비어 있다", async () => {
    serve([
      schedule({
        last: {
          started_at: "2026-11-30T18:00:00Z",
          finished_at: "2026-11-30T18:00:05Z",
          status: "failed",
          reason: "데이터베이스에 연결하지 못했다.",
        },
      }),
      schedule({ cron: "0 4 * * *", last: null }),
    ]);
    await open();

    const rows = await scheduleRows();
    expect(within(defined(rows[0])).getByText("실패")).toBeDefined();
    const idle = within(defined(rows[1]));
    expect(idle.queryByText("성공")).toBeNull();
    expect(idle.queryByText("실패")).toBeNull();
  });

  test("예약이 하나도 없으면 아이콘, 제목, 설명, 주 버튼을 둔 처음 상태 칸이 서고 표는 없다", async () => {
    serve([]);
    await open();

    await screen.findByText("예약을 생성하면 정한 때마다 백업하고 최근 몇 개만 보관한다.");
    expect(screen.getByText("백업 예약이 없다")).toBeDefined();
    expect(screen.queryByRole("table", { name: "백업 예약" })).toBeNull();
    // 예약 자리의 "예약 생성" 단추는 하나다(머리 쪽에 따로 두지 않는다).
    expect(screen.getAllByRole("button", { name: "예약 생성" })).toHaveLength(1);
  });

  test("예약이 있으면 소제목 옆에 개수가 서고 보조 단추 '예약 생성'이 있다", async () => {
    serve([schedule(), schedule({ cron: "30 4 * * 0" })]);
    await open();

    await scheduleTable();
    const heading = screen.getByRole("heading", { level: 2, name: "백업 예약" });
    expect(heading.parentElement?.textContent).toContain("2");
    expect(screen.getByRole("button", { name: "예약 생성" })).toBeDefined();
  });
});

describe("켜고 끄기", () => {
  test("스위치를 끄면 그 예약에 enabled false 를 보내고 표를 다시 읽는다", async () => {
    const server = serve([schedule()]);
    await open();
    const [row] = await scheduleRows();
    const toggle = within(defined(row)).getByRole("switch", { name: "매일 03:00" });
    const before = server.reads;

    await userEvent.click(toggle);

    await waitFor(() => {
      expect(server.writes).toEqual([
        { call: `enabled ${server.schedules[0]?.id ?? ""}`, body: { enabled: false } },
      ]);
    });
    await waitFor(() => {
      expect(server.reads).toBeGreaterThan(before);
    });
    // 표와 가로줄 목록을 함께 그려서 같은 글이 둘이다.
    expect((await screen.findAllByText("꺼져 있다")).length).toBeGreaterThan(0);
  });

  test("서버가 거절하면 알림이 서고 스위치는 서버의 값으로 돌아온다", async () => {
    const server = serve([schedule()]);
    network.use(
      http.put(api("/backup-schedules/:id/enabled"), () =>
        HttpResponse.json(envelope("not_found", "그 예약이 없다"), { status: 404 }),
      ),
    );
    await open();
    const [row] = await scheduleRows();
    const toggle = within(defined(row)).getByRole("switch", { name: "매일 03:00" });

    await userEvent.click(toggle);

    await screen.findByText("예약을 켜고 끄지 못했다");
    expect(screen.getByText("그 예약이 없다")).toBeDefined();
    expect(server.writes).toEqual([]);
    const [again] = await scheduleRows();
    expect(isChecked(within(defined(again)).getByRole("switch", { name: "매일 03:00" }))).toBe(
      true,
    );
  });
});

describe("예약 지우기", () => {
  async function openDeleteDialog(): Promise<void> {
    const [row] = await scheduleRows();
    await userEvent.click(
      within(defined(row)).getByRole("button", { name: "매일 03:00 예약의 동작" }),
    );
    await userEvent.click(screen.getByRole("menuitem", { name: "삭제" }));
  }

  test("행 메뉴는 수정과 삭제이고, 삭제는 확인 창이 먼저 뜨며 서버에는 아직 가지 않는다", async () => {
    const server = serve([schedule()]);
    await open();
    const [row] = await scheduleRows();
    await userEvent.click(
      within(defined(row)).getByRole("button", { name: "매일 03:00 예약의 동작" }),
    );
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "수정",
      "삭제",
    ]);
    await userEvent.click(screen.getByRole("menuitem", { name: "삭제" }));

    const dialog = await screen.findByRole("dialog", { name: "매일 03:00 예약을 삭제한다" });
    expect(within(dialog).getByText(/이 예약으로 생성한 백업은 삭제되지 않고/)).toBeDefined();
    expect(within(dialog).getByText(/삭제한 예약은 되돌릴 수 없다/)).toBeDefined();
    expect(server.writes).toEqual([]);
  });

  test("취소하면 지우지 않고 창이 닫힌다", async () => {
    const server = serve([schedule()]);
    await open();
    await openDeleteDialog();

    await userEvent.click(screen.getByRole("button", { name: "취소" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(server.writes).toEqual([]);
  });

  test("'예약 삭제'를 누르면 지우고 창이 닫히며 예약이 표에서 사라져 처음 상태가 선다", async () => {
    const server = serve([schedule()]);
    await open();
    await openDeleteDialog();
    const id = server.schedules[0]?.id ?? "";

    await userEvent.click(screen.getByRole("button", { name: "예약 삭제" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(server.writes).toEqual([{ call: `delete ${id}`, body: null }]);
    await screen.findByText("백업 예약이 없다");
  });

  test("서버가 거절하면(이미 지워졌다) 창이 열린 채 서버의 글이 창 안에 선다", async () => {
    serve([schedule()], {
      remove: () => HttpResponse.json(envelope("not_found", "그 예약이 없다"), { status: 404 }),
    });
    await open();
    await openDeleteDialog();

    await userEvent.click(screen.getByRole("button", { name: "예약 삭제" }));

    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("예약을 지우지 못했다");
    expect(within(dialog).getByText("그 예약이 없다")).toBeDefined();
  });
});

/** 예약 창을 연다. 예약이 없는 화면의 처음 상태 칸에서 "예약 생성"을 누른다. */
async function openCreateDialog(): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole("button", { name: "예약 생성" }));
  return screen.findByRole("dialog", { name: "백업 예약 생성" });
}

function field(dialog: HTMLElement, name: string): HTMLInputElement | HTMLSelectElement {
  return within(dialog).getByLabelText(name, { exact: false });
}

/** 고르는 칸. `<select>` 가 아니면 시험이 틀린 것이라 던진다. */
function selectOf(dialog: HTMLElement, name: string): HTMLSelectElement {
  const found = field(dialog, name);
  if (!(found instanceof HTMLSelectElement)) {
    throw new Error(`${name} 은 고르는 칸이 아니다`);
  }
  return found;
}

describe("예약 창: 새 예약", () => {
  test("시간대는 이 브라우저의 시간대로, 보관 수는 8로, 주기는 매일 03:00으로 채워 열린다", async () => {
    serve([]);
    await open();

    const dialog = await openCreateDialog();

    expect(field(dialog, "시간대").value).toBe(BROWSER_ZONE);
    expect(field(dialog, "보관 수").value).toBe("8");
    expect(field(dialog, "주기").value).toBe("daily");
    expect(field(dialog, "시각").value).toBe("03:00");
    expect(field(dialog, "cron 표현식").value).toBe("0 3 * * *");
  });

  test("주기와 요일과 시각을 고르면 cron 칸이 그 표현식으로 바뀐다", async () => {
    serve([]);
    await open();
    const dialog = await openCreateDialog();

    await userEvent.selectOptions(field(dialog, "주기"), "weekly");
    await userEvent.selectOptions(field(dialog, "요일"), "1");
    await userEvent.clear(field(dialog, "시각"));
    await userEvent.type(field(dialog, "시각"), "04:30");

    expect(field(dialog, "cron 표현식").value).toBe("30 4 * * 1");
  });

  test("매달은 날짜를 1, 15, 28, 31일에서 고르고 cron 칸의 셋째 칸이 된다", async () => {
    serve([]);
    await open();
    const dialog = await openCreateDialog();

    await userEvent.selectOptions(field(dialog, "주기"), "monthly");
    expect(Array.from(selectOf(dialog, "날짜").options).map((option) => option.text)).toEqual([
      "1일",
      "15일",
      "28일",
      "31일",
    ]);
    await userEvent.selectOptions(field(dialog, "날짜"), "15");

    expect(field(dialog, "cron 표현식").value).toBe("0 3 15 * *");
  });

  test("cron 칸을 고치면 주기가 '직접 적기'로 바뀌고 요일·날짜·시각 칸이 사라진다", async () => {
    serve([]);
    await open();
    const dialog = await openCreateDialog();
    await userEvent.selectOptions(field(dialog, "주기"), "weekly");

    await userEvent.clear(field(dialog, "cron 표현식"));
    await userEvent.type(field(dialog, "cron 표현식"), "0 */6 * * *");

    expect(field(dialog, "주기").value).toBe("custom");
    expect(within(dialog).queryByLabelText("요일")).toBeNull();
    expect(within(dialog).queryByLabelText("시각")).toBeNull();
  });

  test("직접 적기에서 다시 매일을 고르면 cron 칸이 시각 칸의 값으로 되돌아온다", async () => {
    serve([]);
    await open();
    const dialog = await openCreateDialog();
    await userEvent.clear(field(dialog, "cron 표현식"));
    await userEvent.type(field(dialog, "cron 표현식"), "0 */6 * * *");

    await userEvent.selectOptions(field(dialog, "주기"), "daily");

    expect(field(dialog, "cron 표현식").value).toBe("0 3 * * *");
  });

  test("주기를 직접 적기로 고르면 cron 칸이 그때 고른 칸의 표현식 그대로 남는다", async () => {
    serve([]);
    await open();
    const dialog = await openCreateDialog();
    await userEvent.selectOptions(field(dialog, "주기"), "weekly");
    await userEvent.selectOptions(field(dialog, "요일"), "1");
    await userEvent.clear(field(dialog, "시각"));
    await userEvent.type(field(dialog, "시각"), "05:00");

    await userEvent.selectOptions(field(dialog, "주기"), "custom");

    expect(field(dialog, "cron 표현식").value).toBe("0 5 * * 1");
    expect(within(dialog).queryByLabelText("시각")).toBeNull();
  });

  test("시각 칸이 시:분이 아니면 그 칸 아래에 알리고 만들기를 막는다", async () => {
    serve([]);
    await open();
    const dialog = await openCreateDialog();

    await userEvent.clear(field(dialog, "시각"));
    await userEvent.type(field(dialog, "시각"), "25:99");

    await within(dialog).findByText("시각은 시:분으로 적는다. 예: 03:00");
    expect(within(dialog).getByRole("button", { name: "생성" }).hasAttribute("disabled")).toBe(
      true,
    );
  });
});

describe("예약 창: 다음 실행 미리 보기", () => {
  test("입력이 멈춘 뒤 한 번만 묻고 그 시간대로 적힌 세 때를 보인다", async () => {
    const server = serve([]);
    await open();
    const dialog = await openCreateDialog();
    await waitFor(() => {
      expect(server.previews).toHaveLength(1);
    });

    await userEvent.selectOptions(field(dialog, "시간대"), "Asia/Seoul");
    await userEvent.clear(field(dialog, "cron 표현식"));
    await userEvent.type(field(dialog, "cron 표현식"), "30 4 * * 0");

    await waitFor(() => {
      expect(server.previews).toHaveLength(2);
    });
    // 타자 사이에는 묻지 않았다. 첫 물음(창이 열릴 때) 뒤로 한 번이다.
    expect(server.previews.at(-1)).toEqual({ cron: "30 4 * * 0", timezone: "Asia/Seoul" });
    const section = within(dialog).getByRole("region", { name: "다음 실행(Asia/Seoul)" });
    await within(section).findByText("2026-12-02 (수) 03:00");
    expect(within(section).getAllByRole("listitem")).toHaveLength(3);
  });

  test("422 이면 위반 글을 cron 칸 아래에 보이고 미리 보기 자리에 안내가 서며 만들기가 막힌다", async () => {
    serve([], {
      preview: () => invalid("body.cron", "다섯 칸이 아니다. 분 시 일 월 요일로 적는다."),
    });
    await open();
    const dialog = await openCreateDialog();

    await within(dialog).findByText("다섯 칸이 아니다. 분 시 일 월 요일로 적는다.");
    expect(within(dialog).getByText("표현식을 바로잡으면 다음 실행이 보인다.")).toBeDefined();
    const cron = field(dialog, "cron 표현식");
    expect(cron.getAttribute("aria-invalid")).toBe("true");
    expect(within(dialog).getByRole("button", { name: "생성" }).hasAttribute("disabled")).toBe(
      true,
    );
  });

  test("매달 31일이면 31일이 없는 달은 건너뛴다는 글이 함께 서고, 다른 날짜이거나 직접 적은 표현식에는 붙지 않는다", async () => {
    serve([]);
    await open();
    const dialog = await openCreateDialog();
    await userEvent.selectOptions(field(dialog, "주기"), "monthly");

    expect(within(dialog).queryByText("31일이 없는 달은 건너뛴다.")).toBeNull();
    await userEvent.selectOptions(field(dialog, "날짜"), "31");
    await within(dialog).findByText("31일이 없는 달은 건너뛴다.");

    await userEvent.selectOptions(field(dialog, "날짜"), "28");
    expect(within(dialog).queryByText("31일이 없는 달은 건너뛴다.")).toBeNull();

    await userEvent.clear(field(dialog, "cron 표현식"));
    await userEvent.type(field(dialog, "cron 표현식"), "0 3 31 * *");
    expect(field(dialog, "주기").value).toBe("custom");
    expect(within(dialog).queryByText("31일이 없는 달은 건너뛴다.")).toBeNull();
  });
});

describe("예약 창: 만들기", () => {
  test("생성을 누르면 표현식과 시간대와 보관 수를 보내고 창이 닫히며 표를 다시 읽는다", async () => {
    const server = serve([]);
    await open();
    const dialog = await openCreateDialog();
    await userEvent.selectOptions(field(dialog, "주기"), "weekly");
    await userEvent.selectOptions(field(dialog, "시간대"), "Asia/Seoul");
    await userEvent.clear(field(dialog, "보관 수"));
    await userEvent.type(field(dialog, "보관 수"), "5");
    const before = server.reads;

    await userEvent.click(within(dialog).getByRole("button", { name: "생성" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(server.writes).toEqual([
      { call: "create", body: { cron: "0 3 * * 0", timezone: "Asia/Seoul", keep: 5 } },
    ]);
    expect(server.reads).toBeGreaterThan(before);
  });

  test.each([
    ["body.cron", "읽을 수 없는 표현식이다. 분 시 일 월 요일로 적는다.", "cron 표현식"],
    ["body.timezone", "모르는 시간대다.", "시간대"],
    ["body.keep", "1에서 100까지의 정수다.", "보관 수"],
  ] as const)(
    "저장의 422(%s)는 그 칸 아래에 보이고 창은 열려 있다",
    async (name, message, label) => {
      serve([], { save: () => invalid(name, message) });
      await open();
      const dialog = await openCreateDialog();

      await userEvent.click(within(dialog).getByRole("button", { name: "생성" }));

      await within(dialog).findByText(message);
      expect(field(dialog, label).getAttribute("aria-invalid")).toBe("true");
      expect(screen.getByRole("dialog", { name: "백업 예약 생성" })).toBeDefined();
    },
  );

  test("저장의 422 글은 주기를 바꿔 표현식이 달라지면 cron 칸 아래에서 사라진다", async () => {
    const message = "읽을 수 없는 표현식이다. 분 시 일 월 요일로 적는다.";
    serve([], { save: () => invalid("body.cron", message) });
    await open();
    const dialog = await openCreateDialog();
    await userEvent.click(within(dialog).getByRole("button", { name: "생성" }));
    await within(dialog).findByText(message);

    await userEvent.selectOptions(field(dialog, "주기"), "weekly");

    await waitFor(() => {
      expect(within(dialog).queryByText(message)).toBeNull();
    });
    expect(field(dialog, "cron 표현식").getAttribute("aria-invalid")).not.toBe("true");
  });

  test("칸에 닿지 않는 실패(서버 오류)는 창 안의 알림으로 선다", async () => {
    serve([], {
      save: () =>
        HttpResponse.json(envelope("internal_error", "서버가 처리하지 못했다"), { status: 500 }),
    });
    await open();
    const dialog = await openCreateDialog();

    await userEvent.click(within(dialog).getByRole("button", { name: "생성" }));

    await within(dialog).findByText("예약을 만들지 못했다");
    expect(within(dialog).getByText("서버가 처리하지 못했다")).toBeDefined();
  });

  test("보관 수가 숫자가 아니면 보내지 않고 그 칸 아래에 알린다", async () => {
    const server = serve([]);
    await open();
    const dialog = await openCreateDialog();
    await userEvent.clear(field(dialog, "보관 수"));
    await userEvent.type(field(dialog, "보관 수"), "여덟");

    await userEvent.click(within(dialog).getByRole("button", { name: "생성" }));

    await within(dialog).findByText("정수로 적는다. 1에서 100까지다.");
    expect(server.writes).toEqual([]);
  });
});

describe("예약 창: 고치기", () => {
  async function openEditDialog(): Promise<HTMLElement> {
    const [row] = await scheduleRows();
    const menu = within(defined(row)).getByRole("button", { name: /예약의 동작$/ });
    await userEvent.click(menu);
    await userEvent.click(screen.getByRole("menuitem", { name: "수정" }));
    return screen.findByRole("dialog", { name: "백업 예약 수정" });
  }

  test.each([
    ["0 3 * * *", "daily"],
    ["30 4 * * 0", "weekly"],
    ["0 3 15 * *", "monthly"],
  ] as const)(
    "%s 은 고르는 칸으로 다시 지을 수 있어 그 주기(%s)로 열린다",
    async (cron, period) => {
      serve([schedule({ cron })]);
      await open();

      const dialog = await openEditDialog();

      expect(field(dialog, "주기").value).toBe(period);
      expect(field(dialog, "cron 표현식").value).toBe(cron);
    },
  );

  test.each(["0 */6 * * *", "0 3 30 * *"])(
    "%s 은 고르는 칸으로 다시 지을 수 없어 '직접 적기'로 열린다",
    async (cron) => {
      serve([schedule({ cron })]);
      await open();

      const dialog = await openEditDialog();

      expect(field(dialog, "주기").value).toBe("custom");
      expect(field(dialog, "cron 표현식").value).toBe(cron);
      expect(within(dialog).queryByLabelText("시각")).toBeNull();
    },
  );

  test("그 예약에 저장된 시간대와 보관 수로 열린다. 이 브라우저의 시간대로 채우지 않는다", async () => {
    serve([schedule({ timezone: "Asia/Seoul", keep: 14 })]);
    await open();

    const dialog = await openEditDialog();

    expect(field(dialog, "시간대").value).toBe("Asia/Seoul");
    expect(field(dialog, "보관 수").value).toBe("14");
  });

  test("이 브라우저와 다른 시간대의 예약을 보관 수만 바꿔 저장하면 보낸 timezone 이 저장된 값 그대로다", async () => {
    const server = serve([schedule({ timezone: "Asia/Seoul", keep: 14 })]);
    await open();
    const dialog = await openEditDialog();
    const id = server.schedules[0]?.id ?? "";
    await userEvent.clear(field(dialog, "보관 수"));
    await userEvent.type(field(dialog, "보관 수"), "20");

    await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(server.writes).toEqual([
      { call: `update ${id}`, body: { cron: "0 3 * * *", timezone: "Asia/Seoul", keep: 20 } },
    ]);
  });

  test("저장된 시간대 이름이 이 브라우저의 선택지에 없어도 그 이름으로 열려 저장해도 그대로다", async () => {
    const server = serve([schedule({ timezone: "Mars/Olympus", keep: 3 })]);
    await open();
    const dialog = await openEditDialog();
    const select = selectOf(dialog, "시간대");
    expect(select.value).toBe("Mars/Olympus");
    expect(Array.from(select.options).map((option) => option.value)).toContain("Mars/Olympus");

    await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(server.writes).toHaveLength(1);
    expect(server.writes[0]?.body).toEqual({
      cron: "0 3 * * *",
      timezone: "Mars/Olympus",
      keep: 3,
    });
  });

  test("이 브라우저의 시간대가 선택지에 없어도 새 예약은 그 이름으로 채워진다", async () => {
    serve([]);
    await open();

    const dialog = await openCreateDialog();

    const select = selectOf(dialog, "시간대");
    expect(Array.from(select.options).map((option) => option.value)).toContain(BROWSER_ZONE);
  });
});

describe("경고", () => {
  test.each([
    ["missed", "예약 백업이 제때 만들어지지 않았다"],
    ["latest_failed", "가장 최근 예약 백업이 실패했다"],
    ["none_enabled", "켜진 백업 예약이 없다"],
    ["no_schedules", "백업 예약이 없다"],
  ] as const)("경고 %s 이면 화면 머리 아래에 '%s' 알림이 선다", async (warning, title) => {
    serve([schedule()], { warning });
    await open();

    await screen.findByText(title, { selector: "*" });
    expect(screen.getAllByText(title).length).toBeGreaterThan(0);
  });

  test("경고가 없으면 알림이 서지 않는다", async () => {
    serve([schedule()], { warning: null });
    await open();
    await scheduleTable();

    expect(screen.queryByText("가장 최근 예약 백업이 실패했다")).toBeNull();
    expect(screen.queryByText("켜진 백업 예약이 없다")).toBeNull();
    expect(screen.queryByText("예약 백업이 제때 만들어지지 않았다")).toBeNull();
  });

  test("경고가 있으면 메뉴의 '백업'에 세모가 붙어 화면 읽기 프로그램이 '확인 필요'를 읽는다", async () => {
    serve([schedule()], { warning: "latest_failed" });
    await open();

    const link = await screen.findByRole("link", { name: "백업 확인 필요" });
    expect(link.getAttribute("href")).toBe("/backups");
  });

  test("경고가 없으면 메뉴의 이름은 '백업' 그대로다", async () => {
    serve([schedule()], { warning: null });
    await open();
    await scheduleTable();

    expect(screen.getByRole("link", { name: "백업" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "백업 확인 필요" })).toBeNull();
  });

  test("예약을 모두 지우면 경고를 다시 읽어 메뉴의 세모와 머리 알림이 바뀐다", async () => {
    let warning: BackupWarning | null = null;
    const server = serve([schedule()]);
    network.use(http.get(api("/backup-status"), () => HttpResponse.json({ warning })));
    await open();
    const [row] = await scheduleRows();
    await userEvent.click(
      within(defined(row)).getByRole("button", { name: "매일 03:00 예약의 동작" }),
    );
    await userEvent.click(screen.getByRole("menuitem", { name: "삭제" }));
    warning = "no_schedules";

    await userEvent.click(screen.getByRole("button", { name: "예약 삭제" }));

    await screen.findByRole("link", { name: "백업 확인 필요" });
    expect(server.schedules).toEqual([]);
  });

  test("경고를 다시 읽다 실패하면 보이던 경고 알림과 메뉴의 세모를 지운다", async () => {
    serve([schedule()], { warning: "latest_failed" });
    let failing = false;
    network.use(
      http.get(api("/backup-status"), () =>
        failing
          ? HttpResponse.json(envelope("internal_error", "경고를 읽지 못했다"), { status: 500 })
          : HttpResponse.json({ warning: "latest_failed" }),
      ),
    );
    await open();
    await screen.findByRole("link", { name: "백업 확인 필요" });
    expect(screen.getAllByText("가장 최근 예약 백업이 실패했다").length).toBeGreaterThan(0);
    failing = true;

    await userEvent.click(screen.getByRole("button", { name: "새로 고침" }));

    await waitFor(() => {
      expect(screen.queryByRole("link", { name: "백업 확인 필요" })).toBeNull();
    });
    expect(screen.queryByText("가장 최근 예약 백업이 실패했다")).toBeNull();
    expect(screen.getByRole("link", { name: "백업" })).toBeDefined();
  });

  test("관리자 계정은 경고도 예약도 묻지 않는다", async () => {
    const asked: string[] = [];
    network.use(
      http.get(api("/backup-status"), () => {
        asked.push("status");
        return HttpResponse.json({ warning: null });
      }),
      http.get(api("/backup-schedules"), () => {
        asked.push("schedules");
        return HttpResponse.json({ schedules: [] });
      }),
    );
    signedIn({ tier: "admin" });

    renderPage(<BackupsPage />);

    await screen.findByText("이 계정으로는 볼 수 없다");
    expect(asked).toEqual([]);
  });
});

describe("읽기 실패", () => {
  test("예약을 읽지 못하면 예약 표 대신 위험 알림만 서고 '새로 고침'이 다시 읽는다", async () => {
    serve([schedule()]);
    let failing = true;
    network.use(
      http.get(api("/backup-schedules"), () =>
        failing
          ? HttpResponse.json(envelope("internal_error", "예약을 읽지 못했다"), { status: 500 })
          : HttpResponse.json({ schedules: [schedule()] }),
      ),
    );
    await open();

    await screen.findByText("백업 예약을 읽지 못했다");
    expect(screen.queryByRole("table", { name: "백업 예약" })).toBeNull();
    failing = false;

    await userEvent.click(screen.getByRole("button", { name: "새로 고침" }));

    await scheduleTable();
  });
});
