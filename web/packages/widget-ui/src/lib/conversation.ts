// 대화의 상태와 그것을 바꾸는 규칙(web-widget 명세 "대화 화면"). 화면이 보일 것만 들고, 스트림의 블록은 부르는 쪽
// (`apps/widget/components/pages/useConversation`)이 항목만 골라 넘긴다. 원문 블록과 keepalive 는 화면을 바꾸지 않는다.
//
// - 교환은 요청 하나와 그 응답이다. "다시 보내기"도 새 교환으로 덧붙고, 실패한 교환은 그대로 남는다.
// - 교환은 **단계**의 목록 하나(굳은 글, 도구 줄, 승인 묻기를 온 차례로)와 맨 아래의 **쓰고 있는 글** 하나와 결말을
//   든다(answer-streaming 명세 "화면이 받은 것을 대화로 만드는 규칙"). 쓰고 있는 글은 조각(`writing`)과 `written` 이
//   바꾸고, 중간 글이 실린 `calling` 과 다 쓴 글이 있는 `paused` 가 단계로 굳힌다. 결말이 오면 비고, 출력이 그 자리에 선다.
// - 진행 표시의 이름표는 교환마다 부르는 중인 도구의 줄에서 나온다. `calling` 이 오면 그 `tools` 를 줄 끝에 붙이고,
//   `progress` 가 오면 줄에서 같은 이름의 첫 것을 뺀다. 거부한 도구도 `progress`(실패)로 빠지므로 `decided` 는 줄을
//   바꾸지 않는다. 모델 없이 부른 도구의 `progress` 는 뺄 것이 없어 그냥 지나간다.
// - 다음 요청은 마지막으로 끝난(`finished`) 실행의 이어 가기다. 실패한 교환은 이어 갈 실행을 바꾸지 않는다.
// - 화면 읽기 프로그램이 읽을 글(첫 글자가 설 때의 "답을 쓰고 있습니다", 굳은 중간 글, 새 도구 줄, 끝난 출력)을 생긴
//   차례로 쌓는다. 진행 표시의 "부르는 중"과 조각은 쌓지 않는다.
//
// - 시작과 이어 가기의 거절은 상태 코드로 가른다(명세 "요청이 거절될 때"). 401·404·409 와 처리하지 못한 것은 요청을
//   남긴 채 결말이 되고, 422 와 429 는 요청을 입력창으로 되돌리므로 교환을 뺀다. 처리하지 못한 것이 결말을 받은 요청
//   없이 세 번째로 거듭되면 그 알림에 "새 대화"가 붙는다.
// - 이어 가기가 두 번 404 면 대화를 비우고 같은 요청의 교환 하나로 다시 시작한다. 다시 보내는 것은 부르는 쪽이다.
//
// - 승인 묻기(`paused`)가 오면 교환이 멈추고 그 자리(단계 목록의 끝)에 카드가 선다. 결정 응답의
//   항목(`decided` 부터)은 같은 교환에 이어 붙는다. 그래서 한 교환에 카드가 여럿일 수 있다. 결정을 보내다 거절되면
//   카드가 다시 결정을 받는 상태로 돌아오며 그 까닭을 들고, 두 번 404 면 카드가 걷혀 교환이 끝난다(명세 "요청이 거절될
//   때"의 결정 행).
//
// - 다시 붙을 실행(`reattach`)은 돌거나 멈춘 실행이다(명세 "저장"의 상태의 옮김). `started` 가 오면 그 실행이 되고,
//   `finished`·`failed`·`unfinished` 가 오면 빈다. `paused` 는 그대로 둔다. 결정이 두 번 404 여도 빈다. 저장(lib/storage)이
//   이것을 들어 새로 고친 뒤 그 실행에 처음부터 다시 붙는다.
// - 시작 항목 뒤에 결말 없이 끊긴 스트림은 재접속(lib/reconnect)이 이어 받는다. 구독이 거절되면 상태 코드마다 결말을
//   준다. 401 은 로그인 정보를 받지 못한 것이고, 처리하지 못한 거절이 거듭되면 다시 잇기를 멈춘 것(`lost`)이다. 둘 다
//   다시 붙을 실행을 비우지 않아, 새로 고치면 다시 붙는다.

import type { EndUserItem, Writing } from "@agent-os/api-client";
import { argsText } from "./approval";
import {
  LOGIN_NOTICE_BODY,
  LOGIN_NOTICE_TITLE,
  RESENT_AFTER_LOGIN,
  UNANSWERABLE_TITLE,
  type LoginBranch,
} from "./login";

/** 실패 항목의 원인(ADR 0031). */
export type FailureCause = NonNullable<Extract<EndUserItem, { type: "failed" }>["cause"]>;

