// 판정 화면(answer-eval 티켓 22). 답의 목록과 답 하나, 사람의 판정을 적고 되돌리는 것, 글쇠, 거르기, 상태와 권한마다의 오른쪽
// 칸, 끝난 화면, 다시 읽기가 이 화면의 행동이다. 주 이음매다. 화면을 그려 보고 HTTP 만 MSW 가 받는다. 주소의 질의(`show`,
// `answer`)는 jsdom 의 주소를 그대로 쓴다.
//
// 본문 칸이 `split` 이상인지에 따라 왼쪽 목록을 펴거나 접는 단추가 달라지는데, jsdom 은 CSS 를 싣지 않아 처음에는 둘 다 있다.

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import type { ReactElement } from "react";
import { SWRConfig } from "swr";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { EvaluationDetail } from "../../api/evaluations";
import type { EvaluationAnswer } from "../../api/evaluations";
import { evaluationDetail, serveEvaluation } from "../../testing/evaluations";
import { api, envelope, network } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { signedIn } from "../../testing/session";
import {
  answer,
  answerCounts,
  answerRow,
  humanVerdict,
  serveAnswers,
  type VerdictServer,
} from "../../testing/verdicts";
import { EvaluationJudgePage } from "./EvaluationJudgePage";
import { EvaluationResultPage } from "./EvaluationResultPage";

const permissions = vi.hoisted(() => ({ manage: true, decideApprovals: true }));

vi.mock("../organisms/permissions", () => ({
  evaluationPermissions: () => ({ ...permissions }),
}));

const ID = "11111111-0000-4000-8000-000000000001";

beforeEach(() => {
  permissions.manage = true;
  history.replaceState(null, "", `/evals/${ID}/judge`);
});

const FIRST = answer();
const SECOND = answer({
  run_id: "run-open-21",
  item_id: "open-21",
  request: "공공데이터의 제공을 거부당하면 어떻게 하나요?",
  verdict: { correct: true, ungrounded: false, reason: "요지를 모두 담았다." },
});
const THIRD = answer({
  run_id: "run-labr-07",
  item_id: "labr-07",
  request: "퇴직금 중간정산은 언제 되나요?",
  verdict: null,
  unjudged_reason: "판정 모델이 답하지 않았다",
});

async function open(
  answers: EvaluationAnswer[] = [FIRST, SECOND, THIRD],
  detail: Partial<EvaluationDetail> = {},
): Promise<{ readonly user: UserEvent; readonly server: VerdictServer }> {
  signedIn();
  serveEvaluation(evaluationDetail(detail));
  const server = serveAnswers(answers);
  renderPage(<EvaluationJudgePage id={ID} />);
  await screen.findByRole("heading", { level: 1, name: "판정" });
  return { user: userEvent.setup(), server };
}

/** 가운데 칸에 그 요청이 설 때까지 기다린다. */
async function shown(request: string): Promise<void> {
  await screen.findByRole("heading", { level: 2, name: request });
}

/** 왼쪽 목록의 줄들. 항목 식별자와 판정이다. */
function lines(): string[] {
  return within(screen.getByRole("list", { name: "판정할 답" }))
    .getAllByRole("button")
    .map((button) => button.textContent);
}

function side(): HTMLElement {
  return screen.getByRole("complementary", { name: "판정" });
}

function radio(name: string): HTMLElement {
  return within(side()).getByRole("radio", { name: new RegExp(`^${name}`) });
}

function checked(name: string): boolean {
  const found = radio(name);
  return found instanceof HTMLInputElement && found.checked;
}

function saveButton(): HTMLElement {
  return within(side()).getByRole("button", { name: "저장하고 다음" });
}

