// 위젯 한 벌. 두 임베드가 읽은 설정과 길을 받아 대화를 돌리고 화면을 그린다. iframe 방식은 WidgetPage 가 질의를,
// 페이지 안 방식은 element/ 의 커스텀 요소가 속성을 읽어 넘긴다. 테마·모드·밀도를 어디에 다는지는 임베드마다 다르다
// (web-widget 명세 "임베드", "테마·모드·밀도·글꼴"). 그래서 어떤 테마와 모드로 그릴지는 이 위젯이 정해 `onAppearance` 로
// 알리고, 임베드가 자기 자리에 단다. 대화는 useConversation 이 돌린다.
//
// - 열릴 때 값 파일(허용 출처와 요청 글자 수 상한, lib/runtime.ts)과, `site` 가 있으면 그 사이트의 위젯 설정(lib/widgetSettings.ts)을
//   받는다. 두 받기는 하나의 받는 상태로 합쳐지고(hooks/queries/receiving) 화면은 받는 중, 다 받음, 받아 오지 못함, 올바르지
//   않음 넷만 본다. 받는 동안은 틀만 그리고 입력을 막는다. 대화가 쓰는 길(`Connection`)은 둘 다 받은 뒤에 짓는다. 그래서
//   받기 전에는 토큰을 묻지 않고 저장한 대화를 되돌리는 일도 시작하지 않는다. 다시 받으면 풀릴 수 있는 실패는 알림과
//   "다시 시도"를 보이고 입력을 막는다.
// - 값마다 임베드 속성, 위젯 설정, 기본값의 차례로 앞선다(lib/resolve.ts). 밝기만 맨 앞에 사람이 고른 값이 있다. 위쪽 띠의
//   설정 메뉴의 다크 모드 스위치가 고른 값을 `localStorage` 에 남기고(lib/mode.ts), 위젯 설정이 스위치를 숨겼으면 설정
//   단추도 그리지 않고 저장소도 읽지 않는다. 숨기는지는 위젯 설정을 받아야 알아서, 받기 전에는 설정 단추도 그리지 않는다.
// - 설정이 잘못됐으면 대화 자리에 위험 알림을 보이고 입력 자리를 막는다. 에이전트가 없거나 패턴 밖인 때와, 길이 없는
//   때(페이지 안 방식이 번들의 기준 주소를 읽지 못했다, element/base.ts), 값 파일이나 위젯 설정이 없는 때(404)다. 에이전트나
//   길이 없으면 토큰도 묻지 않는다.
// - 고지(widget-login-state 명세 "고지"). 사이트가 어느 물음에든 `notice-required` 로 답하면(요청, 뜰 때와 돌아온 신호,
//   단추 뒤의 물음 모두 보관소가 답마다 알린다) 고지 확인 덮개가 서고 입력이 막힌다. "확인하고 질문하기"는 까닭
//   `notice-acknowledged` 를 실어 토큰을 다시 묻고, 마지막 답이 `notice-required` 가 아니게 되면 덮개가 걷힌다. 위젯은 확인을
//   어디에도 저장하지 않는다(기록하는 쪽은 사이트다). 보일 전문이 없거나 위젯 설정을 받을 `site` 가 없으면 덮개를 세울 수
//   없어 설정이 잘못된 것으로 다룬다(lib/notice.ts).
// - 예시 질문(widget-login-state 명세 "예시 질문")은 값 파일의 요청 글자 수 상한으로 거른 뒤(lib/examples.ts) 화면에 넘기고,
//   누르면 입력창을 거치지 않고 `send` 로 질문을 보낸다. 입력창에 적던 글은 그대로 둔다. 문의 링크는 위젯 설정의 주소를
//   그대로 넘긴다(주소의 검사는 위젯 설정을 옮길 때 지났다).
// - 만료와 되돌려 놓는 질문(widget-login-state 명세 "만료 알림과 되돌려 놓는 질문"). 마지막 답이 `expired` 이면 위젯 설정의
//   `expiry_notice_style` 의 모양으로 만료 알림을 세우고 보내기를 막는다(대화는 지우지 않는다). "다시 로그인"은 로그인 단추와
//   같은 창 열기를 쓰고, "로그인 없이 계속"(사이트가 `anonymous: true` 로 답했을 때만)은 까닭 `continue-anonymous` 를 실어
//   토큰을 다시 묻는다. 토큰이 오면 주체가 바뀌어 대화는 지워지고 입력창의 글만 남긴다(`keepDraft`). 실행이 서지 않은
//   거절(토큰 대신 상태 답, 서버의 401·422·429)은 질문을 입력창에 되돌리고 글이 있으면 되돌린 글 뒤에 이어 붙인다(lib/returned.ts).
// - URL 방식의 창(widget-login-state 티켓 11). 창 전체가 위젯이면 WidgetPage 가 `shape="window"` 와 문서 제목을 바꾸는
//   `onTitle` 을 넘긴다(제목은 위젯 설정의 탭 제목, 없으면 위젯 이름). 토큰 답이 `no-opener`(물을 곳이 없다)이면 `openerGone`
//   이 서서 화면이 "이 창을 연 페이지에서 다시 열어 주세요."를 보이고 입력창, 줄의 단추, "새 대화"를 막는다. 줄은 앞서 받은
//   답대로 남는다(`last` 를 바꾸지 않는다). 길(connection)이 바뀔 때까지 이어진다.
// - 넘겨받은 문제는 하나마다 console.error 로 남긴다. 임베드가 다시 그려도 글이 같으면 다시 남기지 않는다.
import type { Mode, ThemeKey } from "@agent-os/ui";
import {
  asksAgainOnTouch,
  DEFAULT_DENIAL,
  endedForLogin,
  EXPIRED_LOGIN_LABEL,
  judgeOthers,
  tokenIdentity,
  isSignedInAnswer,
  MISSING_LOGIN_MARK,
  noticeGateProblem,
  phaseOf,
  screenOf,
  selectExamples,
  sessionStore,
  storageKey,
  waitingApproval,
  WidgetScreen,
  type LoginView,
  type Received,
  type SelectedExamples,
  type TokenAnswer,
  type WidgetShape,
} from "@agent-os/widget-ui";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useReceiving } from "../../hooks/queries/receiving";
import { connect, type EmbedConnection } from "../../lib/connection";
import type { Embed } from "../../lib/embed";
import { modeSwitchOf, resolveWidget } from "../../lib/resolve";
import { mergeReturned } from "../../lib/returned";
import { useConversation } from "./useConversation";
import { useLoginWindow } from "./useLoginWindow";
import { useLogout } from "./useLogout";
import { useChosenMode, useSystemDark } from "./useMode";