/** 끝난 도구 호출의 줄. `cut` 은 도는 중에 멈춰 끊은 것이다. */
export interface ToolStep {
  readonly kind: "tool";
  readonly tool: string;
  readonly state: "ok" | "failed" | "cut";
}

/** 더는 바뀌지 않는 에이전트의 글. */
export interface TextStep {
  readonly kind: "text";
  readonly text: string;
}

/**
 * 로그인 요구로 끝났거나 로그인하면서 닫은 교환의 표시(step-up-login 명세 "위젯의 저장 형식"). 로그인을 기다린다, 기다리다
 * 지나갔다, 로그인한 뒤 다시 보냈다, 답을 다 받기 전에 로그인해서 닫았다.
 */
export type LoginMark = "waiting" | "passed" | "resent" | "cut";

/** 교환의 결말. 도는 동안에는 없다. */
export type Outcome =
  /** 끝남. 뒤의 둘은 사람이 멈춘 실행일 때만 싣는다(answer-streaming 티켓 12). */
  | {
      readonly kind: "finished";
      readonly output: string;
      readonly stopped?: true;
      readonly maybeDone?: true;
    }
  /** 실패 항목. 원인은 받은 그대로다. 계약 밖의 값도 그대로 들고, 그리는 쪽이 모르는 값으로 다룬다. */
  | { readonly kind: "failed"; readonly cause: FailureCause | null; readonly runId: string }
  /** 끝내지 못함 항목. 그 항목은 실행 식별자를 들지 않아 `started` 의 것을 쓴다. */
  | { readonly kind: "unfinished"; readonly runId: string | null }
  /** 마지막 승인 묻기가 결정을 기다린다. 결정 항목이 오면 결말이 다시 빈다. */
  | { readonly kind: "paused" }
  /** 승인 묻기를 더 받을 수 없게 됐다(결정이 두 번 404). 카드 아래 정보 알림이 서고 입력창이 열린다. */
  | { readonly kind: "expired" }
  /** 401, 또는 토큰을 받지 못했다. */
  | { readonly kind: "unauthorized" }
  /** 시작의 404. 에이전트가 없거나 그 사이트의 열 에이전트 밖이다. */
  | { readonly kind: "not-found" }
  /** 409. 꺼진 에이전트와 끝나지 않은 앞 실행이 같은 코드다. */
  | { readonly kind: "unavailable" }
  /**
   * 처리하지 못했다. 500, 표 밖의 상태, 응답 전의 네트워크 실패, 시작 항목 전에 끝난 스트림이다. 같은 대화에서 세 번째로
   * 거듭된 것이면 `offerNew` 가 참이고 알림에 "새 대화"가 붙는다.
   */
  | { readonly kind: "error"; readonly offerNew: boolean }
  /** 다시 이으려 한 구독이 처리하지 못한 거절을 세 번 거듭 받아 멈췄다. 알림에는 "새 대화"만 있다. */
  | { readonly kind: "lost" };

/** 로그인한 사람만 부르는 도구에 닿아 끝난 결말인가. 실패 알림 대신 안내가 선다. */
export function endedForLogin(outcome: Outcome | null): boolean {
  return outcome?.kind === "failed" && outcome.cause === "login_required";
}

/** 결정. 거부에만 사유가 있다. */
export type Decision =
  { readonly decision: "approve" } | { readonly decision: "deny"; readonly reason: string };

/** 결정을 보내다 거절된 까닭. 카드 아래의 알림이 된다. */
export type DecisionNotice =
  /** 401, 또는 토큰을 받지 못했다. */
  | "unauthorized"
  /** 409 뒤 다시 구독한 스트림이 아무것도 없이 닫혔다. 일시정지가 그대로다. */
  | "conflict"
  /** 422, 500, 표 밖의 상태, 응답 전의 네트워크 실패, `decided` 전에 끝난 스트림. */
  | "error";

export type ApprovalState =
  /** 결정을 기다린다. 보내는 중이면 그 결정이고, 앞의 결정이 거절됐으면 그 까닭이다. */
  | {
      readonly kind: "waiting";
      readonly sending: Decision["decision"] | null;
      readonly notice: DecisionNotice | null;
    }
  | { readonly kind: "approved" }
  | { readonly kind: "denied"; readonly reason: string }
  /** 결정이 두 번 404 였다. 더 받을 수 없다. */
  | { readonly kind: "expired" };

/** 승인 묻기 하나. */
export interface Approval {
  /** `paused` 프레임의 `id`. 결정의 `pause_index` 이고 409 뒤 다시 구독할 때의 `Last-Event-ID` 다. */
  readonly pauseId: number;
  readonly tool: string;
  /** 인자를 보이는 글(lib/approval 의 `argsText`). */
  readonly args: string;
  readonly state: ApprovalState;
}

