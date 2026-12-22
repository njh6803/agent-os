// 경로 목록(`.next/routes-manifest.json`)에서 상류 자리를 바꾸는 코드. 빌드는 상류를 자리표시 출처로 굳히고, 서비스 시작이 뜰 때
// 받은 상류로 그 자리를 바꾼 사본을 쓴다. 바꿀 자리가 기대와 다르면 틀린 상류로 조용히 뜨는 대신 뜨지 않는다.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  fillUpstream,
  keepOriginal,
  keepOriginalOnExit,
  manifestPaths,
  PLACEHOLDER_ORIGIN,
  writeServedManifest,
} from "./manifest.ts";

const REWRITE = {
  source: "/operator/:path*",
  destination: `${PLACEHOLDER_ORIGIN}/operator/:path*`,
  regex: "^/operator(?:/((?:[^/#?]+?)(?:/(?:[^/#?]+?))*))?(?:/)?$",
};

/** Next 가 쓰는 목록의 모양을 줄인 것. 중계 규칙은 afterFiles 에 선다. */
function manifestOf(rewrites: unknown): string {
  return JSON.stringify({
    version: 3,
    basePath: "",
    headers: [],
    redirects: [{ source: "/:path+/", destination: "/:path+", statusCode: 308 }],
    rewrites,
  });
}

function problemOf(original: string, origin: string): string {
  const found = fillUpstream(original, origin);
  if (!("problem" in found)) {
    throw new Error("바꾸지 못하는 목록이 아니다");
  }
  return found.problem;
}

function rewritesOf(text: string): unknown {
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== "object" || parsed === null || !("rewrites" in parsed)) {
    throw new Error("목록에 rewrites 가 없다");
  }
  return parsed.rewrites;
}

describe("상류 자리 바꾸기", () => {
  test("자리표시 출처를 받은 상류로 바꾸고 경로 글은 그대로 둔다", () => {
    const found = fillUpstream(
      manifestOf({ beforeFiles: [], afterFiles: [REWRITE], fallback: [] }),
      "http://127.0.0.1:8200",
    );

    if (!("text" in found)) {
      throw new Error(found.problem);
    }
    expect(rewritesOf(found.text)).toEqual({
      beforeFiles: [],
      afterFiles: [{ ...REWRITE, destination: "http://127.0.0.1:8200/operator/:path*" }],
      fallback: [],
    });
  });

  test("규칙 밖의 목록(다른 머리, 리다이렉트)은 건드리지 않는다", () => {
    const original = manifestOf({ beforeFiles: [], afterFiles: [REWRITE], fallback: [] });

    const found = fillUpstream(original, "http://127.0.0.1:8200");

    if (!("text" in found)) {
      throw new Error(found.problem);
    }
    const before: unknown = JSON.parse(original);
    const after: unknown = JSON.parse(found.text);
    expect(after).toEqual({
      ...(typeof before === "object" ? before : {}),
      rewrites: rewritesOf(found.text),
    });
  });

  test("옛 모양(배열 하나)의 목록도 같은 규칙으로 바꾼다", () => {
    const found = fillUpstream(manifestOf([REWRITE]), "http://127.0.0.1:8200");

    expect("text" in found && rewritesOf(found.text)).toEqual([
      { ...REWRITE, destination: "http://127.0.0.1:8200/operator/:path*" },
    ]);
  });

  test("규칙이 없으면 바꾸지 않고 까닭을 말한다", () => {
    const problem = problemOf(
      manifestOf({ beforeFiles: [], afterFiles: [], fallback: [] }),
      "http://127.0.0.1:8200",
    );

    expect(problem).toContain("중계 규칙");
    expect(problem).toContain("산출물");
  });

  test("규칙이 둘이면 바꾸지 않는다. 한 규칙이 아니면 이 앱이 만든 산출물이 아니다", () => {
    const problem = problemOf(
      manifestOf({ beforeFiles: [], afterFiles: [REWRITE, REWRITE], fallback: [] }),
      "http://127.0.0.1:8200",
    );

    expect(problem).toContain("둘");
  });

  test("목적지가 자리표시 출처가 아니면 바꾸지 않는다. 빌드가 상류를 읽어 굳힌 산출물이다", () => {
    const problem = problemOf(
      manifestOf({
        beforeFiles: [],
        afterFiles: [{ ...REWRITE, destination: "http://127.0.0.1:8200/operator/:path*" }],
        fallback: [],
      }),
      "http://127.0.0.1:8201",
    );

    expect(problem).toContain(PLACEHOLDER_ORIGIN);
  });

  test("JSON 이 아닌 원본은 바꾸지 않는다", () => {
    expect(problemOf("{", "http://127.0.0.1:8200")).toContain("JSON");
  });
});