describe("머리와 목록", () => {
  test("설명과 사람이 본 수를 적고, 답의 목록과 첫 답을 보인다", async () => {
    await open();
    await shown(FIRST.request);

    expect(
      screen.getByText("판정 모델의 판정을 정답률에 센다. 여기서 고치면 고친 것을 센다."),
    ).toBeDefined();
    expect(screen.getByRole("progressbar", { name: "3개 가운데 0개를 사람이 봤다" })).toBeDefined();
    expect(lines()).toEqual(["cons-16틀림", "open-21맞음", "labr-07판정 없음"]);
    const back = screen.getByRole("link", { name: "공개 문서 질문 판 3" });
    expect(back.getAttribute("href")).toBe(`/evals/${ID}`);
  });

  test("답에는 쓴 모델과 걸린 시간, 요지, 검색한 조각과 다른 도구의 결과가 있다", async () => {
    await open();
    await shown(FIRST.request);

    const main = screen.getByRole("region", { name: "답" });
    expect(within(main).getByText("gpt-oss-20b, 18초")).toBeDefined();
    expect(within(main).getByText("시정명령").tagName).toBe("STRONG");
    expect(screen.getByText(FIRST.criterion)).toBeDefined();
    const pieces = screen.getByRole("region", { name: "검색한 조각" });
    expect(within(pieces).getByText("첫 검색에서 2개")).toBeDefined();
    // 조각의 이름은 문서의 제목만이고, 제목이 비면 문서 이름이다
    expect(
      Array.from(pieces.querySelectorAll("summary"), (summary) => summary.textContent),
    ).toEqual(["제19조의3(표준약관) 기대한 문서", "약관규제법 시행령"]);
    const others = screen.getByRole("region", { name: "다른 도구의 결과" });
    expect(within(others).getByText("get_document")).toBeDefined();
    expect(within(others).getByText("약관규제법 전문")).toBeDefined();
  });

  test("모델의 판정과 까닭, 판정한 모델이 처음부터 보이고 사람이 고를 칸은 비어 있다", async () => {
    await open();
    await shown(FIRST.request);

    const model = within(side()).getByRole("region", { name: "모델의 판정" });
    expect(within(model).getByText("틀림")).toBeDefined();
    expect(within(model).getByText("근거 없는 문장이 섞임")).toBeDefined();
    expect(within(side()).getByText(FIRST.verdict?.reason ?? "")).toBeDefined();
    expect(within(side()).getByText("claude-opus-5가 판정했다.")).toBeDefined();
    expect(["맞음", "틀림", "섞이지 않음", "섞임"].map(checked)).toEqual([
      false,
      false,
      false,
      false,
    ]);
    expect(saveButton().getAttribute("disabled")).not.toBeNull();
  });

  test("목록의 답을 누르면 그 답이 열리고 주소에 실행이 적힌다", async () => {
    const { user } = await open();
    await shown(FIRST.request);

    await user.click(screen.getByRole("button", { name: /^labr-07/ }));

    await shown(THIRD.request);
    expect(within(side()).getByText("판정 모델이 답하지 않았다")).toBeDefined();
    expect(location.search).toBe("?answer=run-labr-07");
  });

  test("저절로 연 첫 답도 주소에 적는다", async () => {
    await open();
    await shown(FIRST.request);

    expect(location.search).toBe("?answer=run-cons-16");
  });

  test("주소가 가리키는 답을 처음부터 연다", async () => {
    history.replaceState(null, "", `/evals/${ID}/judge?answer=run-open-21`);
    await open();

    await shown(SECOND.request);
  });

  test("목록의 쪽이 여럿이면 끝까지 읽는다", async () => {
    signedIn();
    serveEvaluation(evaluationDetail());
    const server = serveAnswers([FIRST, SECOND, THIRD], { pageSize: 2 });
    renderPage(<EvaluationJudgePage id={ID} />);

    await waitFor(() => {
      expect(lines()).toHaveLength(3);
    });
    expect(server.reads).toEqual(["all", "all 2"]);
  });

  test("반복한 평가의 줄에는 회차가 적히고 사람이 본 수를 번으로 센다", async () => {
    await open([answer({ round: 1 }), answer({ run_id: "run-cons-16-2", round: 2 })], {
      rounds: 2,
    });
    await shown(FIRST.request);

    expect(lines()).toEqual(["cons-161회차틀림", "cons-162회차틀림"]);
    expect(screen.getByRole("progressbar", { name: "2번 가운데 0번을 사람이 봤다" })).toBeDefined();
  });

  test("실행 기록이 없는 답은 그렇게 적는다", async () => {
    await open([answer({ record: null })]);
    await shown(FIRST.request);

    expect(screen.getByText("이 실행의 기록이 없다")).toBeDefined();
    expect(screen.queryByRole("region", { name: "검색한 조각" })).toBeNull();
    // 사람은 그래도 판정을 적을 수 있다
    expect(within(side()).getByRole("button", { name: "저장하고 다음" })).toBeDefined();
  });

  test("왼쪽 목록은 접고 편다", async () => {
    const { user } = await open();
    await shown(FIRST.request);

    await user.click(screen.getByRole("button", { name: "목록 접기" }));
    expect(screen.queryByRole("list", { name: "판정할 답" })).toBeNull();
    expect(screen.queryByRole("button", { name: "목록 접기" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "목록 펴기" }));
    expect(screen.getByRole("list", { name: "판정할 답" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "목록 펴기" })).toBeNull();
  });
});