export type ApprovalStep = Approval & { readonly kind: "approval" };

/** 교환에 온 차례대로 놓이는 것 하나. */
export type Step = TextStep | ToolStep | ApprovalStep;

/** 모델이 쓰고 있는 글. 단계들의 아래에 늘 하나이고, 비면 없다. */
export interface Draft {
  readonly text: string;
  /** `written` 이 왔다. 일시정지는 이 글만 굳힌다. */
  readonly complete: boolean;
  /** 글을 풀어 보이는 방식. `so_far` 로 받은 글은 바로 보인다. */
  readonly reveal: "immediate" | "gradual";
}

export interface Exchange {
  /** 대화 안에서 겹치지 않는 번호. 화면의 key 다. */
  readonly id: number;
  readonly request: string;
  /** `started` 항목이 준 실행 식별자. 오기 전에는 null 이다. */
  readonly runId: string | null;
  /** 모델이 요청했고 아직 끝나지 않은 도구. 이름표는 첫 이름이다. */
  readonly calling: readonly string[];
  /** 굳은 글, 끝난 도구 호출, 승인 묻기. 마지막이 결정을 기다리는 승인 묻기면 교환이 멈춰 있다. */
  readonly steps: readonly Step[];
  readonly draft: Draft | null;
  /** 앞 글을 버리고 새 글이 설 때마다 올라간다. 화면이 글의 부품을 새로 세우는 key 다. */
  readonly draftNo: number;
  /** null 이면 아직 도는 중이다. */
  readonly outcome: Outcome | null;
  /** 저장에 드는 로그인 표시. 없으면 로그인을 기다리지도 다시 보내지도 않는다. */
  readonly login?: LoginMark;
  /** 방금 끝남 항목을 받아 출력을 풀어 보인다. 저장에서 되돌린 답은 바로 보인다. 저장하지 않는다. */
  readonly revealOutput?: true;
  /** 이 실행의 "답을 쓰고 있습니다"를 읽었다. 저장하지 않는다. */
  readonly heard?: true;
}

/**
 * 숨긴 읽기 영역이 한 번 읽을 글. 출력(`output`)은 마크다운 원문이라 읽기 영역이 기호를 뗀 글로 그리고(ADR 0053), 그 밖의
 * 알림(`note`, 도구 줄의 결과와 승인 묻기)은 글자 그대로다. 저장하지 않는다.
 */
export interface Announcement {
  readonly kind: "output" | "note";
  readonly text: string;
}

export interface Conversation {
  readonly exchanges: readonly Exchange[];
  /** 다음 요청이 이어 갈 실행. 없으면 다음 요청은 시작이다. */
  readonly continueFrom: string | null;
  /** 다시 붙을 실행. 돌거나 멈춘 실행이고, 결말이 오면 빈다. */
  readonly reattach: string | null;
  /** 숨긴 읽기 영역이 차례로 읽을 글. */
  readonly announcements: readonly Announcement[];
  readonly nextId: number;
  /** 처리하지 못한 거절(`error`)이 결말을 받은 요청 없이 거듭된 수. */
  readonly errorStreak: number;
  /** 이어 갈 대화를 서버가 찾지 못해 새 대화로 다시 시작했다. 대화의 맨 위에 정보 알림이 선다. */
  readonly restarted: boolean;
}

