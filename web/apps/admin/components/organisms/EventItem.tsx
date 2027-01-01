import { Card } from "@agent-os/ui";
import { Fragment } from "react";
import type { TraceEvent } from "../../api/traces";
import { TextLink } from "../atoms/TextLink";

// 이벤트 하나를 글자로 그린다. 트레이스 상세의 이벤트와 재개 스트림으로 받은 이벤트가 이것 하나를 지난다. 이벤트
// 타입이 `api/` 에 있어 molecules 가 아니라 여기 둔다(atoms·molecules 는 API 의 자리를 import 하지 않는다).
//
// **글자로만 그린다**(web-admin 스토리 32). 도구 결과와 프롬프트는 바깥에서 온 텍스트라, HTML 로 그리면 XSS 가 곧
// 토큰 유출이다(ADR 0019). 값은 React 의 텍스트 자식으로만 넣어 기본 이스케이프에 기댄다. 예외 하나가 다른 실행의
// 식별자다. 실행 식별자 필드 둘(`RUN_FIELDS`)의 값과 바로가기 지도의 값(`Shortcuts`)이고, 그 값은 링크의 글자이면서
// `href` 에도 든다. 글자로만 그린다는 규칙과 양립하는 것은 `href` 가 트레이스의 값을 그대로 받지 않고 `/runs/` 뒤에
// `encodeURIComponent` 로 감싼 조각으로만 받기 때문이다. 빗금·물음표·우물 정자·콜론이 모두 인코딩되어 값이 그 경로
// 조각 밖으로 나가지 못하고, `javascript:` 로 시작하는 값도 같은 경로 아래의 식별자 글자가 된다. 인코딩이 그대로 두는
// `.` 과 `..` 만은 `/runs/..` 이 `/` 로 풀리므로 링크가 아니라 글자다(`runHref`). 주소의 모양은 옛 실행
// 주소(`/runs/<id>`)이고 설정(`next.config.ts`)이 그것을 `/chat/<id>?run=<id>` 로 옮긴다. `.` 과 `..` 의 가드는 여기만
// 둔다 — 대화 목록의 식별자는 서버가 어댑터의 파일 이름에서 내므로 그 둘이 들 길이 없다.

/** 이벤트 종류 가운데 어느 하나라도 가진 필드의 이름. 판별자와 실행 식별자는 보이지 않는다. */
type EventField = Exclude<FieldOf<TraceEvent>, "type" | "run_id">;
type FieldOf<T> = T extends unknown ? keyof T : never;

/**
 * 필드 이름 앞에 붙이는 용어집의 말. `Record` 라서 계약의 이벤트에 필드가 늘거나 줄면 여기가 컴파일에서 깨진다. 화면이
 * 빌드된 뒤 서버에서 느는 필드는 이름만 보인다.
 */
const FIELD_NAMES = {
  ts: "시각",
  agent: "에이전트",
  principal: "주체",
  previous_run: "앞 실행",
  shortcuts: "바로가기",
  requesting_account: "요청한 계정",
  taken_over_principal: "로그인 전 주체",
  request: "요청",
  model: "모델",
  audience: "글을 보는 쪽",
  prompt: "프롬프트",
  text: "응답 텍스트",
  tool_calls: "도구 호출",
  input_tokens: "입력 토큰 수",
  output_tokens: "응답 토큰 수",
  tool: "도구",
  ok: "성공",
  args: "인자",
  content: "결과 내용",
  rule: "적용 규칙",
  server: "서버",
  approver: "승인자",
  deciding_account: "결정한 계정",
  reason: "사유",
  output: "출력",
  stopped: "실행 중지",
  error: "에러",
  cause: "실패 원인",
  summary: "요약 글",
  last_covered_run: "요약에 든 마지막 실행",
  raw: "원문",
} as const satisfies Record<EventField, string>;

function isEventField(name: string): name is EventField {
  return Object.hasOwn(FIELD_NAMES, name);
}

/**
 * 값이 다른 실행의 식별자인 필드. 시작 이벤트의 앞 실행과 요약에 든 마지막 실행이고, 그 실행의 상세로 가는 링크로 그린다.
 * 운영자가 대화를 거슬러 보고 요약을 원문 교환과 대조하는 길이다(conversation 스토리 41·43). 값이 없으면(이어 가지 않은
 * 실행의 `null`) 다른 필드처럼 글자다. 시작 이벤트의 바로가기도 실행 식별자를 들지만 값 하나가 아니라 에이전트마다의
 * 지도라 여기 들지 않고 그리는 갈래가 따로다(`Shortcuts`).
 */
const RUN_FIELDS: ReadonlySet<EventField> = new Set(["previous_run", "last_covered_run"]);

/** 모델 호출의 글을 보는 쪽. 계약의 값이다. */
type Audience = NonNullable<Extract<TraceEvent, { type: "llm_called" }>["audience"]>;

