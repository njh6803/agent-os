/**
 * 위젯 관리 화면의 경로 목록(`.next/routes-manifest.json`)을 다루는 코드. 중계 규칙(`/operator/:path*`)의 목적지는 이 목록에
 * 굳는다. `next start` 는 설정 파일의 `rewrites` 를 다시 계산하지 않고 이 목록을 읽는다(.scratch/web-admin/probes/admin_relay.mjs,
 * ADR 0011 의 2026-09-30 이력). 그래서 상류를 이미지에 굳히지 않으려면(portal-admin 티켓 03) 빌드는 상류를 자리표시 출처로
 * 굳히고, 서비스 시작이 뜰 때 그 자리를 받은 상류로 바꾼 사본을 Next 가 읽는 자리에 써야 한다. 그래서 한 번 지은 산출물을
 * 상류만 바꿔 가며 다시 띄울 수 있다. 위젯 앱의 `tools/manifest.ts` 가 응답 머리에 하는 일과 같은 모양이다.
 *
 * - 원본. 빌드가 끝나면 `.next/routes-manifest.original.json` 으로 목록을 남긴다. 사본(`.next/routes-manifest.json`)은 서비스
 *   시작이 쓸 때마다 원본에서 새로 바꾸므로, 앞 사본이 남아 있어도 앞 값이 이어지지 않는다.
 * - 원본을 남기는 길. 래퍼는 Next 의 실행 파일을 같은 프로세스 안에서 돌린다(`start.ts` 의 `runNext`). Next 16.3.6 의 그 실행
 *   파일은 빌드가 끝나기를 기다리지 않고 돌아오고, 빌드를 마치면 `process.exit(0)` 으로 끝난다. Next 를 부른 줄 뒤에서 복사하면
 *   빌드보다 먼저 돌아 앞 빌드의 낡은 목록을 남기거나 목록이 없어 실패한다. 그래서 프로세스가 끝날 때 도는 처리기
 *   (`keepOriginalOnExit`)에서 복사한다. 처리기는 `exit` 에서 동기로만 일하고 복사 하나뿐이라 맞는다. 종료 코드가 0 이 아니면
 *   (빌드가 실패했다) 복사하지 않는다.
 * - 바꿀 자리. 중계 규칙이 정확히 하나이고 그 목적지가 자리표시 출처로 시작할 때만 바꾼다. 그 밖에는 아무것도 쓰지 않고 까닭을
 *   적은 진단을 던진다. Next 의 판이 올라 목록의 모양이 바뀌었거나 빌드가 상류를 읽어 굳힌 산출물이면, 틀린 상류로 조용히 뜨는
 *   대신 뜨지 않는다. 쿠키가 그 상류로 간다.
 * - 사본은 그 자리를 열어 바로 쓴다. 임시 파일에 쓴 뒤 이름을 바꿔 덮지 않는다(위젯 앱과 같다).
 * - 이 파일은 서비스 시작의 길에 든다. 스크립트를 짓는 도구(Vite, Tailwind, TypeScript)를 불러오지 않는다.
 */

import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * 빌드가 굳히는 상류의 자리표시. 시작 래퍼의 판정(`loopback.ts`)을 지나는 모양이라 설정 파일이 같은 값으로 빌드할 수 있다.
 * 어디에도 닿지 않는 포트(1)라, 바꾸지 못한 채 떴다면 요청이 어디로도 가지 않고 끝난다.
 */
export const PLACEHOLDER_ORIGIN = "http://127.0.0.1:1";

const MANIFEST_FILE = "routes-manifest.json";
const ORIGINAL_FILE = "routes-manifest.original.json";

/** 상류가 아니라 산출물의 문제라는 것을 운영자가 읽게 하는 끝 문장. */
const NOT_THE_UPSTREAM =
  "  상류 값의 문제가 아니다. 이 위젯 관리 화면 판의 빌드 산출물이 기대한 모양이 아니라서 다시 띄워도 풀리지 않는다. 앞 판으로 되돌리고 알린다.";

