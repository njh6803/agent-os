// 고정한 판의 묶음에서만 볼 수 있는 것(deploy-package 티켓 14). 준비(stack.ts)가 지어 푼 묶음의 파일을 읽는다. 문서 검색
// 서버의 구성 파일과 안내는 이 저장소에 없어, 커밋할 때의 시험은 보지 못한다. 배치의 상태는 바꾸지 않는다.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "@agent-os/e2e-standalone/docker";
import { expect, test } from "@playwright/test";
import { deployment } from "./env.ts";
import { Folder, operatorEnv, type Side } from "./folder.ts";
import { missingSections, referencedSections } from "./guide.ts";

const MINUTE_MS = 60_000;

interface Pinned {
  readonly side: Side;
  readonly service: string;
  readonly image: string;
}

/** 폴더의 구성 파일(`compose.yaml`)이 digest 로 고정한 서비스. 꺼 둔 서비스까지 본다. */
async function pinnedImages(bundle: string, side: Side): Promise<readonly Pinned[]> {
  const outcome = await new Folder(bundle, side).call(
    ["-f", "compose.yaml", "--profile", "*", "config", "--format", "json"],
    MINUTE_MS,
  );
  // 출력과 오류 글에는 .env 의 비밀 값이 실릴 수 있어 종료 코드만 남긴다.
  if (outcome.code !== 0) {
    throw new Error(`${side}/compose.yaml 을 읽지 못했다: 종료 ${String(outcome.code)}`);
  }
  const config: unknown = JSON.parse(outcome.stdout);
  const services: unknown =
    typeof config === "object" && config !== null ? Reflect.get(config, "services") : undefined;
  if (typeof services !== "object" || services === null) {
    throw new Error(`${side} 의 구성에 services 가 없다`);
  }
  return Object.entries(services).flatMap(([service, definition]: [string, unknown]) => {
    const image: unknown =
      typeof definition === "object" && definition !== null
        ? Reflect.get(definition, "image")
        : undefined;
    return typeof image === "string" && image.includes("@sha256:")
      ? [{ side, service, image }]
      : [];
  });
}

/** 관리 명령의 이름표(`offline_name`)를 그 스크립트에서 불러 옮길 이름을 묻는다. 이름표에 없으면 종료 1 이다. */
function offlineName(bundle: string, { side, service, image }: Pinned) {
  return run(
    "bash",
    [
      "-c",
      'source ./manage.sh help >/dev/null; offline_name "$1" "$2" "$3"',
      "offline_name",
      side,
      service,
      image,
    ],
    { cwd: bundle, env: operatorEnv(), timeoutMs: MINUTE_MS },
  );
}

test("두 구성 파일이 digest 로 고정한 이미지는 모두 관리 명령의 이름표에 있다", async () => {
  const { bundle } = deployment();
  const pinned = [
    ...(await pinnedImages(bundle, "agent-os")),
    ...(await pinnedImages(bundle, "rag-engine")),
  ];
  // 하나도 읽지 못하면 아래 단언은 늘 참이다.
  expect(new Set(pinned.map(({ side }) => side))).toEqual(new Set(["agent-os", "rag-engine"]));

  const unnamed: string[] = [];
  for (const found of pinned) {
    const outcome = await offlineName(bundle, found);
    if (outcome.code !== 0 || outcome.stdout === "") {
      unnamed.push(`${found.side}/${found.service}: ${found.image} (종료 ${String(outcome.code)})`);
    }
  }
  expect(unnamed).toEqual([]);
});

test("통합 배포 안내가 가리키는 문서 검색 서버 안내의 절이 묶음 안의 그 안내에 있다", () => {
  const { bundle } = deployment();
  const references = referencedSections(readFileSync(join(bundle, "README.md"), "utf-8"));
  // 참조를 하나도 읽지 못하면 아래 단언은 늘 참이다.
  expect(references.some(({ name }) => name !== null)).toBe(true);
  const searchGuide = readFileSync(join(bundle, "rag-engine", "README.md"), "utf-8");
  expect(missingSections(references, searchGuide)).toEqual([]);
});
