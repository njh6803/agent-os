// 대화 목록(화면 디자인 mk-conversation). 교환마다 오른쪽의 옅은 상자에 요청을, 그 아래에 응답을 쌓는다. 응답은 도는
// 동안 도구 줄과 진행 표시이고, 결말이 오면 도구 줄이 "도구 N개를 불렀습니다" 한 줄로 접히고 출력이나 알림이 선다.
//
// - 출력은 디자인 시스템의 `Markdown` 부품이 마크다운으로 그린다(ADR 0053). 숨긴 "출력: " 과 부품을 문단이 아닌 감싸는
//   요소 하나에 나란히 둔다(부품이 블록 요소를 내므로 문단 안에 둘 수 없다). 원시 HTML 은 글자로 보이고 이미지는 대체
//   글만 보이며 링크는 새 탭으로 열린다. 글자만 든 출력은 지금과 같은 자리에 같은 글자가 놓인다. 질문, 실패 안내, 승인
//   카드의 도구 인자는 글자 그대로다.
// - 목록 자체에는 aria-live 나 role="log" 를 달지 않는다. 읽는 일은 화면의 숨긴 읽기 영역 하나가 맡는다(둘 다 읽히면
//   같은 줄이 두 번 들린다).
// - 이 부품이 스크롤하는 자리다. 새 내용이 오면, 최종 사용자가 대화의 끝을 보고 있었을 때만 끝으로 내린다. 스토리
//   시험이 잰다(jsdom 은 레이아웃을 하지 않는다).
// - 스크롤 자리는 이름 "대화"의 영역이고 포커스를 받는다. 도구 줄이 없는 교환만 있으면 안에 포커스 받는 것이 없어,
//   키보드로 스크롤할 길이 없다(axe 의 scrollable-region-focusable 이 스토리에서 잡았다). 그래서 포커스 차례는
//   "새 대화" → 이 영역 → 대화 안의 버튼 → 입력창 → 보내기다.
// - 승인 묻기의 카드(organisms/ApprovalCard)는 멈출 때까지 끝난 도구 줄 뒤에 서고, 결정 뒤의 도구 줄과 출력은 카드
//   아래에 이어진다(화면 디자인 mk-approval). 결말이 오면 카드 사이의 도구 줄도 저마다 한 줄로 접힌다.
// - 실패와 거절의 알림은 출력이 올 자리에 선다(organisms/FailureAlert). 로그인 요구로 끝난 교환에는 그 대신
//   안내(organisms/LoginRequiredNotice)가 선다. 어느 안내인지는 교환의 로그인 표시와 로그인 주소가 있는지로 정하고, 로그인한
//   뒤 다시 보낸 교환(`resent`)에는 요청 상자 아래에 흐린 한 줄이 선다. 이어 갈 대화를 서버가 찾지 못해 새 대화로 다시 시작했으면 맨 위에 정보 알림이
//   선다(화면 디자인 mk-rejection).
// - 연결이 끊겨 다시 잇는 동안 목록에는 받은 도구 줄만 남고 진행 표시는 입력창 위 띠가 맡는다(화면 디자인 mk-reconnect).
// - 저장의 용량 때문에 요청 글을 빼고 되돌린 교환(lib/storage 의 `conversationOf`)은 요청 상자를 그리지 않고, 다시 보낼 글이
//   없어 알림에 "다시 보내기"도 두지 않는다. 보낸 요청은 비어 있을 수 없다.
import { Alert, Icon, Markdown, Progress } from "@agent-os/ui";
import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { endedForLogin, progressLabel, type Exchange, type Decision } from "../../lib/conversation";
import { RESENT_AFTER_LOGIN } from "../../lib/login";
import { ToolRow } from "../molecules/ToolRow";
import { ApprovalCard } from "./ApprovalCard";
import { FailureAlert } from "./FailureAlert";
import { LoginRequiredNotice, type NoticeLogin } from "./LoginRequiredNotice";

export interface ConversationProps {
  readonly exchanges: readonly Exchange[];
  /** 이어 갈 대화를 서버가 찾지 못해 새 대화로 다시 시작했다. 맨 위에 정보 알림을 둔다. */
  readonly restarted: boolean;
  /** 그 교환의 요청을 같은 규칙으로 다시 보낸다. */
  readonly onRetry: (request: string) => void;
  /** "다시 보내기"를 막는다. 보내기와 같은 규칙이다. */
  readonly retryBlocked: boolean;
  /** 알림의 "새 대화". 위쪽 띠의 것과 같다. */
  readonly onNewConversation: () => void;
  readonly newConversationBlocked: boolean;
  /** 거부 사유의 글자 수 상한(코드 포인트). 입력창과 같다. */
  readonly reasonLimit: number;
  /** 결정의 상한(429)을 기다리는 중이라 결정 버튼을 막는다. */
  readonly decisionBlocked: boolean;
  /** 결정을 기다리는 승인 묻기에 결정을 보낸다. */
  readonly onDecide: (decision: Decision) => void;
  /** 연결이 끊겨 다시 잇는 중이라 도는 교환의 진행 표시를 숨긴다. */
  readonly reconnecting: boolean;
  /** 걸린 질문의 로그인 안내가 쓰는 것. null 이면 로그인 주소가 없어 답할 수 없는 질문 안내를 그린다. */
  readonly loginNotice: NoticeLogin | null;
  /** 안내의 단추나 링크에 있던 포커스가 함께 사라졌다. */
  readonly onNoticeFocusLost: (root: ParentNode) => void;
}

