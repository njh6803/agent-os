// 위젯 관리 화면의 Next 설정. Next 는 같은 출처의 `/operator/` 아래를 위젯 관리 서버(상류)로 그대로 넘기는 중계일 뿐이다
// (ADR 0064 결정 "위젯 관리 화면", ADR 0019).
//
// - 넘기는 경로는 `/operator/:path*` 하나다. 위젯 관리 서버의 안쪽 길(`/internal/`)과 위젯이 설정을 받아 가는 공개 경로
//   (`/widget-settings/`)는 이 앱이 넘기지 않아 404 로 답한다. 그것이 이 앱의 경계라 넘기는 경로를 `next.config.test.ts` 가
//   잠근다. 요청 머리(`Sec-Fetch-Site`, `Origin`, `Cookie`)와 응답의 `Set-Cookie` 는 중계가 고치지 않는다. 요청 출처의 판정은
//   위젯 관리 서버가 한다.
// - 상류는 WIDGET_ADMIN_UI_SERVER_URL 이고 없으면 뜨지 않는다. 호스트는 127.0.0.1 이어야 한다. 판정은 이 파일을 읽을 때다.
//   dev 와 start 가 이 파일을 읽으므로 한 자리에서 막힌다(ADR 0011 의 2026-09-28·2026-09-30 이력, 판정은 tools/loopback.ts).
// - 빌드는 상류를 읽지 않는다. 시작 값을 이미지에 굳히지 않으려는 것이다. `rewrites` 는 빌드 산출물(routes-manifest.json)에
//   굳고 `next start` 가 다시 계산하지 않으므로, 빌드는 자리표시 출처(`tools/manifest.ts`)를 굳히고 시작 래퍼가 뜰 때 그 자리를
//   받은 상류로 바꾼 사본을 쓴다. 그래서 설정은 단계(phase)를 받는 함수다.
// - compress: false. 중계가 상류의 본문을 다시 압축하거나 바꾸지 않는다.
// - agentRules: false. next dev 가 에이전트를 감지하면 앱 폴더에 AGENTS.md 와 CLAUDE.md 를 만든다(ADR 0021).
//   만들어지면 tools/check_instructions.py 의 중첩 지침 파일 검사가 빨갛다.

import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { currentNetwork, UPSTREAM_ENV, upstreamOf } from "./tools/loopback.ts";
import { PLACEHOLDER_ORIGIN } from "./tools/manifest.ts";

/** 이 단계가 중계가 넘길 상류의 출처. 빌드는 자리표시이고 서는 단계는 시작 값이다. 틀린 값이면 던진다. */
function upstreamOrigin(phase: string): string {
  if (phase === PHASE_PRODUCTION_BUILD) {
    return PLACEHOLDER_ORIGIN;
  }
  const found = upstreamOf(process.env[UPSTREAM_ENV], currentNetwork());
  if ("problem" in found) {
    throw new Error(found.problem);
  }
  return found.origin;
}

export default function config(phase: string): NextConfig {
  const origin = upstreamOrigin(phase);
  return {
    compress: false,
    agentRules: false,
    rewrites() {
      return Promise.resolve([
        { source: "/operator/:path*", destination: `${origin}/operator/:path*` },
      ]);
    },
  };
}