describe("저장하고 다음", () => {
  test("맞나만 고르면 저장할 수 있고, 저장하면 다음 답으로 넘어가며 사람이 본 수가 는다", async () => {
    const { user, server } = await open();
    await shown(FIRST.request);

    await user.click(radio("맞음"));
    await user.click(saveButton());

    await shown(SECOND.request);
    expect(server.writes).toEqual([
      'save run-cons-16 {"correct":true,"ungrounded":null,"reason":""}',
    ]);
    expect(screen.getByRole("progressbar", { name: "3개 가운데 1개를 사람이 봤다" })).toBeDefined();
    expect(lines()[0]).toBe("cons-16맞음");
    // 다음 답의 칸은 다시 비어 있다
    expect(checked("맞음")).toBe(false);
  });

  test("섞였나와 까닭을 함께 보낸다", async () => {
    const { user, server } = await open();
    await shown(FIRST.request);

    await user.click(radio("틀림"));
    await user.click(radio("섞임"));
    await user.type(within(side()).getByRole("textbox", { name: /^까닭/ }), "협의가 빠졌다");
    await user.click(saveButton());

    await shown(SECOND.request);
    expect(server.writes).toEqual([
      'save run-cons-16 {"correct":false,"ungrounded":true,"reason":"협의가 빠졌다"}',
    ]);
  });

  test("까닭 칸은 2,000자까지 받는다", async () => {
    await open();
    await shown(FIRST.request);

    const box = within(side()).getByRole("textbox", { name: /^까닭/ });
    expect(box.getAttribute("maxlength")).toBe("2000");
  });

  test("목록의 마지막 답을 저장하면 사람이 보지 않은 답으로 간다", async () => {
    const { user } = await open();
    await user.click(await screen.findByRole("button", { name: /^labr-07/ }));
    await shown(THIRD.request);

    await user.click(radio("맞음"));
    await user.click(saveButton());

    await shown(FIRST.request);
  });

  test("409 면 서버의 글을 알리고, 상태가 바뀐 평가를 다시 읽어 칸 대신 까닭을 적는다", async () => {
    const { user } = await open();
    await shown(FIRST.request);
    const detail = serveEvaluation(evaluationDetail({ state: "running" }));
    network.use(
      http.put(api("/evaluations/:id/answers/:runId/verdict"), () =>
        HttpResponse.json(envelope("conflict", "판정은 평가가 끝난 뒤에 고칠 수 있다"), {
          status: 409,
        }),
      ),
    );

    await user.click(radio("맞음"));
    await user.click(saveButton());

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("cons-16의 판정을 저장하지 못했다");
    expect(alert.textContent).toContain("판정은 평가가 끝난 뒤에 고칠 수 있다");
    expect(detail.reads).toBeGreaterThan(0);
    await waitFor(() => {
      expect(within(side()).queryByRole("radio")).toBeNull();
    });
    expect(within(side()).getByText("판정은 평가가 끝난 뒤에 고칠 수 있다")).toBeDefined();
    // 넘어가지 않는다
    await shown(FIRST.request);
  });
});

/** 저장의 응답을 붙잡는다. 돌려준 함수를 부르면 204 가 간다. */
function holdSave(): () => void {
  let release = (): void => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  network.use(
    http.put(api("/evaluations/:id/answers/:runId/verdict"), async () => {
      await held;
      return new Response(null, { status: 204 });
    }),
  );
  return release;
}