// 끝에서 이만큼(px) 안이면 끝을 보고 있는 것으로 친다. 소수점 스크롤 위치의 오차를 받는다.
const BOTTOM_SLACK = 2;

export function Conversation({
  exchanges,
  restarted,
  onRetry,
  retryBlocked,
  onNewConversation,
  newConversationBlocked,
  reasonLimit,
  decisionBlocked,
  onDecide,
  reconnecting,
  loginNotice,
  onNoticeFocusLost,
}: ConversationProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (element !== null && atBottom.current) {
      element.scrollTop = element.scrollHeight;
    }
  });

  return (
    <div
      ref={scroller}
      onScroll={(event) => {
        const element = event.currentTarget;
        atBottom.current =
          element.scrollHeight - element.scrollTop - element.clientHeight <= BOTTOM_SLACK;
      }}
      role="region"
      aria-label="대화"
      tabIndex={0}
      className="flex min-h-0 flex-1 flex-col overflow-y-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring"
    >
      <ol className="mt-auto flex flex-col gap-4 p-4">
        {restarted ? (
          <li>
            <Alert title="이전 대화를 이어 갈 수 없어 새 대화로 시작합니다." />
          </li>
        ) : null}
        {exchanges.map((exchange) => (
          <ExchangeItems
            key={exchange.id}
            exchange={exchange}
            onRetry={onRetry}
            retryBlocked={retryBlocked}
            onNewConversation={onNewConversation}
            newConversationBlocked={newConversationBlocked}
            reasonLimit={reasonLimit}
            decisionBlocked={decisionBlocked}
            onDecide={onDecide}
            reconnecting={reconnecting}
            loginNotice={loginNotice}
            onNoticeFocusLost={onNoticeFocusLost}
          />
        ))}
      </ol>
    </div>
  );
}

function ExchangeItems({
  exchange,
  onRetry,
  retryBlocked,
  onNewConversation,
  newConversationBlocked,
  reasonLimit,
  decisionBlocked,
  onDecide,
  reconnecting,
  loginNotice,
  onNoticeFocusLost,
}: {
  readonly exchange: Exchange;
} & Omit<ConversationProps, "exchanges" | "restarted">) {
  const { outcome, approvals } = exchange;
  const settled = outcome !== null && outcome.kind !== "paused";
  // 승인 묻기는 멈출 때까지 끝난 도구 줄 뒤에 선다. 도구 줄을 카드 자리마다 잘라 온 차례대로 그린다.
  const before = approvals.map((approval, index) =>
    exchange.tools.slice(approvals[index - 1]?.after ?? 0, approval.after),
  );
  const last = exchange.tools.slice(approvals.at(-1)?.after ?? 0);
  const tail =
    last.length > 0 ||
    outcome === null ||
    (outcome.kind !== "paused" && outcome.kind !== "expired");
  return (
    <>
      {exchange.request === "" ? null : (
        <li className="max-w-5/6 self-end rounded-l bg-bg-selected px-3 py-2 text-body wrap-anywhere whitespace-pre-wrap">
          <span className="sr-only">요청: </span>
          {exchange.request}
        </li>
      )}
      {exchange.login === "resent" ? (
        <li className="flex items-center gap-2 text-small text-text-muted">
          <Icon name="check" size="14" />
          <span>{RESENT_AFTER_LOGIN}</span>
        </li>
      ) : null}
      {approvals.map((approval, index) => {
        const tools = before[index] ?? [];
        return (
          <Fragment key={approval.pauseId}>
            {tools.length === 0 ? null : (
              <li className="flex flex-col gap-2">
                {settled ? (
                  <ToolSummary tools={tools} />
                ) : (
                  <ToolList tools={tools} running={null} />
                )}
              </li>
            )}
            <li className="flex flex-col gap-2">
              <ApprovalCard
                approval={approval}
                limit={reasonLimit}
                blocked={decisionBlocked}
                onDecide={onDecide}
              />
            </li>
          </Fragment>
        );
      })}
      {tail ? (
        <ExchangeTail
          exchange={exchange}
          tools={last}
          settled={settled}
          onRetry={onRetry}
          retryBlocked={retryBlocked}
          onNewConversation={onNewConversation}
          newConversationBlocked={newConversationBlocked}
          reconnecting={reconnecting}
          loginNotice={loginNotice}
          onNoticeFocusLost={onNoticeFocusLost}
        />
      ) : null}
    </>
  );
}

