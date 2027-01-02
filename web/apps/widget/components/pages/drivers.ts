// 대화를 모는 비동기 일(web-widget 명세 "요청이 거절될 때", "재접속", "저장"). 시작·이어 가기(`run`), 결정(`decide`),
// 결정의 409 뒤 따라가기, 다시 잇기(`reconnect`), 저장한 대화 되돌리기(`restore`)가 같은 뼈대를 나눠 쓴다.
//
// 1. 임베드가 준 길(lib/connection)로 토큰을 받아 대화의 주인과 견준다(`authorize`). 든 토큰이 끝나지 않았으면
//    그것을 다시 쓰고 아니면 사이트에 묻는다. 풀지 못한 토큰은 받지 못한 토큰과 같다. 사람이 바뀌었거나 로그아웃한 것이면
//    (패키지 lib/owner) 앞 대화를 비우고, 로그인해서 넘겨받을 수 있으면 대화를 남긴 채 익명 주체의 실행에 매인 교환을
//    닫는다. 아직 보내지 않은 질문은 새 토큰으로 보내고, 결정과 다시 잇기는 하지 않는다. 요청은 그 길의 기준 주소로 보낸다.
// 2. 요청 하나를 연다(`open`). 다시 쓴 토큰이 401 이면 든 것을 버리고 한 번 새로 물어 같은 요청을 다시 보낸다. 그 밖의
//    거절은 상태 코드를 lib/rejection 의 걸음으로 옮겨 밟는다.
// 3. 받아들여지면 스트림을 끝까지 넘긴다(`pump`). 닫히거나 읽다 끊기거나 45초 동안 아무것도 오지 않으면 돌아온다.
// 4. 그 실행에서 마지막으로 받은 항목으로 갈라(패키지 lib/reconnect), 결말 전에 끊겼으면 다시 잇는다.
//
// 일 하나는 `Session` 하나를 받는다. 새 요청, 새 대화, 위젯이 걷히는 것이 그 신호를 끊고, 끊은 뒤에 온 결과는 부르는
// 쪽(useConversation)이 버린다.

import {
  carriesPending,
  conversationOf,
  endingOf,
  lacksLoginMark,
  MISSING_LOGIN_MARK,
  pendingQuestionOf,
  takenOverSaved,
  tokenIdentity,
  reconnectDelay,
  SILENCE_MS,
  startWait,
  type Action,
  type ConversationChange,
  type Identity,
  type Owner,
  type Reconnect,
  type Restore,
  type Saved,
} from "@agent-os/widget-ui";
import { flushSync } from "react-dom";
import {
  RunRejected,
  sendDecision,
  sendRun,
  subscribeRun,
  type DecisionBody,
  type EndUserFrame,
  type EndUserItem,
} from "../../api/runs";
import type { Connection } from "../../lib/connection";
import type { Used } from "../../lib/keeper";
import {
  decisionStep,
  ERRORS_UNTIL_LOST,
  followNotice,
  NOT_FOUND_RETRY_MS,
  runStep,
  subscriptionStep,
} from "../../lib/rejection";

type Frames = AsyncGenerator<EndUserFrame, void, undefined>;

/** 일 하나가 대화와 화면에 닿는 길. 끊긴 뒤의 부름은 아무것도 바꾸지 않는다. */
export interface Session {
  /** 최종 사용자 경로에 닿는 길. 토큰을 받고 요청을 보낸다. */
  readonly connection: Connection;
  readonly signal: AbortSignal;
  readonly dispatch: (action: Action) => void;
  /**
   * 받은 토큰이 앞의 대화를 남기는지, 비우는지(사람이 바뀌었거나 로그아웃했다), 넘겨받는지(로그인했다). 아무것도 바꾸지
   * 않는다.
   */
  readonly changeFor: (identity: Identity) => ConversationChange;
  /** 받은 토큰으로 든 주인을 옮긴다. */
  readonly take: (identity: Identity) => void;
  /**
   * 질문을 보내려고 받은 토큰이 대화를 넘겨받는 것인데 다른 페이지나 위젯이 저장을 바꿨으면, 다시 그릴 대화에서 그 질문이
   * 이어 갈 실행이다. 바뀌지 않았으면 null 이다. 아무것도 바꾸지 않는다.
   */
  readonly redrawnTarget: (identity: Identity) => { readonly continueFrom: string | null } | null;
  /**
   * 질문을 보내려고 받은 토큰이 대화를 넘겨받는 것이다. 앞 대화를 로그인한 사람의 것으로 넘겨받고 그 질문은 남긴다. 저장이
   * 바뀌었으면 저장한 대화로 다시 그린다.
   */
  readonly takeOverForQuestion: (identity: Identity) => void;
  /** 되살리다가 비운 대화의 걸린 질문을 새 대화의 첫 질문으로 다시 보낸다(step-up-login 명세 "넘겨받지 못하면"). */
  readonly carry: (request: string) => void;
  /** 결정이나 다시 잇기를 하려고 받은 토큰이 대화를 넘겨받는 것이다. 그 일을 끊고 대화를 넘겨받는다. */
  readonly takeOverAndStop: (identity: Identity) => void;
  /** 요청(질문, 결정, 구독)을 서버에 보낸다. 넘겨받을 때 닫는 모양을 가른다. */
  readonly requestSent: () => void;
  /** 보낸 요청이 거절됐다. 다시 보내기 전까지는 보내지 않은 것이다. */
  readonly requestRefused: () => void;
  /**
   * 저장한 대화의 주인을 든다. 다음 견주기는 이것과 한다. `null` 이면 든 것을 놓고 그 대화를 되살리지 못한 것으로 기억해,
   * 다음 토큰에 다시 되살린다(저장 효과가 주인이 없으면 저장하지 않는다).
   */
  readonly hold: (owner: Owner | null) => void;
  /** 입력창 위 재접속 띠를 세우거나(값) 걷는다(null). */
  readonly reconnecting: (reconnect: Reconnect | null) => void;
  /** 앞 사람의 대화다. 열린 일을 끊고 저장과 화면을 비운다. */
  readonly forget: () => void;
  /** 사이트가 `signed-out` 으로 답했다. 열린 일을 끊고 대화와 입력창의 글과 저장을 비우며 든 주체를 버린다. */
  readonly signedOut: () => void;
}

