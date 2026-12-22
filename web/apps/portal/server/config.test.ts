// 위젯 테스트 페이지 설정 읽기. 글을 받아 칸과 규칙을 판정하는 순수 함수라 파일을 쓰지 않고 TOML 글로 부른다. 사이트 파일과
// 키를 읽는 시작 검사는 load.test.ts 가 본다. 사이트의 목록은 판 "4" 부터 설정에 없다.

import { resolve } from "node:path";
import type { TomlValue } from "smol-toml";
import { expect, test } from "vitest";
import { CASES, expectSignals, nameOf, OUTSIDE } from "../testing/container-network.ts";
import {
  AGENT_OS_URL,
  type ConfigDoc,
  configDoc,
  configToml,
  DEFAULT_ADMIN_URL,
  PUBLIC_ORIGIN,
  WIDGET_ADMIN_URL,
} from "../testing/fixtures.ts";
import { type PortalConfig, parseConfig } from "./config.ts";

const DIR = resolve("some", "operator", "dir");
// 값을 싣지 않는다는 단언이 잡도록 어긋난 값 자리에 넣는 글자. 규칙을 어길 만한 꼴이라 어느 칸에서도 거부된다.
const SENTINEL = "SENTINEL-값";

function read(doc: ConfigDoc) {
  return parseConfig(configToml(doc), DIR, OUTSIDE);
}

function accepted(doc: ConfigDoc): PortalConfig {
  const result = read(doc);
  if ("problems" in result) {
    throw new Error(`맞는 설정이 거부됐다: ${result.problems.join(" | ")}`);
  }
  return result;
}

function problemsOf(doc: ConfigDoc): readonly string[] {
  const result = read(doc);
  if (!("problems" in result)) {
    throw new Error("어긋난 설정이 받아들여졌다");
  }
  return result.problems;
}

/** 옛 판이 남긴 사이트의 목록. 판 "4" 의 설정에는 없는 칸이다. */
const LEFTOVER_SITES: Record<string, TomlValue>[] = [
  { name: "demo", issuer: "https://demo.example", assurance: "anonymous" },
];

test("맞는 설정이 읽힌다. 사이트의 목록은 들지 않는다", () => {
  const config = accepted(configDoc());

  expect(config).toEqual({
    publicOrigin: PUBLIC_ORIGIN,
    agentOsUrl: AGENT_OS_URL,
    widgetAdminUrl: WIDGET_ADMIN_URL,
    adminUrl: DEFAULT_ADMIN_URL,
    privateKeyPath: resolve(DIR, "keys/portal.pem"),
    kid: "portal-1",
    host: "127.0.0.1",
    port: 8080,
  });
});

test("적은 호스트는 그대로 읽는다", () => {
  const doc = configDoc();
  doc.portal["host"] = "::1";

  expect(accepted(doc).host).toBe("::1");
});

test("개인 키의 상대 경로는 설정 파일의 폴더에서 풀고 절대 경로는 그대로 둔다", () => {
  expect(accepted(configDoc()).privateKeyPath).toBe(resolve(DIR, "keys/portal.pem"));

  const absolute = resolve("elsewhere", "portal.pem");
  const doc = configDoc();
  doc.portal["private_key"] = absolute;

  expect(accepted(doc).privateKeyPath).toBe(absolute);
});

test("서버 주소들은 끝 슬래시 없이 읽고 관리 화면의 주소는 적은 그대로 읽는다", () => {
  const doc = configDoc();
  doc.portal["agent_os_url"] = "https://agent.example.com:8443/";
  doc.portal["widget_admin_url"] = "https://widget-admin.example.com:9000/";
  doc.portal["admin_url"] = "https://portal.example.com:9443";

  const config = accepted(doc);

  expect(config.agentOsUrl).toBe("https://agent.example.com:8443");
  expect(config.widgetAdminUrl).toBe("https://widget-admin.example.com:9000");
  expect(config.adminUrl).toBe("https://portal.example.com:9443");
});

test("관리 화면의 주소를 적지 않으면 공개 주소의 이름에 관리 화면용 기본 포트를 붙인다", () => {
  const secure = configDoc();
  secure.portal["public_origin"] = "https://portal.example.com";
  const ipv6 = configDoc();
  ipv6.portal["public_origin"] = "http://[::1]:8080";

  expect(accepted(secure).adminUrl).toBe("https://portal.example.com:8443");
  expect(accepted(ipv6).adminUrl).toBe("http://[::1]:8443");
});

const BAD_URLS: readonly (readonly [string, TomlValue])[] = [
  ["글자가 아니다", 5],
  ["비었다", ""],
  ["http 나 https 가 아니다", "ftp://agent.example"],
  ["주소가 아니다", "agent.example"],
  ["사용자 정보 자리가 있다", `https://${SENTINEL}:pw@agent.example`],
  ["질의가 있다", "https://agent.example/?a=1"],
  ["질의 표지만 있다", "https://agent.example/?"],
  ["조각 표지만 있다", "https://agent.example/#"],
  ["슬래시 둘이 없다", "http:agent.example"],
  ["앞에 공백이 있다", " https://agent.example"],
];

