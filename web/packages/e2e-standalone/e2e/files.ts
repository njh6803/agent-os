// 풀어 놓은 배포 파일 묶음에서 운영자가 채우는 파일을 시험 값으로 짓는 순수 함수. 파일에 쓰는 것은 준비(stack.ts)가 한다.
// 사이트 파일과 위젯 테스트 페이지 설정의 모양은 e2e-stack 과 위젯 테스트 페이지 e2e(`apps/portal/e2e/stack.ts`)가 쓰는
// 것과 같다. 위젯 설정(에이전트, 제목, 테마, 고지 글)은 위젯 관리 서버의 데이터베이스에 SQL 로 넣는다.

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
  readonly sites: readonly E2eSite[];
}

/**
 * 위젯 테스트 페이지 설정(판 "3"). 듣는 주소와 포트는 틀의 값(`0.0.0.0`, 3000)이고 개인 키는 설정 폴더의 `keys/portal.pem`
 * 이다. 로그인을 묻는 Agent OS 서버는 틀의 값(`http://serve:8000`, 같은 네트워크의 serve 서비스)이다. 관리 화면 주소는 적지 않아
 * 기본값을 쓴다. 사이트는 이름과 발급자와 신원 확인 방식만 든다. 에이전트와 제목과 테마와 고지 글은 위젯 설정이 든다
 * (`widgetSettingsSql`).
 */
export function portalConfigToml(input: PortalConfigInput): string {
  return stringify({
    schema_version: "3",
    portal: {
      public_origin: input.origin,
      private_key: "keys/portal.pem",
      kid: input.kid,
      host: "0.0.0.0",
      port: 3000,
      agent_os_url: "http://serve:8000",
    },
    sites: input.sites.map((site) => ({
      name: site.name,
      issuer: site.issuer,
      assurance: "anonymous",
    })),
  });
}

/**
 * 위젯 테스트 페이지가 처음 보여 주던 기본 고지 전문(세 문단. 둘째 문단이 익명 식별자 쿠키 문장이다). 배포 안내
 * (`deploy/standalone/README.md` 4절 "위젯 설정 넣기")의 예시 SQL 과 글자까지 같다. 운영자가 자기 고지 글을 쓰면 쿠키 문장을 직접 덧붙인다.
 */
export const DEFAULT_NOTICE_FULL = [
  "이 페이지에서 보낸 질문과 받은 출력은 기록되고, 출력을 만들기 위해 모델 API로 보내집니다.",
  "이 브라우저를 알아보기 위해 익명 식별자를 쿠키로 둡니다. 쿠키는 마지막으로 질문한 뒤 30일 동안 남습니다.",
  "이름, 연락처, 주민등록번호 같은 개인정보를 질문에 넣지 마세요.",
].join("\n\n");

const DOLLAR_TAG = "$notice$";

/** SQL 글자 값. 작은따옴표를 두 번 적는다. */
function quoted(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

/**
 * 위젯 쪽 데이터베이스에 사이트 하나의 위젯 설정 줄을 넣는 SQL. 배포 안내 "위젯 설정 넣기"의 예시와 같은 꼴이고 `psql` 의 표준 입력으로
 * 넣는다. 고지 전문은 달러 인용(`$notice$ … $notice$`)이라 줄바꿈과 따옴표를 그대로 싣는다.
 */
export function widgetSettingsSql(site: E2eSite, notice: string): string {
  if (notice.includes(DOLLAR_TAG)) {
    throw new Error(`고지 전문에 ${DOLLAR_TAG} 가 들어 있어 달러 인용으로 쓸 수 없다`);
  }
  return [
    "INSERT INTO sites (name, agent, heading, theme, notice_full)",
    `VALUES (${quoted(site.name)}, ${quoted(site.agent)}, ${quoted(site.heading)}, ${quoted(site.theme)}, ${DOLLAR_TAG}${notice}${DOLLAR_TAG});`,
    "",
  ].join("\n");
}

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