describe("저장이 가는 동안", () => {
  test("이전, 건너뛰기, 목록으로 다른 답에 가지 않는다", async () => {
    const { user } = await open();
    await shown(FIRST.request);
    const release = holdSave();

    await user.click(radio("맞음"));
    await user.click(saveButton());
    await user.click(screen.getByRole("button", { name: /^labr-07/ }));
    expect(
      within(side()).getByRole("button", { name: "건너뛰기" }).getAttribute("disabled"),
    ).not.toBeNull();
    expect(location.search).toBe("?answer=run-cons-16");
    release();

    await shown(SECOND.request);
  });

  test("거르기도 바꾸지 못한다", async () => {
    const { user } = await open();
    await shown(FIRST.request);
    const release = holdSave();

    await user.click(radio("맞음"));
    await user.click(saveButton());

    expect(
      screen.getByRole("combobox", { name: "보일 항목" }).getAttribute("disabled"),
    ).not.toBeNull();
    release();
    await shown(SECOND.request);
  });

  test("칸과 까닭을 고치지 못하고 숫자 글쇠도 받지 않는다", async () => {
    const { user } = await open();
    await shown(FIRST.request);
    const release = holdSave();
    await user.click(radio("맞음"));
    await user.click(saveButton());

    await user.keyboard("2");
    await user.keyboard("4");

    expect([checked("맞음"), checked("틀림"), checked("섞임")]).toEqual([true, false, false]);
    expect(radio("틀림").matches(":disabled")).toBe(true);
    expect(within(side()).getByRole("textbox", { name: /^까닭/ }).matches(":disabled")).toBe(true);
    release();
    await shown(SECOND.request);
  });

  test("화면을 떠난 뒤에 끝난 저장은 주소를 바꾸지 않는다", async () => {
    signedIn();
    serveEvaluation(evaluationDetail());
    serveAnswers([FIRST, SECOND]);
    // 실제 앱처럼 캐시 하나를 두고 결과 화면으로 옮긴다
    const cache = new Map();
    const page = renderPage(<EvaluationJudgePage id={ID} />, cache);
    const user = userEvent.setup();
    await shown(FIRST.request);
    const release = holdSave();
    await user.click(radio("맞음"));
    await user.click(saveButton());

    history.replaceState(null, "", `/evals/${ID}`);
    page.rerender(
      <SWRConfig value={{ provider: () => cache }}>
        <EvaluationResultPage id={ID} />
      </SWRConfig>,
    );
    release();
    await new Promise((resolve) => setTimeout(resolve, 600));

    expect(location.search).toBe("");
  });
});

describe("이전과 건너뛰기", () => {
  test("건너뛰기는 다음 답으로, 이전은 앞 답으로 가고 아무것도 적지 않는다", async () => {
    const { user, server } = await open();
    await shown(FIRST.request);
    expect(
      within(side()).getByRole("button", { name: "이전" }).getAttribute("disabled"),
    ).not.toBeNull();

    await user.click(within(side()).getByRole("button", { name: "건너뛰기" }));
    await shown(SECOND.request);
    await user.click(within(side()).getByRole("button", { name: "이전" }));
    await shown(FIRST.request);

    expect(server.writes).toEqual([]);
  });
});

describe("글쇠", () => {
  test("1과 2가 맞나를, 3과 4가 섞였나를 고르고 Ctrl+Enter 가 저장하고 다음이다", async () => {
    const { user, server } = await open();
    await shown(FIRST.request);

    await user.keyboard("2");
    await user.keyboard("1");
    expect([checked("맞음"), checked("틀림")]).toEqual([true, false]);
    await user.keyboard("4");
    await user.keyboard("3");
    expect([checked("섞이지 않음"), checked("섞임")]).toEqual([true, false]);
    await user.keyboard("{Control>}{Enter}{/Control}");

    await shown(SECOND.request);
    expect(server.writes).toEqual([
      'save run-cons-16 {"correct":true,"ungrounded":false,"reason":""}',
    ]);
  });

  test("맞나를 고르기 전의 Ctrl+Enter 는 저장하지 않는다", async () => {
    const { user, server } = await open();
    await shown(FIRST.request);

    await user.keyboard("{Control>}{Enter}{/Control}");

    expect(server.writes).toEqual([]);
  });

  test("까닭 칸에 글을 쓰는 동안 숫자 글쇠는 판정을 바꾸지 않고 Ctrl+Enter 는 저장한다", async () => {
    const { user, server } = await open();
    await shown(FIRST.request);
    await user.keyboard("1");

    const box = within(side()).getByRole("textbox", { name: /^까닭/ });
    await user.type(box, "제2조 4호");

    expect([checked("맞음"), checked("틀림"), checked("섞임")]).toEqual([true, false, false]);
    expect((box instanceof HTMLTextAreaElement && box.value) || "").toBe("제2조 4호");
    await user.keyboard("{Control>}{Enter}{/Control}");
    await shown(SECOND.request);
    expect(server.writes).toEqual([
      'save run-cons-16 {"correct":true,"ungrounded":null,"reason":"제2조 4호"}',
    ]);
  });

  test("거르는 칸에 초점이 있거나 조합 키와 함께 누른 숫자는 판정을 바꾸지 않는다", async () => {
    const { user } = await open();
    await shown(FIRST.request);

    await user.keyboard("{Control>}1{/Control}");
    await user.keyboard("{Alt>}2{/Alt}");
    screen.getByRole("combobox", { name: "보일 항목" }).focus();
    await user.keyboard("2");

    expect([checked("맞음"), checked("틀림")]).toEqual([false, false]);
  });
});