/**
 * 토큰을 받지 못한 까닭. `signed-out`, `denied`, `expired` 는 사이트가 상태로 답한 것이라 로그인 화면이 그 답을 그린다.
 * `no-opener` 는 URL 방식의 창이 물을 곳을 잃은 것이라 화면이 문장을 보이고 알림은 더하지 않는다. 그 밖(없음, 읽지 못함,
 * `notice-required` 등)은 `unreadable` 이고 지금처럼 알림이다.
 */
type NoTokenBecause = "unreadable" | "signed-out" | "denied" | "expired" | "no-opener";

/**
 * 실행이 서지 않은 채 질문이 막힌 까닭(widget-login-state 명세 "되돌려 놓는 규칙"). 서버가 거절했거나(`RunRejected` 의 401,
 * 422, 429) 요청을 보내지 못했다(`denied`, `expired`, `unreadable`). 부르는 쪽이 질문을 입력창에 되돌린다.
 */
export type Refusal = RunRejected | "denied" | "expired" | "unreadable";

type Authorized =
  | {
      readonly kind: "token";
      readonly token: string;
      readonly identity: Identity;
      /** 앞의 대화를 남기는지, 비우는지, 넘겨받는지. */
      readonly conversation: ConversationChange;
      /** 이 요청을 위해(또는 이 요청이 기다린 물음으로) 방금 받은 토큰이다. 든 것을 다시 쓴 것이 아니다. */
      readonly fresh: boolean;
    }
  | {
      readonly kind: "no-token";
      readonly because: NoTokenBecause;
    }
  | { readonly kind: "aborted" };

/**
 * 임베드가 준 길로 토큰을 받아 대화의 주인과 견주고(`changeFor`), 토큰을 받았으면 주인을 옮긴다(`take`). 다음 견주기는
 * 옮긴 주인과 한다. 견주기만 하는 질의가 아니라 옮기는 것까지 하는 명령이다. 넘겨받는 토큰이면 여기서는 옮기지 않고, 부른
 * 쪽이 하던 일에 맞춰 넘겨받는다(`takeOverForQuestion`, `takeOverAndStop`, 되돌리기). 토큰을 받지 못했거나 끊겼으면 앞서
 * 든 주인이 그대로 남는다. 든 토큰이 끝나지 않았으면 그것을 다시 쓴다.
 */
async function authorize(session: Session): Promise<Authorized> {
  return settle(session, await session.connection.token());
}

/** 다시 쓴 토큰이 401 을 받은 뒤의 `authorize`. 든 것을 버리고 새로 물어 받는다. */
async function reauthorize(session: Session): Promise<Authorized> {
  return settle(session, { answer: await session.connection.renew(), fresh: true });
}

function settle(session: Session, used: Used): Authorized {
  if (session.signal.aborted) {
    return { kind: "aborted" };
  }
  const { answer } = used;
  // 토큰이 아닌 답은 받지 못한 토큰과 같게 다룬다(상태 답의 화면은 로그인 상태 화면이 그리고, 읽지 못한 답의 기록은 답을
  // 읽는 자리가 남겼다). `signed-out` 과 `denied` 는 `because` 로 가려, 부르는 길이 알림 대신 로그인 화면으로 이어 가게 한다.
  // `notice-required` 의 덮개는 keeper 의 관찰자가 세우고, 이 길은 그 답도 같은 받지 못한 토큰으로 돌려준다.
  const identity = tokenIdentity(answer);
  if (answer.kind !== "token" || identity === null) {
    const because =
      answer.kind === "signed-out" ||
      answer.kind === "denied" ||
      answer.kind === "expired" ||
      answer.kind === "no-opener"
        ? answer.kind
        : "unreadable";
    return { kind: "no-token", because };
  }
  const conversation = session.changeFor(identity);
  if (conversation !== "takes-over") {
    session.take(identity);
  }
  return { kind: "token", token: answer.token, identity, conversation, fresh: used.fresh };
}