/** Next 가 읽는 사본의 자리와 빌드가 남긴 원본의 자리. 둘 다 앱 폴더의 `.next` 안이다. */
export function manifestPaths(appDir: string): {
  readonly served: string;
  readonly original: string;
} {
  const dist = join(appDir, ".next");
  return { served: join(dist, MANIFEST_FILE), original: join(dist, ORIGINAL_FILE) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `Array.isArray` 는 `any[]` 로 좁혀 타입을 우회하게 되므로 원소를 `unknown` 으로 읽는 판정을 따로 둔다. */
function isList(value: unknown): value is readonly unknown[] {
  return Array.isArray(value);
}

/**
 * 목록의 중계 규칙들. Next 16 은 `rewrites` 를 `beforeFiles`·`afterFiles`·`fallback` 셋으로 나눠 적고, 옛 판은 배열 하나였다.
 * 둘을 모두 읽는다.
 */
function rewriteRules(root: Record<string, unknown>): readonly Record<string, unknown>[] {
  const rewrites = root["rewrites"];
  const lists: readonly unknown[] = isList(rewrites)
    ? [rewrites]
    : isRecord(rewrites)
      ? [rewrites["beforeFiles"], rewrites["afterFiles"], rewrites["fallback"]]
      : [];
  return lists.filter(isList).flatMap((list) => list.filter(isRecord));
}

/**
 * 원본의 글에서 중계 규칙의 목적지 하나만 받은 상류로 바꾼 글. 바꿀 자리가 기대와 다르면 아무것도 바꾸지 않고 까닭을 돌려준다.
 * `origin` 은 판정을 지난 출처 하나(끝의 빗금이 없다)다.
 */
export function fillUpstream(
  original: string,
  origin: string,
): { readonly text: string } | { readonly problem: string } {
  let root: unknown;
  try {
    root = JSON.parse(original);
  } catch {
    return { problem: `경로 목록의 원본을 JSON 으로 읽지 못했다.\n${NOT_THE_UPSTREAM}` };
  }
  if (!isRecord(root)) {
    return { problem: `경로 목록의 원본이 객체가 아니다.\n${NOT_THE_UPSTREAM}` };
  }
  const rules = rewriteRules(root);
  const [rule] = rules;
  if (rule === undefined) {
    return { problem: `경로 목록에서 중계 규칙을 찾지 못했다.\n${NOT_THE_UPSTREAM}` };
  }
  if (rules.length > 1) {
    const count = rules.length === 2 ? "둘" : `${String(rules.length)}개`;
    return {
      problem: `경로 목록의 중계 규칙이 ${count}이다. 이 앱은 규칙 하나만 짓는다. 목적지: ${JSON.stringify(rules.map((each) => each["destination"]))}\n${NOT_THE_UPSTREAM}`,
    };
  }
  const { destination } = rule;
  if (typeof destination !== "string" || !destination.startsWith(`${PLACEHOLDER_ORIGIN}/`)) {
    return {
      problem: [
        `경로 목록의 중계 규칙의 목적지가 ${PLACEHOLDER_ORIGIN} 로 시작하지 않는다. 찾은 값: ${JSON.stringify(destination)}`,
        "  빌드가 상류를 읽어 값을 굳힌 산출물이거나 Next 의 판이 올라 모양이 바뀐 것이다.",
        NOT_THE_UPSTREAM,
      ].join("\n"),
    };
  }
  rule["destination"] = `${origin}${destination.slice(PLACEHOLDER_ORIGIN.length)}`;
  return { text: JSON.stringify(root) };
}

/**
 * 서비스 시작이 뜰 때마다 부른다. 원본을 읽어 받은 상류로 바꾼 사본을 Next 가 읽는 자리에 쓴다. 원본이 없거나 바꿀 자리가
 * 기대와 다르면 아무것도 쓰지 않고 까닭을 든 오류를 던진다. 원본은 고치지 않는다.
 */
export function writeServedManifest(appDir: string, origin: string): void {
  const { served, original } = manifestPaths(appDir);
  if (!existsSync(original)) {
    throw new Error(
      `경로 목록의 원본 ${original} 이 없다. 빌드가 원본을 남기지 않은 산출물이다.\n${NOT_THE_UPSTREAM}`,
    );
  }
  const result = fillUpstream(readFileSync(original, "utf-8"), origin);
  if ("problem" in result) {
    throw new Error(`경로 목록 ${original} 을 바꾸지 못했다.\n${result.problem}`);
  }
  writeFileSync(served, result.text);
}

/** 빌드가 낸 목록을 원본으로 복사한다. 빌드가 목록을 남기지 않았으면 던진다. */
export function keepOriginal(appDir: string): void {
  const { served, original } = manifestPaths(appDir);
  if (!existsSync(served)) {
    throw new Error(`빌드가 경로 목록을 남기지 않았다: ${served}`);
  }
  copyFileSync(served, original);
}

/**
 * 프로세스가 종료 코드 0 으로 끝날 때 빌드가 낸 목록을 원본으로 남기게 처리기를 등록한다. Next 의 빌드는 이 프로세스의 끝에서
 * 마치므로(위 머리 주석) 등록한 뒤 빌드가 쓴 목록이 복사된다. 복사하지 못하면 종료 코드를 1 로 바꾸고 까닭을 말한다.
 */
export function keepOriginalOnExit(appDir: string): void {
  process.once("exit", (code) => {
    if (code !== 0) {
      return;
    }
    try {
      keepOriginal(appDir);
    } catch (error: unknown) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  });
}