export type Action =
  | { readonly type: "sent"; readonly request: string }
  /**
   * 스트림의 항목과 그 프레임의 `id`. `branch` 는 로그인 요구로 끝난 항목일 때 어느 안내의 갈래인지이고, 부르는 쪽이 로그인
   * 주소와 지난 토큰 답으로 정해 준다(lib/login 의 `loginBranchOf`). 주지 않으면 답할 수 없는 질문이다.
   */
  | {
      readonly type: "item";
      readonly id: number;
      readonly item: EndUserItem;
      readonly branch?: LoginBranch;
    }
  /** 쓰고 있는 글의 조각(`writing`). */
  | { readonly type: "writing"; readonly piece: Pick<Writing, "part" | "text"> }
  /** 걸린 질문을 그 자리에서 다시 도는 교환으로 바꾼다. 앞서 부른 도구의 줄과 승인 묻기는 지운다. */
  | { readonly type: "resend" }
  /** 대화를 비우고 걸린 질문만 새 대화의 첫 질문으로 다시 보낸다(넘겨받지 못할 때). */
  | { readonly type: "resend-new"; readonly request: string }
  /** 로그인한 사람의 토큰에 로그인 확인 표시가 없다. 걸린 질문은 답할 수 없는 질문이 된다. */
  | { readonly type: "login-unmarked" }
  /** 결정을 보낸다. 두 버튼과 사유 칸이 막힌다. */
  | { readonly type: "deciding"; readonly decision: Decision["decision"] }
  /** 결정이 받아들여지지 않아 다시 결정을 받는다. 까닭이 없으면(429) 알림 없이 돌아온다. */
  | { readonly type: "decision-refused"; readonly notice: DecisionNotice | null }
  /** 결정이 두 번 404 였다. */
  | { readonly type: "expired" }
  /** 시작이나 이어 가기의 응답이 시작 항목 전에 끝났다. 거절 표의 500 행이다. */
  | { readonly type: "ended" }
  /** 실행이 받아들여지지 않았다. 상태 코드이고 응답 전의 네트워크 실패면 null 이다. */
  | { readonly type: "rejected"; readonly status: number | null }
  /** 토큰을 받지 못했다. 요청을 보내지 않는다. */
  | { readonly type: "no-token" }
  /** 사이트가 거절(`denied`)로 답해 질문을 보내지 못했다. 그 질문을 대화에서 뺀다. 입력창에 돌려주는 것은 부르는 쪽이다. */
  | { readonly type: "withdrawn" }
  /**
   * 이어 가기가 두 번 404 였다. 화면과 기억을 비우고 도는 교환 하나만 남긴다. 그 요청은 시작으로 다시 간다(ADR 0024
   * 이력 2026-10-23).
   */
  | { readonly type: "restarted" }
  /**
   * 요청을 보내려 받은 토큰의 묶음이 앞 사람의 것과 다르거나, 로그인한 사람이 로그아웃한 것이다(lib/owner). 앞 대화를 비우고
   * 도는 교환 하나만 남긴다. 그 요청은 새 대화의 시작으로 간다. 앞 대화를 잇지 않으므로 다시 시작했다는 알림은 세우지
   * 않는다.
   */
  | { readonly type: "switched" }
  /** 구독이 두 번 404 였다. 화면을 비우고 정보 알림만 남긴다. 다시 보낼 요청은 없다. */
  | { readonly type: "vanished" }
  /** 다시 잇기를 멈췄다. 처리하지 못한 구독의 거절이 세 번 거듭됐다. */
  | { readonly type: "lost" }
  /** 저장에서 되돌린 대화로 바꾼다(lib/storage 의 `conversationOf`). 저장에 들지 않는 새 질문은 남긴다(`restoredOver`). */
  | { readonly type: "restored"; readonly conversation: Conversation }
  /** 로그인한 사람의 대화로 넘겨받는다(`takenOver`). */
  | { readonly type: "taken-over"; readonly wire: Wire }
  /** 새 대화. */
  | { readonly type: "reset" };

export const INITIAL: Conversation = {
  exchanges: [],
  continueFrom: null,
  reattach: null,
  announcements: [],
  nextId: 0,
  errorStreak: 0,
  restarted: false,
};

/** 첫 글자가 설 때 한 번 읽는 글. */
const WRITING_ANNOUNCEMENT = "답을 쓰고 있습니다";

/** 이만큼째 거듭된 처리하지 못한 거절에 "새 대화"를 단다. */
const OFFER_NEW_AT = 3;

/** 대화가 어디에 있는가. 마지막 교환으로 가른다. */
export type Phase = "idle" | "running" | "paused";

export function phaseOf(conversation: Conversation): Phase {
  const last = conversation.exchanges.at(-1);
  if (last === undefined) {
    return "idle";
  }
  if (last.outcome === null) {
    return "running";
  }
  return last.outcome.kind === "paused" ? "paused" : "idle";
}

type Waiting = Extract<ApprovalState, { kind: "waiting" }>;

/** 마지막 단계가 결정을 기다리는 승인 묻기면 그것. */
function waitingStep(exchange: Exchange): (ApprovalStep & { readonly state: Waiting }) | null {
  const step = exchange.steps.at(-1);
  if (step?.kind !== "approval") {
    return null;
  }
  const { state } = step;
  return state.kind === "waiting" ? { ...step, state } : null;
}

/** 결정을 기다리는 승인 묻기. 대화가 멈춰 있지 않으면 null 이다. */
export function waitingApproval(
  conversation: Conversation,
): (Approval & { readonly state: Waiting }) | null {
  const last = conversation.exchanges.at(-1);
  return last?.outcome?.kind === "paused" ? waitingStep(last) : null;
}

/** 진행 표시의 이름표. */
export function progressLabel(exchange: Exchange): string {
  const first = exchange.calling[0];
  return first === undefined ? "요청을 처리하고 있습니다." : `${first} 부르는 중`;
}

