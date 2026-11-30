// 값 파일을 쓰는 코드(widget-runtime-values 티켓 01). 사이트 파일에서 두 값이 어떻게 나오는지, 쓴 파일이 두 키만 든 객체와 글자
// 그대로 같은지, 상한이 무한대가 될 때 쓴 값, 읽지 못할 때 아무것도 쓰지 않는 것을 본다. 두 언어가 함께 읽는 사이트 파일의
// 표기와 모양은 `@agent-os/site-file` 의 시험이 본다.

import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SITE_FILE_ENV } from "@agent-os/site-file";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { expectedSiteFile, SITE_FILE_FIXTURES } from "../testing/site-file.ts";
import { canSymlink } from "../testing/symlink.ts";
import {
  describeValues,
  MAX_LINK_HOPS,
  RUNTIME_FILE,
  realTarget,
  runtimeValues,
  writeRuntimeValues,
} from "./runtime.ts";

const FIXTURE = join(SITE_FILE_FIXTURES, "sites.toml");

let app: string;

beforeEach(() => {
  app = mkdtempSync(join(tmpdir(), "widget-runtime-"));
});

afterEach(() => {
  rmSync(app, { recursive: true, force: true, maxRetries: 5 });
});

/** 앱 폴더에 쓴 값 파일의 글자 그대로. */
function written(): string {
  return readFileSync(join(app, "public", RUNTIME_FILE), "utf-8");
}

/** 쓴 값 파일을 읽은 값. */
function parsed(): unknown {
  return JSON.parse(written());
}

/**
 * 사이트 하나만 든 사이트 파일을 쓰고 그 경로를 돌려준다. 요청 글자 수 상한(`request_chars`)은 사이트의 `limits` 표에 놓이고,
 * 적지 않으면 그 표를 쓰지 않는다. 숫자는 글자 그대로 받아 `Number` 로 담기지 않는 큰 값도 적을 수 있다.
 */
function siteFileWith(requestChars: string | undefined, origins: readonly string[] = []): string {
  const path = join(app, "sites.toml");
  const quoted = origins.map((origin) => JSON.stringify(origin)).join(", ");
  writeFileSync(
    path,
    [
      'schema_version = "1"',
      "[[sites]]",
      'issuer = "https://issuer.example"',
      'audience = "agent-os"',
      'agents = ["order-helper"]',
      `allowed_origins = [${quoted}]`,
      "[[sites.public_keys]]",
      'pem = "-----BEGIN PUBLIC KEY-----\\nAAAA\\n-----END PUBLIC KEY-----"',
      ...(requestChars === undefined ? [] : ["[sites.limits]", `request_chars = ${requestChars}`]),
    ].join("\n"),
    "utf-8",
  );
  return path;
}

describe("값 파일의 내용", () => {
  test("사이트 파일의 환경 변수가 없으면 빈 허용 출처와 서버의 기본 상한 20000 이다", () => {
    expect(runtimeValues({})).toEqual({ allowedOrigins: [], requestChars: 20_000 });
  });

  test("여러 사이트의 허용 출처는 합친 목록이고 상한은 가장 작은 값이다", () => {
    const expected = expectedSiteFile();

    expect(runtimeValues({ [SITE_FILE_ENV]: FIXTURE })).toEqual({
      allowedOrigins: expected.allowedOrigins,
      requestChars: expected.requestChars,
    });
  });

  test("허용 출처를 적지 않은 사이트 파일은 빈 목록이다", () => {
    const path = siteFileWith(undefined);

    expect(runtimeValues({ [SITE_FILE_ENV]: path })).toEqual({
      allowedOrigins: [],
      requestChars: 20_000,
    });
  });

  test("읽지 못하는 사이트 파일은 진단을 든 오류를 던진다", () => {
    const missing = join(app, "none.toml");

    expect(() => runtimeValues({ [SITE_FILE_ENV]: missing })).toThrow(
      `사이트 파일 ${missing} 을 받아들일 수 없다`,
    );
    expect(() => runtimeValues({ [SITE_FILE_ENV]: "" })).toThrow(`${SITE_FILE_ENV} 가 비었다`);
  });

  test("상한이 Number 로 바뀔 때 무한대가 되면 가장 큰 유한한 수로 쓴다", () => {
    const path = siteFileWith(`1${"0".repeat(400)}`);

    const values = runtimeValues({ [SITE_FILE_ENV]: path });

    expect(values.requestChars).toBe(Number.MAX_VALUE);
  });
});

