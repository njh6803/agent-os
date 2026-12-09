// 백업 화면(ops-backup-upgrade 티켓 10). 시스템 관리자만 열고, 목록의 요약 줄과 행의 칸, '지금 백업'의 막힘과 409, 지우기의
// 확인 창, 쪽 나누기가 이 화면의 행동이다. 주 이음매다. 화면을 그려 보고 HTTP 만 MSW 가 받는다.
//
// 본문 칸이 `split` 이상이면 표, 미만이면 가로줄로 나눈 목록을 보이는 두 갈래를 함께 그리고 CSS 로 하나를 숨기는데(계정
// 목록과 같다), jsdom 은 CSS 를 싣지 않아 둘이 다 있다. 그래서 행과 메뉴는 표 안에서 찾는다. 이 파일의 시간대는
// America/New_York 라 서버의 UTC 시각이 5시간 늦게 적힌다(12월은 표준시, UTC-5).

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, test } from "vitest";
import type { BackupPage, BackupRow } from "../../api/backups";
import { api, envelope, network } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { signedIn } from "../../testing/session";
import { BackupsPage } from "./BackupsPage";

const NOW = { kind: "now" } as const;
const COMMAND = { kind: "command" } as const;

function scheduled(cron: string, timezone: string): BackupRow["trigger"] {
  return {
    kind: "schedule",
    cron,
    timezone,
    schedule_id: "7d3c1f0e-0000-4000-8000-000000000001",
    scheduled_for: "2026-12-01T03:00:00Z",
  };
}

function succeeded(name: string, startedAt: string, trigger: BackupRow["trigger"]): BackupRow {
  return {
    name,
    started_at: startedAt,
    finished_at: startedAt,
    trigger,
    size_bytes: 48_600_000,
    status: "succeeded",
    reason: null,
  };
}

const RUNNING: BackupRow = {
  name: "agent-os-backup-20261201T120800Z",
  started_at: "2026-12-01T12:08:00Z",
  finished_at: null,
  trigger: NOW,
  size_bytes: null,
  status: "running",
  reason: null,
};

const FAILED: BackupRow = {
  name: "agent-os-backup-20261201T030000Z",
  started_at: "2026-12-01T03:00:00Z",
  finished_at: "2026-12-01T03:00:05Z",
  trigger: scheduled("0 3 * * *", "Asia/Seoul"),
  size_bytes: null,
  status: "failed",
  reason: "데이터베이스에 연결하지 못했다(postgres:5432, 연결 거부).",
};

const SUMMARY = { count: 23, total_bytes: 1_100_000_000, free_bytes: 18_400_000_000 } as const;

interface Server {
  /** 목록을 읽은 요청들의 `after` 질의. 첫 쪽은 null 이다. */
  readonly reads: (string | null)[];
  readonly writes: string[];
  /** 서버의 행을 바꾼다. 다음에 읽을 때 보인다. */
  rows: BackupRow[];
}

/** 백업 목록을 돌려주고 쓰기를 `writes` 에 적는 가짜 서버. 쪽은 `pages` 가 정한 대로 나뉜다. */
function serve(
  rows: BackupRow[],
  {
    start = () => HttpResponse.json({ name: RUNNING.name }, { status: 202 }),
    pageSize = 50,
  }: {
    start?: () => Response;
    pageSize?: number;
  } = {},
): Server {
  const server: Server = { reads: [], writes: [], rows };
  network.use(
    http.get(api("/backups"), ({ request }) => {
      const after = new URL(request.url).searchParams.get("after");
      server.reads.push(after);
      const from = after === null ? 0 : Number(after);
      const slice = server.rows.slice(from, from + pageSize);
      const next = from + pageSize < server.rows.length ? String(from + pageSize) : null;
      const page: BackupPage = { backups: slice, next_cursor: next, summary: SUMMARY };
      return HttpResponse.json(page);
    }),
    http.post(api("/backups"), () => {
      server.writes.push("start");
      return start();
    }),
    http.delete(api("/backups/:name"), ({ params }) => {
      const name = String(params["name"]);
      server.writes.push(`delete ${name}`);
      server.rows = server.rows.filter((row) => row.name !== name);
      return new Response(null, { status: 204 });
    }),
  );
  return server;
}

