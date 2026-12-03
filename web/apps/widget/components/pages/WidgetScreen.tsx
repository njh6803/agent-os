// 위젯 화면. 읽은 임베드 설정과 대화의 상태를 받아 그린다. 설정을 읽고 테마를 다는 것은 두 임베드(iframe 방식의
// WidgetPage, 페이지 안 방식의 element/WidgetElement)이고, 대화를 돌리는 것은 ConnectedWidget 이다. 스토리가 이 화면을
// 폭 320px 과 400px 에서 그린다.
//
// - 설정이 잘못됐으면(어느 때인지는 ConnectedWidget 의 머리 주석) 대화 자리에 위험 알림을 보이고 입력 자리를 막는다
//   (web-widget 명세 "임베드"의 잘못 준 속성).
// - 열릴 때 받는 것(값 파일 `lib/runtime.ts` 와, `site` 가 있으면 위젯 설정)은 하나의 받는 상태로 합쳐져 이 화면에 온다
//   (`received`, lib/receiving.ts). 받는 동안은 틀(위쪽 띠와 빈 대화 자리)만 그리고 입력 자리를 막는다. 다시 받으면 풀릴 수
//   있는 실패는 알림 "위젯 설정을 받아 오지 못했습니다."와 "다시 시도" 단추를 보이고 입력 자리를 막는다. 어느 하나가 없는
//   404 는 위의 설정 오류와 같은 알림이다(widget-runtime-values 명세 "받지 못했을 때", widget-login-state 명세 "값 파일과
//   합치기").
// - 저장한 대화를 되돌리는 동안은 대화 자리에 진행 표시만 보이고, 토큰을 받지 못해 그리지 못했으면 401 과 같은 알림을
//   보인다. 둘 다 입력 자리를 막는다(web-widget 명세 "저장"의 묶음 견주기). 앞 사람의 대화를 토큰 없이 그리지 않기
//   위해서다.
// - 교환이 없으면 첫 화면이고, 있으면 대화 목록이다. 다시 시작한 대화는 교환이 비어도(그 시작이 422·429 로
//   입력창에 돌아왔을 때) 대화 목록이다. 맨 위의 정보 알림을 남긴 채 보내기 때문이다(web-widget 명세 "요청이 거절될
//   때"의 이어 가기 404).
// - 숨긴 role="status" 영역 하나가 새 도구 줄, 승인 묻기, 끝난 출력을 생긴 차례로 한 번씩 읽는다. 글마다 문단 하나를 덧붙여,
//   화면 읽기 프로그램은 더해진 문단만 읽는다. 영역은 처음부터 서 있어야 더해진 것을 읽으므로 늘 그린다. 끝난 출력만
//   `MarkdownText` 로 기호를 뗀 글을 문단 안에 낸다(제목, 표, 링크 요소가 없어 화면의 것과 두 벌로 잡히지 않는다. ADR 0053).
// - 포커스 차례는 문서의 차례 그대로다. 위쪽 띠의 "설정" → "새 대화" → 대화 영역 → 대화 안의 버튼 → 입력창 → 보내기.
//   대화 영역이 포커스를 받는 까닭은 organisms/Conversation 의 머리 주석이다. 스위치를 숨긴 위젯에는 "설정"이 없다.
// - 위쪽 띠의 설정 단추(`modeSwitch`)는 다크 모드 스위치가 든 메뉴를 연다. 덮개는 대화 자리와 입력 자리를 덮는 대화상자다.
//   덮개가 서 있는 동안 덮인 자리는 포커스를 받지 못하고, 닫히면 포커스가 입력창으로 간다. 위쪽 띠는 덮이지 않아 설정
//   단추가 쓰이므로 덮개는 모달이 아니다(organisms/Overlay).
// - 고지(`notice`, widget-login-state 명세 "고지"). 입력창 아래의 고지 줄(organisms/NoticeLine)이 짧은 글과 "고지 전문"
//   단추를 그린다. 전문은 위젯 설정이 고른 모양대로 줄 안의 펼침, 덮개, 대화 끝의 카드로 선다. 사이트가 고지 확인을 요구하면
//   (`notice.gate`) 고지 확인 덮개가 서고 입력창이 막힌다. 덮개는 한 번에 하나이고 차례는 고지 확인, 부르는 쪽이 준 덮개
//   (`overlay`), 고지 전문이다. 앞의 것이 닫혀야 뒤의 것이 선다.
import { Alert, Button, MarkdownText, Progress } from "@agent-os/ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Announcement, Exchange, Decision } from "../../lib/conversation";
import type { LimitWait } from "../../lib/limit";
import { noticeParagraphs } from "../../lib/notice";
import type { Reconnect } from "../../lib/reconnect";
import { LOCKED_PLACEHOLDER, SIGNED_OUT_WITHOUT_URL } from "../../lib/login";
import { LOGOUT_FAILED, LOGOUT_UNRECEIVED, type LogoutNote } from "../../lib/logout";
import type { LoginPromptStyle, NoticeFullStyle } from "../../lib/widgetSettings";
import { Welcome } from "../molecules/Welcome";
import { Composer } from "../organisms/Composer";
import { Conversation } from "../organisms/Conversation";
import { FailureAlert } from "../organisms/FailureAlert";
import {
  LoginBar,
  LoginCard,
  LoginIntro,
  LoginLine,
  type LoginButton,
  type LoginLineProps,
} from "../organisms/Login";
import { FULL_TITLE, NoticeFullCard, NoticeFullOverlay } from "../organisms/NoticeFull";
import { GATE_TITLE, NoticeGate } from "../organisms/NoticeGate";
import { NoticeLine } from "../organisms/NoticeLine";
import { Overlay } from "../organisms/Overlay";
import type { ModeSwitch } from "../organisms/SettingsMenu";
import { TopBar } from "../organisms/TopBar";
import { WidgetFrame } from "../templates/WidgetFrame";
import type { Restore } from "./useConversation";