/** 값을 받기 전에 입력창이 쓰는 글자 수 상한. 입력이 막혀 있어 화면에 드러나지 않는다. */
const PENDING_REQUEST_CHARS = Number.MAX_SAFE_INTEGER;

/** 위젯이 그릴 테마와 처음 밝기. `mode` 가 null 이면 기기의 설정을 따른다. */
export interface Appearance {
  readonly theme: ThemeKey;
  readonly mode: Mode | null;
}

export interface ConnectedWidgetProps {
  readonly embed: Embed;
  /** console.error 로 남길 글. 문제마다 하나이고, 무엇이 틀렸고 위젯이 어떻게 그리는지 든다. */
  readonly problems: readonly string[];
  /** 최종 사용자 경로에 닿는 길. null 이면 요청을 보낼 수 없는 설정이다. */
  readonly connection: EmbedConnection | null;
  /** 그릴 테마와 처음 밝기가 정해지거나 바뀔 때, 그리기 전에 부른다. 임베드가 자기 자리의 속성에 단다. */
  readonly onAppearance: (appearance: Appearance) => void;
  /** 위젯 창의 모양. 기본은 떠 있는 창이고 URL 방식의 창 전체가 위젯인 모양은 `window` 다. */
  readonly shape?: WidgetShape;
  /** 문서 제목으로 쓸 글(위젯 설정의 탭 제목, 없으면 위젯의 이름)이 정해지거나 바뀔 때 부른다. 비었으면 부르지 않는다. */
  readonly onTitle?: (title: string) => void;
}

function receivedOf(status: "receiving" | "ready" | "failed" | "invalid"): Received {
  return status === "ready" ? "ready" : status === "failed" ? "failed" : "receiving";
}

