// 사이트 화면의 칸 아래 도움말(portal-admin 티켓 07). 글은 완성 화면과 시작 프롬프트(`screens-prompt.md`), 명세 "문구"의 것이다.
// 비웠을 때 어떻게 되는지는 명세 "사이트 하나의 화면과 칸" 표의 "비우면" 칸에서 가져왔다.

/** 주소인 칸 넷(문의 링크, 로그인 주소, 로그아웃 주소, 보고서 링크)이 함께 쓰는 도움말. */
export const URL_HELP =
  "https://로 시작하는 완전한 주소를 넣는다. 자기 PC에서 시험할 때는 http://localhost 주소도 된다. 주소에 비밀 값을 넣지 않는다. 위젯 설정은 누구나 읽을 수 있다.";

/** 칸 자신의 도움말 뒤에 주소의 도움말을 잇는다. */
export function withUrlHelp(own: string | null): string {
  return own === null ? URL_HELP : `${own} ${URL_HELP}`;
}

export const HELP = {
  siteName: "위젯의 임베드 속성에 적는 이름이다. 등록한 뒤에는 바꾸지 못한다.",
  agent: "사이트 파일이 이 사이트에 연 에이전트여야 한다. 아니면 질문이 거절된다.",
  heading: "비우면 위젯이 에이전트의 이름을 그린다.",
  intro: "비우면 위젯이 이 줄을 그리지 않는다.",
  placeholder: "비우면 위젯이 기본 문구를 그린다.",
  exampleQuestions: "첫 화면에 단추로 보이고, 누르면 그 질문이 보내진다.",
  contactUrl: "위젯의 입력창 아래에 “문의하기”로 보인다.",
  hideModeSwitch: "숨기면 위젯은 처음 밝기로 고정되고, 사람이 전에 고른 밝기를 쓰지 않는다.",
  /** 로그인과 로그아웃 탭의 맨 위 설명이다. 칸의 도움말이 아니라 탭 전체의 것이다. */
  loginTab: "로그인 주소를 넣은 사이트에만 위젯에 로그인 상태 줄이 선다.",
  loginLabel: "비우면 위젯이 기본 문구를 그린다.",
  loginPromptStyle: "로그인해야 질문하는 사이트에서 로그인하기 전에 보인다.",
  noticeSummary: "비우면 위젯은 줄의 글 없이 “고지 전문” 단추만 그린다.",
  noticeFull: "위젯의 “고지 전문” 단추로 열리는 글이다. 문단은 빈 줄로 가른다.",
  tabTitle: "사이트가 위젯을 창으로 열면 브라우저 탭에 보이는 제목이다.",
  issuer: "사이트 파일에 있는 발급자여야 하고, 사이트마다 달라야 한다.",
} as const;