/** 열릴 때 받는 것(값 파일, 위젯 설정)의 자리. 받는 중, 다 받음, 다시 받으면 풀릴 수 있는 실패. */
export type Received = "receiving" | "ready" | "failed";

/** 대화 자리와 입력 자리를 덮는 덮개. 이름은 반드시 준다(organisms/Overlay). */
export interface Overlaid {
  readonly name: string;
  readonly body: ReactNode;
}

/** 고지 확인 덮개. 사이트가 `notice-required` 로 답했고 보일 전문이 있을 때만 준다. */
export interface NoticeGateState {
  /** "확인하고 질문하기" 뒤 답을 기다리는 중이다. */
  readonly acknowledging: boolean;
  /** 까닭 `notice-acknowledged` 를 실어 토큰을 다시 묻는다. */
  readonly onAcknowledge: () => void;
}

/** 위젯 설정이 정한 고지의 글과 보이는 법, 그리고 고지 확인 덮개. */
export interface NoticeProps {
  /** 고지 줄의 짧은 글. */
  readonly summary: string | null;
  /** 고지 전문(문단은 빈 줄로 가른다). */
  readonly full: string | null;
  readonly style: NoticeFullStyle;
  /** 고지 전문을 보이는 중이다(펼쳤거나, 덮개나 카드가 서 있다). 고지 확인 덮개가 서 있는 동안에는 보이지 않는다. */
  readonly open: boolean;
  /** 고지 줄의 "고지 전문"이나 덮개·카드의 "닫기"를 눌렀다. */
  readonly onOpenChange: (open: boolean) => void;
  /** null 이면 고지를 확인하라는 답을 받지 않았거나 덮개를 세울 수 없다. */
  readonly gate: NoticeGateState | null;
}

/** 고지가 없는 위젯. */
export const NO_NOTICE: NoticeProps = {
  summary: null,
  full: null,
  style: "inline",
  open: false,
  onOpenChange: () => {},
  gate: null,
};

/** 로그아웃 알림마다의 색조와 문구. 실패는 위험, 답을 받지 못해 판정하지 못함은 경고다. */
const LOGOUT_ALERTS = {
  failed: { tone: "danger", ...LOGOUT_FAILED },
  unreceived: { tone: "warning", ...LOGOUT_UNRECEIVED },
} as const;

/**
 * 로그인해야 질문할 수 있는 화면의 안내. 단추가 있으면 그 모양(`style`)대로 서고, 로그인 주소가 없으면 단추 없이 글만 선다.
 */
export type LoginGate =
  | { readonly kind: "button"; readonly style: LoginPromptStyle; readonly button: LoginButton }
  | { readonly kind: "no-url" };

