// 사이트가 준 임베드 설정을 읽는다. iframe 방식은 질의, 페이지 안 방식(티켓 10)은 요소의 속성에서 같은 이름 여섯을
// 받는다(web-widget 명세 "임베드", widget-login-state 명세 "임베드 속성 `site`"). 읽는 자리가 달라 값을 꺼내는 함수를
// 받고, 문제의 글머리("위젯 질의")는 부르는 쪽이 붙인다.
//
// 이 파일은 준 값만 읽는다. 주지 않은 값을 무엇으로 채우는지(위젯 설정, 기본값)는 lib/resolve.ts 가 정한다.
//
// - `site` 는 운영자가 등록한 위젯 설정의 이름이다. 위젯은 그 꼴을 검사하지 않고 그대로 위젯 설정을 받아 오는 요청에 싣는다
//   (예외는 `.` 과 `..` 하나다, hooks/queries/receiving). 없으면 위젯 설정을 받지 않는다.
// - `agent` 는 패턴(플러그인 이름)을 지나야 한다. `site` 가 없으면 필수라, 없거나 밖이면 `agent` 가 null 이라 위젯은 요청을
//   보내지 못한다. `site` 가 있으면 속성에 `agent` 가 없어도 위젯 설정이 줄 수 있다. 속성이 있으면(패턴 밖이어도 `agentGiven`)
//   그것만 쓰고 위젯 설정의 에이전트는 보지 않는다. 패턴은 계약의 실행 시작 본문과 같다(embed.test.ts 가 openapi.json 과
//   맞댄다).
// - `theme` 과 `mode` 가 목록 밖이면 주지 않은 것으로 읽고 문제를 낸다. 위젯은 그대로 쓸 수 있기 때문이다.
// - 보일 글인 `heading`·`intro` 의 빈 값과 공백만 든 값은 주지 않은 것으로 읽는다. 보일 것이 없기 때문이다.
//   `agent`·`theme`·`mode` 의 빈 값은 준 값이라 패턴·목록 밖으로 본다(명세의 "없으면"은 주지 않은 것이다).

import { MODES, THEMES, type Mode, type ThemeKey } from "@agent-os/ui";

export const AGENT_PATTERN = /^[a-z][a-z0-9-]{1,62}$/;

export const EMBED_NAMES = ["site", "agent", "heading", "intro", "theme", "mode"] as const;
export type EmbedName = (typeof EMBED_NAMES)[number];

/** 사이트가 준 값. 주지 않은 값(과 쓸 수 없는 값)은 null 이다. */
export interface Embed {
  /** 위젯 설정의 이름. null 이면 위젯 설정을 받지 않는다. */
  readonly site: string | null;
  /** 패턴을 지난 에이전트. null 이면 속성이 없거나 패턴 밖이다. */
  readonly agent: string | null;
  /** 에이전트 속성이 있었는가(패턴 밖이어도). 있으면 위젯 설정의 에이전트를 보지 않는다. */
  readonly agentGiven: boolean;
  readonly heading: string | null;
  readonly intro: string | null;
  readonly theme: ThemeKey | null;
  readonly mode: Mode | null;
}

export interface EmbedProblem {
  readonly name: EmbedName;
  /** 무엇이 틀렸고 위젯이 어떻게 그리는지. 받은 값을 JSON 글자로 싣는다. */
  readonly reason: string;
}

function isTheme(value: string): value is ThemeKey {
  return THEMES.some((theme) => theme.key === value);
}

function isMode(value: string): value is Mode {
  return MODES.some((mode) => mode === value);
}

export function readEmbed(read: (name: EmbedName) => string | null): {
  embed: Embed;
  problems: EmbedProblem[];
} {
  const shown = (name: "heading" | "intro"): string | null => {
    const value = read(name);
    return value?.trim() === "" ? null : value;
  };
  const problems: EmbedProblem[] = [];

  const site = read("site");

  const agentValue = read("agent");
  let agent: string | null = null;
  if (agentValue === null) {
    // `site` 가 있으면 위젯 설정이 에이전트를 줄 수 있다. 그 자리가 없다고 알리는 것은 위젯 설정을 받은 뒤다.
    if (site === null) {
      problems.push({ name: "agent", reason: "에이전트 이름이 없다. 요청을 보내지 않는다" });
    }
  } else if (!AGENT_PATTERN.test(agentValue)) {
    problems.push({
      name: "agent",
      reason: `플러그인 이름(${AGENT_PATTERN.source})이어야 한다. 받은 값: ${JSON.stringify(agentValue)}. 요청을 보내지 않는다`,
    });
  } else {
    agent = agentValue;
  }

  const themeValue = read("theme");
  let theme: ThemeKey | null = null;
  if (themeValue !== null) {
    if (isTheme(themeValue)) {
      theme = themeValue;
    } else {
      const keys = THEMES.map((entry) => entry.key).join(", ");
      problems.push({
        name: "theme",
        reason: `테마 목록(${keys})의 키여야 한다. 받은 값: ${JSON.stringify(themeValue)}. 주지 않은 것으로 다룬다`,
      });
    }
  }

  const modeValue = read("mode");
  let mode: Mode | null = null;
  if (modeValue !== null) {
    if (isMode(modeValue)) {
      mode = modeValue;
    } else {
      problems.push({
        name: "mode",
        reason: `${MODES.join(" 나 ")} 여야 한다. 받은 값: ${JSON.stringify(modeValue)}. 주지 않은 것으로 다룬다`,
      });
    }
  }

  return {
    embed: {
      site,
      agent,
      agentGiven: agentValue !== null,
      heading: shown("heading"),
      intro: shown("intro"),
      theme,
      mode,
    },
    problems,
  };
}
