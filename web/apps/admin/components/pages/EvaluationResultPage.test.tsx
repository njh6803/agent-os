// 평가 하나의 결과 화면(answer-eval 티켓 20). 요약 탭과 조건 탭, 알림, 상태마다의 머리와 단추, 다시 읽기가 이 화면의
// 행동이다. 주 이음매다. 화면을 그려 보고 HTTP 만 MSW 가 받는다.
//
// 본문 칸이 `split` 이상이면 표, 미만이면 목록을 보이는 두 갈래를 함께 그리고 CSS 로 하나를 숨기는데, jsdom 은 CSS 를 싣지
// 않아 둘이 다 있다. 그래서 줄은 표 안에서 찾는다. 시간대는 America/New_York 이라 서버의 UTC 시각이 5시간 늦게 적힌다.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { EvaluationDetail } from "../../api/evaluations";
import {
  evaluationDetail,
  evaluationNumbers,
  serveEvaluation,
  unfinishedNumbers,
} from "../../testing/evaluations";
import { api, envelope, network } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { signedIn } from "../../testing/session";
import { EvaluationResultPage } from "./EvaluationResultPage";

const permissions = vi.hoisted(() => ({ manage: true, decideApprovals: true }));

vi.mock("../organisms/permissions", () => ({
  evaluationPermissions: () => ({ ...permissions }),
}));

beforeEach(() => {
  permissions.manage = true;
  permissions.decideApprovals = true;
});

const ID = "11111111-0000-4000-8000-000000000001";
const TITLE = "공개 문서 질문 판 3";

async function open(): Promise<UserEvent> {
  signedIn();
  renderPage(<EvaluationResultPage id={ID} />);
  await screen.findByRole("heading", { level: 1, name: TITLE });
  return userEvent.setup();
}

/** "숫자" 표에서 그 이름의 줄의 값과 설명. 줄이 없으면 null 이다. */
function row(name: string): { readonly value: string; readonly note: string } | null {
  const table = screen.getByRole("table", { name: "숫자" });
  const header = within(table).queryByRole("rowheader", { name });
  if (header === null) {
    return null;
  }
  const cells = within(header.closest("tr") ?? table).getAllByRole("cell");
  return { value: cells[0]?.textContent ?? "", note: cells[1]?.textContent ?? "" };
}

function lines(name: string): string[] {
  return within(screen.getByRole("table", { name }))
    .getAllByRole("row")
    .slice(1)
    .map((line) =>
      Array.from(line.children)
        .map((cell) => cell.textContent)
        .filter((text) => text !== "")
        .join(" | "),
    );
}

/** 상태를 바꾸는 단추의 이름들. 없으면 빈 배열이다. */
function stateButtons(): string[] {
  return screen
    .queryAllByRole("button", { name: /중지|이어 돌리기|다시 돌리기/ })
    .map((button) => button.textContent);
}

function detail(changes: Partial<EvaluationDetail> = {}): void {
  serveEvaluation(evaluationDetail(changes));
}

/** 아직 돌지 않은 자리가 있는 평가. */
function unfinished(changes: Partial<EvaluationDetail> = {}): EvaluationDetail {
  return evaluationDetail({
    state: "running",
    finished_count: 24,
    failed_count: 1,
    accuracy: null,
    numbers: unfinishedNumbers(),
    ...changes,
  });
}