/** 로그인 상태가 화면에 미치는 것 하나로 묶은 것. 정하는 쪽은 ConnectedWidget 이다. */
export interface LoginView {
  /** 위쪽 띠 아래의 로그인 상태 줄. null 이면 그리지 않는다. */
  readonly line: LoginLineProps | null;
  /** 로그인해야 질문할 수 있는 화면이다. 입력과 "새 대화"를 막고 안내를 보인다. */
  readonly gate: LoginGate | null;
  /** 거절 알림의 제목. null 이면 알림이 없다. */
  readonly denial: string | null;
  /** 로그아웃 단추 뒤의 알림. 대화 끝에 선다. 없거나 null 이면 알림이 없다. */
  readonly logoutNote?: LogoutNote | null;
  /** 위젯 안을 눌렀다. */
  readonly onTouch: () => void;
}

export interface WidgetScreenProps {
  readonly login: LoginView;
  readonly heading: string;
  /** 위쪽 띠의 설정 메뉴에 드는 다크 모드 스위치. null 이면(스위치를 숨겼거나 아직 모른다) 설정 단추를 그리지 않는다. */
  readonly modeSwitch: ModeSwitch | null;
  /**
   * 서 있는 다른 덮개(뒤 티켓이 더한다). null 이면 덮지 않는다. 덮개는 한 번에 하나이고, 차례는 고지 확인, 이 덮개, 고지 전문
   * 이다. 앞의 것이 닫혀야 뒤의 것이 선다.
   */
  readonly overlay: Overlaid | null;
  readonly notice: NoticeProps;
  readonly intro: string | null;
  /** 비어 있는 입력창에 보이는 안내 문구. */
  readonly placeholder: string;
  /** 요청을 보낼 수 없는 설정이다. */
  readonly misconfigured: boolean;
  /** 열릴 때 받는 것의 자리. 다 받기 전에는 틀만 그리고 입력을 막는다. */
  readonly received: Received;
  /** 받지 못했을 때의 "다시 시도". 실패한 받기만 다시 받는다. */
  readonly onRetryReceived: () => void;
  readonly exchanges: readonly Exchange[];
  /** 이어 갈 대화를 서버가 찾지 못해 새 대화로 다시 시작했다. */
  readonly restarted: boolean;
  /** 숨긴 읽기 영역이 읽을 글. 생긴 차례다. */
  readonly announcements: readonly Announcement[];
  /** 실행이 돌거나 멈춰 있거나 상한의 기다림이 남아 보내지 못한다. 보내기와 "다시 보내기"를 막는다. */
  readonly sendBlocked: boolean;
  /** 상한(429)에 걸려 기다리는 중. 입력창 위 띠가 선다. */
  readonly wait: LimitWait | null;
  /** 앞 요청이 422 로 되돌아왔다. */
  readonly invalid: boolean;
  /** 승인 묻기가 결정을 기다리며 멈춰 있다. 입력창을 막고 그 위 띠가 먼저 고르라고 한다. */
  readonly paused: boolean;
  /** 결정을 기다리는 승인 묻기에 결정을 보낸다. */
  readonly onDecide: (decision: Decision) => void;
  /** 응답이 결말 전이라 새 대화를 막는다. */
  readonly newConversationDisabled: boolean;
  readonly draft: string;
  readonly onDraftChange: (value: string) => void;
  readonly onSend: (request: string) => void;
  readonly onRetry: (request: string) => void;
  readonly onNewConversation: () => void;
  /** 요청 글자 수 상한(코드 포인트). */
  readonly requestChars: number;
  /** 저장한 대화를 되돌린 자리. */
  readonly restore: Restore;
  /** 끊긴 실행에 다시 잇는 중. 입력창 위 띠가 서고 목록의 진행 표시가 숨는다. */
  readonly reconnect: Reconnect | null;
}

const noop = () => {};

/** 마지막 교환이 단계 상한(`loop_limit`)으로 실패했으면 그 번호. 그 알림은 버튼 없이 입력창으로 포커스를 보낸다. */
function focusFor(exchanges: readonly Exchange[]): number | null {
  const last = exchanges.at(-1);
  return last?.outcome?.kind === "failed" && last.outcome.cause === "loop_limit" ? last.id : null;
}