/**
 * 결정, 따라가기, 다시 잇기를 하려고 받은 토큰이 앞의 대화를 그대로 두지 않을 때(`keeps` 가 아닐 때) 그 일 대신 대화를
 * 정리한다. 앞 사람의 것이면 비우고, 넘겨받는 것이면 넘겨받는다. 부른 쪽은 멈춘다.
 */
function closeInstead(
  session: Session,
  authorized: { readonly identity: Identity; readonly conversation: ConversationChange },
): void {
  if (authorized.conversation === "takes-over") {
    session.takeOverAndStop(authorized.identity);
  } else {
    session.forget();
  }
}

/** 결정과 따라가기가 토큰을 받지 못했다. 사이트가 `signed-out` 으로 답했으면 로그인 화면이 대신하고, 아니면 알림이다. */
function refuseDecision(session: Session, because: NoTokenBecause): void {
  if (because === "signed-out") {
    session.signedOut();
  } else if (because === "no-opener") {
    // 문장이 까닭을 말한다. 카드의 버튼은 다시 열려 결정을 보낼 수 있는 것처럼 보이지만 입력 자리는 이미 막혔다.
    session.dispatch({ type: "decision-refused", notice: null });
  } else {
    session.dispatch({ type: "decision-refused", notice: "unauthorized" });
  }
}

/**
 * 다시 쓴 토큰이 401 을 받았다. 방금 받은 토큰의 401 이 아니면 든 것을 버리고 한 번 새로 물어 같은 요청을 다시 보낸다
 * (widget-login-state 명세 "묻는 때가 겹칠 때와 401"). 다시 보낸 요청의 401 은 새로 받은 토큰의 것이라 여기 오지 않는다.
 */
function renewable(status: number | null, authorized: { readonly fresh: boolean }): boolean {
  return status === 401 && !authorized.fresh;
}

type Opened =
  | {
      readonly kind: "accepted";
      /** 스트림을 끝까지 넘긴다(`pump`). */
      readonly read: (onFrame: (frame: EndUserFrame) => void) => Promise<void>;
    }
  | { readonly kind: "rejected"; readonly rejected: RunRejected };

/**
 * 요청 하나를 연다. 연결은 일의 신호에 묶인 제 신호로 끊는다. 45초 무응답은 그 연결만 끊어야 하기 때문이다. 응답 전의
 * 네트워크 실패와 끊어서 난 에러는 상태 코드 없는 거절이다.
 */
async function open(
  signal: AbortSignal,
  send: (signal: AbortSignal) => Promise<Frames>,
): Promise<Opened> {
  const cut = new AbortController();
  const abort = () => {
    cut.abort();
  };
  signal.addEventListener("abort", abort, { once: true });
  const release = () => {
    signal.removeEventListener("abort", abort);
  };
  let frames: Frames;
  try {
    frames = await send(cut.signal);
  } catch (error) {
    release();
    return {
      kind: "rejected",
      rejected:
        error instanceof RunRejected ? error : new RunRejected(null, undefined, { cause: error }),
    };
  }
  return {
    kind: "accepted",
    read: async (onFrame) => {
      try {
        await pump(frames, cut, onFrame);
      } finally {
        release();
      }
    },
  };
}

/** `ms` 가 지나면 풀리는 약속과 그 타이머를 거두는 함수. */
function deadline(ms: number): { readonly passed: Promise<"silent">; readonly clear: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const passed = new Promise<"silent">((resolve) => {
    timer = setTimeout(() => {
      resolve("silent");
    }, ms);
  });
  return {
    passed,
    clear: () => {
      clearTimeout(timer);
    },
  };
}