async function open(
  me: Parameters<typeof signedIn>[0] = { tier: "system_admin", name: "ops-lead" },
) {
  signedIn(me);
  renderPage(<BackupsPage />);
  await screen.findByRole("heading", { level: 1, name: "백업" });
}

/** 표가 선 뒤의 표. 행을 읽고 나서 부른다. */
async function table(): Promise<HTMLElement> {
  return screen.findByRole("table");
}

/** 지금 백업 단추. 머리의 보조 버튼 "새로 고침" 옆에 선다. */
function startButton(): HTMLElement {
  return screen.getByRole("button", { name: "지금 백업" });
}

function isBlocked(button: HTMLElement): boolean {
  return button.hasAttribute("disabled") || button.getAttribute("aria-disabled") === "true";
}

const RUNNING_HINT = "백업 중이다. 끝나면 새로 고친다.";

describe("누가 여는가", () => {
  test("시스템 관리자의 탐색에는 백업이 있고 지금 화면으로 표시된다", async () => {
    serve([succeeded("agent-os-backup-20261130T030000Z", "2026-11-30T03:00:00Z", NOW)]);
    await open();

    const link = screen.getByRole("link", { name: "백업" });
    expect(link.getAttribute("href")).toBe("/backups");
    expect(link.getAttribute("aria-current")).toBe("page");
  });

  test("관리자의 탐색에는 백업이 없고 주소로 열면 한 줄만 보이며 백업 목록을 묻지 않는다", async () => {
    const server = serve([]);
    signedIn({ tier: "admin" });

    renderPage(<BackupsPage />);

    await screen.findByText("이 계정으로는 볼 수 없다");
    expect(screen.queryByRole("link", { name: "백업" })).toBeNull();
    expect(screen.queryByRole("heading", { level: 1, name: "백업" })).toBeNull();
    expect(screen.queryByRole("button", { name: "지금 백업" })).toBeNull();
    expect(server.reads).toEqual([]);
  });
});

describe("백업 목록", () => {
  test("요약 줄이 백업 수와 크기의 합과 디스크에 남은 자리를 보인다", async () => {
    serve([succeeded("agent-os-backup-20261130T030000Z", "2026-11-30T03:00:00Z", NOW)]);
    await open();

    await screen.findByText(
      "모두 23개, 1.1 GB. 백업 볼륨이 든 디스크에 남은 자리 18.4 GB. 최근 것부터 보인다.",
    );
  });

  test("행마다 시작한 때(이 브라우저의 시간대), 크기, 상태가 보이고 서버가 준 차례 그대로다", async () => {
    serve([
      succeeded("agent-os-backup-20261201T120800Z", "2026-12-01T12:08:00Z", NOW),
      succeeded("agent-os-backup-20261130T030000Z", "2026-11-30T03:00:00Z", COMMAND),
    ]);
    await open();

    const rows = within(await table())
      .getAllByRole("row")
      .slice(1);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain("2026-12-01 07:08");
    expect(rows[0]?.textContent).toContain("48.6 MB");
    expect(rows[0]?.textContent).toContain("성공");
    expect(rows[1]?.textContent).toContain("2026-11-29 22:00");
  });

  test("실패한 행에는 실패라는 상태와 그 까닭이 보이고 크기는 비어 있다", async () => {
    serve([FAILED]);
    await open();

    const rows = within(await table()).getAllByRole("row");
    const text = rows.map((row) => row.textContent).join("\n");
    expect(text).toContain("실패");
    expect(text).toContain("데이터베이스에 연결하지 못했다(postgres:5432, 연결 거부).");
    expect(text).not.toContain("MB");
  });

  test("백업 중인 행은 백업 중이라고 적고 동작 메뉴가 없다", async () => {
    serve([RUNNING, FAILED]);
    await open();

    const grid = await table();
    expect(within(grid).getByText("백업 중")).toBeTruthy();
    expect(within(grid).queryByRole("button", { name: "2026-12-01 07:08 백업의 동작" })).toBeNull();
    expect(within(grid).getByRole("button", { name: "2026-11-30 22:00 백업의 동작" })).toBeTruthy();
  });

  test("백업이 하나도 없으면 한 줄로 알리고 표를 그리지 않는다", async () => {
    serve([]);
    await open();

    await screen.findByText("아직 백업이 없다.");
    expect(screen.queryByRole("table")).toBeNull();
  });
});

