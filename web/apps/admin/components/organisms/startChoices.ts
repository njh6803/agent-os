// 평가 시작 창(answer-eval 티켓 19)이 플러그인 목록에서 고를 것을 뽑는 순수 함수. 에이전트와 모델은 매니페스트를 읽을 수
// 있는 행만 담는다. 읽을 수 없는 플러그인은 고를 수 없다.

import type { ModelProvider, PluginRow } from "../../api/plugins";

export interface AgentChoice {
  readonly name: string;
  readonly version: string;
  readonly enabled: boolean;
  /** 매니페스트가 정한 모델. 없으면 null 이고 그때 운영자가 고른다. */
  readonly model: string | null;
}

export interface ModelChoice {
  readonly name: string;
  readonly enabled: boolean;
  readonly provider: ModelProvider | null;
  /** 주소로 붙는 모델 서버의 주소. 외부 API 면 null 이다. */
  readonly baseUrl: string | null;
}

export function agentsOf(rows: readonly PluginRow[]): readonly AgentChoice[] {
  return rows.flatMap((row) =>
    row.kind === "agent" && "manifest" in row
      ? [
          {
            name: row.name,
            version: row.manifest.version,
            enabled: row.enabled,
            model: row.manifest.model,
          },
        ]
      : [],
  );
}

export function modelsOf(rows: readonly PluginRow[]): readonly ModelChoice[] {
  return rows.flatMap((row) =>
    row.kind === "model" && "manifest" in row
      ? [
          {
            name: row.name,
            enabled: row.enabled,
            provider: row.manifest.provider,
            baseUrl: row.manifest.base_url,
          },
        ]
      : [],
  );
}