/**
 * 스트림을 끝까지 넘긴다. 닫히거나 읽다 끊기면 돌아오고, 45초 동안 프레임도 keepalive 도 오지 않으면 연결을 끊고 돌아온다.
 * 반복자의 `return()` 은 기다리는 중인 `next()` 를 풀지 못해, 끊긴 것과 45초를 다음 프레임과 겨뤄 안다.
 *
 * 45초가 지났을 때 타이머 콜백이 아니라 겨룸의 이어짐에서 끊는다. 화면 동작 시험의 가짜 네트워크(MSW 인터셉터) 위에서
 * 응답을 읽던 fetch 를 타이머 콜백 안에서 끊으면 Node 의 fetch(undici)가 단언(`assert(!this.aborted)`)에 걸렸고, 뒤의
 * 테스트가 같은 출처로 보낸 요청이 실패했다. 마이크로태스크 안에서 끊으면 둘 다 나지 않았고, 망가진 것이 MSW 가 아니라
 * undici 의 연결이라는 것도 갈랐다(.scratch/web-widget/probes/msw_abort_order.mjs 가 쟀다). 가짜 소켓이 타이머 콜백에서
 * 끊기면 close 를 error 보다 먼저 낸다는 까닭은 인터셉터의 소스를 읽은 어림이고 재지 않았다.
 */
async function pump(
  frames: Frames,
  cut: AbortController,
  onFrame: (frame: EndUserFrame) => void,
): Promise<void> {
  const stopped = new Promise<"stopped">((resolve) => {
    if (cut.signal.aborted) {
      resolve("stopped");
      return;
    }
    cut.signal.addEventListener(
      "abort",
      () => {
        resolve("stopped");
      },
      { once: true },
    );
  });
  try {
    for (;;) {
      const silence = deadline(SILENCE_MS);
      const next = await Promise.race([frames.next(), stopped, silence.passed]).finally(
        silence.clear,
      );
      if (next === "silent") {
        cut.abort();
        return;
      }
      if (next === "stopped" || next.done === true) {
        return;
      }
      onFrame(next.value);
    }
  } catch {
    // 읽다 끊긴 것도 닫힌 것과 같다. 마지막 항목으로 가르는 것은 부르는 쪽이다.
  }
}

/**
 * 한 실행에서 받은 것. 이번 응답에서 받았든 앞 응답에서 받았든 같은 실행이면 이어 센다. 읽기(`take`)는 항목을 대화에
 * 넘기고 여기 적기만 하며, 무엇을 받았는지는 부르는 쪽이 필드로 묻는다.
 */
class Received {
  /** `started` 가 준 실행 식별자. 시작·이어 가기에서는 그것이 오기 전에 null 이다. */
  runId: string | null;
  /** 마지막으로 받은 프레임의 `id`. 다시 이을 때의 `Last-Event-ID` 다. */
  lastId: number | null;
  /** 마지막으로 받은 항목의 종류. 끊김을 이것으로 가른다. */
  last: EndUserItem["type"] | null;
  /** 받은 항목의 수. 조각은 세지 않는다. */
  count = 0;
  /** 새로 쓴 글의 조각(`start`·`more`)의 수. 다시 연결해 받은 `so_far` 는 새 글이 아니라 세지 않는다. */
  writes = 0;
  /** 결정 항목을 받았다. */
  decided = false;

  /** 받은 것이 늘었는지 견주는 수. 다시 이은 뒤 이것이 늘었으면 간격을 처음으로 돌린다. */
  get progress(): number {
    return this.count + this.writes;
  }

  constructor(runId: string | null, lastId: number | null, last: EndUserItem["type"] | null) {
    this.runId = runId;
    this.lastId = lastId;
    this.last = last;
  }

  /**
   * 응답 하나를 끝까지 읽어 항목을 대화에 넘긴다. `skipThrough` 까지의 프레임은 이미 받은 것이라 건너뛴다(409 뒤
   * 처음부터 다시 구독할 때). 원문 블록은 화면을 바꾸지 않지만 그 `id` 는 받은 것으로 센다. 쓰고 있는 글의
   * 조각은 `id` 가 없어 건너뛰지 않고 모두 넘긴다. `so_far` 는 곧바로 그려, 뒤따르는 조각과 한 번에 묶이지 않게 한다.
   * 묶이면 지금까지의 글까지 풀어 보인다.
   */
  async take(
    read: (onFrame: (frame: EndUserFrame) => void) => Promise<void>,
    dispatch: Session["dispatch"],
    skipThrough: number | null = null,
  ): Promise<void> {
    await read((frame) => {
      if (frame.kind === "writing") {
        const { part, text } = frame.writing;
        const deliver = () => {
          dispatch({ type: "writing", piece: { part, text } });
        };
        if (part === "so_far") {
          flushSync(deliver);
        } else {
          this.writes += 1;
          deliver();
        }
        return;
      }
      if (frame.kind === "keepalive" || frame.id === null) {
        return;
      }
      if (skipThrough !== null && frame.id <= skipThrough) {
        return;
      }
      this.lastId = frame.id;
      if (frame.kind !== "item") {
        return;
      }
      const { item } = frame;
      this.last = item.type;
      this.count += 1;
      this.decided ||= item.type === "decided";
      if (item.type === "started") {
        this.runId = item.run_id;
      }
      dispatch({ type: "item", id: frame.id, item });
    });
  }
}