export function reduce(state: Conversation, action: Action): Conversation {
  switch (action.type) {
    case "reset":
      return INITIAL;
    case "restored":
      return restoredOver(state, action.conversation);
    case "taken-over":
      return takenOver(state, action.wire);
    case "vanished":
      return { ...INITIAL, nextId: state.nextId, restarted: true };
    case "lost":
      return settle(state, { kind: "lost" });
    case "sent": {
      // 다음 질문을 보내면 앞의 답은 남은 글까지 바로 보인다(명세 "글을 풀어 보이는 빠르기"의 바로 보이는 때).
      const exchanges = state.exchanges.map((exchange): Exchange => ({
        ...exchange,
        revealOutput: undefined,
        login: exchange.login === "waiting" ? "passed" : exchange.login,
      }));
      return {
        ...state,
        exchanges: [...exchanges, started(state.nextId, action.request)],
        nextId: state.nextId + 1,
      };
    }
    case "resend":
      return resendPending(state);
    case "resend-new":
      return announce(
        {
          ...INITIAL,
          exchanges: [{ ...started(state.nextId, action.request), login: "resent" }],
          announcements: state.announcements,
          nextId: state.nextId + 1,
        },
        "note",
        RESENT_AFTER_LOGIN,
      );
    case "login-unmarked":
      return unmarkPending(state);
    case "no-token":
      return settle(state, { kind: "unauthorized" });
    case "withdrawn":
      return withdraw(state);
    case "restarted":
    case "switched": {
      const running = state.exchanges.at(-1);
      if (running?.outcome !== null) {
        return state;
      }
      return {
        ...INITIAL,
        exchanges: [running],
        nextId: state.nextId,
        restarted: action.type === "restarted",
      };
    }
    case "rejected":
      switch (action.status) {
        case 401:
          return settle(state, { kind: "unauthorized" });
        case 404:
          return settle(state, { kind: "not-found" });
        case 409:
          return settle(state, { kind: "unavailable" });
        // 요청을 입력창으로 되돌리므로 대화에서 뺀다. 되돌리는 것은 부르는 쪽이다.
        case 422:
        case 429:
          return withdraw(state);
        default:
          return settleError(state);
      }
    case "ended":
      return settleError(state);
    case "writing":
      return applyPiece(state, action.piece);
    case "item":
      return action.item.type === "decided"
        ? applyDecided(state, action.item)
        : applyItem(state, action.id, action.item, action.branch);
    case "deciding":
      return updateWaiting(state, (waiting) => ({
        ...waiting,
        sending: action.decision,
        notice: null,
      }));
    case "decision-refused":
      return updateWaiting(state, (waiting) => ({
        ...waiting,
        sending: null,
        notice: action.notice,
      }));
    case "expired": {
      const next = updateWaiting(state, () => ({ kind: "expired" }), { kind: "expired" });
      return next === state ? state : { ...next, reattach: null };
    }
  }
}

/** 방금 보낸 질문의 도는 교환. */
function started(id: number, request: string): Exchange {
  return {
    id,
    request,
    runId: null,
    calling: [],
    steps: [],
    draft: null,
    draftNo: 0,
    outcome: null,
  };
}

/**
 * 로그인을 기다리는 걸린 질문(step-up-login 명세 "같은 질문을 다시 보내기"). 마지막 교환이 `waiting` 이고 다시 보낼 글이 있을
 * 때만이다. 없으면 null 이다. 화면의 대화와 저장한 대화가 같은 칸을 쓴다.
 */
export function pendingQuestionOf(conversation: {
  readonly exchanges: readonly Pick<Exchange, "request" | "login">[];
}): string | null {
  const last = conversation.exchanges.at(-1);
  return last?.login === "waiting" && last.request !== "" ? last.request : null;
}

/** 걸린 질문의 교환을 `update` 한 것으로 바꾸고 `spoken` 을 읽게 한다. 마지막 교환이 걸린 질문이 아니면 그대로다. */
function updatePending(
  state: Conversation,
  update: (pending: Exchange) => Exchange,
  spoken: string,
): Conversation {
  const last = state.exchanges.at(-1);
  if (last?.login !== "waiting") {
    return state;
  }
  const next = { ...state, exchanges: [...state.exchanges.slice(0, -1), update(last)] };
  return announce(next, "note", spoken);
}

/** 걸린 질문을 다시 보낸다. 교환을 새로 시작해 앞서 굳은 글과 도구 줄도 지운다. */
function resendPending(state: Conversation): Conversation {
  return updatePending(
    state,
    (pending) => ({ ...started(pending.id, pending.request), login: "resent" }),
    RESENT_AFTER_LOGIN,
  );
}

function unmarkPending(state: Conversation): Conversation {
  return updatePending(state, (pending) => ({ ...pending, login: undefined }), UNANSWERABLE_TITLE);
}

