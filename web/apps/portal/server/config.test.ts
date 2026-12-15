// 위젯 테스트 페이지 설정 읽기. 글을 받아 칸과 규칙을 판정하는 순수 함수라 파일을 쓰지 않고 TOML 글로 부른다. 사이트 파일과
// 키를 대 보는 시작 검사는 load.test.ts 가 본다.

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

function firstSite(doc: ConfigDoc): Record<string, TomlValue> {
  const [site] = doc.sites;
  if (site === undefined) {
    throw new Error("시험의 사이트가 없다");
  }
  return site;
}

test("맞는 설정이 읽힌다. 사이트가 드는 것은 이름, 발급자, 신원 확인 방식, 보고서 주소뿐이다", () => {
  const config = accepted(configDoc());

  expect(config).toMatchObject({
    publicOrigin: PUBLIC_ORIGIN,
    agentOsUrl: AGENT_OS_URL,
    adminUrl: DEFAULT_ADMIN_URL,
    kid: "portal-1",
    host: "127.0.0.1",
    port: 8080,
  });
  expect(config.sites).toEqual([
    {
      name: "demo",
      issuer: "https://demo.example",
      assurance: "anonymous",
      reportUrl: undefined,
    },
  ]);
});

test("적은 칸은 그대로 읽는다", () => {
  const doc = configDoc();
  doc.portal["host"] = "::1";
  Object.assign(firstSite(doc), {
    assurance: "both",
    report_url: "https://report.example/calc",
  });

  const config = accepted(doc);

  expect(config.host).toBe("::1");
  expect(config.sites[0]).toMatchObject({
    assurance: "both",
    reportUrl: "https://report.example/calc",
  });
});

test("개인 키의 상대 경로는 설정 파일의 폴더에서 풀고 절대 경로는 그대로 둔다", () => {
  expect(accepted(configDoc()).privateKeyPath).toBe(resolve(DIR, "keys/portal.pem"));

  const absolute = resolve("elsewhere", "portal.pem");
  const doc = configDoc();
  doc.portal["private_key"] = absolute;

  expect(accepted(doc).privateKeyPath).toBe(absolute);
});