/** 받은 것이 결말 전에 끊겼으면 다시 잇는다. */
async function carryOn(session: Session, runId: string, received: Received): Promise<void> {
  if (endingOf(received.last) === "cut") {
    await reconnect(session, runId, received, "after-cut");
  }
}

/** 보낼 질문. */
export interface Question {
  readonly request: string;
  /** 이어 갈 실행. 없으면 시작이다. */
  readonly continueFrom: string | null;
  /** 사람이 지금 보낸 것(`typed`)이나, 걸려 있던 것을 위젯이 다시 보내는 것(`pending`)이다. */
  readonly origin: "typed" | "pending";
}

/**
 * 요청 하나를 보낸다. 이어 갈 실행이 있으면 이어 가기이고 없으면 시작이다. 이어 가기가 404 면 1초 뒤 한 번 더 보내고,
 * 또 404 면 화면과 기억을 비운 뒤 같은 요청을 시작으로 보낸다. 그 시작의 404 는 시작의 404 이고 더 보내지 않는다. 받은
 * 토큰이 앞 대화를 비우라고 하면(사람이 바뀌었거나 로그아웃했다) 비우고 같은 요청을 시작으로 보낸다. 넘겨받는 토큰이면
 * 대화를 남기고 같은 요청을 그 토큰으로 이어 가기로 보낸다. 걸려 있던 질문(`pending`)은 다르다. 다시 보내는 사이에 사람이
 * 바뀌었으면(401 뒤 새로 받은 토큰 등) 앞 사람의 질문이라 보내지 않고 로그아웃과 같게 비운다.
 *
 * 받아들여지면 끝까지 읽는다. 시작 항목 전에 끝났으면 처리하지 못한 것이고, 결말 전에 끊겼으면 다시 잇는다. `refuse` 는
 * 실행이 서지 않은 채 막혀 요청을 입력창으로 되돌려야 하는 때(`Refusal`)를 받는다. 토큰을 받지 못해 `signed-out` 이면 앞
 * 사람의 대화와 입력창을 비우므로 되돌리지 않는다.
 */
export async function run(
  session: Session,
  { agent, request, continueFrom, origin }: Question & { readonly agent: string },
  refuse: (refusal: Refusal) => void,
): Promise<void> {
  let target = continueFrom;
  let retried = false;
  let renew = false;
  for (;;) {
    const authorized = renew ? await reauthorize(session) : await authorize(session);
    renew = false;
    if (authorized.kind === "aborted") {
      return;
    }
    if (authorized.kind === "no-token") {
      if (authorized.because === "signed-out") {
        session.signedOut();
      } else if (
        authorized.because === "denied" ||
        authorized.because === "expired" ||
        authorized.because === "no-opener"
      ) {
        // 거절 알림, 만료 알림, 물을 곳이 없다는 문장이 까닭을 말한다. 보내지 못한 질문은 대화에서 빼 입력창으로 돌려준다.
        // 물을 곳이 없는 창은 거절과 같게 되돌린다(`no-opener` 는 `Refusal` 에 따로 없다).
        session.dispatch({ type: "withdrawn" });
        refuse(authorized.because === "no-opener" ? "denied" : authorized.because);
      } else {
        // 로그인 정보를 받지 못했다는 알림은 교환에 남기되, 보내지 못한 질문은 입력창에도 돌려준다.
        session.dispatch({ type: "no-token" });
        refuse("unreadable");
      }
      return;
    }
    if (authorized.conversation === "empties" && origin === "pending") {
      session.signedOut();
      return;
    }
    if (authorized.conversation === "empties") {
      session.dispatch({ type: "switched" });
      target = null;
    } else if (authorized.conversation === "takes-over") {
      const redrawn = session.redrawnTarget(authorized.identity);
      session.takeOverForQuestion(authorized.identity);
      if (redrawn !== null) {
        target = redrawn.continueFrom;
      }
    }
    session.requestSent();
    const opened = await open(session.signal, (signal) =>
      sendRun(session.connection.baseUrl, authorized.token, agent, request, target, signal),
    );
    if (session.signal.aborted) {
      return;
    }
    if (opened.kind === "rejected") {
      session.requestRefused();
    }
    if (opened.kind === "accepted") {
      const received = new Received(null, null, null);
      await received.take(opened.read, session.dispatch);
      if (received.runId === null) {
        session.dispatch({ type: "ended" });
        return;
      }
      await carryOn(session, received.runId, received);
      return;
    }
    const { rejected } = opened;
    if (renewable(rejected.status, authorized)) {
      renew = true;
      continue;
    }
    switch (runStep(rejected.status, { continuing: target !== null, retried })) {
      case "retry":
        retried = true;
        // 기다리는 동안 끊겼으면 토큰을 다시 청하지 않는다.
        if (!(await sleep(NOT_FOUND_RETRY_MS, session.signal))) {
          return;
        }
        continue;
      case "restart":
        session.dispatch({ type: "restarted" });
        target = null;
        continue;
      case "return":
        refuse(rejected);
        break;
      case "settle":
        if (rejected.status === 404) {
          console.error(`위젯 에이전트 ${agent}: 서버가 찾지 못했다(404)`);
        }
        break;
    }
    session.dispatch({ type: "rejected", status: rejected.status });
    return;
  }
}

