// 평가 세트 하나의 화면과 파일 올리기의 페이지 시험이 쓰는 가짜 서버와 값(answer-eval 티켓 17). 응답 본문은 생성 타입으로
// 적어 계약이 바뀌면 컴파일에서 깨진다. 목록(`GET /evaluation-sets`)은 `testing/evaluations.ts` 의 `serveEvaluations` 가 답한다.

import type { components } from "@agent-os/api-client";
import { http, HttpResponse } from "msw";
import type { EvaluationItem, EvaluationSetVersion, SetFileCheck } from "../api/evaluations";
import { api, envelope, network } from "./network";

export const SET_ID = "22222222-0000-4000-8000-000000000001";

const NO_READING: EvaluationSetVersion["settings"]["reading"] = {
  tool: "",
  document: "",
  text: "",
  title: "",
  updated_at: "",
  source_line: "",
};

/** 검사가 요지 하나뿐인 평가 항목. */
export function setItem(changes: Partial<EvaluationItem> = {}): EvaluationItem {
  return {
    id: "priv-01",
    request: "어린이의 정보를 처리하려면 누구의 동의를 받나요?",
    type: "개인정보",
    criterion: "법정대리인의 동의를 받는다.",
    evidence: [],
    tools: { required: [], forbidden: [] },
    phrases: { required: [], forbidden: [] },
    ...changes,
  };
}

/** 판 3이 최신인 평가 세트의 판 하나. */
export function setVersion(changes: Partial<EvaluationSetVersion> = {}): EvaluationSetVersion {
  const items = changes.items ?? [setItem()];
  return {
    id: SET_ID,
    name: "공개 문서 질문",
    version: 3,
    latest_version: 3,
    item_count: items.length,
    criterion_count: items.filter((item) => item.criterion !== null).length,
    saved_at: "2026-12-20T15:12:00Z",
    saved_by: "kim.dev",
    evaluation_count: 0,
    has_reading: false,
    settings: { reading: NO_READING, judging_instructions: "" },
    default_instructions: { with_reading: "읽는 법이 있는 기본", without_reading: "없는 기본" },
    versions: [1, 2, 3].map((version) => ({
      version,
      saved_at: "2026-12-20T15:12:00Z",
      saved_by: "kim.dev",
      item_count: items.length,
      criterion_count: 0,
    })),
    ...changes,
    items,
  };
}

/** 틀린 줄이 없는 파일 검사의 답. */
export function checkedFile(changes: Partial<SetFileCheck> = {}): SetFileCheck {
  const items = changes.items ?? [setItem()];
  return {
    settings: { reading: NO_READING, judging_instructions: "" },
    settings_from: "none",
    item_count: items.length,
    criterion_count: items.filter((item) => item.criterion !== null).length,
    problems: [],
    problem_count: 0,
    ...changes,
    items,
  };
}

/**
 * 판을 `?version=` 에 따라 돌려주는 가짜 서버. 질의가 없으면 최신 판이다. `reads` 는 읽은 요청의 `version` 질의다.
 */
export function serveEvaluationSet(...versions: EvaluationSetVersion[]): {
  readonly reads: (string | null)[];
} {
  const reads: (string | null)[] = [];
  network.use(
    http.get(api("/evaluation-sets/:id"), ({ request }) => {
      const asked = new URL(request.url).searchParams.get("version");
      reads.push(asked);
      const found =
        asked === null
          ? versions.find((one) => one.version === one.latest_version)
          : versions.find((one) => String(one.version) === asked);
      return found === undefined
        ? HttpResponse.json(envelope("not_found", "평가 세트가 없다"), { status: 404 })
        : HttpResponse.json(found);
    }),
  );
  return { reads };
}

export interface SetFileServer {
  /** 검사 경로가 받은 본문. */
  readonly checks: components["schemas"]["EvaluationSetFile"][];
  /** 만들기 경로가 받은 본문. */
  readonly creates: components["schemas"]["NewEvaluationSet"][];
  /** 저장 경로가 받은 것. */
  readonly saves: {
    readonly id: string;
    readonly body: components["schemas"]["EvaluationSetSave"];
  }[];
}

/**
 * 파일 검사와 만들기와 저장을 받는 가짜 서버. 검사의 답은 `answer` 가 본문마다 정한다. 만들기와 저장은 성공이 기본이고,
 * 실패를 보려는 시험이 `network.use` 로 덮는다.
 */
export function serveSetFile(
  answer: (body: components["schemas"]["EvaluationSetFile"]) => SetFileCheck = () => checkedFile(),
): SetFileServer {
  const server: SetFileServer = { checks: [], creates: [], saves: [] };
  network.use(
    http.post<never, components["schemas"]["EvaluationSetFile"]>(
      api("/evaluation-sets/check"),
      async ({ request }) => {
        const body = await request.json();
        server.checks.push(body);
        return HttpResponse.json(answer(body));
      },
    ),
    http.post<never, components["schemas"]["NewEvaluationSet"]>(
      api("/evaluation-sets"),
      async ({ request }) => {
        server.creates.push(await request.json());
        return HttpResponse.json(setVersion({ version: 1, latest_version: 1 }), { status: 201 });
      },
    ),
    http.put<{ id: string }, components["schemas"]["EvaluationSetSave"]>(
      api("/evaluation-sets/:id"),
      async ({ request, params }) => {
        const body = await request.json();
        server.saves.push({ id: params.id, body });
        return HttpResponse.json(setVersion({ version: body.base_version + 1 }));
      },
    ),
  );
  return server;
}

/** 저장 경로(`PUT /evaluation-sets/{id}`)가 받은 본문. */
export interface SetSaveServer {
  readonly saves: components["schemas"]["EvaluationSetSave"][];
}

/**
 * 저장을 받는 가짜 서버. 답은 저장한 내용의 다음 판이다. 실패를 보려는 시험은 `failure` 를 준다. `base` 를 주면 서버처럼
 * 항목과 설정이 그 판과 같은 저장(이름만 바꾼 것)은 판을 올리지 않는다.
 */
export function serveSetSave(failure?: () => Response, base?: EvaluationSetVersion): SetSaveServer {
  const server: SetSaveServer = { saves: [] };
  network.use(
    http.put<{ id: string }, components["schemas"]["EvaluationSetSave"]>(
      api("/evaluation-sets/:id"),
      async ({ request }) => {
        const body = await request.json();
        server.saves.push(body);
        if (failure !== undefined) {
          return failure();
        }
        const sameContent =
          base !== undefined &&
          JSON.stringify([body.settings, body.items]) ===
            JSON.stringify([base.settings, base.items]);
        const version = body.base_version + (sameContent ? 0 : 1);
        return HttpResponse.json(
          setVersion({
            name: body.name,
            settings: body.settings,
            items: body.items,
            version,
            latest_version: version,
          }),
        );
      },
    ),
  );
  return server;
}
