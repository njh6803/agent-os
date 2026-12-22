// 풀어 놓은 배포 파일 묶음에서 운영자가 채우는 파일을 시험 값으로 짓는 순수 함수. 파일에 쓰는 것은 준비(stack.ts)가 한다.
// 사이트 파일과 위젯 테스트 페이지 설정의 모양은 e2e-stack 과 위젯 테스트 페이지 e2e(`apps/portal/e2e/stack.ts`)가 쓰는
// 것과 같다. 사이트(위젯 설정과 위젯 테스트 페이지에 담는 칸)는 위젯 관리 서버의 저장 경로로 등록한다.

import { siteSaveBody } from "@agent-os/e2e-stack";
import { stringify } from "smol-toml";

export interface E2eSite {
  readonly name: string;
  readonly issuer: string;
  readonly agent: string;
  readonly heading: string;
  readonly theme: string;
}

export interface SiteFileInput {
  readonly origin: string;
  readonly audience: string;
  readonly kid: string;
  readonly publicPem: string;
  readonly sites: readonly E2eSite[];
}

export function siteFileToml(input: SiteFileInput): string {
  return stringify({
    schema_version: "1",
    sites: input.sites.map((site) => ({
      issuer: site.issuer,
      audience: input.audience,
      allowed_origins: [input.origin],
      agents: [site.agent],
      public_keys: [{ kid: input.kid, pem: input.publicPem }],
    })),
  });
}

export interface PortalConfigInput {
  readonly origin: string;
  readonly kid: string;
}

/**
 * 위젯 테스트 페이지 설정(판 "4"). 듣는 주소와 포트는 틀의 값(`0.0.0.0`, 3000)이고 개인 키는 설정 폴더의 `keys/portal.pem`
 * 이다. 로그인을 묻는 Agent OS 서버는 틀의 값(`http://serve:8000`, 같은 네트워크의 serve 서비스)이고 사이트의 목록을 받아 오는
 * 위젯 관리 서버도 틀의 값(`http://widget-admin:8100`)이다. 관리 화면 주소는 적지 않아 기본값을 쓴다. 사이트는 설정에 없고 위젯
 * 관리 서버가 든다(`registerSitesInput`).
 */
export function portalConfigToml(input: PortalConfigInput): string {
  return stringify({
    schema_version: "4",
    portal: {
      public_origin: input.origin,
      private_key: "keys/portal.pem",
      kid: input.kid,
      host: "0.0.0.0",
      port: 3000,
      agent_os_url: "http://serve:8000",
      widget_admin_url: "http://widget-admin:8100",
    },
  });
}

/**
 * 위젯 테스트 페이지가 처음 보여 주던 기본 고지 전문(세 문단. 둘째 문단이 익명 식별자 쿠키 문장이다). 운영자가 자기 고지 글을
 * 쓰면 쿠키 문장을 직접 덧붙인다.
 */
export const DEFAULT_NOTICE_FULL = [
  "이 페이지에서 보낸 질문과 받은 출력은 기록되고, 출력을 만들기 위해 모델 API로 보내집니다.",
  "이 브라우저를 알아보기 위해 익명 식별자를 쿠키로 둡니다. 쿠키는 마지막으로 질문한 뒤 30일 동안 남습니다.",
  "이름, 연락처, 주민등록번호 같은 개인정보를 질문에 넣지 마세요.",
].join("\n\n");

/**
 * 사이트 등록 스크립트(파이썬)에 표준 입력으로 줄 JSON. 계정의 이름과 비밀번호와, 사이트마다 위젯 관리 서버의 저장 경로가 받는
 * 요청 본문(위젯 설정과 위젯 테스트 페이지에 담는 칸)을 싣는다. 비밀번호는 명령 인자에 싣지 않으려고 표준 입력으로 보낸다.
 */
export function registerSitesInput(
  account: string,
  password: string,
  sites: readonly E2eSite[],
  notice: string,
): string {
  return JSON.stringify({
    name: account,
    password,
    sites: sites.map((site) =>
      siteSaveBody({
        name: site.name,
        agent: site.agent,
        heading: site.heading,
        theme: site.theme,
        noticeFull: notice,
        portal: { issuer: site.issuer, assurance: "anonymous" },
      }),
    ),
  });
}

/**
 * 위젯 관리 서버의 컨테이너 안에서 도는 사이트 등록 스크립트. 같은 네트워크의 `serve` 에 로그인해 받은 로그인 쿠키를 싣고 자기
 * 자신(`127.0.0.1:8100`)의 저장 경로를 사이트마다 부른다. 호스트에서 위젯 관리 화면의 인증서와 포트를 거치지 않는 길이고, 요청이
 * 브라우저를 거치지 않아 요청 출처 검사를 지난다. 입력은 `registerSitesInput` 의 JSON 이다. 실패하면 비밀번호와 응답 본문을 싣지 않고
 * 어느 사이트에서 몇 번 상태로 멈췄는지만 낸다.
 */
export const REGISTER_SITES_SCRIPT = [
  "import json, sys, urllib.error, urllib.request",
  "config = json.load(sys.stdin)",
  "def post(url, body, cookie=None):",
  '    headers = {"Content-Type": "application/json"}',
  "    if cookie:",
  '        headers["Cookie"] = cookie',
  '    request = urllib.request.Request(url, data=json.dumps(body).encode(), headers=headers, method="POST")',
  "    return urllib.request.urlopen(request, timeout=20)",
  'login = post("http://serve:8000/auth/login", {"name": config["name"], "password": config["password"]})',
  'cookie = "; ".join(line.split(";")[0] for line in login.headers.get_all("Set-Cookie") or [])',
  'for body in config["sites"]:',
  "    try:",
  '        answer = post("http://127.0.0.1:8100/operator/sites", body, cookie)',
  "    except urllib.error.HTTPError as error:",
  '        raise SystemExit("사이트 " + body["name"] + " 를 등록하지 못했다(" + str(error.code) + ")")',
  "    if answer.status != 201:",
  '        raise SystemExit("사이트 " + body["name"] + " 를 등록하지 못했다(" + str(answer.status) + ")")',
  "",
].join("\n");

/**
 * 환경 변수 틀(`.env.example`)의 `이름=` 줄에 값을 채운다. 틀에 없는 이름을 채우려 하면 던진다. 틀의 이름이 바뀌었는데 시험이
 * 옛 이름을 채워 서버가 값을 못 받는 일을 막는다.
 */
export function fillEnv(template: string, values: Readonly<Record<string, string>>): string {
  const wanted = new Set(Object.keys(values));
  const lines = template.split("\n").map((line) => {
    const match = /^([A-Z][A-Z0-9_]*)=/u.exec(line);
    const name = match?.[1];
    if (name === undefined || !(name in values)) {
      return line;
    }
    wanted.delete(name);
    return `${name}=${values[name] ?? ""}`;
  });
  if (wanted.size > 0) {
    throw new Error(`환경 변수 틀에 없는 이름을 채우려 했다: ${[...wanted].join(", ")}`);
  }
  return lines.join("\n");
}