describe("사람의 판정", () => {
  const decided = answer({ human_verdict: humanVerdict() });

  test("적은 계정과 때가 보이고 칸은 적은 값으로 채워진다", async () => {
    await open([decided, SECOND]);
    await shown(FIRST.request);

    // 시간대는 America/New_York 이라 서버의 UTC 시각이 5시간 늦게 적힌다
    expect(within(side()).getByText("kim.dev가 2026-12-22 22:10에 적었다.")).toBeDefined();
    expect([checked("맞음"), checked("섞이지 않음")]).toEqual([true, true]);
    const box = within(side()).getByRole("textbox", { name: /^까닭/ });
    expect((box instanceof HTMLTextAreaElement && box.value) || "").toBe(
      "요지의 내용을 모두 담았다.",
    );
  });

  test("모델의 판정으로 되돌리면 사람의 것을 지우고 칸이 빈다", async () => {
    const { user, server } = await open([decided, SECOND]);
    await shown(FIRST.request);

    await user.click(within(side()).getByRole("button", { name: "모델의 판정으로 되돌리기" }));

    await waitFor(() => {
      expect(within(side()).queryByText(/에 적었다\./)).toBeNull();
    });
    expect(server.writes).toEqual(["revert run-cons-16"]);
    expect([checked("맞음"), checked("섞이지 않음")]).toEqual([false, false]);
    expect(lines()[0]).toBe("cons-16틀림");
    // 되돌리기는 그 답에 머문다
    await shown(FIRST.request);
  });

  test("칸을 고치던 중에 되돌려도 칸이 빈다", async () => {
    const { user } = await open([decided, SECOND]);
    await shown(FIRST.request);
    await user.click(radio("틀림"));

    await user.click(within(side()).getByRole("button", { name: "모델의 판정으로 되돌리기" }));

    await waitFor(() => {
      expect(within(side()).queryByText(/에 적었다\./)).toBeNull();
    });
    expect([checked("맞음"), checked("틀림")]).toEqual([false, false]);
  });

  test("다른 사람이 저장한 것을 다시 읽어도 고치던 칸은 그대로다", async () => {
    const { user, server } = await open();
    await shown(FIRST.request);
    await user.click(radio("틀림"));
    await user.type(within(side()).getByRole("textbox", { name: /^까닭/ }), "쓰던 글");
    server.answers = [answer({ human_verdict: humanVerdict() }), SECOND, THIRD];

    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    expect(await within(side()).findByText("kim.dev가 2026-12-22 22:10에 적었다.")).toBeDefined();
    expect([checked("맞음"), checked("틀림")]).toEqual([false, true]);
    const box = within(side()).getByRole("textbox", { name: /^까닭/ });
    expect((box instanceof HTMLTextAreaElement && box.value) || "").toBe("쓰던 글");
  });

  test("한 칸만 고치다 다시 읽으면 나머지 칸은 다른 사람이 저장한 값을 보인다", async () => {
    const { user, server } = await open();
    await shown(FIRST.request);
    await user.type(within(side()).getByRole("textbox", { name: /^까닭/ }), "쓰던 글");
    server.answers = [answer({ human_verdict: humanVerdict() }), SECOND, THIRD];

    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    await waitFor(() => {
      expect([checked("맞음"), checked("섞이지 않음")]).toEqual([true, true]);
    });
    const box = within(side()).getByRole("textbox", { name: /^까닭/ });
    expect((box instanceof HTMLTextAreaElement && box.value) || "").toBe("쓰던 글");
  });

  test("손대지 않은 칸은 다시 읽은 사람의 판정을 보인다", async () => {
    const { user, server } = await open();
    await shown(FIRST.request);
    server.answers = [answer({ human_verdict: humanVerdict() }), SECOND, THIRD];

    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    await waitFor(() => {
      expect(checked("맞음")).toBe(true);
    });
  });

  test("사람의 판정이 없으면 되돌리기가 없다", async () => {
    await open();
    await shown(FIRST.request);

    expect(within(side()).queryByRole("button", { name: "모델의 판정으로 되돌리기" })).toBeNull();
  });
});