describe("머리", () => {
  test("판정 기준이 든 세트면 판정 화면으로 가는 '판정 보기'가 있다", async () => {
    detail();
    await open();

    expect(screen.getByRole("link", { name: "판정 보기" }).getAttribute("href")).toBe(
      `/evals/${ID}/judge`,
    );
  });

  test("판정 기준이 없는 세트면 '판정 보기'가 없다", async () => {
    detail({ criterion_count: 0 });
    await open();

    expect(screen.queryByRole("link", { name: "판정 보기" })).toBeNull();
  });

  test("'평가 관리' 권한이 없어도 '판정 보기'는 있다", async () => {
    permissions.manage = false;
    detail();
    await open();

    expect(screen.getByRole("link", { name: "판정 보기" })).toBeDefined();
  });

  test("끝난 평가는 시작한 때와 계정, 걸린 시간, 에이전트와 모델을 한 문장으로 적는다", async () => {
    detail();
    await open();

    expect(
      screen.getByText(
        "2026-12-22 16:04에 kim.dev가 시작해 52분 18초 걸렸다. assistant 0.1.0, gpt-oss-20b, 판정 모델 claude-opus-5, 1회.",
      ),
    ).toBeDefined();
    const back = within(screen.getByRole("main")).getByRole("link", { name: "평가" });
    expect(back.getAttribute("href")).toBe("/evals");
  });

  test("걸린 시간은 보고서처럼 딱 절반인 초를 짝수로 반올림한다", async () => {
    detail({ numbers: evaluationNumbers({ duration_ms: 3_138_500 }) });
    await open();

    expect(screen.getByText(/52분 18초 걸렸다/)).toBeDefined();
  });

  test("끝나지 않았으면 걸린 시간을 적지 않고, 판정 모델이 없으면 그 이름을 뺀다", async () => {
    serveEvaluation(unfinished({ judge_model: null }));
    await open();

    expect(
      screen.getByText("2026-12-22 16:04에 kim.dev가 시작했다. assistant 0.1.0, gpt-oss-20b, 1회."),
    ).toBeDefined();
  });
});

