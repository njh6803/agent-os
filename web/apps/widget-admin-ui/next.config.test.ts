// 위젯 관리 화면의 설정 파일. next dev·build·start 가 읽는 그 파일을 새로 읽어, 상류의 판정이 읽는 자리에서 일어나는지와
// 무엇을 위젯 관리 서버로 넘기는지를 본다. 판정의 표는 tools/loopback.test.ts 가 잰다.
//
// 이 설정이 넘기는 경로의 가름이 이 앱의 보안 경계다. 브라우저가 `/operator/` 아래로 보낸 요청만 위젯 관리 서버에 닿고, 그
// 밖의 경로(`/internal/` 안쪽 길, 위젯이 설정을 받아 가는 `/widget-settings/` 공개 경로)는 이 앱이 404 로 답한다. 가름을
// 설정의 출처 글(`source`)로 잠그고, 그 글이 실제로 어느 경로를 받는지는 URLPattern 으로 어림해 본다. Next 의 경로 글은
// path-to-regexp 문법이고 URLPattern 이 같은 문법을 따른다. 어림이라는 것은 실제 요청으로 본 것(e2e/relay.e2e.ts)이 닫는다.

import {
  PHASE_DEVELOPMENT_SERVER,
  PHASE_PRODUCTION_BUILD,
  PHASE_PRODUCTION_SERVER,
} from "next/constants";
import { afterEach, describe, expect, test, vi } from "vitest";
import { PLACEHOLDER_ORIGIN } from "./tools/manifest.ts";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

/** 상류 입력을 환경에 두고 설정 파일을 새로 읽어 그 단계의 설정을 돌려준다. */
async function loadConfig(phase: string, upstream: string | undefined) {
  vi.stubEnv("WIDGET_ADMIN_UI_SERVER_URL", upstream);
  vi.resetModules();
  const module = await import("./next.config.ts");
  return module.default(phase);
}

async function rewritesOf(phase: string, upstream: string | undefined) {
  const config = await loadConfig(phase, upstream);
  if (config.rewrites === undefined) {
    throw new Error("설정에 rewrites 가 없다");
  }
  const rewrites = await config.rewrites();
  if (!Array.isArray(rewrites)) {
    throw new Error("rewrites 가 배열이 아니다");
  }
  return rewrites;
}

const SERVING = [PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_SERVER];

describe("넘기는 경로", () => {
  for (const phase of [...SERVING, PHASE_PRODUCTION_BUILD]) {
    test(`${phase}: /operator/ 아래 하나만 넘기고 다른 규칙이 없다`, async () => {
      const rewrites = await rewritesOf(phase, "http://127.0.0.1:8200");

      expect(rewrites.map(({ source }) => source)).toEqual(["/operator/:path*"]);
    });
  }

  test("/operator/ 아래의 경로는 받고 그 밖의 경로는 받지 않는다", async () => {
    const [rewrite] = await rewritesOf(PHASE_DEVELOPMENT_SERVER, "http://127.0.0.1:8200");
    const pattern = new URLPattern({ pathname: rewrite?.source });

    for (const path of ["/operator", "/operator/me", "/operator/refresh", "/operator/sites/a/b"]) {
      expect(pattern.test({ pathname: path }), path).toBe(true);
    }
    // 안쪽 길과 위젯이 설정을 받아 가는 공개 경로, 접두사만 닮은 이름, 중계 접두사(/api)를 붙인 경로는 넘기지 않는다.
    for (const path of [
      "/",
      "/internal/sites",
      "/internal/operator/me",
      "/widget-settings/demo",
      "/health",
      "/operatorx",
      "/operator-x/me",
      "/api/operator/me",
      "/sites",
    ]) {
      expect(pattern.test({ pathname: path }), path).toBe(false);
    }
  });

  test("받은 경로를 그대로 같은 경로로 위젯 관리 서버에 넘긴다", async () => {
    expect(await rewritesOf(PHASE_DEVELOPMENT_SERVER, "http://127.0.0.1:8200")).toEqual([
      { source: "/operator/:path*", destination: "http://127.0.0.1:8200/operator/:path*" },
    ]);
  });

  test("끝의 빗금은 출처의 일부로 읽고, 줄여 쓴 IPv4 는 정규화한 주소로 넘긴다", async () => {
    expect(
      (await rewritesOf(PHASE_DEVELOPMENT_SERVER, "http://127.0.0.1:8200/"))[0]?.destination,
    ).toBe("http://127.0.0.1:8200/operator/:path*");
    expect((await rewritesOf(PHASE_DEVELOPMENT_SERVER, "http://127.1:8200"))[0]?.destination).toBe(
      "http://127.0.0.1:8200/operator/:path*",
    );
  });

  test("요청 머리나 쿠키를 고치는 설정이 없다. 요청 출처 머리와 쿠키는 있는 그대로 간다", async () => {
    const config = await loadConfig(PHASE_DEVELOPMENT_SERVER, "http://127.0.0.1:8200");

    expect(config.headers).toBeUndefined();
    expect(config.redirects).toBeUndefined();
  });
});

describe("빌드 때의 상류", () => {
  test("빌드는 시작 값을 읽지 않고 자리표시 출처를 굳힌다. 이미지에 시작 값이 굳지 않는다", async () => {
    expect((await rewritesOf(PHASE_PRODUCTION_BUILD, undefined))[0]?.destination).toBe(
      `${PLACEHOLDER_ORIGIN}/operator/:path*`,
    );
    // 빌드 환경에 틀린 값이 있어도 빌드는 그 값을 보지 않는다.
    expect((await rewritesOf(PHASE_PRODUCTION_BUILD, "http://0.0.0.0:8200"))[0]?.destination).toBe(
      `${PLACEHOLDER_ORIGIN}/operator/:path*`,
    );
  });
});

describe("서는 단계의 상류", () => {
  for (const phase of SERVING) {
    test(`${phase}: 상류를 주지 않으면 설정을 읽는 자리에서 구성 오류로 끝난다`, async () => {
      await expect(loadConfig(phase, undefined)).rejects.toThrow("WIDGET_ADMIN_UI_SERVER_URL");
      await expect(loadConfig(phase, "")).rejects.toThrow("WIDGET_ADMIN_UI_SERVER_URL");
    });

    for (const upstream of ["http://0.0.0.0:8200", "http://[::1]:8200", "http://localhost:8200"]) {
      test(`${phase}: ${upstream} 상류는 설정을 읽는 자리에서 구성 오류로 끝난다`, async () => {
        await expect(loadConfig(phase, upstream)).rejects.toThrow("WIDGET_ADMIN_UI_SERVER_URL");
      });
    }
  }
});
