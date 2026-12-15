// 위젯 관리 화면의 중계는 Next 16.3.6 에서 쟀다. 빌드가 남기는 경로 목록(`.next/routes-manifest.json`)의 `rewrites` 모양
// (`beforeFiles`·`afterFiles`·`fallback` 셋과 규칙마다의 `destination`)과, 시작 래퍼가 그 목적지만 바꾼 사본을 Next 가 읽는지가
// 판마다 다를 수 있다(`tools/manifest.ts`). 판을 바꾸는 쪽이 그 측정을 다시 돌게 하는 계기다. 문서의 한 줄은 강제력이 없어서
// 테스트로 둔다(CLAUDE.md 로드 시점 표). 관리 화면 앱의 같은 시험과 판이 같아야 한다. 따로 올리면 중계가 앱마다 다른 판에서 돈다.

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, test } from "vitest";

const MEASURED = "16.3.6";

test("설치된 Next 는 중계를 잰 판이다. 올리면 e2e 의 중계 사례와 tools/manifest.ts 의 가정을 다시 보고 이 값을 고친다", () => {
  const path = createRequire(import.meta.url).resolve("next/package.json");
  const manifest: unknown = JSON.parse(readFileSync(path, "utf-8"));

  expect(
    typeof manifest === "object" && manifest !== null && "version" in manifest
      ? manifest.version
      : undefined,
  ).toBe(MEASURED);
});