describe("요약 숫자", () => {
  test("비율마다 분자와 분모가 함께 보인다", async () => {
    detail();
    await open();

    expect(row("정답률")).toEqual({
      value: "80%",
      note: "판정한 49개 가운데 39개가 맞다. 판정 기준이 붙은 것은 50개다. 모델이 판정 47개, 사람이 본 것 2개, 답이 없어 판정하지 못한 것 1개. 이 가운데 2개는 검색 도구가 실패한 채로 낸 답이다.",
    });
    expect(row("근거 없는 문장이 섞인 답")).toEqual({
      value: "8%",
      note: "판정한 49개 가운데 4개다.",
    });
    expect(row("검색 적중")).toEqual({
      value: "88%",
      note: "150개 가운데 132개에서 기대한 근거를 찾았다. 첫 검색 117, 다시 검색 15.",
    });
    expect(row("출처 적중")).toEqual({
      value: "82%",
      note: "150개 가운데 123개가 기대한 문서를 출처로 적었다. 검색 결과에 없는 출처를 적은 답은 150개 가운데 3개다.",
    });
    expect(row("토큰")).toEqual({
      value: "2,612,480",
      note: "입력 2,498,200, 출력 114,280. 도구 호출 214번, 모델 호출 369번. 판정 모델이 쓴 148,300은 따로다.",
    });
  });

  test("판정 모델이 판정하지 못한 것과 아직 판정을 받지 않은 것도 정답률 옆에 센다", async () => {
    detail({
      numbers: evaluationNumbers({
        verdicts: {
          criterion_slots: 50,
          judged_by_model: 46,
          judged_by_human: 0,
          no_answer: 1,
          not_judged: 2,
          tool_failure_judged: 0,
        },
        accuracy: { numerator: 39, denominator: 46 },
      }),
    });
    await open();

    expect(row("정답률")?.note).toBe(
      "판정한 46개 가운데 39개가 맞다. 판정 기준이 붙은 것은 50개다. 모델이 판정 46개, 사람이 본 것 0개, 답이 없어 판정하지 못한 것 1개, 판정 모델이 판정하지 못한 것 2개, 아직 판정을 받지 않은 것 1개.",
    );
  });

  test("사람이 본 것이 있으면 모델과 사람의 판정이 같은 비율과 그것을 읽는 법을 적는다", async () => {
    detail();
    await open();

    expect(row("모델과 사람의 판정이 같음")).toEqual({
      value: "91%",
      note: "32개 가운데 29개에서 판정 모델과 사람이 같은 판정을 했다. 사람이 골라 본 답만 센 값이라, 판정 모델이 맞는 비율로 읽지 않는다.",
    });
  });

  test("사람이 본 것이 없으면 모델과 사람의 판정이 같음을 적지 않는다", async () => {
    detail({ numbers: evaluationNumbers({ human_agreement: null }) });
    await open();

    expect(row("모델과 사람의 판정이 같음")).toBeNull();
  });

  test("도구 호출 검사와 글귀 검사가 든 세트면 그 비율을 적는다", async () => {
    detail({
      numbers: evaluationNumbers({
        tool_check: { numerator: 14, denominator: 16 },
        phrase_check: { numerator: 15, denominator: 16 },
      }),
    });
    await open();

    expect(row("도구 호출 검사")).toEqual({
      value: "88%",
      note: "16개 가운데 14개가 꼭 불러야 하는 도구를 부르고 부르면 안 되는 도구를 부르지 않았다.",
    });
    expect(row("글귀 검사")).toEqual({
      value: "94%",
      note: "16개 가운데 15개의 답이 들어 있어야 하는 말을 담고 들어 있으면 안 되는 말을 담지 않았다.",
    });
    expect(row("실패")?.note).toContain(
      "검색 도구가 실패한 실행 2번은 적중과 글귀 검사에서 빼고 센다.",
    );
  });

  test("그 검사가 없는 세트면 도구 호출 검사와 글귀 검사의 줄이 없다", async () => {
    detail();
    await open();

    expect(row("도구 호출 검사")).toBeNull();
    expect(row("글귀 검사")).toBeNull();
    expect(row("실패")?.note).toContain("검색 도구가 실패한 실행 2번은 적중에서 빼고 센다.");
  });

  test("판정 기준이 없는 세트는 정답률 자리에 없음과 까닭을 적는다", async () => {
    detail({
      criterion_count: 0,
      judge_model: null,
      accuracy: null,
      numbers: evaluationNumbers({
        accuracy: null,
        ungrounded: null,
        verdicts: null,
        human_agreement: null,
      }),
    });
    await open();

    expect(row("정답률")).toEqual({ value: "없음", note: "판정 기준이 붙은 항목이 없다." });
    expect(row("근거 없는 문장이 섞인 답")).toBeNull();
    expect(row("토큰")?.note).not.toContain("판정 모델");
  });

  test("읽는 법이 없는 세트는 검색과 출처를 세지 않은 까닭과 검색 횟수가 없음을 적는다", async () => {
    detail({
      numbers: evaluationNumbers({
        search_hit: { first: 0, later: 0, denominator: 0 },
        source_hit: { numerator: 0, denominator: 0 },
        unlisted_source: null,
        unlisted_source_counted: false,
        search_counts: [],
      }),
    });
    await open();

    expect(row("검색 적중")).toEqual({
      value: "없음",
      note: "문서 근거 검사를 센 실행이 없다.",
    });
    expect(row("출처 적중")).toEqual({
      value: "없음",
      note: "문서 근거 검사를 센 실행이 없다. 검색 결과에 없는 출처를 적은 답은 세지 않았다(읽는 법이 없거나 출처 줄을 모양만으로 알아볼 수 없다).",
    });
    expect(screen.getByText("검색 횟수를 센 실행이 없다")).toBeDefined();
    expect(screen.queryByRole("table", { name: "검색 횟수" })).toBeNull();
  });

  test("한 번도 돌지 않은 자리가 있으면 비율의 자리에 끝나면 센다를 적고 분포는 두지 않는다", async () => {
    serveEvaluation(unfinished());
    await open();

    expect(row("정답률")).toEqual({
      value: "끝나면 센다",
      note: "판정 모델의 판정을 센다. 사람이 고친 답은 사람의 판정을 센다.",
    });
    expect(row("검색 적중")?.value).toBe("끝나면 센다");
    expect(row("출처 적중")?.value).toBe("끝나면 센다");
    expect(row("유형별 기대대로 답한 비율")?.value).toBe("끝나면 센다");
    expect(row("실패")).toEqual({
      value: "1개",
      note: "지금까지 끝난 24개 가운데 답을 얻지 못한 수다.",
    });
    expect(row("토큰")).toEqual({
      value: "401,260",
      note: "지금까지 쓴 입력 383,900, 출력 17,360. 도구 호출 30번, 모델 호출 55번.",
    });
    expect(screen.queryByRole("table", { name: "유형별 기대대로 답한 비율" })).toBeNull();
    expect(screen.queryByRole("table", { name: "검색 횟수" })).toBeNull();
  });

  test("덜 돈 평가의 도구 실패는 무엇에서 빼는지를 말하지 않고 수만 적는다", async () => {
    serveEvaluation(unfinished({ numbers: unfinishedNumbers({ tool_failures: 3 }) }));
    await open();

    expect(row("실패")?.note).toBe(
      "지금까지 끝난 24개 가운데 답을 얻지 못한 수다. 검색 도구가 실패한 실행이 3번 있다.",
    );
  });

  test("다시 돌린 평가는 처음에 실패한 수와 다시 돌린 수를 적는다", async () => {
    detail({
      failed_count: 2,
      numbers: evaluationNumbers({ first_failed_count: 5, rerun_count: 5, tool_failures: 0 }),
    });
    await open();

    expect(row("실패")).toEqual({ value: "2개", note: "처음에 5개가 실패해 5번 다시 돌렸다." });
  });

  test("도구 실패만 다시 돌렸으면 처음에 실패한 것은 없다고 적는다", async () => {
    detail({
      failed_count: 0,
      numbers: evaluationNumbers({ first_failed_count: 0, rerun_count: 2, tool_failures: 0 }),
    });
    await open();

    expect(row("실패")).toEqual({ value: "0개", note: "처음에 실패한 것은 없고 2번 다시 돌렸다." });
  });

  test("다시 돌린 적이 없으면 답을 얻지 못한 수와 다시 돌린 수 0을 적는다", async () => {
    detail({ numbers: evaluationNumbers({ tool_failures: 0 }) });
    await open();

    expect(row("실패")).toEqual({
      value: "3개",
      note: "155개 가운데 3개는 답을 얻지 못했다. 다시 돌린 수 0.",
    });
  });

  test("1회만 돌린 평가는 한결같음을 재지 않았다고 적는다", async () => {
    detail();
    await open();

    expect(row("한결같음")).toEqual({ value: "없음", note: "1회만 돌려 재지 않았다." });
  });

  test("여러 회차를 돌린 평가는 번으로 세고 검사마다의 한결같음을 표로 보인다", async () => {
    detail({
      rounds: 3,
      slot_count: 465,
      finished_count: 465,
      failed_count: 6,
      numbers: evaluationNumbers({
        accuracy: { numerator: 117, denominator: 147 },
        verdicts: {
          criterion_slots: 150,
          judged_by_model: 141,
          judged_by_human: 6,
          no_answer: 3,
          not_judged: 0,
          tool_failure_judged: 0,
        },
        ungrounded: { numerator: 6, denominator: 147 },
        search_hit: { first: 350, later: 44, denominator: 450 },
        source_hit: { numerator: 371, denominator: 450 },
        unlisted_source: { numerator: 9, denominator: 450 },
        tool_check: { numerator: 40, denominator: 48 },
        consistency: {
          search_hit: { numerator: 134, denominator: 142 },
          source_hit: { numerator: 131, denominator: 142 },
          tool_check: { numerator: 0, denominator: 0 },
          phrase_check: { numerator: 0, denominator: 0 },
          verdict: { numerator: 44, denominator: 49 },
        },
      }),
    });
    await open();

    expect(row("정답률")?.note).toContain(
      "세 회차의 답 147번 가운데 117번이 맞다. 판정 기준이 붙은 것은 150번이다.",
    );
    expect(row("검색 적중")?.note).toBe(
      "세 회차의 실행 450번 가운데 394번에서 기대한 근거를 찾았다. 첫 검색 350, 다시 검색 44.",
    );
    expect(row("근거 없는 문장이 섞인 답")?.note).toBe("판정한 147번 가운데 6번이다.");
    expect(row("출처 적중")?.note).toBe(
      "세 회차의 실행 450번 가운데 371번이 기대한 문서를 출처로 적었다. 검색 결과에 없는 출처를 적은 답은 450번 가운데 9번이다.",
    );
    expect(row("도구 호출 검사")?.note).toContain("48번 가운데 40번이 꼭 불러야 하는 도구를");
    expect(row("실패")?.value).toBe("6번");
    expect(row("한결같음")).toBeNull();
    expect(lines("한결같음")).toEqual([
      "검색 적중 | 94% | 세 번 모두 끝난 142개 가운데 134개",
      "출처 적중 | 92% | 세 번 모두 끝난 142개 가운데 131개",
      "모델의 판정 | 90% | 판정 기준이 있는 49개 가운데 44개",
    ]);
  });

  test("견줄 수 있는 항목이 하나도 없으면 한결같음에 빈 표 대신 그렇다고 적는다", async () => {
    const none = { numerator: 0, denominator: 0 };
    detail({
      rounds: 3,
      numbers: evaluationNumbers({
        consistency: {
          search_hit: none,
          source_hit: none,
          tool_check: none,
          phrase_check: none,
          verdict: none,
        },
      }),
    });
    await open();

    expect(screen.getByText("세 번 모두의 결과가 있는 항목이 없다.")).toBeDefined();
    expect(screen.queryByRole("table", { name: "한결같음" })).toBeNull();
  });

  test("유형마다의 비율을 분자와 분모와 함께 보이고 유형이 없으면 유형 없음으로 적는다", async () => {
    detail();
    await open();

    expect(lines("유형별 기대대로 답한 비율")).toEqual([
      "개인정보 | 85% 22 / 26",
      "유형 없음 | 67% 18 / 27",
    ]);
    expect(screen.getByText("판정은 빼고, 코드가 하는 검사에 모두 맞은 것을 센다.")).toBeDefined();
  });

  test("검색 횟수는 0회부터 적고 10회 이상은 한 줄로 묶는다", async () => {
    detail();
    await open();

    expect(lines("검색 횟수")).toEqual(["0회 | 2", "1회 | 109", "10회 이상 | 3"]);
    expect(screen.getByText("끝난 실행 114번이 검색 도구를 몇 번 불렀는지 센다.")).toBeDefined();
  });
});