describe("상태와 권한", () => {
  test.each(["queued", "running", "stopping"] as const)(
    "%s 평가면 사람의 칸 대신 끝난 뒤에 고칠 수 있다고 적는다",
    async (state) => {
      const { server } = await open(undefined, { state });
      await shown(FIRST.request);

      expect(within(side()).getByText("판정은 평가가 끝난 뒤에 고칠 수 있다")).toBeDefined();
      expect(within(side()).queryByRole("radio")).toBeNull();
      expect(within(side()).queryByRole("button", { name: "저장하고 다음" })).toBeNull();
      // 답을 넘기는 것은 된다
      expect(within(side()).getByRole("button", { name: "건너뛰기" })).toBeDefined();
      await userEvent.setup().keyboard("1{Control>}{Enter}{/Control}");
      expect(server.writes).toEqual([]);
    },
  );

  test("중단된 평가에서는 고칠 수 있다", async () => {
    await open(undefined, { state: "interrupted", interruption: "stopped" });
    await shown(FIRST.request);

    expect(within(side()).getByRole("button", { name: "저장하고 다음" })).toBeDefined();
  });

  test("권한이 없으면 사람의 칸 대신 '평가 관리' 권한이 필요하다고 적고, 적힌 판정은 읽는다", async () => {
    permissions.manage = false;
    await open([answer({ human_verdict: humanVerdict() }), SECOND]);
    await shown(FIRST.request);

    expect(within(side()).getByText("판정을 고치려면 '평가 관리' 권한이 필요하다")).toBeDefined();
    expect(within(side()).getByText("kim.dev가 2026-12-22 22:10에 적었다.")).toBeDefined();
    expect(within(side()).queryByRole("radio")).toBeNull();
    expect(within(side()).queryByRole("button", { name: /저장하고 다음|되돌리기/ })).toBeNull();
  });
});

describe("거르기", () => {
  const seen = answer({
    run_id: "run-seen",
    item_id: "cult-03",
    request: "영화 상영 등급은 누가 매기나요?",
    human_verdict: humanVerdict(),
  });
  const all = [FIRST, SECOND, THIRD, seen];

  test("거르기 넷에 전체에서 센 수가 붙는다", async () => {
    await open(all);
    await shown(FIRST.request);

    const options = within(screen.getByRole("combobox", { name: "보일 항목" })).getAllByRole(
      "option",
    );
    expect(options.map((option) => option.textContent)).toEqual([
      "모두 4",
      "사람이 보지 않은 것 3",
      "틀림 1",
      "판정 없음 1",
    ]);
  });

  test.each([
    ["unseen", ["cons-16틀림", "open-21맞음", "labr-07판정 없음"]],
    ["incorrect", ["cons-16틀림"]],
    ["unjudged", ["labr-07판정 없음"]],
  ])("%s 로 거르면 그 답만 선다", async (show, expected) => {
    const { user, server } = await open(all);
    await shown(FIRST.request);

    await user.selectOptions(screen.getByRole("combobox", { name: "보일 항목" }), show);

    await waitFor(() => {
      expect(lines()).toEqual(expected);
    });
    expect(server.reads).toContain(show);
    await waitFor(() => {
      expect(location.search).toContain(`show=${show}&answer=run-`);
    });
  });

  test("거르면 그 거르기의 첫 답이 열린다", async () => {
    history.replaceState(null, "", `/evals/${ID}/judge?show=unjudged`);
    await open(all);

    await shown(THIRD.request);
  });

  test("전에 본 거르기로 돌아가면 그때의 목록이 아니라 지금 목록의 첫 답을 연다", async () => {
    const { user } = await open([FIRST, SECOND]);
    await shown(FIRST.request);
    const filter = screen.getByRole("combobox", { name: "보일 항목" });
    await user.selectOptions(filter, "unseen");
    await waitFor(() => {
      expect(location.search).toBe("?show=unseen&answer=run-cons-16");
    });
    await user.selectOptions(filter, "all");
    await waitFor(() => {
      expect(location.search).toBe("?answer=run-cons-16");
    });
    await user.click(radio("맞음"));
    await user.click(saveButton());
    await shown(SECOND.request);

    await user.selectOptions(filter, "unseen");

    await waitFor(() => {
      expect(location.search).toBe("?show=unseen&answer=run-open-21");
    });
    await shown(SECOND.request);
  });

  test("다른 거르기의 답이 오기 전에 돌아오면 앞서 본 목록의 첫 답을 주소에 적지 않는다", async () => {
    const { user, server } = await open([FIRST, SECOND]);
    await shown(FIRST.request);
    const filter = screen.getByRole("combobox", { name: "보일 항목" });
    await user.selectOptions(filter, "unseen");
    await waitFor(() => {
      expect(location.search).toBe("?show=unseen&answer=run-cons-16");
    });
    // 그사이 다른 사람이 첫 답을 판정했고, 그 뒤의 목록 읽기는 늦게 온다
    server.answers = [answer({ human_verdict: humanVerdict() }), SECOND];
    let release = (): void => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    network.use(
      http.get(api("/evaluations/:id/answers"), async () => {
        await held;
        return HttpResponse.json({
          counts: answerCounts(server.answers),
          answers: [answerRow(SECOND)],
          next_cursor: null,
        });
      }),
    );
    await user.selectOptions(filter, "all");
    await user.selectOptions(filter, "unseen");

    expect(location.search).toBe("?show=unseen");
    release();
    await waitFor(() => {
      expect(location.search).toBe("?show=unseen&answer=run-open-21");
    });
  });

  test("걸리는 답이 없으면 그렇게 적는다", async () => {
    history.replaceState(null, "", `/evals/${ID}/judge?show=incorrect`);
    await open([SECOND]);

    expect(await screen.findByText("거른 항목이 없다.")).toBeDefined();
  });

  test("판정할 답이 하나도 없으면 그렇게 적고 끝난 화면은 뜨지 않는다", async () => {
    await open([], { criterion_count: 0 });

    expect(await screen.findByText("판정할 답이 없다.")).toBeDefined();
    expect(screen.queryByRole("heading", { name: "모든 답을 사람이 봤다" })).toBeNull();
  });
});