test.each(["agent_os_url", "widget_admin_url", "admin_url"])(
  "%s 가 어긋나면 그 자리에 까닭을 싣고 값은 싣지 않는다",
  (key) => {
    for (const [label, value] of BAD_URLS) {
      const doc = configDoc();
      doc.portal[key] = value;

      const problems = problemsOf(doc);

      expect(
        problems.some((problem) => problem.startsWith(`portal.${key}: `)),
        `${key} ${label}`,
      ).toBe(true);
      expect(problems.join("\n"), `${key} ${label}`).not.toContain(SENTINEL);
    }
  },
);

test.each(["agent_os_url", "widget_admin_url"])("%s 가 없으면 뜨지 않는다", (key) => {
  const doc = configDoc();
  Reflect.deleteProperty(doc.portal, key);

  expect(problemsOf(doc)).toEqual([`portal.${key}: 빠졌다`]);
});

test.each(["1", "2", "3"])(
  '옛 판 "%s" 의 파일은 받지 않고 그 판의 진단 한 줄만 낸다. 사이트의 값을 위젯 관리 화면에 먼저 다시 넣으라고 말한다',
  (version) => {
    const doc = configDoc();
    doc.schema_version = version;
    doc.sites = LEFTOVER_SITES;
    // 옛 파일에는 위젯 관리 서버의 주소가 없다. 그 어긋남은 판을 올린 뒤에 보인다.
    Reflect.deleteProperty(doc.portal, "widget_admin_url");

    const problems = problemsOf(doc);

    expect(problems).toHaveLength(1);
    const [message = ""] = problems;
    expect(message).toMatch(/^schema_version: /u);
    expect(message).toContain(`판 "${version}" 은 받지 않는다`);
    // 순서가 말에 든다. 먼저 값을 옮기고, 그다음 판을 올리고, 주소를 더하고, 목록을 지운다.
    const order = [
      "위젯 테스트 페이지",
      "발급자(issuer)",
      "위젯 테스트 페이지에 담는다",
      '판을 "4"',
      "agent_os_url",
      "widget_admin_url",
      "[[sites]] 를 파일에서 지운다",
    ].map((piece) => message.indexOf(piece));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  },
);

test('판 "1" 의 진단은 칸 여섯을 위젯 설정으로 옮기라고도 말한다', () => {
  const doc = configDoc();
  doc.schema_version = "1";

  const [message = ""] = problemsOf(doc);

  for (const key of ["agent", "heading", "intro", "theme", "mode", "notice"]) {
    expect(message, key).toContain(key);
  }
  expect(message).toContain("위젯 설정");
});

test('판 "2" 와 "3" 의 진단은 칸 여섯의 안내를 싣지 않는다', () => {
  for (const version of ["2", "3"]) {
    const doc = configDoc();
    doc.schema_version = version;

    const [message = ""] = problemsOf(doc);

    expect(message, version).not.toContain("heading");
  }
});

test('판 "4" 의 파일에 사이트의 목록이 남았으면 받지 않고 위젯 관리 화면에 다시 넣으라고 말한다', () => {
  const doc = configDoc();
  doc.sites = LEFTOVER_SITES;

  const problems = problemsOf(doc);

  expect(problems).toHaveLength(1);
  const [message = ""] = problems;
  expect(message).toMatch(/^sites: /u);
  expect(message).toContain("위젯 관리 화면");
  expect(message).toContain("[[sites]]");
  expect(message).not.toContain("모르는 칸이다");
});

const MISMATCHES: readonly (readonly [string, (doc: ConfigDoc) => void, string])[] = [
  ["판이 다르다", (doc) => void (doc.schema_version = "5"), "schema_version"],
  ["판이 없다", (doc) => void Reflect.deleteProperty(doc, "schema_version"), "schema_version"],
  ["판이 글자가 아니다", (doc) => void (doc.schema_version = 1n), "schema_version"],
  [
    "공개 출처가 표기 규칙을 어긴다",
    (doc) => void (doc.portal["public_origin"] = `${SENTINEL}://x`),
    "portal.public_origin",
  ],
  [
    "공개 출처가 글자가 아니다",
    (doc) => void (doc.portal["public_origin"] = 5),
    "portal.public_origin",
  ],
  [
    "개인 키 경로가 없다",
    (doc) => void Reflect.deleteProperty(doc.portal, "private_key"),
    "portal.private_key",
  ],
  ["개인 키 경로가 비었다", (doc) => void (doc.portal["private_key"] = ""), "portal.private_key"],
  ["kid 가 빈 글이다", (doc) => void (doc.portal["kid"] = ""), "portal.kid"],
  ["kid 가 없다", (doc) => void Reflect.deleteProperty(doc.portal, "kid"), "portal.kid"],
  ["포트가 없다", (doc) => void Reflect.deleteProperty(doc.portal, "port"), "portal.port"],
  ["포트가 0 이다", (doc) => void (doc.portal["port"] = 0), "portal.port"],
  ["포트가 65535 를 넘는다", (doc) => void (doc.portal["port"] = 65536), "portal.port"],
  ["포트가 실수다", (doc) => void (doc.portal["port"] = 8080.5), "portal.port"],
  ["포트가 글자다", (doc) => void (doc.portal["port"] = "8080"), "portal.port"],
  ["호스트가 글자가 아니다", (doc) => void (doc.portal["host"] = 1), "portal.host"],
  [
    "portal 표에 모르는 칸이 있다",
    (doc) => void (doc.portal[SENTINEL] = "x"),
    `portal.${SENTINEL}`,
  ],
  ["최상위에 모르는 칸이 있다", (doc) => void Object.assign(doc, { [SENTINEL]: "x" }), SENTINEL],
  ["portal 표가 없다", (doc) => void Reflect.deleteProperty(doc, "portal"), "portal"],
];