describe("실행 주기 칸", () => {
  test("지금 백업과 서버 명령은 그 이름이고, 예약 백업은 머리 정보의 cron 에서 매일, 매주, 매달로 짓는다", async () => {
    serve([
      succeeded("agent-os-backup-20261206T030000Z", "2026-12-06T03:00:00Z", NOW),
      succeeded("agent-os-backup-20261205T030000Z", "2026-12-05T03:00:00Z", COMMAND),
      succeeded(
        "agent-os-backup-20261204T030000Z",
        "2026-12-04T03:00:00Z",
        scheduled("0 3 * * *", "UTC"),
      ),
      succeeded(
        "agent-os-backup-20261203T030000Z",
        "2026-12-03T03:00:00Z",
        scheduled("30 4 * * 0", "Asia/Seoul"),
      ),
      succeeded(
        "agent-os-backup-20261202T030000Z",
        "2026-12-02T03:00:00Z",
        scheduled("0 3 15 * *", "UTC"),
      ),
    ]);
    await open();

    const labels = within(await table())
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getAllByRole("cell")[1]?.textContent);
    expect(labels).toEqual([
      "지금 백업",
      "서버 명령",
      "매일 03:00",
      "매주 일요일 04:30",
      "매달 15일 03:00",
    ]);
  });

  test("읽을 수 없는 표현식은 풀지 않고 표현식과 시간대를 그대로 보인다", async () => {
    serve([
      succeeded(
        "agent-os-backup-20261206T030000Z",
        "2026-12-06T03:00:00Z",
        scheduled("0 */6 * * *", "UTC"),
      ),
      succeeded(
        "agent-os-backup-20261205T030000Z",
        "2026-12-05T03:00:00Z",
        scheduled("0 3 30 * *", "Asia/Seoul"),
      ),
    ]);
    await open();

    const labels = within(await table())
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getAllByRole("cell")[1]?.textContent);
    expect(labels).toEqual(["0 */6 * * * (UTC)", "0 3 30 * * (Asia/Seoul)"]);
  });

  test("머리 정보를 읽지 못한 행은 만든 방법을 모른다고 적는다", async () => {
    serve([
      {
        name: "agent-os-backup-20261201T030000Z",
        started_at: "2026-12-01T03:00:00Z",
        finished_at: null,
        trigger: null,
        size_bytes: null,
        status: "failed",
        reason: "머리 정보를 읽지 못했다.",
      },
    ]);
    await open();

    const cells = within((await table()).querySelector("tbody") ?? document.body).getAllByRole(
      "cell",
    );
    expect(cells[1]?.textContent).toBe("알 수 없다");
  });
});