describe("값 파일 쓰기", () => {
  test("쓴 파일은 허용 출처와 상한 두 키만 든 객체와 글자 그대로 같다", () => {
    const expected = expectedSiteFile();

    writeRuntimeValues({ [SITE_FILE_ENV]: FIXTURE }, app, () => {});

    expect(written()).toBe(
      JSON.stringify({
        allowedOrigins: expected.allowedOrigins,
        requestChars: expected.requestChars,
      }),
    );
    expect(parsed()).toEqual({
      allowedOrigins: expected.allowedOrigins,
      requestChars: expected.requestChars,
    });
  });

  test("사이트 파일의 다른 값(공개 키, 발급자, 열 에이전트)은 싣지 않는다", () => {
    writeRuntimeValues({ [SITE_FILE_ENV]: FIXTURE }, app, () => {});

    expect(written()).not.toMatch(/BEGIN PUBLIC KEY|issuer|audience|agents/);
  });

  test("2^53 을 넘는 상한은 가까운 정수 그대로, 무한대가 되는 상한은 가장 큰 유한한 수로 쓴다", () => {
    const large = siteFileWith("9007199254740993");
    writeRuntimeValues({ [SITE_FILE_ENV]: large }, app, () => {});
    expect(parsed()).toEqual({ allowedOrigins: [], requestChars: 9_007_199_254_740_992 });

    const infinite = siteFileWith(`1${"0".repeat(400)}`);
    writeRuntimeValues({ [SITE_FILE_ENV]: infinite }, app, () => {});
    expect(parsed()).toEqual({ allowedOrigins: [], requestChars: Number.MAX_VALUE });
  });

  test("받은 값을 한 줄로 알린다. 합친 허용 출처와 상한만 싣는다", () => {
    const lines: string[] = [];
    const expected = expectedSiteFile();

    writeRuntimeValues({ [SITE_FILE_ENV]: FIXTURE }, app, (line) => lines.push(line));

    expect(lines).toEqual([
      describeValues({
        allowedOrigins: expected.allowedOrigins,
        requestChars: expected.requestChars,
      }),
    ]);
    expect(lines[0]).toContain(String(expected.requestChars));
    for (const origin of expected.allowedOrigins) {
      expect(lines[0]).toContain(origin);
    }
    expect(lines[0]).not.toMatch(/BEGIN PUBLIC KEY|issuer|audience/);
  });

  test("허용 출처가 없으면 '없음'으로 알린다", () => {
    expect(describeValues({ allowedOrigins: [], requestChars: 20_000 })).toBe(
      "위젯이 받은 값: 허용 출처 없음, 요청 글자 수 상한 20000",
    );
  });

  test("읽지 못하면 아무것도 쓰지 않고 오류를 던지며 알리지도 않는다", () => {
    const lines: string[] = [];

    expect(() =>
      writeRuntimeValues({ [SITE_FILE_ENV]: join(app, "none.toml") }, app, (line) =>
        lines.push(line),
      ),
    ).toThrow("받아들일 수 없다");

    expect(lines).toEqual([]);
    expect(() => written()).toThrow();
  });

  test("다시 띄우면 앞 값 위에 새 값을 덮어쓴다", () => {
    writeRuntimeValues({}, app, () => {});
    writeRuntimeValues({ [SITE_FILE_ENV]: FIXTURE }, app, () => {});

    expect(written()).toBe(JSON.stringify(runtimeValues({ [SITE_FILE_ENV]: FIXTURE })));
  });

  test("쓰고 나면 같은 폴더에 임시 파일이 남지 않는다", () => {
    writeRuntimeValues({}, app, () => {});
    writeRuntimeValues({ [SITE_FILE_ENV]: FIXTURE }, app, () => {});

    expect(readdirSync(join(app, "public"))).toEqual([RUNTIME_FILE]);
  });

  test("이름을 바꾸지 못하면 오류를 던지고 임시 파일을 남기지 않는다", () => {
    // 값 파일의 자리가 폴더이면 임시 파일은 써지고 그 위로 이름을 바꾸는 단계에서 실패한다.
    mkdirSync(join(app, "public", RUNTIME_FILE), { recursive: true });

    expect(() => writeRuntimeValues({}, app, () => {})).toThrow();

    expect(readdirSync(join(app, "public"))).toEqual([RUNTIME_FILE]);
  });

  // 윈도에서 링크를 만들 권한이 없으면 건너뛴 것으로 보인다(초록으로 지나가지 않는다). 리눅스의 CI 가 본다.
  describe.skipIf(!canSymlink())("그 자리가 다른 폴더 안을 가리키는 링크일 때", () => {
    // 이미지가 읽기 전용 루트에서 쓸 자리를 `/run/agent-os-widget` 안으로 둔다(티켓 03). 쓰는 코드는 링크를 따라가 그 폴더의
    // 파일 하나를 바꾸고, 링크 자체는 보통 파일로 바꾸지 않는다.
    const DEFAULTS = JSON.stringify({ allowedOrigins: [], requestChars: 20_000 });

    test("링크를 따라가 그 폴더에 쓰고 링크는 그대로 둔다", () => {
      const target = join(app, "run");
      mkdirSync(target);
      mkdirSync(join(app, "public"));
      writeFileSync(join(target, RUNTIME_FILE), "{}");
      symlinkSync(join(target, RUNTIME_FILE), join(app, "public", RUNTIME_FILE), "file");

      writeRuntimeValues({}, app, () => {});

      expect(readFileSync(join(target, RUNTIME_FILE), "utf-8")).toBe(DEFAULTS);
      expect(lstatSync(join(app, "public", RUNTIME_FILE)).isSymbolicLink()).toBe(true);
      expect(readdirSync(target)).toEqual([RUNTIME_FILE]);
    });

    test("가리키는 파일이 아직 없는 끊긴 링크도 그 폴더에 새로 쓴다", () => {
      // 이미지가 지은 모양이다. 링크는 있고 쓰는 폴더는 비어 있다.
      const target = join(app, "run");
      mkdirSync(target);
      mkdirSync(join(app, "public"));
      symlinkSync(join(target, RUNTIME_FILE), join(app, "public", RUNTIME_FILE), "file");

      writeRuntimeValues({}, app, () => {});

      expect(readFileSync(join(target, RUNTIME_FILE), "utf-8")).toBe(DEFAULTS);
      expect(lstatSync(join(app, "public", RUNTIME_FILE)).isSymbolicLink()).toBe(true);
      expect(readdirSync(target)).toEqual([RUNTIME_FILE]);
    });

    test("링크가 링크를 가리키고 상대 경로여도 끝의 실제 자리를 찾는다", () => {
      const target = join(app, "run");
      mkdirSync(target);
      mkdirSync(join(app, "public"));
      symlinkSync(RUNTIME_FILE, join(target, "hop.json"), "file");
      symlinkSync(join("..", "run", "hop.json"), join(app, "public", RUNTIME_FILE), "file");

      expect(realTarget(join(app, "public", RUNTIME_FILE))).toBe(join(target, RUNTIME_FILE));
    });

    // 사슬의 길이는 링크 개수다. 링크를 상한만큼 따라간 끝이 보통 파일이면 찾고, 하나 더 길면 오류다.
    const chain = (links: number): string => {
      mkdirSync(join(app, "public"));
      writeFileSync(join(app, "public", "end.json"), "{}");
      for (let index = links; index >= 1; index -= 1) {
        const next = index === links ? "end.json" : `link-${String(index + 1)}.json`;
        symlinkSync(next, join(app, "public", `link-${String(index)}.json`), "file");
      }
      return join(app, "public", "link-1.json");
    };

    test("링크를 상한만큼 따라간 끝이 보통 파일이면 그 파일을 찾는다", () => {
      expect(realTarget(chain(MAX_LINK_HOPS))).toBe(join(app, "public", "end.json"));
    });

    test("상한보다 하나 더 긴 사슬은 오류로 끝난다", () => {
      expect(() => realTarget(chain(MAX_LINK_HOPS + 1))).toThrow("끝나지 않는다");
    });

    test("돌고 도는 링크는 끝없이 따라가지 않고 오류로 끝난다", () => {
      mkdirSync(join(app, "public"));
      symlinkSync("b.json", join(app, "public", "a.json"), "file");
      symlinkSync("a.json", join(app, "public", "b.json"), "file");

      expect(() => realTarget(join(app, "public", "a.json"))).toThrow("끝나지 않는다");
    });
  });
});
