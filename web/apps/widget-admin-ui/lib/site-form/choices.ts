// 고르는 칸의 선택지와 그 문구(portal-admin 티켓 07). 문구는 완성 화면(`mk-site.dc.html`)과 시작 프롬프트(`screens-prompt.md`), 명세
// "문구"의 것이다. 기본인 선택지에는 이름 뒤에 흐린 "(기본)"이 붙는다(`isDefault`). 기본은 서버와 위젯이 그 칸이 비었을 때 쓰는 값이다.

import type {
  Assurance,
  ExampleQuestionsStyle,
  ExpiryNoticeStyle,
  LoginPromptStyle,
  LogoutMethod,
  ModeChoice,
  NoticeFullStyle,
  Theme,
} from "./form";

export interface Choice<Value extends string> {
  readonly value: Value;
  readonly name: string;
  /** 이름 아래의 흐린 한 줄. 없으면 두지 않는다. */
  readonly description?: string;
  readonly isDefault?: true;
}

export const THEME_CHOICES: readonly Choice<Theme>[] = [
  { value: "nokcheong", name: "녹청", isDefault: true },
  { value: "guncheong", name: "군청" },
  { value: "jacho", name: "자초" },
  { value: "jjokbit", name: "쪽빛" },
];

export const MODE_CHOICES: readonly Choice<ModeChoice>[] = [
  { value: "device", name: "기기 설정을 따른다" },
  { value: "light", name: "밝게" },
  { value: "dark", name: "어둡게" },
];

export const LOGOUT_METHOD_CHOICES: readonly Choice<LogoutMethod>[] = [
  {
    value: "background",
    name: "창 없이 부르기",
    description: "위젯이 그 주소를 직접 부른다. 쿠키만 지우는 로그아웃에 맞다.",
    isDefault: true,
  },
  {
    value: "new_window",
    name: "새 창으로 열기",
    description:
      "로그인 서버에서도 함께 로그아웃하는 사이트, 로그아웃을 다른 도메인에 둔 사이트에 맞다.",
  },
];

export const ASSURANCE_CHOICES: readonly Choice<Assurance>[] = [
  { value: "anonymous", name: "익명", description: "로그인 없이 질문한다." },
  { value: "login", name: "로그인", description: "회사 로그인을 한 사람만 질문한다." },
  { value: "both", name: "둘 다", description: "익명으로 질문하다가 로그인할 수 있다." },
];

export const EXAMPLE_QUESTIONS_STYLE_CHOICES: readonly Choice<ExampleQuestionsStyle>[] = [
  {
    value: "list",
    name: "세로 목록",
    description: "예시 질문이 첫 화면 안내 아래에 세로로 선다.",
    isDefault: true,
  },
  { value: "pills", name: "감기는 알약", description: "예시 질문이 알약 모양으로 줄을 이어 선다." },
  { value: "band", name: "입력창 위 띠", description: "입력창 바로 위에 한 줄 띠가 선다." },
];

export const LOGIN_PROMPT_STYLE_CHOICES: readonly Choice<LoginPromptStyle>[] = [
  {
    value: "card",
    name: "대화 안의 카드",
    description: "대화 자리에 로그인을 권하는 카드가 선다.",
    isDefault: true,
  },
  {
    value: "input_button",
    name: "입력창 자리를 단추로",
    description: "입력창 대신 폭을 채운 로그인 단추가 선다.",
  },
  {
    value: "intro_button",
    name: "첫 화면 안내 안의 단추",
    description: "첫 화면 안내 아래에 로그인 단추가 선다.",
  },
];

export const EXPIRY_NOTICE_STYLE_CHOICES: readonly Choice<ExpiryNoticeStyle>[] = [
  {
    value: "card",
    name: "대화 안의 카드",
    description: "대화 끝에 다시 로그인을 권하는 카드가 선다.",
    isDefault: true,
  },
  {
    value: "overlay",
    name: "위젯을 덮는 상자",
    description: "위젯 위에 상자가 떠서 다시 로그인하게 한다.",
  },
  { value: "banner", name: "입력창 위 띠", description: "입력창 바로 위에 한 줄 띠가 선다." },
];

export const NOTICE_FULL_STYLE_CHOICES: readonly Choice<NoticeFullStyle>[] = [
  {
    value: "inline",
    name: "고지 줄 안에서 펼침",
    description: "고지 줄 아래로 전문이 펼쳐진다.",
    isDefault: true,
  },
  {
    value: "overlay",
    name: "위젯을 덮는 상자",
    description: "위젯 위에 상자가 떠서 전문을 보인다.",
  },
  { value: "card", name: "대화 안의 카드", description: "대화 자리에 전문을 담은 카드가 선다." },
];