/** 교환의 끝. 마지막 카드 뒤의 도구 줄과 진행 표시, 그리고 출력이나 알림이다. */
function ExchangeTail({
  exchange,
  tools,
  settled,
  onRetry,
  retryBlocked,
  onNewConversation,
  newConversationBlocked,
  reconnecting,
  loginNotice,
  onNoticeFocusLost,
}: {
  readonly exchange: Exchange;
  readonly tools: Exchange["tools"];
  readonly settled: boolean;
} & Pick<
  ConversationProps,
  | "onRetry"
  | "retryBlocked"
  | "onNewConversation"
  | "newConversationBlocked"
  | "reconnecting"
  | "loginNotice"
  | "onNoticeFocusLost"
>) {
  const { outcome } = exchange;
  return (
    <>
      <li className="flex flex-col gap-2">
        {settled ? (
          tools.length === 0 ? null : (
            <ToolSummary tools={tools} />
          )
        ) : (
          <ToolList tools={tools} running={outcome === null && !reconnecting ? exchange : null} />
        )}
        {outcome?.kind === "finished" ? (
          <div>
            <span className="sr-only">출력: </span>
            <Markdown text={outcome.output} />
          </div>
        ) : null}
        {/* 로그인 요구의 결말에는 실패 알림이 그려지지 않고 안내가 선다. */}
        {endedForLogin(outcome) ? (
          <LoginNoticeFor
            login={exchange.login}
            loginNotice={loginNotice}
            onFocusLost={onNoticeFocusLost}
          />
        ) : null}
        {outcome === null ? null : (
          <FailureAlert
            outcome={outcome}
            login={exchange.login}
            onRetry={
              exchange.request === ""
                ? null
                : () => {
                    onRetry(exchange.request);
                  }
            }
            retryBlocked={retryBlocked}
            onNewConversation={onNewConversation}
            newConversationBlocked={newConversationBlocked}
          />
        )}
      </li>
    </>
  );
}

/**
 * 로그인 요구로 끝난 교환의 안내. 걸린 질문(`waiting`)은 로그인 주소가 있을 때만 로그인 안내이고, 지나간 것(`passed`)은 제목만이다.
 * 그 밖(표시 없음, 다시 보낸 것)은 답할 수 없는 질문 안내다.
 */
function LoginNoticeFor({
  login,
  loginNotice,
  onFocusLost,
}: {
  readonly login: Exchange["login"];
  readonly loginNotice: NoticeLogin | null;
  readonly onFocusLost: (root: ParentNode) => void;
}) {
  if (login === "passed") {
    return <LoginRequiredNotice kind="login" resend={null} />;
  }
  if (login === "waiting" && loginNotice !== null) {
    return (
      <LoginRequiredNotice
        kind="login"
        resend={{ button: loginNotice.button }}
        onFocusLost={onFocusLost}
      />
    );
  }
  return <LoginRequiredNotice kind="unanswerable" />;
}

/** 도는 동안(또는 승인을 기다리며 멈춘 동안)의 도구 줄. 도는 동안에는 끝에 진행 표시가 선다. */
function ToolList({
  tools,
  running,
}: {
  readonly tools: Exchange["tools"];
  readonly running: Exchange | null;
}) {
  if (tools.length === 0 && running === null) {
    return null;
  }
  return (
    <ul aria-label="부른 도구" className="flex flex-col gap-2">
      {tools.map((call, index) => (
        // 같은 도구가 여러 번 불릴 수 있고 줄은 뒤에만 붙어 자리가 곧 줄의 이름이다.
        <ToolRow key={index} tool={call.tool} ok={call.ok} />
      ))}
      {running === null ? null : (
        <li>
          <Progress label={progressLabel(running)} />
        </li>
      )}
    </ul>
  );
}

/** 결말 뒤의 접힌 도구 줄. 누르면 편다. */
function ToolSummary({ tools }: { readonly tools: Exchange["tools"] }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => {
          setExpanded(!expanded);
        }}
        className="flex min-h-6 cursor-pointer items-center gap-2 self-start rounded-s text-small text-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        <Icon name="wrench" size="14" />
        <span>{`도구 ${String(tools.length)}개를 불렀습니다`}</span>
      </button>
      {expanded ? (
        <ul aria-label="부른 도구" className="flex flex-col gap-2 pl-6">
          {tools.map((call, index) => (
            <ToolRow key={index} tool={call.tool} ok={call.ok} />
          ))}
        </ul>
      ) : null}
    </>
  );
}
