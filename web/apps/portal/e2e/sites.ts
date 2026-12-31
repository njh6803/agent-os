// 위젯 테스트 페이지 e2e 가 설정과 사이트 파일에 싣는 사이트 아홉(pilot-portal 명세 "Playwright e2e"). 준비(`stack.ts`)가 설정과 사이트
// 파일을 짓고 위젯 관리 서버의 데이터베이스에 위젯 설정을 넣는 데, 시험이 기대하는 값을 읽는 데 같은 목록을 쓴다.
//
// 위젯 테스트 페이지의 설정(판 "4")에는 사이트가 없다. 이름과 발급자와 보고서 주소와 신원 확인 방식과 에이전트와 제목과
// 소개 글과 테마와 모드와 고지 글은 모두 위젯 관리 서버의 데이터베이스가 들고, 준비가 사이트마다 저장 경로로 넣는다.
//
// - 익명 사이트 둘. 기본 모드에서는 `agent` 를 적지 않은 사이트가 모두 같은 픽스처 에이전트를 연다(실제 모델 모드에서는
//   `llmAgent` 를 적은 첫 사이트와 `gated` 와 `mixed` 만 계산 에이전트를 연다. `stack.ts`). 하나(`limited`)는 사이트의 시간당
//   실행 상한이 1이다.
// - 익명과 로그인 둘 다 되는 사이트 넷, 로그인만 되는 사이트 셋. 일곱 모두 위젯에 로그인 단추가 선다(로그인 주소와 로그아웃
//   주소를 적는다). `mixed` 와 `gated` 는 같은 로그인 서버 항목을 쓰고, `twin` 은 주소가 같고 이름만 다른 항목을 쓴다.
//   `recall` 만 픽스처 에이전트 `recall` 을 열어, 로그인한 뒤의 답이 앞의 대화를 아는지를 본다.
//   `offline` 의 단추는 아무도 답하지 않는 로그인 서버를 가리킨다. `gated` 는 로그인 전 화면을 입력 자리의 단추로 정해
//   로그인하기 전에 입력창이 없는 것을 본다. `together` 는 로그인 서버에서도 함께 로그아웃하는 항목을 써서 로그아웃 주소를
//   새 창으로 연다. `short` 는 로그인 상태가 ID 토큰의 만료에 끝나는 항목을 쓰고 만료를 보는 사례가 쓴다.
// - 첫 사이트만 소개 글과 모드와 고지 글을 적어, 위젯이 그 설정으로 그려지는 것(제목, 소개 글, 다크 모드, 고지 전문)을 가르게
//   한다. 나머지는 기본 고지 글이다.
// - 보고서 주소는 `first` 와 `mixed` 만 적는다. 보고서 링크가 있는 사이트와 없는 사이트(한도가 작은 사이트, 로그인
//   사이트)를 모두 둔다. 주소는 열리지 않는 자리(`report.example`)이고 시험은 링크의 속성만 본다.

import { LLM_AGENT, LOGIN_CALC_AGENT } from "@agent-os/e2e-stack";

export interface E2eSite {
  readonly name: string;
  /** 사이트 파일의 항목을 고르는 열쇠. */
  readonly issuer: string;
  /** 위젯 설정의 제목. 위젯이 위쪽 띠에 그린다. 페이지의 제목은 이름이다. */
  readonly heading: string;
  readonly intro?: string;
  readonly theme: string;
  readonly mode?: string;
  /** 위젯 설정의 고지 전문. 없으면 원천의 처음 값(`@agent-os/portal-policy` 의 `initialNoticeFull`)이다. */
  readonly notice?: string;
  /** 평가 보고서 주소. 없으면 페이지가 보고서 링크를 그리지 않는다. */
  readonly reportUrl?: string;
  readonly assurance: "anonymous" | "login" | "both";
  /** 위젯의 로그인 단추가 여는 로그인 서버 항목의 이름. 없으면 위젯에 단추가 없다. */
  readonly loginButton?: string;
  /** 위젯이 로그아웃 주소를 부르는 방법. 없으면 창 없이 부른다. */
  readonly logoutMethod?: "new_window";
  /** 로그인 전 화면의 모양. 없으면 대화 안의 카드다. */
  readonly loginPromptStyle?: "input_button";
  /** 사이트 파일의 `hourly_runs_per_site`. */
  readonly hourlyRunsPerSite?: number;
  /**
   * 실제 모델 모드에서 여는 계산 에이전트. 실제 모델 사례(`calc.llm.ts`)가 여는 사이트만 적는다. `LOGIN_CALC_AGENT` 는
   * 도구를 로그인한 사람만 부르는 사본이다.
   */
  readonly llmAgent?: typeof LLM_AGENT | typeof LOGIN_CALC_AGENT;
  /** 기본 픽스처 에이전트(`AGENT`) 대신 여는 픽스처 에이전트. */
  readonly agent?: "recall";
}

/**
 * 기본 모드에서 `agent` 를 적지 않은 사이트가 여는 픽스처 에이전트(`@agent-os/e2e-stack` 의 `AGENTS`). 실제 모델 모드의
 * `llmAgent` 를 적은 사이트는 다르다.
 */