describe("지금 백업", () => {
  test("누르면 백업을 시작하고 목록을 다시 읽어 백업 중인 행이 서며, 그동안 막히고 안내 한 줄이 선다", async () => {
    const user = userEvent.setup();
    const server = serve([
      succeeded("agent-os-backup-20261130T030000Z", "2026-11-30T03:00:00Z", NOW),
    ]);
    await open();
    await table();
    expect(isBlocked(startButton())).toBe(false);
    expect(screen.queryByText(RUNNING_HINT)).toBeNull();

    // 시작하면 서버의 목록에 백업 중인 행이 선다.
    server.rows = [RUNNING, ...server.rows];
    await user.click(startButton());

    await screen.findByText(RUNNING_HINT);
    expect(server.writes).toEqual(["start"]);
    expect(isBlocked(startButton())).toBe(true);
    expect(within(await table()).getByText("백업 중")).toBeTruthy();
  });

  test("안내 한 줄은 처음부터 서 있던 상태 영역에 글이 들어와 화면 읽기 프로그램이 알린다", async () => {
    const user = userEvent.setup();
    const server = serve([
      succeeded("agent-os-backup-20261130T030000Z", "2026-11-30T03:00:00Z", NOW),
    ]);
    await open();
    await table();
    // 영역째 새로 들어오면 알리지 않는 화면 읽기 프로그램이 있어, 글이 들어오기 전에 영역이 이미 서 있어야 한다.
    const regionsBefore = screen.getAllByRole("status");

    server.rows = [RUNNING, ...server.rows];
    await user.click(startButton());
    await screen.findByText(RUNNING_HINT);

    const note = regionsBefore.find((region) => region.textContent === RUNNING_HINT);
    expect(note?.isConnected).toBe(true);
  });

  test("목록에 백업 중인 행이 이미 있으면 처음부터 막히고 안내 한 줄이 서며, 막힌 단추는 서버를 부르지 않는다", async () => {
    const user = userEvent.setup();
    const server = serve([RUNNING]);
    await open();

    await screen.findByText(RUNNING_HINT);
    expect(isBlocked(startButton())).toBe(true);
    await user.click(startButton());
    expect(server.writes).toEqual([]);
  });

  test("409 를 받으면 서버가 준 글을 보이고 목록을 다시 읽는다", async () => {
    const user = userEvent.setup();
    const server = serve(
      [succeeded("agent-os-backup-20261130T030000Z", "2026-11-30T03:00:00Z", NOW)],
      {
        start: () =>
          HttpResponse.json(envelope("conflict", "다른 백업이나 복원이 도는 중이다."), {
            status: 409,
          }),
      },
    );
    await open();
    await table();
    const readsBefore = server.reads.length;

    server.rows = [RUNNING, ...server.rows];
    await user.click(startButton());

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("다른 백업이나 복원이 도는 중이다.");
    await waitFor(() => {
      expect(server.reads.length).toBeGreaterThan(readsBefore);
    });
    await screen.findByText(RUNNING_HINT);
  });
});

describe("불러오는 중과 읽지 못함", () => {
  test("처음 불러오는 동안 지금 백업이 막히고 곁에 글이 없다", async () => {
    network.use(
      http.get(api("/backups"), async () => {
        await new Promise((resolve) => setTimeout(resolve, 200));
        return HttpResponse.json({ backups: [], next_cursor: null, summary: SUMMARY });
      }),
    );
    await open();

    expect(isBlocked(startButton())).toBe(true);
    expect(screen.queryByText(RUNNING_HINT)).toBeNull();
    await screen.findByText("아직 백업이 없다.");
    expect(isBlocked(startButton())).toBe(false);
  });

  test("읽지 못하면 위험 알림만 서고 지금 백업이 막히며 다시 읽기 단추는 없고 새로 고침이 그 일을 한다", async () => {
    const user = userEvent.setup();
    let failing = true;
    network.use(
      http.get(api("/backups"), () =>
        failing
          ? HttpResponse.json(envelope("internal_error", "서버가 요청을 처리하지 못했다"), {
              status: 500,
            })
          : HttpResponse.json({
              backups: [succeeded("agent-os-backup-20261130T030000Z", "2026-11-30T03:00:00Z", NOW)],
              next_cursor: null,
              summary: SUMMARY,
            }),
      ),
    );
    await open();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("백업 목록을 읽지 못했다");
    expect(isBlocked(startButton())).toBe(true);
    expect(screen.queryByText(RUNNING_HINT)).toBeNull();
    expect(screen.queryByRole("button", { name: "다시 읽기" })).toBeNull();

    failing = false;
    await user.click(screen.getByRole("button", { name: "새로 고침" }));
    await table();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(isBlocked(startButton())).toBe(false);
  });

  test("이미 보인 표를 다시 읽다 실패하면 표를 지우고 실패만 보인다", async () => {
    const user = userEvent.setup();
    let failing = false;
    network.use(
      http.get(api("/backups"), () =>
        failing
          ? HttpResponse.json(envelope("internal_error", "서버가 요청을 처리하지 못했다"), {
              status: 500,
            })
          : HttpResponse.json({
              backups: [succeeded("agent-os-backup-20261130T030000Z", "2026-11-30T03:00:00Z", NOW)],
              next_cursor: null,
              summary: SUMMARY,
            }),
      ),
    );
    await open();
    await table();

    failing = true;
    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    await screen.findByRole("alert");
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByText(/모두 23개/)).toBeNull();
  });
});