describe("알림", () => {
  test("알릴 것이 없으면 알림이 없다", async () => {
    detail();
    await open();

    expect(screen.queryByText("도는 동안 설정이 바뀌었다")).toBeNull();
    expect(screen.queryByText("판정 모델의 설정이 바뀌었다")).toBeNull();
    expect(screen.queryByText("검색 결과에서 조각을 하나도 읽지 못했다")).toBeNull();
    expect(screen.queryByText("미리 승인하지 않아 거부한 도구가 있다")).toBeNull();
  });

  test.each([
    [
      "설정이 바뀜",
      { settings_changed: { changed: 75, total: 155 } },
      "도는 동안 설정이 바뀌었다",
      "실행 시도 155번 가운데 75번이 바뀐 뒤의 것이다.",
    ],
    [
      "판정 모델의 설정이 바뀜",
      { judge_changed: { changed: 3, total: 50 } },
      "판정 모델의 설정이 바뀌었다",
      "판정 50개 가운데 3개는 판정 모델의 설정이 바뀐 뒤에 받았다.",
    ],
    [
      "조각을 읽지 못함",
      { unread_pieces: true },
      "검색 결과에서 조각을 하나도 읽지 못했다",
      "평가 세트 설정의 칸 이름이 맞는지 본다.",
    ],
    [
      "거부한 도구",
      {
        denied_tools: [
          { tool: "doc-search:get_document", count: 12 },
          { tool: "mail:send", count: 1 },
        ],
      },
      "미리 승인하지 않아 거부한 도구가 있다",
      "doc-search:get_document 12번, mail:send 1번",
    ],
  ] satisfies [string, Partial<EvaluationDetail>, string, string][])(
    "%s을 위에 알린다",
    async (_, changes, title, body) => {
      detail(changes);
      await open();

      const alert = screen.getByText(title).closest('[role="status"]');
      expect(alert?.textContent).toContain(body);
    },
  );
});