/**
 * 글을 보는 쪽을 쓰는 말로 적는다(answer-streaming 명세). `Record` 라서 계약에 값이 늘면 컴파일에서 깨진다. 칸이 없던
 * 기록의 `null` 과 빌드 뒤 서버에서 느는 값은 다른 필드처럼 글자다.
 */
const AUDIENCE_TEXT = {
  user: "질문한 사람",
  agent: "에이전트만",
} as const satisfies Record<Audience, string>;

function isAudience(value: unknown): value is Audience {
  return typeof value === "string" && Object.hasOwn(AUDIENCE_TEXT, value);
}

/** 사람이 멈춘 실행의 끝 이벤트에 서는 칸. 계약의 값이다. */
type RunStop = NonNullable<Extract<TraceEvent, { type: "run_finished" }>["stopped"]>;

/** 실행 중지의 안쪽 칸 앞에 붙이는 말(answer-streaming 명세). `FIELD_NAMES` 와 같은 까닭으로 `Record` 다. */
const STOP_NAMES = {
  account: "중지한 계정",
  called_tools: "부른 도구",
  cut_tools: "부르던 중에 끊은 도구",
  maybe_done_tools: "이미 처리됐을 수 있는 도구",
} as const satisfies Record<keyof RunStop, string>;

function isStopField(name: string): name is keyof RunStop {
  return Object.hasOwn(STOP_NAMES, name);
}

/**
 * 실행 중지의 계약 모양인지. 바깥에서 온 텍스트라 타입을 믿지 않고 본다. 모양이 아니면 다른 값처럼 글자로 내려간다.
 */
function isRunStop(value: unknown): value is RunStop {
  return (
    typeof value === "object" &&
    value !== null &&
    "account" in value &&
    (value.account === null || typeof value.account === "string") &&
    "called_tools" in value &&
    isToolNames(value.called_tools) &&
    "cut_tools" in value &&
    isToolNames(value.cut_tools) &&
    "maybe_done_tools" in value &&
    isToolNames(value.maybe_done_tools)
  );
}

function isToolNames(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((name) => typeof name === "string");
}

/**
 * 이벤트 하나. 카드(`Card`, 안쪽 3)이고 머리는 종류(`type`)와 시각의 `h3` 이다(admin-style 티켓 07). 시각은 트레이스의
 * 글자 그대로다. 필드를 서버가 준 차례대로, 용어집의 말과 계약의 이름을 함께 보인다(스토리 31). 모르는 종류는 원문
 * 문자열(`raw`) 하나이고 시각이 없다(스토리 29). 실행 식별자는 화면의 제목이라 되풀이하지 않는다.
 *
 * 필드는 넓은 폭에서도 이름 아래 값이다. 그림 mk-run 의 두 칸(이름 168px)은 디자인 시스템의 크기 단계에 없는 폭이다.
 */
export function EventItem({ event }: { readonly event: TraceEvent }) {
  return (
    <li>
      <Card padding="3">
        <EventHeading event={event} />
        <dl className="flex flex-col gap-1">
          {Object.entries<unknown>(event)
            .filter(([name]) => name !== "type" && name !== "run_id")
            .map(([name, value]) => (
              <Fragment key={name}>
                <FieldTerm name={name} label={isEventField(name) ? FIELD_NAMES[name] : null} />
                <dd
                  className={`mb-2 whitespace-pre-wrap wrap-anywhere last:mb-0 ${valueClass(name, value)}`}
                >
                  <FieldValue name={name} value={value} />
                </dd>
              </Fragment>
            ))}
        </dl>
      </Card>
    </li>
  );
}

/**
 * 카드 머리. 종류와 시각 사이의 빈칸은 글자다. 두 조각이 flex 의 항목이라 보이지 않지만, 제목의 이름("run_started
 * 2026-…")을 낱말 둘로 가른다.
 */
function EventHeading({ event }: { readonly event: TraceEvent }) {
  return (
    <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 font-mono text-mono font-medium wrap-anywhere">
      {event.type === "unknown" ? (
        "모르는 종류"
      ) : (
        <>
          <span>{event.type}</span> <span className="font-regular text-text-muted">{event.ts}</span>
        </>
      )}
    </h3>
  );
}

/** 필드의 이름 칸. 쓰는 말이 있으면 계약의 이름 앞에 붙인다. */
function FieldTerm({ name, label }: { readonly name: string; readonly label: string | null }) {
  return (
    <dt className="text-small text-text-muted">
      {label === null ? null : `${label} `}
      <code className="font-mono">{name}</code>
    </dt>
  );
}

/**
 * 값 칸의 글자. 도구 이름은 고정폭 `font-medium` 이다(`.claude/rules/web-design.md`). 시각과 글자가 아닌 JSON 값(수,
 * 참거짓, 객체, 배열)은 고정폭이고, 나머지 글자는 표의 글자다. 실행 중지의 칸은 안쪽 칸마다 글자를 따로 정한다.
 */
function valueClass(name: string, value: unknown): string {
  if (name === "tool") {
    return "font-mono text-mono font-medium";
  }
  if (name === "stopped" && isRunStop(value)) {
    return "text-table";
  }
  return name === "ts" || typeof value !== "string" ? "font-mono text-mono" : "text-table";
}