/**
 * 결정 하나를 보낸다(명세 "요청이 거절될 때"의 결정 행). 받아들여지면 결정 항목부터 실행을 이어 받는다. 결정 항목 전에
 * 끝나면 처리하지 못한 것이고, 그 뒤 결말 전에 끊겼으면 다시 잇는다. 거절은 lib/rejection 의 `decisionStep` 대로 간다.
 * 받은 토큰이 앞 대화를 비우라고 하면 결정을 보내지 않고 저장과 화면을 비운다. `limited` 는 결정의 429 를 받는다.
 */
export async function decide(
  session: Session,
  runId: string,
  pauseId: number,
  body: DecisionBody,
  limited: (rejected: RunRejected) => void,
): Promise<void> {
  let retried = false;
  let renew = false;
  for (;;) {
    const authorized = renew ? await reauthorize(session) : await authorize(session);
    renew = false;
    if (authorized.kind === "aborted") {
      return;
    }
    if (authorized.kind === "no-token") {
      refuseDecision(session, authorized.because);
      return;
    }
    if (authorized.conversation !== "keeps") {
      closeInstead(session, authorized);
      return;
    }
    session.requestSent();
    const opened = await open(session.signal, (signal) =>
      sendDecision(session.connection.baseUrl, authorized.token, runId, body, signal),
    );
    if (session.signal.aborted) {
      return;
    }
    if (opened.kind === "rejected") {
      session.requestRefused();
    }
    if (opened.kind === "accepted") {
      const received = new Received(runId, pauseId, "paused");
      await received.take(opened.read, session.dispatch);
      if (!received.decided) {
        session.dispatch({ type: "decision-refused", notice: "error" });
        return;
      }
      await carryOn(session, runId, received);
      return;
    }
    if (renewable(opened.rejected.status, authorized)) {
      renew = true;
      continue;
    }
    const step = decisionStep(opened.rejected.status, { retried });
    switch (step.kind) {
      case "retry":
        retried = true;
        if (!(await sleep(NOT_FOUND_RETRY_MS, session.signal))) {
          return;
        }
        continue;
      case "expired":
        session.dispatch({ type: "expired" });
        return;
      case "follow":
        await follow(session, runId, pauseId);
        return;
      case "limited":
        limited(opened.rejected);
        session.dispatch({ type: "decision-refused", notice: null });
        return;
      case "refused":
        session.dispatch({ type: "decision-refused", notice: step.notice });
        return;
    }
  }
}

/**
 * 결정이 409 였다. 일시정지 프레임 뒤부터 그 실행을 다시 구독해, 새 항목이 오면 따라간다(다른 탭이 결정했다). 아무것도
 * 없이 닫히면 일시정지가 그대로라 보내지 못한 것이다. 토큰을 받지 못하면 로그인 정보를 받지 못한 것이고, 구독의 거절은
 * lib/rejection 의 `followNotice` 대로 간다. 따라간 뒤 결말 전에 끊겼으면 다시 잇는다.
 */
async function follow(session: Session, runId: string, pauseId: number): Promise<void> {
  // 결정을 한 번 보낸 뒤라 그 실행이 어디까지 갔는지 모른다. 보낸 것으로 친다.
  session.requestSent();
  let renew = false;
  for (;;) {
    const authorized = renew ? await reauthorize(session) : await authorize(session);
    renew = false;
    if (authorized.kind === "aborted") {
      return;
    }
    if (authorized.kind === "no-token") {
      refuseDecision(session, authorized.because);
      return;
    }
    if (authorized.conversation !== "keeps") {
      closeInstead(session, authorized);
      return;
    }
    const opened = await open(session.signal, (signal) =>
      subscribeRun(session.connection.baseUrl, authorized.token, runId, pauseId, signal),
    );
    if (session.signal.aborted) {
      return;
    }
    if (opened.kind === "rejected") {
      if (renewable(opened.rejected.status, authorized)) {
        renew = true;
        continue;
      }
      session.dispatch({ type: "decision-refused", notice: followNotice(opened.rejected.status) });
      return;
    }
    const received = new Received(runId, pauseId, "paused");
    await received.take(opened.read, session.dispatch);
    if (received.count === 0) {
      session.dispatch({ type: "decision-refused", notice: "conflict" });
    } else if (!received.decided) {
      session.dispatch({ type: "decision-refused", notice: "error" });
    } else {
      await carryOn(session, runId, received);
    }
    return;
  }
}