/**
 * 로그인 요구로 끝난 교환에 표시를 달고 읽을 글을 더한다. 다시 보낸 교환은 표시를 바꾸지 않는다. 로그인하라는 말을 되풀이하지
 * 않기 위해서다. 다시 보낼 글이 없으면 지나간 것으로 둔다. 갈래 `resend` 는 안내를 읽지 않는다. 곧바로 다시 보낸다.
 */
function markLogin(state: Conversation, branch: LoginBranch): Conversation {
  const last = state.exchanges.at(-1);
  if (last === undefined || last.login === "resent" || branch === "unanswerable") {
    return announce(state, "note", UNANSWERABLE_TITLE);
  }
  const mark: LoginMark = last.request === "" ? "passed" : "waiting";
  const marked: Conversation = {
    ...state,
    exchanges: [...state.exchanges.slice(0, -1), { ...last, login: mark }],
  };
  if (mark === "passed") {
    return announce(marked, "note", LOGIN_NOTICE_TITLE);
  }
  return branch === "wait"
    ? announce(announce(marked, "note", LOGIN_NOTICE_TITLE), "note", LOGIN_NOTICE_BODY)
    : marked;
}

/**
 * 화면의 대화를 저장에서 되돌린 것으로 바꾼다. 화면의 마지막 질문이 실행이 서기 전이라 저장에 들지 않고, 아직 보내지
 * 않았거나 로그인해서 끊은 것이면 남긴다. 되돌린 대화에 다시 붙을 실행이 있으면 남기지 않는다. 뒤에 붙이면 그 실행의
 * 항목이 갈 자리가 없다.
 */
function restoredOver(state: Conversation, conversation: Conversation): Conversation {
  const pending = state.exchanges.at(-1);
  const unsaved = pending?.runId === null && (pending.outcome === null || pending.login === "cut");
  if (pending === undefined || !unsaved || conversation.reattach !== null) {
    return conversation;
  }
  return {
    ...conversation,
    exchanges: [...conversation.exchanges, { ...pending, id: conversation.nextId }],
    nextId: conversation.nextId + 1,
  };
}

/** 넘겨받는 순간에 서버에 보낸 요청(질문, 결정, 구독)이 있는가. */
export type Wire = "sent" | "unsent";

/**
 * 대화를 넘겨받을 때 익명 주체의 실행에 매인 교환을 닫는다(step-up-login 명세 "위젯의 대화 넘겨받기와 열린 스트림 닫기"의
 * "그때 하던 일"). 서버의 실행은 익명 주체의 것이라 로그인한 사람은 그 답을 받을 수도 결정할 수도 없어, 다시 붙을 실행도
 * 비운다. `wire` 는 지금 서버에 보낸 요청이 있는지다.
 *
 * - 도는 교환은 실행이 섰거나 질문을 보냈으면 끊은 답(`cut`)으로 닫는다. 아직 보내지 않은 질문은 그대로 두어 새 토큰으로
 *   보낸다.
 * - 승인을 기다리는 교환은 결정을 보냈거나 부른 도구의 줄이 있으면 `cut` 이고, 아니면 표시 없는 끝내지 못함이다. 굳은 글만
 *   있는 것은 세지 않는다. 승인 묻기는 더 받을 수 없게 된다.
 * - 다시 붙으려던 교환(다시 붙을 실행이 `lost` 나 `unauthorized` 로 남은 것)도 `cut` 이다.
 */
export function takenOver(state: Conversation, wire: Wire): Conversation {
  const exchanges = state.exchanges.map((exchange) =>
    closedForTakeover(exchange, { wire, reattach: state.reattach }),
  );
  return { ...state, exchanges, reattach: null };
}

function closedForTakeover(
  exchange: Exchange,
  { wire, reattach }: { readonly wire: Wire; readonly reattach: string | null },
): Exchange {
  const { outcome, runId } = exchange;
  if (outcome === null) {
    return runId === null && wire === "unsent" ? exchange : cutShort(exchange);
  }
  if (outcome.kind === "paused") {
    return closedPause(exchange, wire);
  }
  const reattaching = outcome.kind === "lost" || outcome.kind === "unauthorized";
  return reattaching && runId !== null && runId === reattach ? cutShort(exchange) : exchange;
}

function cutShort(exchange: Exchange): Exchange {
  return {
    ...exchange,
    calling: [],
    draft: null,
    outcome: { kind: "unfinished", runId: exchange.runId },
    login: "cut",
  };
}

function closedPause(exchange: Exchange, wire: Wire): Exchange {
  const approval = waitingStep(exchange);
  if (approval === null) {
    return exchange;
  }
  const mayHaveRun =
    (approval.state.sending !== null && wire === "sent") ||
    exchange.steps.some((step) => step.kind === "tool");
  const closed: Exchange = {
    ...exchange,
    calling: [],
    steps: [...exchange.steps.slice(0, -1), { ...approval, state: { kind: "expired" } }],
    outcome: { kind: "unfinished", runId: exchange.runId },
  };
  return mayHaveRun ? { ...closed, login: "cut" } : closed;
}