/**
 * 필드 값 하나. 실행 식별자 필드의 문자열 값과 비지 않은 바로가기 지도는 그 실행으로 가는 링크이고, 글을 보는 쪽은
 * 쓰는 말이고, 실행 중지는 안쪽 칸의 목록이며, 나머지는 글자다(`asText`).
 */
function FieldValue({ name, value }: { readonly name: string; readonly value: unknown }) {
  if (!isEventField(name)) {
    return asText(value);
  }
  if (name === "shortcuts" && isRunMap(value) && Object.keys(value).length > 0) {
    return <Shortcuts shortcuts={value} />;
  }
  if (RUN_FIELDS.has(name) && typeof value === "string") {
    return <RunLink runId={value} />;
  }
  if (name === "audience" && isAudience(value)) {
    return AUDIENCE_TEXT[value];
  }
  if (name === "stopped" && isRunStop(value)) {
    return <Stopped stopped={value} />;
  }
  return asText(value);
}

/**
 * 실행 중지. 안쪽 칸을 서버가 준 차례대로 이름과 함께 보인다. 계정이 없으면 최종 사용자가 멈춘 것이고, 도구 이름은
 * 글자 그대로 고정폭이다. 화면이 빌드된 뒤 서버에서 느는 칸은 이름만 보이고 값은 글자다.
 */
function Stopped({ stopped }: { readonly stopped: RunStop }) {
  return (
    <dl className="flex flex-col gap-1 pl-3">
      {Object.entries<unknown>(stopped).map(([name, value]) => (
        <Fragment key={name}>
          <FieldTerm name={name} label={isStopField(name) ? STOP_NAMES[name] : null} />
          <dd>
            <StopValue name={name} value={value} />
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}

function StopValue({ name, value }: { readonly name: string; readonly value: unknown }) {
  if (name === "account" && value === null) {
    return "최종 사용자";
  }
  if (isStopField(name) && isToolNames(value) && value.length > 0) {
    return (
      <ul className="font-mono text-mono font-medium">
        {value.map((tool, index) => (
          // 런타임은 같은 이름을 한 번만 적지만 여기는 받은 값을 그대로 그려, 겹쳐 와도 열쇠가
          // 겹치지 않게 자리를 붙인다. 목록은 바뀌지 않는다.
          <li key={`${String(index)}:${tool}`}>{tool}</li>
        ))}
      </ul>
    );
  }
  return asText(value);
}

/**
 * 바로가기. 에이전트 이름에서 그 대화에서 그 에이전트가 가장 최근에 처리한 실행으로 가는 지도라, 칸마다 에이전트
 * 이름은 글자이고 실행 식별자는 그 실행의 상세로 가는 링크 하나다. 운영자가 그 에이전트의 앞 대화로 곧장 간다
 * (end-user-continuation 스토리 26·42). 빈 지도(새 대화의 첫 실행)는 여기 오지 않고 글자 `{}` 라 옛 실행의 `null` 과
 * 글자로 갈린다.
 */
function Shortcuts({ shortcuts }: { readonly shortcuts: Readonly<Record<string, string>> }) {
  return (
    <dl>
      {Object.entries(shortcuts).map(([agent, runId]) => (
        <Fragment key={agent}>
          <dt>{agent}</dt>
          <dd>
            <RunLink runId={runId} />
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}

/**
 * 바로가기의 지도인지. 값이 모두 문자열인 객체다. 계약은 그 모양만 내지만 트레이스는 바깥에서 온 텍스트라 여기서
 * 믿지 않는다. 문자열, 배열, 문자열이 아닌 값을 든 객체는 지도가 아니라 글자로 내려간다.
 */
function isRunMap(value: unknown): value is Readonly<Record<string, string>> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((runId) => typeof runId === "string")
  );
}

/** 다른 실행의 식별자 하나. 그 실행의 상세로 가는 링크이고, 주소가 없으면(`runHref`) 글자다. */
function RunLink({ runId }: { readonly runId: string }) {
  const href = runHref(runId);
  return href === null ? runId : <TextLink href={href}>{runId}</TextLink>;
}

/**
 * 실행 상세의 주소. `encodeURIComponent` 가 그대로 두는 `.` 과 `..` 은 브라우저가 `/runs/` 위로 풀어 다른 화면으로 보내므로
 * 주소가 없다(null). 계약의 식별자 패턴은 둘을 허락하지 않지만, 트레이스는 바깥에서 온 텍스트라 여기서 믿지 않는다.
 */
function runHref(runId: string): string | null {
  return runId === "." || runId === ".." ? null : `/runs/${encodeURIComponent(runId)}`;
}

/**
 * 필드 값의 글자. 문자열은 들어온 그대로다. 그 밖의 JSON 값(수, 참거짓, 인자 같은 객체, 도구 호출 같은 배열)은 두 칸
 * 들여 적는다. 마스킹된 인자는 서버가 이미 `***` 로 적어 보낸다.
 */
export function asText(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
}
