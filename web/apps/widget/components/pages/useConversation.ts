// 대화를 돌린다. 요청마다 임베드가 준 길(lib/connection)로 토큰을 받아(든 토큰이 끝나지 않았으면 그것을 다시 쓴다) 최종
// 사용자 경로로 실행을 일으키고, 스트림의 항목을 대화의 규칙(패키지 lib/conversation)에 넘긴다. 뜰 때와 돌아온 신호에는 요청과
// 상관없이 토큰을 묻고, 사람이 바뀌었거나 로그아웃한 것이면(패키지 lib/owner) 대화를 비운다(`useTokenWatch`). 로그인해서
// 넘겨받을 수 있으면 대화와 적던 글을 남기고 익명 주체의 실행에 매인 교환만 닫는다. 로그인을 기다리는 걸린 질문은 조건이 모두
// 맞으면 그 자리에서 다시 보내고, 넘겨받지 못하는 로그인이면 새 대화의 첫 질문으로 보낸다(step-up-login 명세 "같은 질문을 다시
// 보내기"). 비동기 일(시작·이어 가기, 결정, 다시 잇기, 되돌리기)은 drivers 가 하고, 이 훅은 그 일의 자리와 화면의 상태를
// 든다. 열린 일은 하나이고, 새 요청이나 결정이 앞의 것을 끊고 자리를 잇는다. 새 대화와 위젯이 걷히는 것(iframe 페이지를
// 떠나거나 사이트가 요소를 뗀다)도 그것을 끊는다.
// 에이전트나 길이 없으면(설정이 잘못됐거나 값 파일을 받기 전이다) 토큰도 묻지 않고 요청도 결정도 보내지 않으며 저장도
// 보지 않는다.
//
// 실행이 서지 않은 채 질문이 막혔다는 것을 아는 때(토큰 대신 상태 답이 왔다, 토큰을 받지 못했다, 서버가 401·422·429 로
// 거절했다)는 그 요청을 입력창으로 되돌린다(`onReturn`. widget-login-state 명세 "되돌려 놓는 규칙"). 되돌린 요청은 부르는
// 쪽이 입력창의 글과 합친다. 5xx 와 네트워크 실패는 실행이 섰는지 알 수 없어 되돌리지 않는다. 422 는 입력창 아래 안내를, 429
// 는 상한의 기다림(lib/limit)을 세운다. 둘 다 다음에 보낼 때 걷힌다. 기다림은 새 대화로는 걷히지 않는다. 서버는 상한을
// 대화와 상관없이 센다. 결정의 429 는 결정의 기다림을 세우고, 그 기다림은 새 대화가 걷는다. 걷힌 대화에는 고를 카드가 없다.
// 질문을 보낸 뒤 거절이 오기 전에 주체가 바뀌어 대화를 비웠으면(일이 끊긴다) 거절이 늦게 와도 되돌리지 않는다. 앞 사람의
// 질문이 다음 사람의 입력창에 들어가지 않게 하려는 것이다.
//
// 저장(lib/storage). 처음 그릴 때 저장한 대화가 있으면 토큰을 받아 주인을 견주기 전에는 진행 표시만 보인다(`restore`).
// 그 뒤로는 대화가 바뀔 때마다 저장한다. 토큰을 받지 못해 그리지 못한 동안에는 저장을 건드리지 않고, 다음 토큰이 오면 다시
// 되돌린다. 화면에 든 대화를 넘겨받기 전에는 저장을 한 번 더 읽어, 이 위젯이 마지막으로 읽거나 저장한 것과 다르면(같은 탭의
// 다른 페이지나 위젯이 바꿨다) 화면을 버리고 저장한 것으로 다시 그린다.

import {
  carriesPending,
  lacksLoginMark,
  loginBranchOf,
  MISSING_LOGIN_MARK,
  pendingQuestionOf,
  tokenIdentity,
  INITIAL,
  load,
  meet,
  reduce,
  remainingAt,
  remove,
  save,
  saveVerified,
  sessionStore,
  snapshotOf,
  startWait,
  storageKey,
  takenOverSaved,
  untilNextTick,
  waitingApproval,
  type Bundle,
  type Conversation,
  type Decision,
  type Identity,
  type LimitWait,
  type Owner,
  type Reconnect,
  type Restore,
  type TokenAnswer,
  type Wire,
} from "@agent-os/widget-ui";
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import type { DecisionBody } from "../../api/runs";
import type { Connection } from "../../lib/connection";
import {
  decide as runDecision,
  restore as restoreSaved,
  run,
  type Question,
  type Refusal,
  type Session,
} from "./drivers";
import { useSavedCopy } from "./useSavedCopy";
import { useTokenWatch } from "./useTokenWatch";