describe("모든 답을 사람이 봤을 때", () => {
  const seenFirst = answer({ human_verdict: humanVerdict() });
  const seenSecond = answer({
    run_id: "run-open-21",
    item_id: "open-21",
    request: SECOND.request,
    human_verdict: humanVerdict({ correct: false }),
  });

  test("끝났다는 화면에 판정의 결과와 결과 화면으로 가는 링크가 있다", async () => {
    await open([seenFirst, seenSecond]);

    expect(
      await screen.findByRole("heading", { level: 2, name: "모든 답을 사람이 봤다" }),
    ).toBeDefined();
    expect(screen.getByRole("progressbar", { name: "2개를 모두 사람이 봤다" })).toBeDefined();
    expect(screen.getByText("판정을 다시 보려면 왼쪽 목록에서 항목을 누른다.")).toBeDefined();
    const table = screen.getByRole("table", { name: "판정의 결과" });
    const names = within(table)
      .getAllByRole("rowheader")
      .map((header) => header.textContent);
    expect(names).toEqual([
      "정답률",
      "모델과 사람의 판정이 같음",
      "근거 없는 문장이 섞인 답",
      "답이 없어 판정하지 못함",
    ]);
    expect(screen.getByRole("link", { name: "결과 보기" }).getAttribute("href")).toBe(
      `/evals/${ID}`,
    );
  });

  test("끝난 화면에서 목록의 답을 누르면 그 답이 열린다", async () => {
    const { user } = await open([seenFirst, seenSecond]);
    await screen.findByRole("heading", { level: 2, name: "모든 답을 사람이 봤다" });

    await user.click(screen.getByRole("button", { name: /^open-21/ }));

    await shown(SECOND.request);
    expect(screen.queryByRole("heading", { name: "모든 답을 사람이 봤다" })).toBeNull();
  });

  test("다시 돌리는 중인 평가에서는 지금 있는 답을 다 봤어도 끝난 화면이 뜨지 않는다", async () => {
    await open([seenFirst, seenSecond], { state: "running" });

    await shown(FIRST.request);
    expect(screen.queryByRole("heading", { name: "모든 답을 사람이 봤다" })).toBeNull();
  });

  test("마지막으로 보지 않은 답을 저장하면 끝난 화면이 뜬다", async () => {
    const { user } = await open([seenFirst, SECOND]);
    await user.click(await screen.findByRole("button", { name: /^open-21/ }));
    await shown(SECOND.request);

    await user.click(radio("맞음"));
    await user.click(saveButton());

    expect(
      await screen.findByRole("heading", { level: 2, name: "모든 답을 사람이 봤다" }),
    ).toBeDefined();
    expect(location.search).toBe("");
  });

  test("평가가 답의 목록보다 늦게 와도 끝난 화면이 뜬다", async () => {
    signedIn();
    serveEvaluation(evaluationDetail());
    serveAnswers([seenFirst, seenSecond]);
    network.use(
      http.get(api("/evaluations/:id"), async () => {
        await delay(200);
        return HttpResponse.json(evaluationDetail());
      }),
    );
    renderPage(<EvaluationJudgePage id={ID} />);

    expect(
      await screen.findByRole("heading", { level: 2, name: "모든 답을 사람이 봤다" }),
    ).toBeDefined();
    expect(location.search).toBe("");
  });

  test("평가를 읽지 못한 동안에는 첫 답을 주소에 적지 않아, 다시 읽으면 끝난 화면이 뜬다", async () => {
    signedIn();
    serveEvaluation(evaluationDetail());
    serveAnswers([seenFirst, seenSecond]);
    network.use(
      http.get(
        api("/evaluations/:id"),
        () => HttpResponse.json(envelope("internal_error", "서버 오류"), { status: 500 }),
        { once: true },
      ),
    );
    renderPage(<EvaluationJudgePage id={ID} />);
    await screen.findByRole("alert");
    expect(location.search).toBe("");

    await userEvent.setup().click(screen.getByRole("button", { name: "새로 고침" }));

    expect(
      await screen.findByRole("heading", { level: 2, name: "모든 답을 사람이 봤다" }),
    ).toBeDefined();
  });

  test("앞서 읽어 둔 평가가 도는 중이었어도 다시 읽고 끝난 평가면 끝난 화면이 뜬다", async () => {
    signedIn();
    serveEvaluation(evaluationDetail({ state: "running" }));
    serveAnswers([seenFirst, seenSecond]);
    const cache = new Map();
    // SWR 은 2초 안의 같은 읽기를 건너뛴다. 결과 화면에 머문 뒤 옮긴 것처럼 다시 읽게 그 간격을 없앤다
    const at = (page: ReactElement) => (
      <SWRConfig value={{ provider: () => cache, dedupingInterval: 0 }}>{page}</SWRConfig>
    );
    const page = render(at(<EvaluationResultPage id={ID} />));
    await screen.findByRole("heading", { level: 1, name: "공개 문서 질문 판 3" });
    network.use(
      http.get(api("/evaluations/:id"), async () => {
        await delay(200);
        return HttpResponse.json(evaluationDetail());
      }),
    );

    page.rerender(at(<EvaluationJudgePage id={ID} />));

    expect(
      await screen.findByRole("heading", { level: 2, name: "모든 답을 사람이 봤다" }),
    ).toBeDefined();
  });

  test("실행 기록이 없는 답이 남아 있으면 끝난 화면이 뜨지 않는다", async () => {
    await open([seenFirst, answer({ run_id: "run-gone", item_id: "gone-01", record: null })]);

    await shown(FIRST.request);
    expect(screen.queryByRole("heading", { name: "모든 답을 사람이 봤다" })).toBeNull();
  });
});

