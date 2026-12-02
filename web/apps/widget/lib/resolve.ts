// 임베드 속성과 위젯 설정과 기본값을 합쳐 화면이 쓸 값을 고른다(widget-login-state 명세 "위젯 설정의 항목과 앞서는 차례").
// 값마다 임베드 속성, 위젯 설정, 기본값의 차례로 앞선다. 위젯 설정의 항목 가운데 임베드 속성이 있는 것은 `agent`, `heading`,
// `intro`, `theme`, `mode` 다섯뿐이고 나머지 항목에는 임베드 속성을 더하지 않는다(속성 `site` 는 어느 항목의 값도 아니고
// 위젯 설정을 고르는 이름이다).
//
// - 위젯 설정이 null 이면 아직 받지 못했거나(받는 중) `site` 가 없어 받지 않은 것이다. 이때는 임베드 속성과 기본값만 쓴다.
// - 에이전트는 임베드 속성이 있으면(패턴 밖이어도) 그것만 쓴다. 속성이 없을 때만 위젯 설정의 에이전트를 보고, 그때 패턴
//   검사(`AGENT_PATTERN`)를 한다. 없거나 패턴 밖이면 에이전트가 없는 것이라 위젯은 "위젯 설정이 올바르지 않습니다."를 보인다.
// - 에이전트를 아직 정할 수 없는 때가 있다. `site` 가 있고 에이전트 속성이 없는데 위젯 설정을 받지 못한 때다. 그때는
//   `agentDecided` 가 거짓이라 화면이 설정이 틀렸다고 말하지 않고 받는 중의 틀을 그린다.

import { DEFAULT_THEME, type Mode, type ThemeKey } from "@agent-os/ui";
import { AGENT_PATTERN, type Embed } from "./embed";
import type { WidgetSettings } from "./widgetSettings";

/** 입력창 안내 문구의 기본값. 임베드 속성도 위젯 설정도 주지 않았을 때다. */
export const DEFAULT_PLACEHOLDER = "무엇을 도와드릴까요?";

export interface Resolved {
  /** null 이면 쓸 수 있는 에이전트가 없다. `agentDecided` 가 거짓이면 아직 정할 수 없는 것이다. */
  readonly agent: string | null;
  /** 에이전트가 있는지 없는지 정해졌다. */
  readonly agentDecided: boolean;
  /** 위쪽 띠의 이름. 에이전트가 없으면 빈 값이다. 설정이 잘못된 화면의 띠에 틀린 이름을 보이지 않는다. */
  readonly heading: string;
  /** 첫 화면의 할 수 있는 일 한 줄. null 이면 그 줄을 그리지 않는다. */
  readonly intro: string | null;
  readonly theme: ThemeKey;
  /** null 이면 기기의 설정을 따른다. */
  readonly mode: Mode | null;
  readonly placeholder: string;
  /** 합치다가 알게 된 문제. 받는 쪽이 console.error 로 남긴다. */
  readonly problems: readonly string[];
}

export function resolveWidget(embed: Embed, settings: WidgetSettings | null): Resolved {
  const problems: string[] = [];
  let agent: string | null = null;
  if (embed.agentGiven) {
    agent = embed.agent;
  } else if (settings !== null) {
    const candidate = settings.agent;
    if (candidate === null) {
      problems.push(
        "위젯 설정 agent: 에이전트가 없고 속성 agent 도 주지 않았다. 요청을 보내지 않는다",
      );
    } else if (!AGENT_PATTERN.test(candidate)) {
      problems.push(
        `위젯 설정 agent: 플러그인 이름(${AGENT_PATTERN.source})이어야 한다. 받은 값: ${JSON.stringify(candidate)}. 요청을 보내지 않는다`,
      );
    } else {
      agent = candidate;
    }
  }
  return {
    agent,
    agentDecided: embed.agentGiven || embed.site === null || settings !== null,
    heading: embed.heading ?? settings?.heading ?? agent ?? "",
    intro: embed.intro ?? settings?.intro ?? null,
    theme: embed.theme ?? settings?.theme ?? DEFAULT_THEME,
    mode: embed.mode ?? settings?.mode ?? null,
    placeholder: settings?.placeholder ?? DEFAULT_PLACEHOLDER,
    problems,
  };
}