describe("상태마다의 단추", () => {
  test("도는 평가는 끝난 수와 남은 때를 보이고, 중지를 누르면 한 번 다시 읽는다", async () => {
    const server = serveEvaluation(unfinished({ remaining_seconds: 2_640 }));
    const user = await open();

    const progress = screen.getByRole("progressbar", { name: "155개 가운데 24개가 끝났다" });
    expect(progress.getAttribute("aria-valuenow")).toBe("24");
    expect(screen.getByText("실패 1")).toBeDefined();
    expect(screen.getByText("44분쯤 남았다(지금까지의 속도로 어림)")).toBeDefined();
    expect(screen.queryByRole("button", { name: /이어 돌리기|다시 돌리기/ })).toBeNull();

    await user.click(screen.getByRole("button", { name: "중지" }));

    await waitFor(() => {
      expect(server.reads).toBe(2);
    });
    expect(server.writes).toEqual([`stop ${ID}`]);
  });

  test("기다리는 평가는 앞의 수를 보이고 중지할 수 있다", async () => {
    serveEvaluation(unfinished({ state: "queued", ahead: 2, finished_count: 0, failed_count: 0 }));
    await open();

    expect(screen.getByText("기다리는 중. 앞에 평가 2개가 있다.")).toBeDefined();
    expect(screen.getByRole("button", { name: "중지" })).toBeDefined();
  });

  test.each([
    ["queued", "worker를 띄우면 차례로 돈다."],
    ["running", "worker를 띄우면 남은 것부터 이어 돈다."],
  ] as const)("%s 평가에 worker가 없으면 알리고 남은 때를 적지 않는다", async (state, next) => {
    serveEvaluation(unfinished({ state, worker_running: false, remaining_seconds: 2_640 }));
    await open();

    expect(screen.getByText("평가를 돌리는 worker가 떠 있지 않다")).toBeDefined();
    expect(screen.getByText(next)).toBeDefined();
    expect(screen.queryByText(/쯤 남았다/)).toBeNull();
  });

  test("중지하는 평가는 worker가 떠 있으면 단추가 없다", async () => {
    serveEvaluation(unfinished({ state: "stopping" }));
    await open();

    expect(screen.getByText("중지하는 중이다. 지금 도는 항목이 끝나면 멈춘다.")).toBeDefined();
    expect(stateButtons()).toEqual([]);
  });

  test("중지하는 평가는 worker가 없으면 중지를 눌러 바로 중단할 수 있다", async () => {
    serveEvaluation(unfinished({ state: "stopping", worker_running: false }));
    await open();

    expect(
      screen.getByText("중지하는 중이다. worker가 떠 있지 않아 '중지'를 누르면 바로 중단된다."),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "중지" })).toBeDefined();
  });

  test("평가 관리 권한이 없으면 worker가 없어도 중지를 누르라고 하지 않는다", async () => {
    permissions.manage = false;
    serveEvaluation(unfinished({ state: "stopping", worker_running: false }));
    await open();

    expect(screen.getByText("중지하는 중이다. worker가 떠 있지 않다.")).toBeDefined();
  });

  test.each([
    ["stopped", "운영자가 중지했다."],
    ["restored", "백업을 복원했다."],
    ["account_blocked", "미리 승인한 계정이 막혔거나 '승인 결정' 권한을 잃었다."],
  ] as const)(
    "중단된 평가(%s)는 까닭과 남은 수를 알리고 이어 돌릴 수 있다",
    async (cause, reason) => {
      const server = serveEvaluation(
        unfinished({ state: "interrupted", interruption: cause, finished_count: 93 }),
      );
      const user = await open();

      const alert = screen.getByText("평가가 중단됐다").closest('[role="status"]');
      expect(alert?.textContent).toContain(
        `${reason} 155개 가운데 93개가 끝났다. 이어 돌리면 남은 62개만 돈다.`,
      );
      await user.click(screen.getByRole("button", { name: "이어 돌리기" }));

      await waitFor(() => {
        expect(server.reads).toBe(2);
      });
      expect(server.writes).toEqual([`resume ${ID}`]);
    },
  );

  test("모든 자리를 한 번씩 돈 뒤 중단된 평가는 남은 일만 돈다고 알린다", async () => {
    detail({ state: "interrupted", interruption: "stopped" });
    await open();

    const alert = screen.getByText("평가가 중단됐다").closest('[role="status"]');
    expect(alert?.textContent).toContain("이어 돌리면 남은 일만 돈다.");
  });

  test("다시 할 것이 있는 끝난 평가는 할 일의 수를 적은 단추로 다시 돌린다", async () => {
    const server = serveEvaluation(evaluationDetail({ retry_runs: 2, retry_verdicts: 1 }));
    const user = await open();

    const button = screen.getByRole("button", { name: "실패한 항목 다시 돌리기" });
    const described = button.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(described)?.textContent).toBe("실행 2개, 판정 1개");
    await user.click(button);

    await waitFor(() => {
      expect(server.reads).toBe(2);
    });
    expect(server.writes).toEqual([`retry ${ID}`]);
  });

  test("다시 할 것이 없는 끝난 평가는 상태 단추가 없다", async () => {
    detail();
    await open();

    expect(screen.queryByRole("button", { name: /중지|이어 돌리기|다시 돌리기/ })).toBeNull();
    expect(screen.getByRole("button", { name: "새로 고침" })).toBeDefined();
  });

  test("평가 관리 권한이 없으면 상태 단추가 없다", async () => {
    permissions.manage = false;
    serveEvaluation(unfinished());
    await open();

    expect(stateButtons()).toEqual([]);
  });

  test.each([
    ["중단된", { state: "interrupted", interruption: "stopped" }],
    ["끝난", { retry_runs: 2 }],
  ] as const)(
    "미리 승인한 도구가 있는 %s 평가는 승인 결정 권한이 없으면 다시 돌릴 수 없다",
    async (_, changes) => {
      permissions.decideApprovals = false;
      detail({ ...changes, has_approved_tools: true });
      await open();

      expect(stateButtons()).toEqual([]);
    },
  );

  test("서버가 막으면 그 글이 화면 위에 서고 다시 읽는다", async () => {
    const server = serveEvaluation(unfinished());
    network.use(
      http.post(api("/evaluations/:id/stop"), () =>
        HttpResponse.json(envelope("conflict", "이미 끝난 평가다"), { status: 409 }),
      ),
    );
    const user = await open();

    await user.click(screen.getByRole("button", { name: "중지" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("평가를 중지하지 못했다");
    expect(alert.textContent).toContain("이미 끝난 평가다");
    await waitFor(() => {
      expect(server.reads).toBe(2);
    });
  });
});

describe("읽기", () => {
  test("다시 읽다 실패하면 이미 보인 것을 지우고 실패만 보인다", async () => {
    detail();
    const user = await open();
    network.use(
      http.get(api("/evaluations/:id"), () =>
        HttpResponse.json(envelope("internal_error", "저장소에 닿지 못했다"), { status: 500 }),
      ),
    );

    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("평가 결과를 읽지 못했다");
    expect(screen.queryByRole("table", { name: "숫자" })).toBeNull();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.queryByRole("heading", { name: TITLE })).toBeNull();
    expect(screen.queryByText(/kim\.dev가 시작해/)).toBeNull();
  });

  test("없는 평가는 서버의 글을 보인다", async () => {
    signedIn();
    network.use(
      http.get(api("/evaluations/:id"), () =>
        HttpResponse.json(envelope("not_found", "평가가 없다"), { status: 404 }),
      ),
    );
    renderPage(<EvaluationResultPage id={ID} />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("평가가 없다");
  });
});

describe("탭과 조건", () => {
  function facts(): string[] {
    return lines("시작할 때 고른 것");
  }

  test("탭은 주소의 질의에 적는다", async () => {
    detail();
    const user = await open();
    expect(screen.getByRole("tab", { name: "요약" }).getAttribute("aria-selected")).toBe("true");

    await user.click(screen.getByRole("tab", { name: "조건과 모델카드" }));

    expect(location.search).toBe("?tab=conditions");
    expect(screen.queryByRole("table", { name: "숫자" })).toBeNull();
  });

  test("주소가 조건 탭이면 시작할 때 고른 것과 모델카드, 알 수 없는 것을 보인다", async () => {
    history.replaceState(null, "", `/evals/${ID}?tab=conditions`);
    detail();
    await open();

    expect(facts()).toEqual([
      "평가 세트 | 공개 문서 질문 판 3",
      "에이전트 | assistant 0.1.0",
      "모델 | gpt-oss-20b",
      "모델의 model_id | openai/gpt-oss-20b",
      "판정 모델 | claude-opus-5 (claude-opus-5-20261101)",
      "반복 횟수 | 1회",
      "미리 승인한 도구 | doc-search:get_document",
      "시작한 계정 | kim.dev",
      "agent-os 판 | 0.1.0-rc.9",
      "알 수 없는 것 | 에이전트의 코드와 문서 검색 서버의 문서가 바뀐 것은 이 제품이 알 수 없다",
    ]);
    expect(lines("모델카드")).toEqual([
      "모델 | gpt-oss-20b",
      "라이선스 | Apache-2.0",
      "양자화 | MXFP4",
      "GPU 등급 | 24GB급",
    ]);
  });

  test("다른 계정이 마지막으로 돌렸으면 그 계정도 적고, 적지 않은 값과 없는 것은 그렇게 적는다", async () => {
    history.replaceState(null, "", `/evals/${ID}?tab=conditions`);
    detail({
      last_run_by: "lee.ops",
      judge_model: null,
      conditions: {
        ...evaluationDetail().conditions,
        approved_tools: [],
        judge_model_id: null,
        judge_instructions: null,
        model_card: { license: null, quantization: null, gpu: null },
      },
    });
    await open();

    expect(facts()).toContain("판정 모델 | 없음");
    expect(facts()).toContain("미리 승인한 도구 | 없음");
    expect(facts()).toContain("마지막으로 돌린 계정 | lee.ops");
    expect(lines("모델카드")).toContain("라이선스 | 적지 않음");
    expect(
      screen.getByText("판정 모델을 쓰지 않았다. 판정 기준이 붙은 항목이 없다."),
    ).toBeDefined();
    expect(screen.queryByRole("button", { name: "쓴 지시문 보기" })).toBeNull();
  });

  test("쓴 지시문 보기를 누르면 판정 모델에 실제로 준 글을 그대로 보인다", async () => {
    history.replaceState(null, "", `/evals/${ID}?tab=conditions`);
    detail();
    const user = await open();
    const text = "너는 AI 에이전트가 낸 답을 판정한다.\n\n1. 답이 맞나(correct).";
    expect(screen.queryByText(text, { normalizer: (value) => value })).toBeNull();

    const button = screen.getByRole("button", { name: "쓴 지시문 보기" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    await user.click(button);

    expect(screen.getByText(text, { normalizer: (value) => value })).toBeDefined();
    await user.click(screen.getByRole("button", { name: "쓴 지시문 접기" }));
    expect(screen.queryByText(text, { normalizer: (value) => value })).toBeNull();
  });
});