export function ConnectedWidget({
  embed,
  problems,
  connection: embedded,
  onAppearance,
  shape,
  onTitle,
}: ConnectedWidgetProps) {
  const [draft, setDraft] = useState("");
  const { receiving, retry } = useReceiving(embedded?.baseUrl ?? null, embed.site);
  const values = receiving.status === "ready" ? receiving.values : null;
  const settings = receiving.status === "ready" ? receiving.settings : null;
  // 사람이 고른 밝기는 스위치를 숨기지 않는다고 알았을 때만 읽는다. 숨기는지는 합친 값에서 보므로, 고른 값 없이 한 번
  // 합쳐 알아낸 뒤 고른 값을 넣어 다시 합친다.
  const { chosen, choose } = useChosenMode({
    readable: modeSwitchOf(embed, settings) === "shown",
  });
  const resolved = useMemo(() => resolveWidget(embed, settings, chosen), [embed, settings, chosen]);
  const systemDark = useSystemDark();
  const showsSwitch = resolved.modeSwitch === "shown";
  // 기기의 설정을 따르는 중이면 지금 보이는 밝기(기기의 설정)가 스위치의 처음 상태다.
  const dark = resolved.mode === null ? systemDark : resolved.mode === "dark";
  // 지난 토큰 답. 누가 물었든(요청, 돌아온 신호, 로그인 단추, 화면을 누름) 보관소가 받은 답마다 알려, 화면이 늘 마지막 답
  // 하나로 정해진다. 거절 알림은 따로 든다. 거절 문장은 사이트가 낸 것이라 화면에만 보이고 console 에는 남기지 않는다.
  const [last, setLast] = useState<TokenAnswer | null>(null);
  // 로그인 요구의 갈래를 가를 때 대화가 읽는다. `last` 와 같은 값이고, 답이 온 순간 바로 읽혀야 해서 ref 로도 든다.
  const latestAnswer = useRef<TokenAnswer | null>(null);
  const [denial, setDenial] = useState<string | null>(null);
  // URL 방식의 창이 물을 곳을 잃었다(lib/token.ts 의 `no-opener`). 한 번 서면 이 길이 이어지는 동안 그대로다. 화면은 문장을 보이고
  // 입력창과 줄의 단추와 "새 대화"를 막되, 줄은 앞서 받은 답(`last`)대로 남긴다. 그래서 이 답은 `last` 를 바꾸지 않는다.
  const [openerGone, setOpenerGone] = useState(false);
  // 로그아웃이 다음 답을 기다리는 동안 보관소의 답을 판정하는 처리기. 길이 서기 전에 `observe` 가 지어져 ref 로 건넨다.
  const answerWatch = useRef<(answer: TokenAnswer) => void>(() => undefined);
  // 돌아온 신호가 받은 답만 알리는 처리기. 새 창을 연 채 보낸 질문의 답과 가르려고 따로 둔다.
  const signalWatch = useRef<(answer: TokenAnswer) => void>(() => undefined);
  const observe = useCallback((answer: TokenAnswer) => {
    if (answer.kind === "no-opener") {
      setOpenerGone(true);
      // 로그아웃 판정은 받지 못한 답으로 받는다(판정하지 않는다).
      answerWatch.current(answer);
      return;
    }
    latestAnswer.current = answer;
    setLast(answer);
    if (answer.kind === "denied") {
      setDenial(answer.message ?? DEFAULT_DENIAL);
    } else if (isSignedInAnswer(answer)) {
      setDenial(null);
    }
    answerWatch.current(answer);
  }, []);
  // 둘 다 받은 뒤에야 길이 선다. 그 전에는 null 이라 대화가 토큰을 묻지도 저장한 대화를 되돌리지도 않는다. 에이전트가
  // 없거나 잘못된 위젯(설정 오류)도 길을 세우지 않는다. 보낼 요청이 없는 위젯이 사이트에 토큰을 물으면 안 된다. 에이전트는
  // 속성이나 위젯 설정이 준 것이라 합친 값을 본다.
  const connection = useMemo(() => {
    const { agent } = resolved;
    if (embedded === null || values === null || agent === null) {
      return null;
    }
    return connect(embedded, values.allowedOrigins, (answer) => {
      // 토큰을 받을 때마다 같은 저장소의 다른 에이전트의 대화에도 같은 표를 댄다(로그아웃한 사람의 것은 지우고, 넘겨받을
      // 것은 넘겨받는다). 이 위젯의 화면에 대화가 없어도 같다.
      const identity = tokenIdentity(answer);
      if (identity !== null) {
        judgeOthers(sessionStore(), storageKey(agent), identity);
      }
      observe(answer);
    });
  }, [embedded, values, resolved.agent, observe]);
  // 길이 바뀌면 앞 길의 답과 알림은 이 길의 것이 아니다.
  useEffect(() => {
    latestAnswer.current = null;
    setLast(null);
    setDenial(null);
    setOpenerGone(false);
  }, [connection]);
  // 고지 확인 덮개는 지난 답이 `notice-required` 인 동안 서고, 토큰이나 다른 답이 오면 걷힌다. 보관소(lib/keeper)가 누가
  // 물었든 답마다 알려, 요청이 함께 쓴 답도 놓치지 않는다.
  const noticeRequired = last !== null && last.kind === "notice-required";
  const [acknowledging, setAcknowledging] = useState(false);
  // 고지 확인을 요구받았는데 보일 전문이 없거나 위젯 설정을 받을 `site` 가 없으면 덮개를 세울 수 없다. 설정이 잘못된
  // 것이라 위험 알림을 보이고 입력을 막는다.
  const gateProblem = noticeRequired ? noticeGateProblem(embed.site, resolved.noticeFull) : null;
  // "로그인 없이 계속"을 골라 받은 토큰으로 주체가 바뀔 때는 대화만 비우고 입력창의 글은 남긴다(명세 "만료 알림과 되돌려 놓는
  // 질문"). 그 자리의 같은 사람이 고른 것이라 앞 사람의 글이 다른 사람의 토큰으로 나가는 경우가 아니다. 다른 때 대화를
  // 비우면(넘겨받지 못하는 사람으로 바뀌었거나 로그아웃했다) 글도 비운다. 로그인해서 넘겨받으면 대화와 함께 글도 남는다.
  const keepDraft = useRef(false);
  // 실행이 서지 않은 채 막힌 질문(422, 429, 401, 토큰을 받지 못함, 만료, 거절)은 입력창에 되돌린다. 그사이 사람이 적은 글은
  // 덮지 않고 되돌리는 글 뒤에 잇는다(lib/returned.ts).
  const {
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
    held,
    loggedOut,
  } = useConversation(
    resolved.agent,
    connection,
    (request) => {
      setDraft((typed) => mergeReturned(request, typed));
    },
    // 돌아온 신호로 대화를 비우면 앞 사람이 적던 글도 지운다. 넘겨받으면 부르지 않는다.
    () => {
      if (!keepDraft.current) {
        setDraft("");
      }
    },
    (answer) => {
      signalWatch.current(answer);
    },
    { url: resolved.loginUrl, lastAnswer: () => latestAnswer.current },
  );
  // 고지 확인과 "로그인 없이 계속" 뒤의 답은 요청이 쓴 답이 아니라 대화가 스스로 받지 못한다. 로그인 단추 뒤의 물음처럼
  // `receive` 로 알려, 그 사이에 사람이 바뀌었으면 대화를 비우거나 넘겨받는다(입력창은 위의 규칙대로). 토큰을 받았으면 `receive` 가 토큰이
  // 없어 멈췄던 저장의 되돌리기를 다시 연다. 렌더마다 바뀌는 처리기는 ref 로 든다.
  const afterAcknowledge = useRef<(answer: TokenAnswer) => void>(() => undefined);
  const afterContinue = useRef<(answer: TokenAnswer) => void>(() => undefined);
  useEffect(() => {
    afterAcknowledge.current = receive;
    afterContinue.current = (answer) => {
      // 글을 남기는 것은 토큰의 주체가 바뀌는 때뿐이다. 다른 답(`signed-out` 등)이 비우는 입력창은 그대로 비운다.
      keepDraft.current = answer.kind === "token";
      try {
        receive(answer);
      } finally {
        keepDraft.current = false;
      }
    };
  });
  // "로그인 없이 계속" 뒤의 답을 기다리는 중. 단추가 불러오는 중이 되고 누름을 무시한다.
  const [continuing, setContinuing] = useState(false);
  // 물을 곳을 잃은 URL 방식의 창(`openerGone`)에서는 덮개를 세우지 않는다. 확인을 눌러도 토큰을 물을 수 없고, 덮개가 서 있으면
  // 그 위에서 문장이 가려진다.
  const gate =
    noticeRequired && !openerGone && gateProblem === null && connection !== null
      ? {
          acknowledging,
          onAcknowledge: () => {
            setAcknowledging(true);
            void connection
              .ask("notice-acknowledged")
              .then((answer) => {
                afterAcknowledge.current(answer);
              })
              .finally(() => {
                setAcknowledging(false);
              });
          },
        }
      : null;
  // 고지 전문을 보이는 중. 고지 확인 덮개가 서면 접어, 확인이 끝난 뒤에 전문이 다시 서지 않게 한다.
  const [noticeOpen, setNoticeOpen] = useState(false);
  const gating = gate !== null;
  useEffect(() => {
    if (gating) {
      setNoticeOpen(false);
    }
  }, [gating]);
  // 예시 질문. 요청 글자 수 상한을 알아야 거를 수 있어 값 파일을 받은 뒤에만 서고, 거른 질문의 까닭은 문제로 남긴다.
  const examples = useMemo<SelectedExamples>(
    () =>
      values === null
        ? { shown: [], problems: [] }
        : selectExamples(resolved.exampleQuestions, values.requestChars),
    [resolved.exampleQuestions, values],
  );
  const screen = screenOf(last);
  const loginWindow = useLoginWindow(resolved.loginUrl, connection, last, receive, check, () => {
    setDenial(null);
  });
  const logout = useLogout(resolved.logoutUrl, resolved.logoutMethod, connection, {
    receive,
    loggedOut,
    held,
    recheck: check,
  });
  useEffect(() => {
    answerWatch.current = logout.watch;
    signalWatch.current = logout.signal;
  });
  const misconfigured =
    embedded === null ||
    receiving.status === "invalid" ||
    (resolved.agentDecided && resolved.agent === null) ||
    gateProblem !== null;
  const ready = receiving.status === "ready" && !misconfigured;
  const locked = ready && screen.kind === "locked";
  // 로그인 주소 없이 로그인해야 하는 화면은 사람이 할 수 있는 일이 없다. 사이트 관리자가 고칠 일이라 console 에 남긴다.
  const lockedWithoutUrl = locked && resolved.loginUrl === null;
  useEffect(() => {
    if (lockedWithoutUrl) {
      console.error(
        "사이트가 로그인하지 않았다고 답했지만 위젯 설정에 로그인 주소가 없어 로그인 단추를 그릴 수 없습니다. 위젯 설정의 로그인 주소를 채워 주세요.",
      );
    }
  }, [lockedWithoutUrl]);

  // 로그인 요구로 끝난 질문이 있는데 마지막 답이 로그인 확인 표시 없는 로그인한 사람의 토큰이면, 사이트 백엔드가 표시를 빠뜨린
  // 것이라 console 에 남긴다. 안내의 모양과 상관없고 로그인 주소가 없어도 같다. 안내가 새로 서거나 마지막 답이 표시 없는
  // 로그인한 사람의 토큰으로 바뀔 때 한 줄이고, 그런 토큰 답이 이어지는 동안에는 다시 남기지 않는다.
  const identity = last === null ? null : tokenIdentity(last);
  const unmarked = identity !== null && identity.signedIn && !identity.loginVerified;
  const lastLoginEndedId =
    conversation.exchanges.findLast((exchange) => endedForLogin(exchange.outcome))?.id ?? null;
  const missingMarkFor = unmarked ? lastLoginEndedId : null;
  useEffect(() => {
    if (missingMarkFor !== null) {
      console.error(MISSING_LOGIN_MARK);
    }
  }, [missingMarkFor]);

  // 단추를 누른 뒤의 문장과 링크는 누른 단추 곁에만 선다. 안내의 단추와 그 밖의 단추(줄, 카드, 만료 알림)를 가른다.
  const [pressedBy, setPressedBy] = useState<"notice" | "other">("other");
  const pressLogin = (by: "notice" | "other") => () => {
    setPressedBy(by);
    loginWindow.open();
  };
  const windowFor = (by: "notice" | "other") => (pressedBy === by ? loginWindow.state : "idle");
  const loginButton =
    resolved.loginUrl === null
      ? null
      : {
          label: resolved.loginLabel,
          url: resolved.loginUrl,
          window: windowFor("other"),
          onPress: pressLogin("other"),
          // 줄 밖의 안내 단추(카드, 막대, 소개)가 읽는 값이다. 줄 안의 단추는 줄의 `frozen` 이 막는다.
          disabled: openerGone,
        };
  // 로그인 요구로 끝난 질문 아래의 안내. 위젯이 스스로 로그인 단추를 그리는 두 때(만료 알림, 로그인 없이 계속할 수 없는 거절)에는
  // 안내에 단추를 두지 않아, 같은 일을 하는 단추가 둘이 되지 않는다.
  const notice: LoginView["notice"] =
    resolved.loginUrl === null
      ? null
      : {
          button:
            ready && (screen.kind === "expired" || screen.kind === "locked")
              ? null
              : {
                  url: resolved.loginUrl,
                  window: windowFor("notice"),
                  onPress: pressLogin("notice"),
                  disabled: openerGone,
                },
        };
  // 만료 알림. "다시 로그인"은 로그인 단추와 같은 길이고(창을 열고 든 토큰을 버린 뒤 묻는다) 글만 다르다. "로그인 없이 계속"은
  // 사이트가 `anonymous: true` 로 답했을 때만 선다. 누르면 까닭 `continue-anonymous` 를 실어 곧바로 묻는다.
  const continueAnonymous = () => {
    if (connection === null || continuing) {
      return;
    }
    setContinuing(true);
    void connection
      .ask("continue-anonymous")
      .then((answer) => {
        afterContinue.current(answer);
      })
      .finally(() => {
        setContinuing(false);
      });
  };
  const expiry: LoginView["expiry"] =
    ready && screen.kind === "expired"
      ? {
          style: resolved.expiryNoticeStyle,
          login:
            resolved.loginUrl === null
              ? null
              : {
                  label: EXPIRED_LOGIN_LABEL,
                  url: resolved.loginUrl,
                  window: windowFor("other"),
                  onPress: pressLogin("other"),
                },
          anonymous: screen.anonymous ? { busy: continuing, onPress: continueAnonymous } : null,
        }
      : null;
  let line: LoginView["line"] = null;
  // 첫 답이 오기 전에는 줄을 세우지 않는다. 로그인한 사람에게 "로그인하지 않음"이 잠깐 비치지 않게 하려는 것이다. 물을 곳을
  // 잃었는데 받은 답이 없으면(주소를 직접 열었다) 더 기다릴 답이 없으므로 "로그인하지 않음"을 세운다. 만료 알림이 서는 화면은
  // 알림이 로그인 단추를 들고 있어 줄에 단추를 세우지 않는다(단추가 둘이 되지 않게 한다).
  if (ready && (last !== null || openerGone)) {
    if (screen.kind === "signed-in") {
      line = {
        kind: "signed-in",
        frozen: openerGone,
        name: screen.name,
        logout:
          resolved.logoutUrl === null
            ? null
            : {
                url: resolved.logoutUrl,
                window: logout.window,
                busy: logout.busy,
                onPress: logout.press,
              },
      };
    } else if (loginButton !== null && screen.kind !== "expired") {
      // 질문이 막힌 화면은 단추를 안내(카드 등) 쪽에 두므로 줄에는 글만 선다.
      line = {
        kind: "logged-out",
        frozen: openerGone,
        button: screen.kind === "locked" ? null : loginButton,
      };
    }
  }
  const login: LoginView = {
    line,
    notice,
    noOpener: openerGone,
    gate: !locked
      ? null
      : loginButton === null
        ? { kind: "no-url" }
        : { kind: "button", style: resolved.loginPromptStyle, button: loginButton },
    denial,
    // 물을 곳을 잃었으면 답을 받지 못했다는 알림은 세우지 않는다. 그 알림의 "페이지를 새로 고쳐 주세요."는 이 창에 맞지 않고, 문장이
    // 까닭을 말한다. 로그아웃됐는지 모르므로 대화와 입력창은 그대로 남는다(패키지 lib/logout.ts 의 판정).
    logoutNote: openerGone ? null : logout.note,
    expiry,
    onTouch: () => {
      if (asksAgainOnTouch(last)) {
        check();
      }
    },
  };

  const { theme, mode } = resolved;
  useLayoutEffect(() => {
    onAppearance({ theme, mode });
  }, [onAppearance, theme, mode]);

  // 문서의 제목. 위젯 설정의 탭 제목이고, 없으면 위젯의 이름이다. 정해지기 전(이름이 빈 값)에는 알리지 않는다.
  const title = resolved.tabTitle ?? resolved.heading;
  useEffect(() => {
    if (title !== "") {
      onTitle?.(title);
    }
  }, [onTitle, title]);

  // 배열은 그릴 때마다 새로 올 수 있어 앞서 남긴 글과 견준다.
  const logged = useRef<string | null>(null);
  const resolvedProblems = resolved.problems;
  const exampleProblems = examples.problems;
  useEffect(() => {
    const all = [
      ...problems,
      ...resolvedProblems,
      ...exampleProblems,
      ...(gateProblem === null ? [] : [gateProblem]),
    ];
    const key = JSON.stringify(all);
    if (key === logged.current) {
      return;
    }
    logged.current = key;
    for (const problem of all) {
      console.error(problem);
    }
  }, [problems, resolvedProblems, exampleProblems, gateProblem]);

  const received = receivedOf(receiving.status);
  const phase = phaseOf(conversation);
  return (
    <WidgetScreen
      login={login}
      heading={resolved.heading}
      shape={shape}
      modeSwitch={
        showsSwitch
          ? {
              dark,
              onChange: (on) => {
                choose(on ? "dark" : "light");
              },
            }
          : null
      }
      notice={{
        summary: resolved.noticeSummary,
        full: resolved.noticeFull,
        style: resolved.noticeFullStyle,
        open: noticeOpen,
        onOpenChange: setNoticeOpen,
        gate,
      }}
      examples={{
        questions: examples.shown,
        style: resolved.exampleStyle,
        // 예시 질문은 입력창을 거치지 않아 입력창에 적던 글을 지우지 않는다. 질문의 보내기가 거절 알림을 거둔다.
        onAsk: (question) => {
          setDenial(null);
          send(question);
        },
      }}
      contactUrl={resolved.contactUrl}
      intro={resolved.intro}
      placeholder={resolved.placeholder}
      misconfigured={misconfigured}
      received={received}
      onRetryReceived={retry}
      exchanges={conversation.exchanges}
      restarted={conversation.restarted}
      announcements={conversation.announcements}
      sendBlocked={
        received !== "ready" ||
        restore !== "ready" ||
        locked ||
        // 만료 알림이 선 동안은 보내기만 막는다. 입력창의 글은 남아 사람이 고칠 수 있다(덮는 상자는 입력창을 덮는다).
        expiry !== null ||
        openerGone ||
        phase !== "idle" ||
        (wait !== null && wait.remaining > 0)
      }
      wait={wait}
      invalid={invalid}
      paused={phase === "paused"}
      onDecide={decide}
      // 결정을 보내는 동안은 결정 응답이 결말 전이라 막는다. 결정을 기다리기만 할 때는 열려 있다. 끊겨 다시 잇는 동안도
      // 붙은 응답이 없어 열려 있다. 되돌리는 동안은 고를 대화가 아직 없어 막는다. 값을 받기 전에는 대화가 없다.
      newConversationDisabled={
        received !== "ready" ||
        locked ||
        openerGone ||
        restore === "loading" ||
        (phase === "running" && reconnect === null) ||
        (waitingApproval(conversation)?.state.sending ?? null) !== null
      }
      draft={draft}
      onDraftChange={setDraft}
      onSend={(request) => {
        setDraft("");
        setDenial(null);
        send(request);
      }}
      // "다시 보내기"는 그 교환의 요청을 다시 보낼 뿐이라 입력창을 비우지 않는다. 그 요청이 401·422·429 로 돌아오면
      // 되돌리는 글을 앞에 두고 입력창에 있던 글을 잇는다(위 useConversation 의 onReturn, lib/returned 의 mergeReturned).
      onRetry={(request) => {
        setDenial(null);
        send(request);
      }}
      onNewConversation={() => {
        setDenial(null);
        reset();
      }}
      requestChars={values === null ? PENDING_REQUEST_CHARS : values.requestChars}
      restore={restore}
      reconnect={reconnect}
    />
  );
}