export function WidgetScreen({
  login,
  heading,
  modeSwitch,
  overlay: otherOverlay,
  notice,
  intro,
  placeholder,
  misconfigured,
  received,
  onRetryReceived,
  exchanges,
  restarted,
  announcements,
  sendBlocked,
  wait,
  invalid,
  paused,
  onDecide,
  newConversationDisabled,
  draft,
  onDraftChange,
  onSend,
  onRetry,
  onNewConversation,
  requestChars,
  restore,
  reconnect,
}: WidgetScreenProps) {
  // 고지 전문. 문단이 하나도 없으면(비었다) 없는 것으로 본다.
  const paragraphs = notice.full === null ? [] : noticeParagraphs(notice.full);
  const fullText = paragraphs.length === 0 ? null : paragraphs;
  // 고지 확인 덮개가 서 있는 동안에는 고지 전문을 보이지 않는다(덮개는 한 번에 하나이고 고지 확인이 먼저다).
  const fullOpen = notice.open && notice.gate === null;
  const closeFull = () => {
    notice.onOpenChange(false);
  };

  // 서 있는 덮개는 하나다. 차례는 고지 확인, 다른 덮개, 고지 전문.
  let overlay: Overlaid | null = null;
  if (notice.gate !== null && fullText !== null) {
    overlay = {
      name: GATE_TITLE,
      body: (
        <NoticeGate
          paragraphs={fullText}
          acknowledging={notice.gate.acknowledging}
          onAcknowledge={notice.gate.onAcknowledge}
        />
      ),
    };
  } else if (otherOverlay !== null) {
    overlay = otherOverlay;
  } else if (fullOpen && notice.style === "overlay" && fullText !== null) {
    overlay = {
      name: FULL_TITLE,
      body: <NoticeFullOverlay paragraphs={fullText} onClose={closeFull} />,
    };
  }
  const fullCard =
    fullOpen && notice.style === "card" && fullText !== null && overlay === null ? (
      <NoticeFullCard paragraphs={fullText} onClose={closeFull} />
    ) : null;

  // 덮개와 카드가 닫힌 횟수. 닫히면 포커스는 입력창으로 간다(Composer 의 `refocus`). 카드는 닫기 단추가 사라져 포커스가
  // 몸통으로 빠지기 때문이다.
  const covered = overlay !== null || fullCard !== null;
  const wasCovered = useRef(false);
  const [closedCount, setClosedCount] = useState(0);
  useEffect(() => {
    if (wasCovered.current && !covered) {
      setClosedCount((count) => count + 1);
    }
    wasCovered.current = covered;
  }, [covered]);

  let conversation;
  if (misconfigured) {
    conversation = (
      <div className="p-4">
        <Alert tone="danger" title="위젯 설정이 올바르지 않습니다.">
          사이트 관리자에게 알려 주세요.
        </Alert>
      </div>
    );
  } else if (received === "receiving") {
    // 틀만 그린다. 위쪽 띠는 아래 WidgetFrame 이 그리고, 대화 자리는 비어 있다.
    conversation = <div className="flex-1" />;
  } else if (received === "failed") {
    conversation = (
      <div className="p-4">
        <Alert
          tone="danger"
          title="위젯 설정을 받아 오지 못했습니다."
          actions={
            <Button variant="secondary" onClick={onRetryReceived}>
              다시 시도
            </Button>
          }
        />
      </div>
    );
  } else if (restore === "loading") {
    conversation = (
      <div className="flex flex-1 items-center justify-center p-4">
        <Progress label="이전 대화를 불러오고 있습니다." />
      </div>
    );
  } else if (restore === "unauthorized") {
    // 401 과 같은 알림이다. 버튼이 없어 "다시 보내기"는 쓰이지 않는다.
    conversation = (
      <div className="p-4">
        <FailureAlert
          outcome={{ kind: "unauthorized" }}
          onRetry={noop}
          retryBlocked
          onNewConversation={onNewConversation}
          newConversationBlocked={newConversationDisabled}
        />
      </div>
    );
  } else if (exchanges.length === 0 && !restarted) {
    conversation = <Welcome intro={intro} />;
  } else {
    conversation = (
      <Conversation
        exchanges={exchanges}
        restarted={restarted}
        onRetry={onRetry}
        retryBlocked={sendBlocked}
        onNewConversation={onNewConversation}
        newConversationBlocked={newConversationDisabled}
        reasonLimit={requestChars}
        decisionBlocked={wait !== null && wait.purpose === "decide" && wait.remaining > 0}
        onDecide={onDecide}
        reconnecting={reconnect !== null}
      />
    );
  }

  // 로그인해야 질문할 수 있는 화면의 안내. 설정이 잘못됐거나 받는 중이거나 저장한 대화를 되돌리는 동안에는 서지 않는다.
  const gate =
    login.gate !== null && !misconfigured && received === "ready" && restore === "ready"
      ? login.gate
      : null;
  const empty = exchanges.length === 0 && !restarted;
  if (gate !== null && gate.kind === "button") {
    if (empty && gate.style === "card") {
      conversation = <LoginCard button={gate.button} intro={intro} />;
    } else if (empty && gate.style === "intro_button") {
      conversation = <LoginIntro button={gate.button} intro={intro} />;
    } else if (!empty && gate.style !== "input_button") {
      // 거절 뒤에도 대화가 남아 있다. 지우지 않은 대화 아래에 안내만 덧붙인다.
      conversation = (
        <>
          {conversation}
          <LoginCard button={gate.button} intro={null} />
        </>
      );
    }
  }
  const denial =
    login.denial !== null && !misconfigured && received === "ready" ? (
      <div className="px-4 pt-4">
        <Alert tone="danger" title={login.denial} />
      </div>
    ) : null;
  const withoutUrl =
    gate !== null && gate.kind === "no-url" ? (
      <div className="px-4 pt-4">
        <Alert tone="warning" title={SIGNED_OUT_WITHOUT_URL} />
      </div>
    ) : null;
  // 로그아웃하지 못했다는 알림은 위험이라 화면 읽기 프로그램이 읽던 글을 끊고, 답을 받지 못해 판정하지 못했다는 알림은 경고라
  // 끊지 않는다(Alert 의 role). 대화는 그대로 두고 그 끝에 선다.
  const logoutNote = login.logoutNote ?? null;
  const logoutAlert =
    logoutNote !== null && !misconfigured && received === "ready" ? (
      <div className="px-4 pb-4">
        <Alert tone={LOGOUT_ALERTS[logoutNote].tone} title={LOGOUT_ALERTS[logoutNote].title}>
          {LOGOUT_ALERTS[logoutNote].body}
        </Alert>
      </div>
    ) : null;
  const locked = login.gate !== null && received === "ready" && !misconfigured;

  return (
    <WidgetFrame
      onTouch={(event) => {
        // 로그인 단추를 누를 때는 단추의 처리기가 토큰을 묻는다. 닿음의 물음까지 더해 두 번 묻지 않는다.
        if (
          event.target instanceof Element &&
          event.target.closest("[data-login-press]") !== null
        ) {
          return;
        }
        login.onTouch();
      }}
      topBar={
        <>
          <TopBar
            heading={heading}
            modeSwitch={modeSwitch}
            onNewConversation={onNewConversation}
            newConversationDisabled={newConversationDisabled}
          />
          {login.line === null ? null : <LoginLine {...login.line} />}
        </>
      }
      conversation={
        <>
          {/* role="status" 의 aria-atomic 은 기본이 true 라 끄지 않으면 영역 전체를 다시 읽는다. */}
          <div role="status" aria-atomic="false" className="sr-only">
            {announcements.map(({ kind, text }, index) => (
              // 글은 뒤에만 붙고 새 대화가 통째로 비운다. 자리가 곧 글의 이름이다. 출력만 기호를 뗀 글로 읽는다.
              <p key={index}>{kind === "output" ? <MarkdownText text={text} /> : text}</p>
            ))}
          </div>
          {denial}
          {withoutUrl}
          {conversation}
          {fullCard}
          {logoutAlert}
        </>
      }
      composer={
        <>
          {gate !== null && gate.kind === "button" && gate.style === "input_button" ? (
            <LoginBar button={gate.button} />
          ) : (
            <Composer
              value={draft}
              onChange={onDraftChange}
              onSend={onSend}
              limit={requestChars}
              disabled={
                misconfigured ||
                received !== "ready" ||
                paused ||
                restore !== "ready" ||
                locked ||
                notice.gate !== null
              }
              placeholder={locked ? LOCKED_PLACEHOLDER : placeholder}
              blocked={sendBlocked}
              focusFor={focusFor(exchanges)}
              refocus={closedCount}
              wait={wait}
              invalid={invalid}
              awaitingDecision={paused}
              reconnect={reconnect}
            />
          )}
          <NoticeLine
            summary={notice.summary}
            paragraphs={fullText}
            style={notice.style}
            open={fullOpen}
            onToggle={() => {
              notice.onOpenChange(!fullOpen);
            }}
          />
        </>
      }
      overlay={
        overlay === null ? null : (
          // 덮개가 바뀌면(고지 확인에서 다른 덮개로) 처음 포커스가 다시 안으로 들어가게 이름으로 가른다.
          <Overlay key={overlay.name} name={overlay.name}>
            {overlay.body}
          </Overlay>
        )
      }
    />
  );
}