/**
 * 멈춘 교환에서 결정을 기다리는 승인 묻기를 바꾼다. 결말을 주면 교환의 결말도 그것으로 바꾼다. 결정을 기다리는 것이
 * 없으면 그대로다.
 */
function updateWaiting(
  state: Conversation,
  update: (waiting: Waiting) => ApprovalState,
  outcome: Outcome | null = { kind: "paused" },
): Conversation {
  const exchange = state.exchanges.at(-1);
  if (exchange?.outcome?.kind !== "paused") {
    return state;
  }
  const approval = waitingStep(exchange);
  if (approval === null) {
    return state;
  }
  const replaced: Exchange = {
    ...exchange,
    steps: [...exchange.steps.slice(0, -1), { ...approval, state: update(approval.state) }],
    outcome,
  };
  return { ...state, exchanges: [...state.exchanges.slice(0, -1), replaced] };
}

/** 결정 항목. 기다리던 승인 묻기에 결정을 적고 실행이 다시 돈다. 그 뒤의 항목은 같은 교환에 붙는다. */
function applyDecided(
  state: Conversation,
  item: Extract<EndUserItem, { type: "decided" }>,
): Conversation {
  return updateWaiting(
    state,
    () =>
      item.decision === "approve"
        ? { kind: "approved" }
        : { kind: "denied", reason: item.reason ?? "" },
    null,
  );
}

/** 도는 교환을 대화에서 뺀다. */
function withdraw(state: Conversation): Conversation {
  if (state.exchanges.at(-1)?.outcome !== null) {
    return state;
  }
  return { ...state, exchanges: state.exchanges.slice(0, -1) };
}

/** 처리하지 못한 것으로 끝낸다. 셈을 하나 올리고, 세 번째로 거듭된 것이면 "새 대화"를 단다. */
function settleError(state: Conversation): Conversation {
  if (state.exchanges.at(-1)?.outcome !== null) {
    return state;
  }
  const errorStreak = state.errorStreak + 1;
  return {
    ...settle(state, { kind: "error", offerNew: errorStreak >= OFFER_NEW_AT }),
    errorStreak,
  };
}

/** 도는 교환에 결말을 준다. 쓰고 있던 글은 지우고 단계는 남긴다. 이미 결말이 있으면 그대로다. */
function settle(state: Conversation, outcome: Outcome): Conversation {
  return updateRunning(state, (exchange) => ({ ...exchange, calling: [], draft: null, outcome }));
}

function updateRunning(
  state: Conversation,
  update: (exchange: Exchange) => Exchange,
): Conversation {
  const last = state.exchanges.at(-1);
  if (last?.outcome !== null) {
    return state;
  }
  return { ...state, exchanges: [...state.exchanges.slice(0, -1), update(last)] };
}

/** 글을 단계로 굳히고 쓰고 있는 글을 비운다. 빈 글이면 그대로다. */
function withText(exchange: Exchange, text: string): Exchange {
  if (text === "") {
    return exchange;
  }
  return {
    ...exchange,
    steps: [...exchange.steps, { kind: "text", text }],
    draft: null,
    draftNo: exchange.draftNo + 1,
  };
}

type Piece = Pick<Writing, "part" | "text">;

/** 조각 하나를 더한 교환(answer-streaming 명세 "조각 메시지"). */
function pieced(exchange: Exchange, { part, text }: Piece): Exchange {
  const { draft } = exchange;
  const drafted = (next: string, reveal: Draft["reveal"]): Draft | null =>
    next === "" ? null : { text: next, complete: false, reveal };
  switch (part) {
    case "start":
      return {
        ...exchange,
        draft: drafted(text, "gradual"),
        draftNo: exchange.draftNo + 1,
      };
    case "more":
      return { ...exchange, draft: drafted((draft?.text ?? "") + text, "gradual") };
    // 다시 연결해 받은 지금까지의 글이다. 들고 있던 것과 같으면 다 쓴 글이라는 표시를 지키고, 비었으면 버려진 글이라 지운다.
    case "so_far":
      return draft?.text === text
        ? { ...exchange, draft: { ...draft, reveal: "immediate" } }
        : { ...exchange, draft: drafted(text, "immediate") };
  }
}

/** 첫 글자가 섰으면 실행마다 한 번 "답을 쓰고 있습니다"를 읽게 한다. */
function announceWriting(state: Conversation): Conversation {
  const exchange = state.exchanges.at(-1);
  if (exchange === undefined || exchange.draft === null || exchange.heard === true) {
    return state;
  }
  const exchanges: readonly Exchange[] = [
    ...state.exchanges.slice(0, -1),
    { ...exchange, heard: true },
  ];
  return announce({ ...state, exchanges }, "note", WRITING_ANNOUNCEMENT);
}