test.each(MISMATCHES)(
  "%s: 어긋난 자리가 진단에 들고 어긋난 값은 들지 않는다",
  (_name, edit, place) => {
    const doc = configDoc();
    edit(doc);

    const problems = problemsOf(doc);

    expect(problems.some((problem) => problem.startsWith(`${place}: `))).toBe(true);
    expect(problems.filter((problem) => problem.includes(SENTINEL))).toEqual(
      // 모르는 칸의 진단은 칸 이름이 곧 자리라 그 이름은 싣는다. 값은 싣지 않는다.
      place.includes(SENTINEL)
        ? problems.filter((problem) => problem.startsWith(`${place}: `))
        : [],
    );
  },
);

test("루프백 밖의 호스트는 받은 값을 진단에 싣는다", () => {
  const doc = configDoc();
  doc.portal["host"] = "0.0.0.0";

  expect(problemsOf(doc)).toContain(
    "portal.host: 루프백만 받는다(127.0.0.1, ::1). 받은 값: 0.0.0.0",
  );
});

test("루프백인 호스트 둘은 받는다", () => {
  for (const host of ["127.0.0.1", "::1"]) {
    const doc = configDoc();
    doc.portal["host"] = host;

    expect(accepted(doc).host).toBe(host);
  }
});

test("localhost 는 루프백이라는 보장이 없어 받지 않는다", () => {
  const doc = configDoc();
  doc.portal["host"] = "localhost";

  expect(problemsOf(doc)).toContain(
    "portal.host: 루프백만 받는다(127.0.0.1, ::1). 받은 값: localhost",
  );
});

// 사례 표(tests/fixtures/container_network/cases.json)의 듣는 주소. 파이썬의 tests/test_main.py 와 관리 화면, 위젯의 시험이
// 같은 표를 읽는다. 표지 파일을 실제로 읽는 길(`load.ts` 의 `currentNetwork`)은 이미지를 띄우는 시험(release-image 07·08·09)이 본다.
test("표가 판정의 종류를 모두 갖고 있다", () => {
  expect(new Set(CASES.binding.map(({ verdict }) => verdict))).toEqual(
    new Set(["ok", ...Object.keys(CASES.bindingSignals)]),
  );
});

for (const item of CASES.binding) {
  test(`컨테이너 네트워크 예외의 사례 표: ${nameOf(item)}`, () => {
    const doc = configDoc();
    doc.portal["host"] = item.host;

    const result = parseConfig(configToml(doc), DIR, {
      imageMarker: item.marker,
      env: item.env,
    });

    if (item.verdict === "ok") {
      expect(result).toMatchObject({ host: item.host });
    } else if ("problems" in result) {
      expectSignals(result.problems.join("\n"), CASES.bindingSignals, item);
    } else {
      throw new Error("거부되지 않았다");
    }
  });
}

test("호스트를 적지 않아도 환경 변수의 오타는 구성 오류다", () => {
  const result = parseConfig(configToml(configDoc()), DIR, {
    imageMarker: true,
    env: "true",
  });

  expect(result).toEqual({
    problems: [expect.stringContaining("AGENT_OS_CONTAINER_NETWORK")],
  });
});

test("어긋남은 첫 것에서 멈추지 않고 모두 모아 알린다", () => {
  const doc = configDoc();
  doc.portal["port"] = 0;
  doc.portal["host"] = "0.0.0.0";
  doc.portal["widget_admin_url"] = SENTINEL;
  doc.sites = LEFTOVER_SITES;

  expect(problemsOf(doc).map((problem) => problem.split(":")[0])).toEqual([
    "sites",
    "portal.widget_admin_url",
    "portal.host",
    "portal.port",
  ]);
});

test("TOML 이 아닌 글은 줄과 열만 싣고 글의 내용은 싣지 않는다", () => {
  const result = parseConfig(`schema_version = "4"\n[portal\n${SENTINEL}`, DIR, OUTSIDE);

  expect("problems" in result && result.problems).toEqual([
    expect.stringMatching(/^설정 파일: TOML 이 아니다: .*\(\d+행 \d+열\)$/u),
  ]);
  expect(JSON.stringify(result)).not.toContain(SENTINEL);
});