test("Agent OS 서버의 주소는 끝 슬래시 없이 읽고 관리 화면의 주소는 적은 그대로 읽는다", () => {
  const doc = configDoc();
  doc.portal["agent_os_url"] = "https://agent.example.com:8443/";
  doc.portal["admin_url"] = "https://portal.example.com:9443";

  const config = accepted(doc);

  expect(config.agentOsUrl).toBe("https://agent.example.com:8443");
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

test.each(["agent_os_url", "admin_url"])(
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

test("Agent OS 서버의 주소가 없으면 뜨지 않는다", () => {
  const doc = configDoc();
  Reflect.deleteProperty(doc.portal, "agent_os_url");

  expect(problemsOf(doc)).toEqual(["portal.agent_os_url: 빠졌다"]);
});

// 판 "1" 의 사이트 표에서 빠진 칸 여섯. 위젯 설정(위젯 관리 서버)이 들게 됐다.
const MOVED_KEYS = ["agent", "heading", "intro", "theme", "mode", "notice"] as const;

test('판 "2" 의 파일은 받지 않고 진단이 판을 "3" 으로 올리고 Agent OS 서버의 주소를 더하라고 말한다', () => {
  const doc = configDoc();
  doc.schema_version = "2";
  Reflect.deleteProperty(doc.portal, "agent_os_url");

  const problems = problemsOf(doc);
  const message = problems.find((problem) => problem.startsWith("schema_version: "));

  expect(message).toContain('판 "2"');
  expect(message).toContain('"3"');
  expect(message).toContain("agent_os_url");
  expect(message).toContain("Agent OS 서버의 주소");
  expect(message).toContain("admin_url");
  expect(message).toContain("[[sites]]");
  expect(message).not.toContain('"4"');
});

test('판 "1" 의 파일은 받지 않고 진단이 판을 올리고 칸 여섯을 위젯 설정으로 옮기라고 말한다', () => {
  const doc = configDoc();
  doc.schema_version = "1";

  const message = problemsOf(doc).find((problem) => problem.startsWith("schema_version: "));

  expect(message).toBeDefined();
  expect(message).toContain('"3"');
  expect(message).toContain("agent_os_url");
  for (const key of MOVED_KEYS) {
    expect(message, key).toContain(key);
  }
  expect(message).toContain("위젯 설정");
  expect(message).toContain("README.md");
  expect(message).toContain("위젯 설정 넣기");
  expect(message).not.toContain("deploy/standalone");
});

test.each(MOVED_KEYS)(
  "사이트 표에 옛 칸 %s 가 남아 있으면 그 자리에 위젯 설정으로 옮기라는 진단이 선다",
  (key) => {
    const doc = configDoc();
    firstSite(doc)[key] = "값";

    const problem = problemsOf(doc).find((candidate) => candidate.startsWith(`sites[0].${key}: `));

    expect(problem).toContain("위젯 설정");
    expect(problem).not.toContain("모르는 칸이다");
  },
);

test('판 "1" 의 파일은 판의 진단과 옛 칸의 진단을 함께 낸다', () => {
  const doc = configDoc();
  doc.schema_version = "1";
  Object.assign(firstSite(doc), { agent: "calc", heading: "계산기", theme: "jacho" });

  const places = problemsOf(doc).map((problem) => problem.split(":")[0]);

  expect(places).toEqual([
    "schema_version",
    "sites[0].agent",
    "sites[0].heading",
    "sites[0].theme",
  ]);
});

const MISMATCHES: readonly (readonly [string, (doc: ConfigDoc) => void, string])[] = [
  ["판이 다르다", (doc) => void (doc.schema_version = "4"), "schema_version"],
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
  [
    "사이트에 모르는 칸이 있다",
    (doc) => void Object.assign(firstSite(doc), { [SENTINEL]: "x" }),
    `sites[0].${SENTINEL}`,
  ],
  [
    "사이트 이름이 없다",
    (doc) => void Reflect.deleteProperty(firstSite(doc), "name"),
    "sites[0].name",
  ],
  ["사이트 이름이 꼴이 아니다", (doc) => void (firstSite(doc)["name"] = SENTINEL), "sites[0].name"],
  ["사이트 이름이 한 글자다", (doc) => void (firstSite(doc)["name"] = "a"), "sites[0].name"],
  [
    "사이트 이름이 숫자로 시작한다",
    (doc) => void (firstSite(doc)["name"] = "1abc"),
    "sites[0].name",
  ],
  [
    "발급자가 없다",
    (doc) => void Reflect.deleteProperty(firstSite(doc), "issuer"),
    "sites[0].issuer",
  ],
  [
    "신원 확인 방식이 없다",
    (doc) => void Reflect.deleteProperty(firstSite(doc), "assurance"),
    "sites[0].assurance",
  ],
  [
    "신원 확인 방식이 셋 밖이다",
    (doc) => void (firstSite(doc)["assurance"] = SENTINEL),
    "sites[0].assurance",
  ],
  [
    "보고서 주소가 http 나 https 가 아니다",
    (doc) => void (firstSite(doc)["report_url"] = `ftp://${SENTINEL}`),
    "sites[0].report_url",
  ],
  [
    "보고서 주소가 주소가 아니다",
    (doc) => void (firstSite(doc)["report_url"] = SENTINEL),
    "sites[0].report_url",
  ],
  ["sites 가 비었다", (doc) => void (doc.sites.length = 0), "sites"],
  ["sites 가 없다", (doc) => void Reflect.deleteProperty(doc, "sites"), "sites"],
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

test("발급자가 겹치면 겹친 사이트의 자리에 진단이 선다", () => {
  const doc = configDoc();
  doc.sites.push({ ...firstSite(doc), name: "other" });

  expect(problemsOf(doc)).toEqual(["sites[1].issuer: 앞선 사이트와 겹친다"]);
});

test("앞선 사이트가 다른 칸 때문에 어긋나도 뒤 사이트의 발급자와 이름 겹침을 함께 알린다", () => {
  const doc = configDoc();
  doc.sites.push({ ...firstSite(doc) });
  delete firstSite(doc)["assurance"];

  expect(problemsOf(doc)).toEqual([
    "sites[0].assurance: 빠졌다",
    "sites[1].issuer: 앞선 사이트와 겹친다",
    "sites[1].name: 앞선 사이트와 겹친다",
  ]);
});

test("사이트 이름이 겹치면 겹친 사이트의 자리에 진단이 선다", () => {
  const doc = configDoc();
  doc.sites.push({ ...firstSite(doc), issuer: "https://other.example" });

  expect(problemsOf(doc)).toEqual(["sites[1].name: 앞선 사이트와 겹친다"]);
});

test("어긋남은 첫 것에서 멈추지 않고 모두 모아 알린다", () => {
  const doc = configDoc();
  doc.portal["port"] = 0;
  doc.portal["host"] = "0.0.0.0";
  firstSite(doc)["assurance"] = SENTINEL;
  firstSite(doc)["report_url"] = SENTINEL;

  expect(problemsOf(doc).map((problem) => problem.split(":")[0])).toEqual([
    "portal.host",
    "portal.port",
    "sites[0].assurance",
    "sites[0].report_url",
  ]);
});

test("TOML 이 아닌 글은 줄과 열만 싣고 글의 내용은 싣지 않는다", () => {
  const result = parseConfig(`schema_version = "2"\n[portal\n${SENTINEL}`, DIR, OUTSIDE);

  expect("problems" in result && result.problems).toEqual([
    expect.stringMatching(/^설정 파일: TOML 이 아니다: .*\(\d+행 \d+열\)$/u),
  ]);
  expect(JSON.stringify(result)).not.toContain(SENTINEL);
});