export const AGENT = "echo";

/** 로그인을 받는 사이트가 고르는 로그인 서버 항목. 발급자는 가짜 로그인 서버다. */
export const LOGIN_SERVER = "e2e-corp";
/** 아무도 답하지 않는 발급자를 가리키는 항목. 위젯 테스트 페이지는 설정 문서를 받으면 기억하므로, 한 번도 닿은 적 없어야 한다. */
export const DOWN_SERVER = "e2e-down";
/** 발급자가 `LOGIN_SERVER` 와 같고 이름만 다른 항목. 둘은 따로 로그인한다. */
export const TWIN_SERVER = "e2e-corp-twin";
/** 발급자가 `LOGIN_SERVER` 와 같고 로그인 상태가 ID 토큰의 만료에 끝나는 항목. 다른 항목은 정한 길이만큼 간다. */
export const ID_TOKEN_SERVER = "e2e-corp-idtoken";

/** 로그인 서버에서도 함께 로그아웃하는 항목. 발급자는 `LOGIN_SERVER` 와 같다. */
export const TOGETHER_SERVER = "e2e-corp-together";

/** 위젯의 고지 확인 덮개가 보이는 제목과 확인 단추의 이름. 위젯이 그린다. */
export const COVER_TITLE = "질문하기 전에 읽어 주세요";
export const ACKNOWLEDGE = "확인하고 질문하기";

/** 첫 사이트가 직접 적은 고지 전문. 운영자가 자기 글을 쓰면 쿠키 문장을 직접 덧붙인다는 규약대로 쿠키 문장을 함께 적는다. */
export const FIRST_NOTICE_FULL =
  "첫째 사이트가 직접 적은 고지 글입니다.\n\n이 브라우저를 알아보기 위해 익명 식별자를 쿠키로 둡니다. 쿠키는 마지막으로 질문한 뒤 30일 동안 남습니다.";

// 위젯 테스트 페이지는 사이트를 이름의 오름차순으로 받는다(위젯 관리 서버의 안쪽 길). 이름 없이 열면 목록의 첫 사이트가 열리므로,
// 아래 이름은 첫째 사이트(`first`)가 가장 앞에 오도록 짓는다. 셀렉트의 항목 차례는 `SITES_BY_NAME` 이다.
export const SITES: readonly E2eSite[] = [
  {
    name: "first",
    issuer: "https://first.portal.e2e.example",
    heading: "첫째 사이트",
    intro: "첫째 사이트의 소개 글입니다.",
    theme: "jacho",
    mode: "dark",
    notice: FIRST_NOTICE_FULL,
    reportUrl: "https://report.example/first",
    assurance: "anonymous",
    llmAgent: LLM_AGENT,
  },
  {
    name: "limited",
    issuer: "https://limited.portal.e2e.example",
    heading: "한도가 작은 사이트",
    theme: "guncheong",
    assurance: "anonymous",
    hourlyRunsPerSite: 1,
  },
  {
    name: "mixed",
    issuer: "https://mixed.portal.e2e.example",
    heading: "둘 다 되는 사이트",
    theme: "jjokbit",
    reportUrl: "https://report.example/mixed",
    assurance: "both",
    loginButton: LOGIN_SERVER,
    llmAgent: LOGIN_CALC_AGENT,
  },
  {
    name: "gated",
    issuer: "https://gated.portal.e2e.example",
    heading: "로그인 사이트",
    theme: "nokcheong",
    assurance: "login",
    loginButton: LOGIN_SERVER,
    loginPromptStyle: "input_button",
    llmAgent: LLM_AGENT,
  },
  {
    name: "offline",
    issuer: "https://offline.portal.e2e.example",
    heading: "로그인 서버가 내려간 사이트",
    theme: "jacho",
    assurance: "both",
    loginButton: DOWN_SERVER,
  },
  {
    name: "recall",
    issuer: "https://recall.portal.e2e.example",
    heading: "대화를 기억하는지 보는 사이트",
    theme: "jacho",
    assurance: "both",
    loginButton: LOGIN_SERVER,
    agent: "recall",
  },
  {
    name: "twin",
    issuer: "https://twin.portal.e2e.example",
    heading: "이름만 다른 항목의 사이트",
    theme: "guncheong",
    assurance: "login",
    loginButton: TWIN_SERVER,
  },
  {
    name: "together",
    issuer: "https://together.portal.e2e.example",
    heading: "함께 로그아웃하는 사이트",
    theme: "jjokbit",
    assurance: "login",
    loginButton: TOGETHER_SERVER,
    logoutMethod: "new_window",
  },
  {
    name: "short",
    issuer: "https://short.portal.e2e.example",
    heading: "로그인이 ID 토큰 만료까지 가는 사이트",
    theme: "nokcheong",
    assurance: "both",
    loginButton: ID_TOKEN_SERVER,
  },
];

/** 셀렉트의 항목 차례. 위젯 관리 서버가 사이트를 이름의 오름차순(`COLLATE "C"`, 바이트 순)으로 낸다. */
export const SITES_BY_NAME: readonly E2eSite[] = [...SITES].sort((a, b) =>
  a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
);