describe("읽기", () => {
  test("답의 목록을 읽지 못하면 화면 대신 알림이 선다", async () => {
    signedIn();
    serveEvaluation(evaluationDetail());
    serveAnswers([FIRST]);
    network.use(
      http.get(api("/evaluations/:id/answers"), () =>
        HttpResponse.json(envelope("internal_error", "서버 오류"), { status: 500 }),
      ),
    );
    renderPage(<EvaluationJudgePage id={ID} />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("판정할 답을 읽지 못했다");
  });

  test("새로 고침에서 다시 읽다 실패하면 보인 것을 지우고 알림만 보인다", async () => {
    const { user } = await open();
    await shown(FIRST.request);
    network.use(
      http.get(api("/evaluations/:id/answers"), () =>
        HttpResponse.json(envelope("internal_error", "서버 오류"), { status: 500 }),
      ),
    );

    await user.click(screen.getByRole("button", { name: "새로 고침" }));

    await screen.findByRole("alert");
    expect(screen.queryByRole("heading", { level: 2, name: FIRST.request })).toBeNull();
    expect(screen.queryByRole("list", { name: "판정할 답" })).toBeNull();
    expect(screen.queryByRole("progressbar", { name: /사람이 봤다/ })).toBeNull();
  });

  test("답 하나를 읽지 못하면 그 자리에 알림이 서고 목록은 남는다", async () => {
    signedIn();
    serveEvaluation(evaluationDetail());
    serveAnswers([FIRST, SECOND]);
    network.use(
      http.get(api("/evaluations/:id/answers/:runId"), () =>
        HttpResponse.json(envelope("not_found", "그런 답이 없다"), { status: 404 }),
      ),
    );
    renderPage(<EvaluationJudgePage id={ID} />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("답을 읽지 못했다");
    expect(lines()).toHaveLength(2);
    expect(screen.queryByRole("complementary", { name: "판정" })).toBeNull();
  });
});