describe("백업 지우기", () => {
  test("메뉴에서 삭제를 고르면 확인 창이 먼저 뜨고 그 백업의 날짜와 실행 주기와 크기가 든다", async () => {
    const user = userEvent.setup();
    const server = serve([
      succeeded("agent-os-backup-20261127T074200Z", "2026-11-27T07:42:00Z", NOW),
    ]);
    await open();

    await user.click(
      within(await table()).getByRole("button", { name: "2026-11-27 02:42 백업의 동작" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "삭제" }));

    const dialog = screen.getByRole("dialog", { name: "백업을 삭제한다" });
    expect(within(dialog).getByText("2026-11-27 02:42")).toBeTruthy();
    expect(within(dialog).getByText("지금 백업")).toBeTruthy();
    expect(within(dialog).getByText("48.6 MB")).toBeTruthy();
    expect(
      within(dialog).getByText("삭제한 백업은 되돌릴 수 없고, 이 백업으로 복원할 수 없게 된다."),
    ).toBeTruthy();
    // 확인하기 전에는 지우지 않는다.
    expect(server.writes).toEqual([]);
  });

  test("취소하면 지우지 않고 창이 닫힌다", async () => {
    const user = userEvent.setup();
    const server = serve([
      succeeded("agent-os-backup-20261127T074200Z", "2026-11-27T07:42:00Z", NOW),
    ]);
    await open();
    await user.click(
      within(await table()).getByRole("button", { name: "2026-11-27 02:42 백업의 동작" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "삭제" }));

    await user.click(
      within(screen.getByRole("dialog", { name: "백업을 삭제한다" })).getByRole("button", {
        name: "취소",
      }),
    );

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(server.writes).toEqual([]);
  });

  test("확인하면 그 이름의 백업을 지우고 목록을 다시 읽어 그 행이 사라진다", async () => {
    const user = userEvent.setup();
    const server = serve([
      succeeded("agent-os-backup-20261127T074200Z", "2026-11-27T07:42:00Z", NOW),
      succeeded("agent-os-backup-20261126T030000Z", "2026-11-26T03:00:00Z", COMMAND),
    ]);
    await open();
    await user.click(
      within(await table()).getByRole("button", { name: "2026-11-27 02:42 백업의 동작" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "삭제" }));
    const readsBefore = server.reads.length;

    await user.click(
      within(screen.getByRole("dialog", { name: "백업을 삭제한다" })).getByRole("button", {
        name: "백업 삭제",
      }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(server.writes).toEqual(["delete agent-os-backup-20261127T074200Z"]);
    expect(server.reads.length).toBeGreaterThan(readsBefore);
    await waitFor(() => {
      expect(within(screen.getByRole("table")).queryByText("2026-11-27 02:42")).toBeNull();
    });
    expect(within(screen.getByRole("table")).getByText("2026-11-25 22:00")).toBeTruthy();
  });

  test("서버가 거절하면 창이 열린 채 그 글이 창 안에 보인다", async () => {
    const user = userEvent.setup();
    serve([succeeded("agent-os-backup-20261127T074200Z", "2026-11-27T07:42:00Z", NOW)]);
    network.use(
      http.delete(api("/backups/:name"), () =>
        HttpResponse.json(envelope("conflict", "만드는 중인 백업은 지울 수 없다."), {
          status: 409,
        }),
      ),
    );
    await open();
    await user.click(
      within(await table()).getByRole("button", { name: "2026-11-27 02:42 백업의 동작" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "삭제" }));

    const dialog = screen.getByRole("dialog", { name: "백업을 삭제한다" });
    await user.click(within(dialog).getByRole("button", { name: "백업 삭제" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toContain("만드는 중인 백업은 지울 수 없다.");
    expect(screen.getByRole("dialog", { name: "백업을 삭제한다" })).toBeTruthy();
  });

  test("이미 지워진 백업이라 404 를 받아 목록에서 그 행이 빠져도 창이 열린 채 그 글이 보인다", async () => {
    const user = userEvent.setup();
    const server = serve([
      succeeded("agent-os-backup-20261127T074200Z", "2026-11-27T07:42:00Z", NOW),
      succeeded("agent-os-backup-20261126T030000Z", "2026-11-26T03:00:00Z", COMMAND),
    ]);
    network.use(
      http.delete(api("/backups/:name"), () => {
        // 다른 곳에서 먼저 지웠다. 서버의 행이 빠진 채 404 가 온다.
        server.rows = server.rows.filter((row) => row.name !== "agent-os-backup-20261127T074200Z");
        return HttpResponse.json(envelope("not_found", "그 백업은 이미 없다."), { status: 404 });
      }),
    );
    await open();
    await user.click(
      within(await table()).getByRole("button", { name: "2026-11-27 02:42 백업의 동작" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "삭제" }));

    const dialog = screen.getByRole("dialog", { name: "백업을 삭제한다" });
    await user.click(within(dialog).getByRole("button", { name: "백업 삭제" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toContain("그 백업은 이미 없다.");
    // 목록은 다시 읽어 그 행이 빠졌지만 창은 그대로이고 창의 정보도 처음 연 때의 것이다.
    await waitFor(() => {
      expect(within(screen.getByRole("table")).queryByText("2026-11-27 02:42")).toBeNull();
    });
    expect(screen.getByRole("dialog", { name: "백업을 삭제한다" })).toBeTruthy();
    expect(within(dialog).getByText("2026-11-27 02:42")).toBeTruthy();
  });
});

describe("지우기 확인 창과 읽기 실패", () => {
  test("지우기가 거절된 직후 목록을 다시 읽다 실패해도 창이 열린 채 거절의 글이 보인다", async () => {
    const user = userEvent.setup();
    serve([succeeded("agent-os-backup-20261127T074200Z", "2026-11-27T07:42:00Z", NOW)]);
    let failing = false;
    network.use(
      // 다시 읽기만 실패시킨다. 실패하지 않을 때는 아래 가짜 서버의 읽기로 넘어간다.
      http.get(api("/backups"), () =>
        failing
          ? HttpResponse.json(envelope("internal_error", "서버가 요청을 처리하지 못했다"), {
              status: 500,
            })
          : undefined,
      ),
      http.delete(api("/backups/:name"), () => {
        failing = true;
        return HttpResponse.json(envelope("conflict", "만드는 중인 백업은 지울 수 없다."), {
          status: 409,
        });
      }),
    );
    await open();
    await user.click(
      within(await table()).getByRole("button", { name: "2026-11-27 02:42 백업의 동작" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "삭제" }));

    const dialog = screen.getByRole("dialog", { name: "백업을 삭제한다" });
    await user.click(within(dialog).getByRole("button", { name: "백업 삭제" }));

    // 화면은 읽지 못한 알림만 보이지만(보인 표는 지워진다) 창은 남고, 창 안에 거절의 글이 있다.
    await waitFor(() => {
      expect(screen.queryByRole("table")).toBeNull();
    });
    expect(screen.getByRole("dialog", { name: "백업을 삭제한다" })).toBeTruthy();
    expect(within(dialog).getByText("만드는 중인 백업은 지울 수 없다.")).toBeTruthy();
  });
});

describe("쪽 나누기", () => {
  test("다음 쪽이 있으면 더 보기가 서고, 누르면 다음 커서로 읽어 이어 붙인다", async () => {
    const user = userEvent.setup();
    const server = serve(
      [
        succeeded("agent-os-backup-20261203T030000Z", "2026-12-03T03:00:00Z", NOW),
        succeeded("agent-os-backup-20261202T030000Z", "2026-12-02T03:00:00Z", NOW),
        succeeded("agent-os-backup-20261201T030000Z", "2026-12-01T03:00:00Z", NOW),
      ],
      { pageSize: 2 },
    );
    await open();
    await table();
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(3);

    await user.click(screen.getByRole("button", { name: "더 보기" }));

    await waitFor(() => {
      expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(4);
    });
    expect(server.reads).toContain("2");
    // 끝까지 읽었으면 더 보기가 사라진다.
    expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull();
  });

  test("다음 쪽이 없으면 더 보기가 없다", async () => {
    serve([succeeded("agent-os-backup-20261203T030000Z", "2026-12-03T03:00:00Z", NOW)]);
    await open();
    await table();

    expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull();
  });
});