export interface ConversationControls {
  readonly conversation: Conversation;
  /** 요청 하나를 보낸다. 이어 갈 실행이 있으면 이어 가기이고 없으면 시작이다. */
  readonly send: (request: string) => void;
  /** 저장과 화면과 기억을 비우고 열린 스트림을 끊는다. */
  readonly reset: () => void;
  /** 결정을 기다리는 승인 묻기에 결정을 보낸다. 기다리는 것이 없거나 보내는 중이면 아무것도 하지 않는다. */
  readonly decide: (decision: Decision) => void;
  /** 상한(429)에 걸려 기다리는 중. 시간이 다 되어도 다음에 보낼 때까지 남는다. */
  readonly wait: LimitWait | null;
  /** 앞 요청이 422 로 되돌아왔다. */
  readonly invalid: boolean;
  readonly restore: Restore;
  /** 끊긴 실행에 다시 잇는 중. */
  readonly reconnect: Reconnect | null;
  /**
   * 요청이 쓰지 않은 토큰 답을 대화에 알린다. 뜰 때와 돌아온 신호의 답은 이 훅이 스스로 알리고, 로그인 단추 뒤의 물음처럼 밖에서
   * 한 물음의 답은 부르는 쪽이 이것으로 알린다. 넘겨받을 수 없는 다른 사람이거나 로그아웃한 것이거나 `signed-out` 이면
   * 대화를 비우고, 로그인해서 넘겨받을 수 있으면 대화를 남기고 하던 일을 끊는다. 남길 대화의 토큰이 오면 토큰을 받지 못해 멈춘 저장의
   * 되돌리기(고지 확인이나 만료, 거절로 뜬 위젯)를 다시 연다. 저장은 그대로 남아 있어 주인 견주기부터 다시 한다.
   */
  readonly receive: (answer: TokenAnswer) => void;
  /** 뜰 때와 돌아온 신호와 같은 물음을 사람의 동작이 부른다. 답은 `receive` 로 간다. */
  readonly check: () => void;
  /** 지금 대화의 토큰 묶음(`iss` 와 `sub`). 받은 토큰이 없으면 null. 로그아웃이 누른 순간의 주체를 붙들어 둘 때 쓴다. */
  readonly held: () => Bundle | null;
  /**
   * 로그아웃된 것으로 본 때 부른다. 열린 스트림을 끊고 대화와 입력창의 글과 저장을 비우고 든 주체를 버린다. 답이 `signed-out`
   * 이 아니어도(로그인한 사람의 것이 아닌 토큰, `expired`, `denied`) 앞서 든 주체의 대화이므로 같은 길로 비운다.
   */
  readonly loggedOut: () => void;
}

/** 걸린 질문이 읽는 것. */
export interface LoginSource {
  /** 위젯 설정의 로그인 주소. 없으면 걸린 질문을 다시 보내지 않는다. */
  readonly url: string | null;
  /** 마지막으로 받은 답(토큰이 아닐 수 있다). 로그인 요구의 갈래를 가를 때 읽는다. */
  readonly lastAnswer: () => TokenAnswer | null;
}

/** 걸린 질문을 다시 보내는 두 길(같은 대화, 새 대화)이 다르게 정하는 것. */
type PendingSend = Omit<Question, "origin"> & {
  readonly name: string;
  /** 화면의 대화를 다시 보낸 모양으로 바꾸는 동작. */
  readonly action: Parameters<typeof reduce>[1];
  /** 저장에서 걸린 질문을 뺀다. */
  readonly unsave: () => void;
};

/**
 * `onReturn` 은 입력창으로 되돌릴 요청을 받는다(실행이 서지 않은 채 막힌 때). `onSubjectChange` 는 돌아온 신호로 받은 토큰이
 * 다른 사람의 것이거나 로그아웃한 것이라 대화를 비웠을 때 부른다. 넘겨받을 때는 부르지 않는다. 입력창에 적던 글도 앞 사람의 것이라 부르는 쪽이 함께 비운다. `onSignalAnswer` 는 뜰 때와
 * 돌아온 신호가 받은 답을 대화가 받은 뒤 알린다(로그아웃이 신호의 답과 질문의 답을 가른다). `login` 은 걸린 질문을 다시
 * 보내고 로그인 요구의 갈래를 가를 때 읽는 것이다.
 */