/** 다시 붙는 때. 실행이 끊긴 뒤(`after-cut`)인가, 새로 고친 뒤(`after-reload`)인가. */
type Reattaching = "after-cut" | "after-reload";

/**
 * 끊긴 실행에 다시 붙는다(명세 "재접속"과 거절 표의 구독 행). 간격대로 기다린 뒤 마지막으로 받은 프레임 뒤부터 구독하고,
 * 받아들여지면 띠를 걷고 끝까지 읽어 다시 가른다. 새 항목이나 새로 쓴 글의 조각을 받으면 간격이 처음으로 돌아간다. 새로 고친 뒤면 기다리지
 * 않고 `Last-Event-ID` 없이 처음부터 받는다. 그때는 띠를 세우지 않는다. 끊긴 것이 아니라 다시 붙는 중이다.
 */
async function reconnect(
  session: Session,
  runId: string,
  received: Received,
  when: Reattaching,
): Promise<void> {
  // 붙으려는 실행이 서 있으므로 보낸 것으로 친다.
  session.requestSent();
  let attempt = 0;
  const backoff = () => {
    const ms = reconnectDelay(attempt);
    attempt += 1;
    session.reconnecting({ kind: "cut" });
    return ms;
  };
  let errors = 0;
  let notFound = false;
  // `Last-Event-ID` 없이 처음부터 받는다. 이미 받은 프레임은 건너뛴다.
  let replay = when === "after-reload";
  let delay = replay ? 0 : backoff();
  let renew = false;
  for (;;) {
    if (delay > 0 && !(await sleep(delay, session.signal))) {
      return;
    }
    const authorized = renew ? await reauthorize(session) : await authorize(session);
    renew = false;
    if (authorized.kind === "aborted") {
      return;
    }
    if (authorized.kind === "no-token") {
      session.reconnecting(null);
      if (authorized.because === "signed-out") {
        session.signedOut();
      } else {
        session.dispatch({ type: "no-token" });
      }
      return;
    }
    if (authorized.conversation !== "keeps") {
      closeInstead(session, authorized);
      return;
    }
    const skipThrough = replay ? received.lastId : null;
    const opened = await open(session.signal, (signal) =>
      subscribeRun(
        session.connection.baseUrl,
        authorized.token,
        runId,
        replay ? null : received.lastId,
        signal,
      ),
    );
    if (session.signal.aborted) {
      return;
    }
    if (opened.kind === "accepted") {
      session.reconnecting(null);
      errors = 0;
      notFound = false;
      const before = received.progress;
      await received.take(opened.read, session.dispatch, skipThrough);
      replay = false;
      if (endingOf(received.last) !== "cut") {
        return;
      }
      if (received.progress > before) {
        attempt = 0;
      }
      delay = backoff();
      continue;
    }
    const { rejected } = opened;
    if (renewable(rejected.status, authorized)) {
      renew = true;
      delay = 0;
      // 새 토큰으로 다시 보내기 전에 다른 거절이 낀 것이라, 앞의 404 는 지우고 새 토큰의 404 를 첫 404 로 센다.
      notFound = false;
      continue;
    }
    const step = subscriptionStep(rejected.status, { notFound, fromStart: replay });
    // 1초 뒤 한 번 더 보낸 것만 "또 404"다. 그 사이에 다른 거절이 끼면 다음 404 는 다시 첫 404 다.
    notFound = step === "retry";
    switch (step) {
      case "cut":
        delay = backoff();
        continue;
      case "unauthorized":
        session.reconnecting(null);
        session.dispatch({ type: "rejected", status: 401 });
        return;
      case "retry":
        delay = NOT_FOUND_RETRY_MS;
        continue;
      case "vanished":
        session.reconnecting(null);
        session.dispatch({ type: "vanished" });
        return;
      case "from-start":
        replay = true;
        delay = 0;
        continue;
      case "limited": {
        const wait = startWait(
          "subscribe",
          rejected.detail.limit,
          rejected.detail.retryAfter,
          Date.now(),
        );
        session.reconnecting({ kind: "limited", wait });
        // 서버는 1 이상만 보내지만 사이의 프록시가 0 을 보내면 기다림 없이 되풀이한다. 재접속의 첫 간격을 바닥으로 둔다.
        delay = Math.max(wait.seconds * 1_000, reconnectDelay(0));
        continue;
      }
      case "error":
        errors += 1;
        if (errors >= ERRORS_UNTIL_LOST) {
          session.reconnecting(null);
          session.dispatch({ type: "lost" });
          return;
        }
        delay = backoff();
        continue;
    }
  }
}

/**
 * 되돌린 뒤 화면이 설 자리. 화면이 읽는 `Restore` 에서 진행 중인 `loading` 을 뺀 것이다(`unauthorized` 와 `ready` 의 뜻은
 * 그 타입의 설명).
 */
export type Restored = Exclude<Restore, "loading">;

