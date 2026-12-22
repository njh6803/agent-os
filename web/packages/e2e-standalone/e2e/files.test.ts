import { parse } from "smol-toml";
import { expect, test } from "vitest";
import {
  DEFAULT_NOTICE_FULL,
  fillEnv,
  portalConfigToml,
  REGISTER_SITES_SCRIPT,
  registerSitesInput,
  siteFileToml,
  type E2eSite,
} from "./files.ts";

const SITE: E2eSite = {
  name: "preview",
  issuer: "https://preview.example",
  agent: "echo",
  heading: "미리보기",
  theme: "jacho",
};

test("환경 변수 틀의 이름 줄에만 값을 채우고 나머지 줄은 그대로 둔다", () => {
  const template = "# 주석\nAGENT_OS_VERSION=1.0.0\nAGENT_OS_DATABASE_PASSWORD=\n";
  const filled = fillEnv(template, { AGENT_OS_DATABASE_PASSWORD: "비밀번호" });
  expect(filled).toBe("# 주석\nAGENT_OS_VERSION=1.0.0\nAGENT_OS_DATABASE_PASSWORD=비밀번호\n");
});

test("환경 변수 틀에 없는 이름을 채우려 하면 던진다", () => {
  expect(() => fillEnv("A=\n", { B: "1" })).toThrow(/B/u);
});

test("사이트 파일은 사이트마다 항목 하나이고 허용 출처와 에이전트를 든다", () => {
  const text = siteFileToml({
    origin: "https://localhost",
    audience: "agent-os",
    kid: "k1",
    publicPem: "PEM",
    sites: [SITE],
  });
  expect(parse(text)).toEqual({
    schema_version: "1",
    sites: [
      {
        issuer: SITE.issuer,
        audience: "agent-os",
        allowed_origins: ["https://localhost"],
        agents: ["echo"],
        public_keys: [{ kid: "k1", pem: "PEM" }],
      },
    ],
  });
});

test("위젯 테스트 페이지 설정은 0.0.0.0 의 3000 에 서고 개인 키를 설정 폴더의 keys 에서 읽는다", () => {
  const parsed = parse(portalConfigToml({ origin: "https://localhost", kid: "k1" }));
  expect(parsed).toMatchObject({
    portal: {
      public_origin: "https://localhost",
      private_key: "keys/portal.pem",
      host: "0.0.0.0",
      port: 3000,
    },
  });
});

test('위젯 테스트 페이지 설정은 판 "4" 이고 같은 네트워크의 serve 와 위젯 관리 서버를 가리킨다', () => {
  const parsed = parse(portalConfigToml({ origin: "https://localhost", kid: "k1" }));

  expect(parsed).toMatchObject({
    schema_version: "4",
    portal: { agent_os_url: "http://serve:8000", widget_admin_url: "http://widget-admin:8100" },
  });
  // 관리 화면 주소는 적지 않아 기본값(공개 출처의 호스트와 8443)을 쓴다.
  expect(parsed["portal"]).not.toHaveProperty("admin_url");
});

test("위젯 테스트 페이지 설정에는 사이트 목록이 없다", () => {
  const parsed = parse(portalConfigToml({ origin: "https://localhost", kid: "k1" }));

  expect(parsed).not.toHaveProperty("sites");
});

test("사이트 등록 입력은 계정과 사이트마다 위젯 설정과 담는 칸을 든 저장 요청 본문을 싣는다", () => {
  const input: unknown = JSON.parse(
    registerSitesInput("e2e-operator", "비밀번호", [SITE], "첫 문단\n\n둘째 문단"),
  );

  expect(input).toMatchObject({
    name: "e2e-operator",
    password: "비밀번호",
    sites: [
      {
        name: "preview",
        agent: "echo",
        heading: "미리보기",
        theme: "jacho",
        notice_full: "첫 문단\n\n둘째 문단",
        portal_enabled: true,
        issuer: "https://preview.example",
        assurance: "anonymous",
      },
    ],
  });
});

test("사이트 등록 스크립트는 같은 네트워크의 serve 에 로그인해 위젯 관리 서버의 저장 경로를 부른다", () => {
  expect(REGISTER_SITES_SCRIPT).toContain("http://serve:8000/auth/login");
  expect(REGISTER_SITES_SCRIPT).toContain("http://127.0.0.1:8100/operator/sites");
});

test("기본 고지 전문은 세 문단이고 둘째 문단이 쿠키 문장이다", () => {
  const paragraphs = DEFAULT_NOTICE_FULL.split("\n\n");

  expect(paragraphs).toEqual([
    "이 페이지에서 보낸 질문과 받은 출력은 기록되고, 출력을 만들기 위해 모델 API로 보내집니다.",
    "이 브라우저를 알아보기 위해 익명 식별자를 쿠키로 둡니다. 쿠키는 마지막으로 질문한 뒤 30일 동안 남습니다.",
    "이름, 연락처, 주민등록번호 같은 개인정보를 질문에 넣지 마세요.",
  ]);
});