describe("파일", () => {
  let appDir = "";

  beforeEach(() => {
    appDir = mkdtempSync(join(tmpdir(), "widget-admin-ui-manifest-"));
    mkdirSync(join(appDir, ".next"));
  });

  afterEach(() => {
    rmSync(appDir, { recursive: true, force: true, maxRetries: 5 });
  });

  const built = manifestOf({ beforeFiles: [], afterFiles: [REWRITE], fallback: [] });

  test("원본에서 바꾼 사본을 Next 가 읽는 자리에 쓴다. 원본은 고치지 않는다", () => {
    const { served, original } = manifestPaths(appDir);
    writeFileSync(original, built);

    writeServedManifest(appDir, "http://127.0.0.1:8200");

    expect(readFileSync(original, "utf-8")).toBe(built);
    expect(rewritesOf(readFileSync(served, "utf-8"))).toEqual({
      beforeFiles: [],
      afterFiles: [{ ...REWRITE, destination: "http://127.0.0.1:8200/operator/:path*" }],
      fallback: [],
    });
  });

  test("다시 띄우면 앞 사본이 아니라 원본에서 새로 바꾼다", () => {
    const { served, original } = manifestPaths(appDir);
    writeFileSync(original, built);

    writeServedManifest(appDir, "http://127.0.0.1:8200");
    writeServedManifest(appDir, "http://127.0.0.1:8300");

    expect(readFileSync(served, "utf-8")).toContain("http://127.0.0.1:8300/operator/:path*");
    expect(readFileSync(served, "utf-8")).not.toContain("8200");
  });

  test("원본이 없으면 아무것도 쓰지 않고 까닭을 든 오류를 던진다", () => {
    expect(() => {
      writeServedManifest(appDir, "http://127.0.0.1:8200");
    }).toThrow("원본");
    expect(existsSync(manifestPaths(appDir).served)).toBe(false);
  });

  test("바꿀 자리가 기대와 다르면 사본을 쓰지 않고 던진다", () => {
    const { served, original } = manifestPaths(appDir);
    writeFileSync(original, manifestOf({ beforeFiles: [], afterFiles: [], fallback: [] }));

    expect(() => {
      writeServedManifest(appDir, "http://127.0.0.1:8200");
    }).toThrow("중계 규칙");
    expect(existsSync(served)).toBe(false);
  });

  test("빌드가 낸 목록을 원본으로 복사한다. 목록이 없으면 던진다", () => {
    const { served, original } = manifestPaths(appDir);
    expect(() => {
      keepOriginal(appDir);
    }).toThrow("빌드");

    writeFileSync(served, built);
    keepOriginal(appDir);

    expect(readFileSync(original, "utf-8")).toBe(built);
  });
});

describe("빌드가 끝날 때 원본 남기기", () => {
  let appDir = "";

  beforeEach(() => {
    appDir = mkdtempSync(join(tmpdir(), "widget-admin-ui-keep-"));
    mkdirSync(join(appDir, ".next"));
    writeFileSync(
      manifestPaths(appDir).served,
      manifestOf({ beforeFiles: [], afterFiles: [REWRITE], fallback: [] }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(appDir, { recursive: true, force: true, maxRetries: 5 });
    process.exitCode = undefined;
  });

  /** 처리기를 등록만 하고 받아 낸다. 시험이 실제 프로세스의 종료에 기대지 않는다. */
  function registered(): (code: number) => void {
    let handler: ((code: number) => void) | undefined;
    vi.spyOn(process, "once").mockImplementation(
      (event: string | symbol, listener: (code: number) => void) => {
        if (event === "exit") {
          handler = listener;
        }
        return process;
      },
    );
    keepOriginalOnExit(appDir);
    if (handler === undefined) {
      throw new Error("exit 처리기가 등록되지 않았다");
    }
    return handler;
  }

  test("종료 코드가 0 이면 빌드가 낸 목록을 원본으로 남긴다", () => {
    registered()(0);

    expect(existsSync(manifestPaths(appDir).original)).toBe(true);
  });

  test("종료 코드가 0 이 아니면 남기지 않는다. 실패한 빌드의 목록은 원본이 아니다", () => {
    registered()(1);

    expect(existsSync(manifestPaths(appDir).original)).toBe(false);
  });

  test("복사하지 못하면 종료 코드를 1 로 바꾸고 까닭을 말한다", () => {
    rmSync(manifestPaths(appDir).served);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);

    registered()(0);

    expect(process.exitCode).toBe(1);
    expect(errors).toHaveBeenCalledWith(
      expect.stringContaining("빌드가 경로 목록을 남기지 않았다"),
    );
  });
});
