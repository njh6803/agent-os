// 시작 검사. 설정, 사이트 파일, 개인 키를 실제 파일로 읽는다. 파일은 임시 폴더에 짓는다. 사이트마다의 대조(발급자, 허용 출처, 키)는 사이트의
// 값을 받아 올 때마다 하므로 `site-check.test.ts` 가 본다.

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { OUTSIDE } from "../testing/container-network.ts";
import {
  ecPrivateKeyPem,
  ISSUER,
  KID,
  PUBLIC_ORIGIN,
  rsaKey,
  type SetupEdits,
  type SiteSpec,
  WIDGET_ADMIN_URL,
  writeSetup,
} from "../testing/fixtures.ts";
import { loadPortal } from "./load.ts";

// 어긋난 파일의 글이 진단에 실리지 않는 것을 보려고 파일에 넣는 글자.
const SECRET = "SECRET-KEY-TEXT";

function load(edits: SetupEdits = {}) {
  const setup = writeSetup(edits);
  return loadPortal(setup.configPath, setup.siteFilePath, OUTSIDE);
}

function problemsOf(edits: SetupEdits): readonly string[] {
  const result = load(edits);
  if (!("problems" in result)) {
    throw new Error("어긋난 파일이 받아들여졌다");
  }
  return result.problems;
}

function fileSite(sites: SiteSpec[], index = 0): SiteSpec {
  const site = sites[index];
  if (site === undefined) {
    throw new Error("시험의 사이트 파일에 그 사이트가 없다");
  }
  return site;
}

test("서로 읽히는 설정과 사이트 파일과 개인 키면 설정을 낸다", () => {
  const result = load();

  expect("problems" in result).toBe(false);
  expect("config" in result && result.config).toMatchObject({
    publicOrigin: PUBLIC_ORIGIN,
    widgetAdminUrl: WIDGET_ADMIN_URL,
    kid: KID,
  });
});

test("낸 설정에는 사이트의 목록이 없다", () => {
  const result = load();

  expect("config" in result && "sites" in result.config).toBe(false);
});

test("읽어 둔 개인 키와 사이트 파일을 함께 낸다(토큰을 지을 때 서명 키와 audience 를 쓴다)", () => {
  const result = load();

  expect("privateKey" in result && result.privateKey.asymmetricKeyType).toBe("rsa");
  expect("siteFile" in result && result.siteFile.sites).toMatchObject([
    { issuer: ISSUER, audience: "agent-os", agents: ["calc"] },
  ]);
});

test("개인 키가 PKCS#1 PEM 이어도 받는다", () => {
  expect("problems" in load({ privateKey: rsaKey().pkcs1 })).toBe(false);
});

test("사이트 파일이 사이트와 맞지 않아도 서버가 뜨는 것을 막지 않는다", () => {
  // 사이트마다 열리는지는 사이트의 값을 받아 올 때 판정하고, 어긋난 사이트만 닫는다.
  const result = load({
    sites: (sites) => void (fileSite(sites).allowedOrigins = ["https://elsewhere.example"]),
  });

  expect("problems" in result).toBe(false);
});

test("옛 판의 설정 파일은 받지 않고 사이트의 값을 위젯 관리 화면에 다시 넣으라고 알린다", () => {
  for (const version of ["1", "2", "3"]) {
    const problems = problemsOf({ config: (doc) => void (doc.schema_version = version) });

    expect(problems, version).toHaveLength(1);
    expect(problems[0], version).toContain(`판 "${version}" 은 받지 않는다`);
    expect(problems[0], version).toContain("위젯 테스트 페이지");
  }
});

test("판 4 의 설정 파일에 사이트의 목록이 남았으면 받지 않는다", () => {
  const problems = problemsOf({
    config: (doc) => void (doc.sites = [{ name: "demo", issuer: ISSUER, assurance: "anonymous" }]),
  });

  expect(problems).toHaveLength(1);
  expect(problems[0]).toMatch(/^sites: .*위젯 관리 화면/u);
});

test("위젯 관리 서버의 주소가 없으면 그 자리로 알린다", () => {
  const problems = problemsOf({
    config: (doc) => {
      delete doc.portal["widget_admin_url"];
    },
  });

  expect(problems).toEqual(["portal.widget_admin_url: 빠졌다"]);
});

test("사이트 파일이 없으면 사이트 파일 자리로 알린다", () => {
  const setup = writeSetup();

  const result = loadPortal(setup.configPath, join(setup.dir, "missing.toml"), OUTSIDE);

  expect("problems" in result && result.problems).toEqual(["사이트 파일: 파일이 없다"]);
});

test("사이트 파일이 site-file 패키지의 판정을 지나지 못하면 그 진단이 사이트 파일 자리로 선다", () => {
  const setup = writeSetup();
  writeFileSync(setup.siteFilePath, 'schema_version = "2"\n', "utf-8");

  const result = loadPortal(setup.configPath, setup.siteFilePath, OUTSIDE);

  expect("problems" in result && result.problems).toEqual([
    '사이트 파일: schema_version: 글자 "1" 이어야 한다',
  ]);
});

test("사이트 파일이 TOML 이 아니면 줄과 열만 싣고 파일 내용은 싣지 않는다", () => {
  const setup = writeSetup();
  writeFileSync(setup.siteFilePath, `schema_version = "1"\n[[sites]\n${SECRET}`, "utf-8");

  const result = loadPortal(setup.configPath, setup.siteFilePath, OUTSIDE);

  expect("problems" in result && result.problems).toEqual([
    expect.stringMatching(/^사이트 파일: TOML 이 아니다: .*\(\d+행 \d+열\)$/u),
  ]);
  expect(JSON.stringify(result)).not.toContain(SECRET);
});

test("개인 키 파일이 없으면 읽지 못한다고 알린다", () => {
  expect(problemsOf({ privateKey: null })).toEqual(["portal.private_key: 읽지 못한다"]);
});

test("개인 키 파일이 키가 아니면 읽지 못한다고 알리되 파일의 글은 싣지 않는다", () => {
  const text = `-----BEGIN PRIVATE KEY-----\n${SECRET}\n-----END PRIVATE KEY-----\n`;

  const problems = problemsOf({ privateKey: text });

  expect(problems).toEqual(["portal.private_key: 개인 키로 읽지 못한다"]);
  expect(problems.join("\n")).not.toContain(SECRET);
});

test("개인 키가 RSA 가 아니면 RSA 개인 키가 아니라고 알린다", () => {
  expect(problemsOf({ privateKey: ecPrivateKeyPem() })).toEqual([
    "portal.private_key: RSA 개인 키가 아니다",
  ]);
});

test("설정의 어긋남은 사이트 파일의 어긋남과 함께 모두 알린다", () => {
  const setup = writeSetup({ config: (doc) => void (doc.portal["port"] = 0) });

  const result = loadPortal(setup.configPath, join(setup.dir, "missing.toml"), OUTSIDE);

  expect("problems" in result && result.problems).toEqual([
    "portal.port: 1 이상 65535 이하의 정수여야 한다",
    "사이트 파일: 파일이 없다",
  ]);
});

test("설정 파일이 없으면 설정 파일 자리로 알린다", () => {
  const setup = writeSetup();

  const result = loadPortal(join(setup.dir, "missing.toml"), setup.siteFilePath, OUTSIDE);

  expect("problems" in result && result.problems).toEqual(["설정 파일: 파일이 없다"]);
});