/**
 * 저장한 대화를 되돌린다(명세 "저장"의 묶음 견주기). 먼저 토큰을 받아 저장한 주인과 견준 뒤에 그린다. 남길 대화면
 * 되돌리고, 다시 붙을 실행이 있으면 `Last-Event-ID` 없이 처음부터 다시 붙는다. 넘겨받는 대화면(로그인했다) 끝나지 않은
 * 교환을 닫아 되돌리고 다시 붙지 않는다. 그 실행은 익명 주체의 것이다. 비울 대화면(사람이 바뀌었거나 로그아웃했다) 그리지
 * 않는다. 저장을 지우는 것은 빈 화면을 저장하는 부르는 쪽이다. `settled` 는 화면이 설 자리를 받는다.
 */
export async function restore(
  session: Session,
  saved: Saved,
  settled: (restored: Restored) => void,
): Promise<void> {
  // 받은 토큰을 저장한 주인과 견주도록 먼저 든다. 토큰을 받으면 `authorize` 가 그 토큰의 주인으로 옮긴다.
  session.hold({ bundle: saved.bundle, verified: saved.verified });
  const authorized = await authorize(session);
  if (authorized.kind === "aborted") {
    return;
  }
  if (authorized.kind === "no-token") {
    // 사이트가 로그인 상태로 답했으면 되돌릴 대화가 없는 빈 화면이고, 그 화면은 로그인 상태 화면이 그린다. `signed-out` 은
    // 저장도 앞 사람의 것이라 함께 지운다. `denied` 는 누구인지 말하지 않아 저장을 지우지 않고, 들어 둔 주인도 놓아 저장
    // 효과가 빈 대화로 덮지 못하게 한다. 받지 못한 것이면 지금처럼 멈춘 저장이다. `expired` 도 멈춘 저장이다. 같은 사람이 다시
    // 로그인하면 이어 갈 수 있어야 해서 저장을 지우지도 빈 대화로 덮지도 않고, 만료 알림이 까닭을 말한다.
    if (authorized.because === "signed-out") {
      session.signedOut();
    } else if (authorized.because === "denied" || authorized.because === "no-opener") {
      session.hold(null);
    }
    settled(
      authorized.because === "unreadable" || authorized.because === "expired"
        ? "unauthorized"
        : "ready",
    );
    return;
  }
  if (authorized.conversation === "empties") {
    settled("ready");
    // 저장한 대화의 걸린 질문은 넘겨받지 못해도 새 대화로 보낸다. 로그인한 사람의 대화면 보내지 않는다.
    const pending = pendingQuestionOf(saved);
    const held = { bundle: saved.bundle, verified: saved.verified };
    if (pending !== null && carriesPending(held, authorized.identity)) {
      session.carry(pending);
    } else if (pending !== null && lacksLoginMark(held, authorized.identity)) {
      console.error(MISSING_LOGIN_MARK);
    }
    return;
  }
  if (authorized.conversation === "takes-over") {
    session.take(authorized.identity);
    session.dispatch({
      type: "restored",
      conversation: takenOverSaved(saved),
    });
    settled("ready");
    return;
  }
  session.dispatch({ type: "restored", conversation: conversationOf(saved) });
  if (authorized.identity.signedIn && !authorized.identity.loginVerified) {
    session.dispatch({ type: "login-unmarked" });
  }
  settled("ready");
  if (saved.reattach !== null) {
    await reconnect(
      session,
      saved.reattach,
      new Received(saved.reattach, null, null),
      "after-reload",
    );
  }
}

/**
 * 타이머가 받는 가장 긴 지연(약 24.8일). 타이머는 지연을 부호 있는 32비트 정수로 바꿔, 이보다 길면 넘친 값으로 울린다.
 * 브라우저에서는 곧바로이거나 엉뚱한 때이고 Node 에서는 곧바로다.
 */
const LONGEST_TIMER_MS = 2 ** 31 - 1;

/** 기다린다. 끝까지 기다렸으면 참이고, 끊으면 곧바로 거짓으로 돌아온다. */
function sleep(ms: number, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    // 이미 끊긴 신호에는 abort 가 다시 오지 않는다.
    if (signal.aborted) {
      resolve(false);
      return;
    }
    const stop = () => {
      clearTimeout(timer);
      resolve(false);
    };
    // 429 의 `Retry-After` 는 서버 밖의 값일 수 있어 타이머가 받는 가장 긴 지연으로 자른다.
    const timer = setTimeout(
      () => {
        // 다시 잇는 동안 30초마다 잠들어, 떼지 않으면 일이 끝날 때까지 리스너가 쌓인다.
        signal.removeEventListener("abort", stop);
        resolve(true);
      },
      Math.min(ms, LONGEST_TIMER_MS),
    );
    signal.addEventListener("abort", stop, { once: true });
  });
}