export function useConversation(
  agent: string | null,
  connection: Connection | null,
  onReturn: (request: string) => void,
  onSubjectChange: () => void,
  onSignalAnswer: (answer: TokenAnswer) => void,
  login: LoginSource,
): ConversationControls {
  const [conversation, dispatch] = useReducer(reduce, INITIAL);
  const [wait, setWait] = useState<LimitWait | null>(null);
  const [invalid, setInvalid] = useState(false);
  // 저장이 있는지는 그리기 전(useLayoutEffect)에 안다. 없으면 진행 표시는 칠해지지 않는다.
  const [restore, setRestore] = useState<Restore>("loading");
  // 멈춘 되돌리기를 다시 열 때마다 하나 늘어, 되돌리는 효과가 다시 돈다. 처리기가 지금의 되돌리기 자리를 보도록 ref 로 든다.
  const [restoreRound, setRestoreRound] = useState(0);
  const restoreNow = useRef<Restore>("loading");
  useEffect(() => {
    restoreNow.current = restore;
  });
  const resumeRestore = useCallback(() => {
    if (restoreNow.current === "unauthorized") {
      setRestoreRound((round) => round + 1);
    }
  }, []);
  const [reconnect, setReconnect] = useState<Reconnect | null>(null);
  const open = useRef<AbortController | null>(null);
  // 지금 대화의 주인. 처음 받은 토큰이나 되돌린 저장의 것이고, 다른 사람의 토큰이 오면 그 사람으로 바뀐다.
  const owner = useRef<Owner | null>(null);
  // 마지막으로 받은 토큰에 로그인 확인 표시가 있었는가. 대화를 비우면 주인의 `verified` 를 여기서부터 다시 센다. 걸린 질문을
  // 다시 보내는 조건이라 바뀌면 다시 그리도록 상태로도 든다.
  const latestVerified = useRef(false);
  const [tokenVerified, setTokenVerified] = useState(false);
  // 일의 자리가 로그인 요구의 갈래를 가를 때 읽는다. 일의 자리는 한 번 지어져 렌더마다 바뀌는 값을 닫아 들 수 없다.
  const loginContext = useRef(login);
  useLayoutEffect(() => {
    loginContext.current = login;
  });
  // 지금 서버에 보낸 요청(질문, 결정, 구독)이 있는가. 넘겨받을 때 닫는 모양을 가른다.
  const wire = useRef<Wire>("unsent");
  // 토큰을 기다리며 아직 보내지 않은 질문이 있는가. 그 질문의 일이 받은 토큰으로 스스로 판정한다.
  const asking = useRef(false);
  // 되살리는 중인 일의 신호. 끊기지 않은 동안 저장 효과는 저장을 건드리지 않는다. 길이 늦게 서면(값 파일이나 위젯 설정을 받는 중)
  // 되살리기를 시작하는 그 커밋의 저장 효과는 앞 커밋의 `restore`("ready")를 보아, 이 신호가 없으면 막 읽은 저장을 빈 대화로
  // 덮는다. 사이트가 거절이나 만료로 답하면 지워진 채 남는다.
  const restoring = useRef<AbortSignal | null>(null);
  // 토큰이 없어(거절) 저장을 되돌리지 못하고 주인을 놓았는가.
  const unrestored = useRef(false);
  // 요청이 쓴 답이 `signed-out` 일 때 일의 자리가 부르는 처리. 아래 `signedOut` 이 렌더마다 채운다.
  const latestSignedOut = useRef<() => void>(() => undefined);

  useEffect(
    () => () => {
      open.current?.abort();
    },
    [],
  );

  // 남은 초는 갱신이 적용될 때의 시각으로 센다. 다음 타이머는 다시 그린 뒤에야 서므로, 그리기가 늦으면(화면 동작
  // 시험의 act 는 시계를 돌리는 동안 그리기를 끝까지 미룬다) 타이머가 울린 때 센 값은 적용될 때 이미 지난 값이다.
  useCountdown(
    wait,
    useCallback(() => {
      setWait((current) =>
        current === null ? null : { ...current, remaining: remainingAt(current, Date.now()) },
      );
    }, []),
  );
  useCountdown(
    reconnect?.kind === "limited" ? reconnect.wait : null,
    useCallback(() => {
      setReconnect((current) =>
        current?.kind === "limited"
          ? {
              ...current,
              wait: { ...current.wait, remaining: remainingAt(current.wait, Date.now()) },
            }
          : current,
      );
    }, []),
  );

  const { note, changedElsewhere } = useSavedCopy(agent);

  const recount = useCallback(() => {
    if (owner.current !== null) {
      owner.current = { ...owner.current, verified: latestVerified.current };
    }
  }, []);

  /** 받은 토큰이 앞의 대화를 남기는지, 비우는지, 넘겨받는지. 아무것도 바꾸지 않는다. */
  const changeFor = useCallback(
    (identity: Identity) => meet(owner.current, identity).conversation,
    [],
  );

  /** 받은 토큰으로 주인을 옮긴다. */
  const take = useCallback(
    (identity: Identity) => {
      unrestored.current = false;
      const previous = owner.current;
      const { owner: next, conversation } = meet(previous, identity);
      owner.current = next;
      latestVerified.current = identity.loginVerified;
      setTokenVerified(identity.loginVerified);
      // 로그인한 사람인데 표시가 없으면 걸린 질문에 답할 수 없다. 저장이 바뀌었으면 저장을 덮지 않고 둔다.
      if (
        conversation === "keeps" &&
        identity.signedIn &&
        !identity.loginVerified &&
        !changedElsewhere()
      ) {
        dispatch({ type: "login-unmarked" });
      }
      // 로그인한 사람의 대화가 된 것은 곧바로 저장한다. 대화가 바뀌지 않으면 아래 저장 효과가 돌지 않는다. 넘겨받는
      // 것은 넘겨받기가 대화를 새로 지어 저장 효과가 돈다.
      if (
        conversation === "keeps" &&
        agent !== null &&
        previous !== null &&
        previous.verified !== next.verified
      ) {
        const mine = !changedElsewhere();
        saveVerified(sessionStore(), storageKey(agent), next);
        if (mine) {
          note();
        }
      }
    },
    [agent, changedElsewhere, note],
  );

  const reset = useCallback(() => {
    recount();
    open.current?.abort();
    open.current = null;
    wire.current = "unsent";
    asking.current = false;
    unrestored.current = false;
    setInvalid(false);
    setReconnect(null);
    setWait((current) => (current?.purpose === "decide" ? null : current));
    setRestore("ready");
    dispatch({ type: "reset" });
  }, [recount]);

  /** 화면의 대화를 로그인한 사람의 것으로 넘겨받는다. 걸린 기다림은 풀고 입력창의 글은 둔다. */
  const takeOverOnScreen = useCallback(
    (identity: Identity) => {
      take(identity);
      setWait(null);
      setReconnect(null);
      dispatch({ type: "taken-over", wire: wire.current });
    },
    [take],
  );

  /**
   * 다른 페이지나 위젯이 저장을 바꿨을 때 다시 그릴 주인과 대화. 바뀌지 않았으면 null 이다. 저장한 주인이 남길 사람이어도
   * 끝나지 않은 교환은 끊은 답으로 닫는다. 새 질문 앞에 도는 교환을 남기면 진행 표시가 멈추지 않고, 그 실행이 처리됐을 수
   * 있기 때문이다.
   */
  const savedElsewhere = useCallback(
    (identity: Identity) => {
      if (agent === null || !changedElsewhere()) {
        return null;
      }
      const loaded = load(sessionStore(), storageKey(agent));
      const saved = loaded.kind === "saved" ? loaded.saved : null;
      const emptied = saved === null || meet(saved, identity).conversation === "empties";
      return { saved, conversation: emptied ? INITIAL : takenOverSaved(saved) };
    },
    [agent, changedElsewhere],
  );

  const redrawnTarget = useCallback(
    (identity: Identity) => {
      const redrawn = savedElsewhere(identity);
      return redrawn === null ? null : { continueFrom: redrawn.conversation.continueFrom };
    },
    [savedElsewhere],
  );

  /** 토큰을 기다리던 질문은 남긴 채 넘겨받는다(`Session.takeOverForQuestion`). */
  const takeOverForQuestion = useCallback(
    (identity: Identity) => {
      const redrawn = savedElsewhere(identity);
      if (redrawn === null) {
        takeOverOnScreen(identity);
        return;
      }
      note();
      owner.current = redrawn.saved;
      take(identity);
      setWait(null);
      dispatch({ type: "restored", conversation: redrawn.conversation });
    },
    [savedElsewhere, note, take, takeOverOnScreen],
  );

  /** 하던 일을 끊고 넘겨받는다. 저장이 바뀌었으면 화면을 버리고 저장한 대화로 다시 그리며 거기서부터 판정한다. */
  const takeOverAndStop = useCallback(
    (identity: Identity) => {
      open.current?.abort();
      open.current = null;
      if (agent === null || !changedElsewhere()) {
        takeOverOnScreen(identity);
        return;
      }
      const loaded = load(sessionStore(), storageKey(agent));
      owner.current = null;
      setWait(null);
      setReconnect(null);
      if (loaded.kind === "saved") {
        setRestore("loading");
        setRestoreRound((round) => round + 1);
      } else {
        take(identity);
      }
      // 화면을 비우되 저장에 들지 않는 새 질문(실행이 서기 전)은 남긴다. 보냈으면 끊은 답으로 닫는다.
      dispatch({ type: "taken-over", wire: wire.current });
      dispatch({ type: "restored", conversation: INITIAL });
    },
    [agent, changedElsewhere, take, takeOverOnScreen],
  );

  /** 열린 일을 끊고 새 일의 자리를 연다. 끊긴 뒤에 온 것은 버린다. `kind` 가 `question` 이면 질문을 보내는 일이다. */
  const begin = useCallback(
    (through: Connection, kind: "question" | "other" = "other"): Session => {
      const question = kind === "question";
      open.current?.abort();
      const abort = new AbortController();
      open.current = abort;
      wire.current = "unsent";
      asking.current = question;
      setReconnect(null);
      return {
        connection: through,
        signal: abort.signal,
        dispatch: (action) => {
          if (!abort.signal.aborted) {
            // 서버가 앞 대화를 찾지 못해 비우는 두 동작이다.
            if (action.type === "restarted" || action.type === "vanished") {
              recount();
            }
            const loginEnded =
              action.type === "item" &&
              action.item.type === "failed" &&
              action.item.cause === "login_required";
            dispatch(
              loginEnded
                ? {
                    ...action,
                    branch: loginBranchOf({
                      loginUrl: loginContext.current.url,
                      lastAnswer: loginContext.current.lastAnswer(),
                      tokenVerified: latestVerified.current,
                    }),
                  }
                : action,
            );
          }
        },
        carry: (request) => {
          if (!abort.signal.aborted) {
            latestCarry.current(request);
          }
        },
        changeFor,
        take,
        redrawnTarget,
        takeOverForQuestion,
        takeOverAndStop,
        requestSent: () => {
          if (!abort.signal.aborted) {
            wire.current = "sent";
            asking.current = false;
          }
        },
        requestRefused: () => {
          if (!abort.signal.aborted) {
            wire.current = "unsent";
            asking.current = question;
          }
        },
        hold: (next) => {
          owner.current = next;
          unrestored.current = next === null;
        },
        reconnecting: (next) => {
          if (!abort.signal.aborted) {
            setReconnect(next);
          }
        },
        forget: reset,
        signedOut: () => {
          if (!abort.signal.aborted) {
            latestSignedOut.current();
          }
        },
      };
    },
    [reset, recount, changeFor, take, redrawnTarget, takeOverForQuestion, takeOverAndStop],
  );

  /** 질문이 막혀 실행이 서지 않았다. 입력창으로 되돌리고 상한과 422 의 안내를 세운다. */
  const refusedQuestion = (session: Session, request: string) => (refusal: Refusal) => {
    if (session.signal.aborted) {
      return;
    }
    onReturn(request);
    if (typeof refusal === "string") {
      return;
    }
    if (refusal.status === 422) {
      setInvalid(true);
    } else if (refusal.status === 429) {
      setWait(startWait("send", refusal.detail.limit, refusal.detail.retryAfter, Date.now()));
    }
  };

  /** 질문을 보내는 일. 사람이 보낸 질문과 걸린 질문을 다시 보내는 것이 같은 길이다. */
  const ask = (
    session: Session,
    { name, request, continueFrom, origin }: Question & { readonly name: string },
  ) => {
    const refuse = refusedQuestion(session, request);
    void run(session, { agent: name, request, continueFrom, origin }, refuse).finally(() => {
      if (!session.signal.aborted) {
        asking.current = false;
      }
    });
  };

  /** 걸린 질문을 다시 보낸다. */
  const sendPending = (through: Connection, { action, unsave, ...question }: PendingSend) => {
    const session = begin(through, "question");
    setWait(null);
    setInvalid(false);
    dispatch(action);
    // 보내기 전에 저장에서 먼저 뺀다. 남겨 두면 새로 고친 뒤 같은 질문이 또 갈 수 있다.
    unsave();
    note();
    ask(session, { ...question, origin: "pending" });
  };

  /** 넘겨받지 못하는 로그인이다. 화면을 비우고 걸린 질문만 새 대화의 첫 질문으로 보낸다. */
  const sendAsNewConversation = (request: string) => {
    if (agent === null || connection === null) {
      return;
    }
    setRestore("ready");
    sendPending(connection, {
      name: agent,
      request,
      continueFrom: null,
      action: { type: "resend-new", request },
      unsave: () => {
        remove(sessionStore(), storageKey(agent));
      },
    });
  };

  /**
   * 다른 페이지나 위젯이 저장을 바꿨다. 화면을 버리고 저장한 대화로 다시 그리며 거기서부터 판정한다. 입력창의 글은 둔다.
   */
  const redrawFromSaved = useCallback(() => {
    if (agent === null) {
      return;
    }
    open.current?.abort();
    open.current = null;
    wire.current = "unsent";
    setWait(null);
    setReconnect(null);
    if (load(sessionStore(), storageKey(agent)).kind === "saved") {
      owner.current = null;
      setRestore("loading");
      setRestoreRound((round) => round + 1);
    } else {
      note();
    }
    dispatch({ type: "reset" });
  }, [agent, note]);

  const latestCarry = useRef<(request: string) => void>(() => undefined);
  useEffect(() => {
    // 일의 자리(되살리기)가 부른다. 로그인 주소가 없는 사이트에서는 다시 보내지 않는다. 되살리는 사이에 다른 페이지나 위젯이
    // 저장을 바꿨으면 저장한 것부터 다시 판정한다.
    latestCarry.current = (request) => {
      if (login.url === null) {
        return;
      }
      if (changedElsewhere()) {
        redrawFromSaved();
        return;
      }
      onSubjectChange();
      sendAsNewConversation(request);
    };
  });

  /**
   * 걸린 질문을 다시 보낸다. 조건은 넷이고 모두 맞을 때만이다. 마지막 교환이 걸린 질문이고(도는 실행이 없다), 로그인 주소가
   * 있고, 마지막으로 받은 토큰에 로그인 확인 표시가 있다. 창이 닫혔든, 돌아왔든, 고지를 확인했든, 새로 고친 뒤 되살렸든 같다.
   * 신호가 잇따라 와도 첫 신호가 교환을 다시 도는 것으로 바꿔 한 번만 간다. 안내를 그리기 전에(layout) 바꿔 로그인 안내가
   * 잠깐 비치지 않는다.
   */
  const pendingQuestion = pendingQuestionOf(conversation);
  const latestResend = useRef<() => void>(() => undefined);
  useLayoutEffect(() => {
    latestResend.current = () => {
      if (agent === null || connection === null || pendingQuestion === null) {
        return;
      }
      if (changedElsewhere()) {
        redrawFromSaved();
        return;
      }
      sendPending(connection, {
        name: agent,
        request: pendingQuestion,
        continueFrom: conversation.continueFrom,
        action: { type: "resend" },
        unsave: () => {
          if (owner.current !== null) {
            const resent = reduce(conversation, { type: "resend" });
            save(sessionStore(), storageKey(agent), owner.current, snapshotOf(resent));
          }
        },
      });
    };
  });
  const canResend =
    pendingQuestion !== null && restore === "ready" && login.url !== null && tokenVerified;
  useLayoutEffect(() => {
    if (canResend) {
      latestResend.current();
    }
  }, [canResend]);

  /** 이 에이전트의 저장이 남아 있는가. */
  const hasSaved = () => agent !== null && load(sessionStore(), storageKey(agent)).kind === "saved";
  /** 저장한 대화의 걸린 질문. */
  const savedPending = () => {
    if (agent === null) {
      return null;
    }
    const loaded = load(sessionStore(), storageKey(agent));
    return loaded.kind === "saved" ? pendingQuestionOf(loaded.saved) : null;
  };

  // 뜰 때와 돌아온 신호의 답. 받은 토큰이 다른 사람의 것이거나 로그아웃한 것이면 열린 스트림과 요청을 끊고(`reset`) 대화와
  // 입력창을 비운다. 넘겨받는 것이면 하던 일을 끊고 대화를 남긴다(`takeOverAndStop`). 남길 대화의 토큰이거나 토큰이 아니면
  // 아무것도 바꾸지 않는다. 든 주인이 없으면(처음이면) 이 토큰의
  // 주인을 든다.
  // 훅이 렌더마다 바뀌는 처리기를 ref 로 들어 듣기를 다시 세우지 않으므로 처리기는 그대로 넘긴다.
  // `signed-out` 도 앞서 든 주체의 대화와 입력창의 글을 비운다. 로그인했던 사람이 다른 곳에서 로그아웃한 것이기 때문이다. 든
  // 주체는 버려, 다음에 받은 토큰의 주체가 비운 화면에서 처음 든 주체가 되게 한다. `expired` 와 `denied` 는 비우지 않는다.
  const signedOut = () => {
    owner.current = null;
    reset();
    onSubjectChange();
    // 되돌릴 저장이 남아 있으면(뜰 때의 되돌리기와 겹쳤다) 앞 사람의 것이라 함께 지운다.
    if (agent !== null) {
      remove(sessionStore(), storageKey(agent));
      note();
    }
  };
  // 요청이 쓴 답(질문, 결정, 다시 잇기, 저장을 되돌리는 물음)이 `signed-out` 이어도 같은 길로 비운다. 일의 자리(`begin`)는 한 번
  // 지어지고 렌더마다 바뀌는 `agent` 와 처리기를 닫아 들 수 없어 ref 로 건넨다.
  useEffect(() => {
    latestSignedOut.current = signedOut;
  });
  const receive = (answer: TokenAnswer) => {
    if (answer.kind === "signed-out") {
      signedOut();
      return;
    }
    const identity = tokenIdentity(answer);
    if (identity === null) {
      return;
    }
    const change = changeFor(identity);
    if (change === "empties") {
      const held = owner.current;
      // 저장한 대화를 아직 그리지 못했으면(토큰을 받지 못해 멈췄다) 화면에 대화가 없어 걸린 질문을 저장에서 읽는다.
      const pending = restoreNow.current === "unauthorized" ? savedPending() : pendingQuestion;
      let carries =
        pending !== null && held !== null && login.url !== null && carriesPending(held, identity);
      if (carries && changedElsewhere()) {
        // 저장이 남았으면 그것으로 다시 그려 판정한다. 다른 페이지나 위젯이 지웠으면 그 질문은 보내지 않고 아래에서 비운다.
        // 여기서 비워 든 사람을 옮겨야, 다시 그리기 전에 온 다음 신호가 지운 질문을 보내지 않는다.
        if (hasSaved()) {
          redrawFromSaved();
          return;
        }
        carries = false;
      }
      if (pending !== null && held !== null && lacksLoginMark(held, identity)) {
        console.error(MISSING_LOGIN_MARK);
      }
      take(identity);
      reset();
      onSubjectChange();
      if (carries && pending !== null) {
        sendAsNewConversation(pending);
      }
      return;
    }
    // 토큰을 기다리는 질문이 있으면 그 일이 같은 답으로 넘겨받고, 그 질문이 새 대화의 시작이면 되살리지 않는다.
    if (asking.current && (change === "takes-over" || unrestored.current)) {
      return;
    }
    // 토큰을 받지 못해 멈춘 저장(거절, 만료로 뜬 위젯 등)이 있으면 그 저장의 주인부터 견주도록 다시 되돌린다.
    if (unrestored.current) {
      unrestored.current = false;
      setRestoreRound((round) => round + 1);
      return;
    }
    if (restoreNow.current === "unauthorized") {
      resumeRestore();
      return;
    }
    // 되돌리는 중이면 되돌리기가 같은 답을 견준다.
    if (restoreNow.current === "loading") {
      return;
    }
    if (change === "takes-over") {
      takeOverAndStop(identity);
      return;
    }
    take(identity);
  };
  const check = useTokenWatch(connection, (answer) => {
    receive(answer);
    onSignalAnswer(answer);
  });

  // 저장한 대화를 되돌린다. 에이전트가 바뀌면 그 에이전트의 저장을 본다. 길은 임베드가 한 번 짓는다.
  useLayoutEffect(() => {
    if (agent === null || connection === null) {
      setRestore("ready");
      return;
    }
    const storage = sessionStore();
    const key = storageKey(agent);
    const loaded = load(storage, key);
    if (loaded.kind !== "saved") {
      if (loaded.kind === "invalid") {
        remove(storage, key);
      }
      note();
      setRestore("ready");
      return;
    }
    note();
    setRestore("loading");
    const session = begin(connection);
    restoring.current = session.signal;
    void restoreSaved(session, loaded.saved, (restored) => {
      if (!session.signal.aborted) {
        restoring.current = null;
        setRestore(restored);
      }
    });
  }, [agent, connection, begin, note, restoreRound]);

  // 대화가 바뀔 때마다 저장한다. 되돌리기 전과 토큰을 받지 못한 동안에는 저장을 건드리지 않는다.
  useEffect(() => {
    const known = owner.current;
    const reading = restoring.current !== null && !restoring.current.aborted;
    if (agent === null || restore !== "ready" || known === null || reading) {
      return;
    }
    // 토큰을 기다리는 질문이 있는 동안 다른 페이지나 위젯이 저장을 바꿨으면 덮지 않는다. 넘겨받는 토큰이 오면 저장한
    // 것부터 견준다. 보내기 전의 질문은 저장에 들지 않아 덮지 않아도 잃는 것이 없다.
    if (asking.current && changedElsewhere()) {
      return;
    }
    save(sessionStore(), storageKey(agent), known, snapshotOf(conversation));
    note();
  }, [agent, restore, conversation, note, changedElsewhere]);

  const latestAsk = useRef(ask);
  useLayoutEffect(() => {
    latestAsk.current = ask;
  });
  const { continueFrom } = conversation;
  const send = useCallback(
    (request: string) => {
      if (agent === null || connection === null) {
        return;
      }
      const session = begin(connection, "question");
      setWait(null);
      setInvalid(false);
      dispatch({ type: "sent", request });
      latestAsk.current(session, { name: agent, request, continueFrom, origin: "typed" });
    },
    [agent, connection, begin, continueFrom],
  );

  // `waitingApproval` 은 렌더마다 새 객체를 돌려주므로, 콜백은 원시값인 멈춘 자리에만 기댄다.
  // 결정을 받을 수 없으면(기다리는 승인 묻기가 없거나 이미 보내는 중) `null` 이다.
  const waiting = waitingApproval(conversation);
  const pauseId = waiting === null || waiting.state.sending !== null ? null : waiting.pauseId;
  const runId = conversation.exchanges.at(-1)?.runId ?? null;
  const decide = useCallback(
    (decision: Decision) => {
      if (pauseId === null || runId === null || connection === null) {
        return;
      }
      const session = begin(connection);
      setWait(null);
      dispatch({ type: "deciding", decision: decision.decision });
      const body: DecisionBody =
        decision.decision === "approve"
          ? { decision: "approve", pause_index: pauseId }
          : { decision: "deny", reason: decision.reason, pause_index: pauseId };
      void runDecision(session, runId, pauseId, body, (rejected) => {
        if (!session.signal.aborted) {
          setWait(
            startWait("decide", rejected.detail.limit, rejected.detail.retryAfter, Date.now()),
          );
        }
      });
    },
    [connection, begin, pauseId, runId],
  );

  return {
    conversation,
    send,
    reset,
    decide,
    wait,
    invalid,
    restore,
    reconnect,
    receive,
    check,
    held: () => owner.current?.bundle ?? null,
    loggedOut: signedOut,
  };
}

/** 기다림의 남은 초가 줄어드는 때마다 `tick` 으로 다시 센다. 0 이 되면 멈추고 기다림은 남는다. `tick` 은 바뀌지 않아야 한다. */
function useCountdown(wait: LimitWait | null, tick: () => void): void {
  useEffect(() => {
    if (wait === null || wait.remaining === 0) {
      return;
    }
    const timer = setTimeout(tick, untilNextTick(wait, Date.now()));
    return () => {
      clearTimeout(timer);
    };
  }, [wait, tick]);
}