function applyPiece(state: Conversation, piece: Piece): Conversation {
  return announceWriting(updateRunning(state, (exchange) => pieced(exchange, piece)));
}

function applyItem(
  state: Conversation,
  id: number,
  item: EndUserItem,
  branch: LoginBranch = "unanswerable",
): Conversation {
  const running = state.exchanges.at(-1);
  if (running?.outcome !== null) {
    return state;
  }
  switch (item.type) {
    case "started":
      return {
        ...updateRunning(state, (exchange) => ({ ...exchange, runId: item.run_id })),
        reattach: item.run_id,
      };
    case "calling": {
      // 옛 판의 서버는 이 칸을 싣지 않는다. 없는 칸은 null 과 같이 읽는다.
      const interim = typeof item.interim_text === "string" ? item.interim_text : "";
      const next = updateRunning(state, (exchange) => ({
        ...withText(exchange, interim),
        calling: [...exchange.calling, ...item.tools],
      }));
      return interim === "" ? next : announce(next, "output", interim);
    }
    case "progress": {
      const step: ToolStep = { kind: "tool", tool: item.tool, state: item.ok ? "ok" : "failed" };
      const next = updateRunning(state, (exchange) => ({
        ...exchange,
        calling: withoutFirst(exchange.calling, item.tool),
        steps: [...exchange.steps, step],
      }));
      return announce(next, "note", `${item.tool} ${item.ok ? "성공" : "실패"}`);
    }
    // 결정 항목은 멈춘 교환에 온다(applyDecided). 도는 교환에 온 것은 아무것도 바꾸지 않는다.
    case "decided":
      return state;
    // 모델이 도구 없이 쓴 글. 쓰고 있는 글을 이 글로 맞추고 다 쓴 글로 적어 둔다. 답은 결말의 출력이다.
    case "written":
      return announceWriting(
        updateRunning(state, (exchange) => ({
          ...exchange,
          draft:
            item.text === ""
              ? null
              : { text: item.text, complete: true, reveal: exchange.draft?.reveal ?? "gradual" },
        })),
      );
    case "paused": {
      const approval: ApprovalStep = {
        kind: "approval",
        pauseId: id,
        tool: item.tool,
        args: argsText(item.args),
        state: { kind: "waiting", sending: null, notice: null },
      };
      // 다 쓴 글만 카드 위에 굳힌다. 덜 온 글은 새로 고치면 남지 않아 지운다.
      const complete = running.draft?.complete === true ? running.draft.text : "";
      // 부르는 중인 도구의 줄은 비우지 않는다. 승인하면 그 도구가 불려 이름표가 그 이름이다(화면 디자인 mk-approval).
      const next = updateRunning(state, (exchange) => {
        const before = withText(exchange, complete);
        return {
          ...before,
          steps: [...before.steps, approval],
          draft: null,
          outcome: { kind: "paused" },
        };
      });
      const spoken = complete === "" ? next : announce(next, "output", complete);
      return announce(spoken, "note", `승인이 필요합니다: ${item.tool}`);
    }
    // 결말을 받은 요청이 오면 처리하지 못한 거절의 셈이 처음으로 돌아간다.
    case "finished": {
      const outcome: Outcome = { kind: "finished", output: item.output };
      const next: Conversation = {
        ...updateRunning(state, (exchange) => ({
          ...exchange,
          calling: [],
          draft: null,
          revealOutput: true,
          outcome,
        })),
        continueFrom: running.runId ?? state.continueFrom,
        reattach: null,
        errorStreak: 0,
      };
      return item.output === "" ? next : announce(next, "output", item.output);
    }
    case "failed": {
      const outcome: Outcome = { kind: "failed", cause: item.cause, runId: item.run_id };
      const next = { ...settle(state, outcome), reattach: null, errorStreak: 0 };
      // 실패 알림은 `role="alert"` 로 스스로 읽히지만 로그인 요구의 안내는 live 영역이 아니라 여기서 한 번 읽는다.
      return endedForLogin(outcome) ? markLogin(next, branch) : next;
    }
    case "unfinished":
      return {
        ...settle(state, { kind: "unfinished", runId: running.runId }),
        reattach: null,
        errorStreak: 0,
      };
  }
}

function withoutFirst(names: readonly string[], name: string): readonly string[] {
  const at = names.indexOf(name);
  return at === -1 ? names : [...names.slice(0, at), ...names.slice(at + 1)];
}

function announce(state: Conversation, kind: Announcement["kind"], text: string): Conversation {
  return { ...state, announcements: [...state.announcements, { kind, text }] };
}
