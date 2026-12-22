/**
 * 위젯 테스트 페이지 설정 읽기(pilot-portal 명세 "위젯 미리보기 페이지 설정" 절. 명세의 제목은 옛 이름 그대로다). TOML 글을 받아 칸과 규칙을 판정하는 순수 함수다. 파일을
 * 읽는 것도, 사이트 파일과 개인 키를 대 보는 것도 하지 않는다. 그 둘은 `load.ts` 가 한다.
 *
 * - `schema_version = "4"` 가 필수이고 모르는 칸은 거부한다(사이트 파일과 같은 규약). 판 "1", "2", "3" 은 받지 않는다. 판 "4" 에서
 *   사이트의 목록(`[[sites]]`)이 파일에서 빠지고 위젯 관리 서버에서 요청마다 받아 온다. 시작 값 하나(`portal.widget_admin_url`)가 늘었다.
 *   옛 판의 진단은 `[[sites]]` 의 값을 위젯 관리 화면에 다시 넣고 판을 올리라고 말한다. 판 "4" 파일에 `[[sites]]` 가 남았어도
 *   같은 안내로 거절한다.
 * - 어긋남은 첫 것에서 멈추지 않고 모두 모아 `<자리>: <까닭>` 줄로 낸다. 자리는 `portal.public_origin` 꼴이고 까닭에 어긋난
 *   값은 싣지 않는다. 예외는 루프백 밖의 `portal.host` 하나다(받은 값을 싣는다. 호스트는 비밀이 아니고 위젯의 시작 래퍼도 싣는다).
 *   판이 옛것이면 그 판의 진단 한 줄만 낸다(나머지 어긋남은 판을 올린 뒤에 보인다).
 * - 읽는 TOML 파서는 smol-toml 이고 정수를 bigint 로 읽어 수(`8080`)와 실수(`8080.5`)를 가른다.
 *
 * 사이트 파일 쪽 규칙(허용 출처의 표기)은 `@agent-os/site-file` 의 `originRule` 로 판정한다.
 */

import { originRule } from "@agent-os/site-file";
import { resolve } from "node:path";
import { parse, TomlError, type TomlTable, type TomlValue } from "smol-toml";

// 바인딩을 허용하는 주소 전부. 순서가 진단의 문장이 된다. 같은 목록과 같은 예외를 `serve`(`src/agent_os/main.py` 의
// `LOOPBACK_HOSTS`), 관리 화면(`web/apps/admin/tools/loopback.ts`), 위젯(`web/apps/widget/tools/start.ts`), 위젯 관리 서버
// (`widget-admin/src/widget_admin/main.py`), 위젯 관리 화면(`web/apps/widget-admin-ui/tools/loopback.ts`)이 따로 든다.
// 앱 사이 import 는 층 경계가 막아, 바꾸면 여섯을 함께 고치고 같은 판정을 내는지는 사례 표
// (`tests/fixtures/container_network/cases.json`)가 잠근다.
const LOOPBACK_HOSTS: readonly string[] = ["127.0.0.1", "::1"];
const DEFAULT_HOST = "127.0.0.1";
// 루프백 규칙의 예외(ADR 0056 결정 "루프백 규칙의 예외"). 둘이 함께 있을 때만 켜지고, 켜지면 `0.0.0.0` 하나가 늘 뿐이다.
export const IMAGE_MARKER = "/etc/agent-os/image";
export const CONTAINER_NETWORK_ENV = "AGENT_OS_CONTAINER_NETWORK";
const CONTAINER_HOST = "0.0.0.0";
const MAX_PORT = 65_535;

export const ASSURANCES = ["anonymous", "login", "both"] as const;
export type Assurance = (typeof ASSURANCES)[number];

export interface PortalConfig {
  readonly publicOrigin: string;
  /** Agent OS 서버의 주소(끝 슬래시 없음). 운영자의 로그인을 물을 때 쓴다. */
  readonly agentOsUrl: string;
  /** 위젯 관리 서버의 주소(끝 슬래시 없음). 사이트의 값이 필요한 요청마다 위젯 테스트 페이지 설정을 받아 온다. */
  readonly widgetAdminUrl: string;
  /** 관리 화면의 주소(끝 슬래시 없음). 들어오는 문의 링크가 새 탭으로 연다. */
  readonly adminUrl: string;
  /** 설정 파일의 폴더에서 푼 절대 경로. */
  readonly privateKeyPath: string;
  readonly kid: string;
  readonly host: string;
  readonly port: number;
}

export interface Problems {
  readonly problems: readonly string[];
}

/**
 * 루프백 규칙의 예외를 켜는 두 입력. 판정은 이 값만 보고 파일도 환경도 읽지 않는다(그 둘은 `load.ts` 의 `currentNetwork`).
 * `env` 가 undefined 이면 환경 변수가 없다.
 */
export interface ContainerNetwork {
  readonly imageMarker: boolean;
  readonly env: string | undefined;
}

/** 환경 변수의 값이 `1` 도 빈 값도 아니면 그 구성 오류. 오타가 조용히 꺼짐으로 읽히지 않게 한다. */
function envProblems({ env }: ContainerNetwork): readonly string[] {
  return env === undefined || env === "" || env === "1"
    ? []
    : [`${CONTAINER_NETWORK_ENV}: 비우거나 1 만 받는다. 받은 값: ${env}`];
}

const FILE_KEYS: readonly string[] = ["schema_version", "portal"];
// 판 "4" 부터 파일에서 빠진 사이트의 목록. 모르는 칸이라 하지 않고 어디로 옮기는지 말한다.
const SITES_KEY = "sites";
const PORTAL_KEYS: readonly string[] = [
  "public_origin",
  "agent_os_url",
  "widget_admin_url",
  "admin_url",
  "private_key",
  "kid",
  "host",
  "port",
];
const MOVE_SITES_HINT =
  '위젯 관리 화면의 "위젯 테스트 페이지" 탭에서 사이트마다 발급자(issuer)와 신원 확인 방식과 보고서 링크를 다시 넣고 "위젯 테스트 페이지에 담는다"를 켠다';
// 옛 판 파일을 판 "4" 로 올리는 시작 값 안내. 판 "1", "2", "3" 의 거절 글이 함께 쓴다.
const UPGRADE_HINT =
  "[portal] 에 Agent OS 서버의 주소(agent_os_url)와 위젯 관리 서버의 주소(widget_admin_url)를 더하고, 마지막으로 [[sites]] 를 파일에서 지운다(지운 뒤에는 그 값이 남지 않으니 차례를 바꾸지 않는다). 관리 화면의 주소(admin_url)는 공개 주소의 이름에 관리 화면용 기본 포트를 붙인 값이 맞지 않을 때만 둔다";
// 관리 화면용 기본 포트. 관리 화면의 주소를 적지 않았을 때 공개 주소의 이름에 붙인다(ADR 0062 결정 "포트와 TLS").
const DEFAULT_ADMIN_PORT = "8443";

/**
 * 설정의 글에서 설정을, 또는 받아들일 수 없는 이유들을 읽는다. `configDir` 은 개인 키의 상대 경로를 푸는 기준이다. `network`
 * 는 `portal.host` 에서 `0.0.0.0` 을 받을지 정한다.
 */
export function parseConfig(
  text: string,
  configDir: string,
  network: ContainerNetwork,
): PortalConfig | Problems {
  let document: TomlTable;
  try {
    document = parse(text, { integersAsBigInt: true, unsafeKeyBehaviour: "throw" });
  } catch (error: unknown) {
    return { problems: [`설정 파일: TOML 이 아니다: ${parseFailure(error)}`] };
  }
  const problems: string[] = [...envProblems(network)];
  const version = versionProblems(document["schema_version"]);
  if (version.retired) {
    // 옛 판이면 그 판의 진단만 낸다. 나머지 어긋남은 판을 올린 뒤에 보인다.
    return { problems: [...problems, ...version.problems] };
  }
  problems.push(
    ...unknownKeys(document, [...FILE_KEYS, SITES_KEY], ""),
    ...version.problems,
    ...leftoverSitesProblems(document),
  );
  const portal = portalOf(document["portal"], configDir, network, problems);
  if (problems.length > 0 || portal === undefined) {
    return { problems };
  }
  return portal;
}

function parseFailure(error: unknown): string {
  if (error instanceof TomlError) {
    const [head = error.message] = error.message.split("\n");
    return `${head} (${String(error.line)}행 ${String(error.column)}열)`;
  }
  return error instanceof Error ? error.message : String(error);
}

interface VersionReport {
  /** 판이 옛것이라 이 판으로 읽지 않는다. */
  readonly retired: boolean;
  readonly problems: readonly string[];
}

function versionProblems(version: TomlValue | undefined): VersionReport {
  if (version === undefined) {
    return { retired: false, problems: ["schema_version: 빠졌다"] };
  }
  if (version === "1" || version === "2" || version === "3") {
    const columns =
      version === "1"
        ? ' 판 "1" 의 [[sites]] 에 있던 칸 여섯(agent, heading, intro, theme, mode, notice)은 위젯 설정으로 옮긴다.'
        : "";
    return {
      retired: true,
      problems: [
        `schema_version: 판 "${version}" 은 받지 않는다. 먼저 [[sites]] 의 값을 옮긴다: ${MOVE_SITES_HINT}.${columns} 그다음 판을 "4" 로 올리고 ${UPGRADE_HINT}`,
      ],
    };
  }
  return {
    retired: false,
    problems: version === "4" ? [] : ['schema_version: 글자 "4" 이어야 한다'],
  };
}

/** 판 "4" 파일에 `[[sites]]` 가 남았으면 거절한다. 사이트의 값은 위젯 관리 서버가 든다. */
function leftoverSitesProblems(document: TomlTable): readonly string[] {
  return document[SITES_KEY] === undefined
    ? []
    : [
        `${SITES_KEY}: 판 "4" 의 파일에는 두지 않는다. ${MOVE_SITES_HINT}. 그다음 [[sites]] 를 파일에서 지운다`,
      ];
}

function isTable(value: TomlValue | undefined): value is TomlTable {
  return typeof value === "object" && !Array.isArray(value) && !(value instanceof Date);
}

function unknownKeys(table: TomlTable, known: readonly string[], place: string): readonly string[] {
  return Object.keys(table)
    .filter((key) => !known.includes(key))
    .map((key) => `${place === "" ? key : `${place}.${key}`}: 모르는 칸이다`);
}

/** 빈 글이나 공백뿐인 글이 아닌 필수 글자 칸. 어긋나면 문제를 더하고 undefined 다. */
function requiredText(
  table: TomlTable,
  key: string,
  place: string,
  problems: string[],
): string | undefined {
  const value = table[key];
  if (value === undefined) {
    problems.push(`${place}: 빠졌다`);
    return undefined;
  }
  if (typeof value !== "string") {
    problems.push(`${place}: 글자여야 한다`);
    return undefined;
  }
  if (value.trim() === "") {
    problems.push(`${place}: 비지 않은 글이어야 한다`);
    return undefined;
  }
  return value;
}

/** 적지 않아도 되는 글자 칸. 적었는데 글자가 아니면 문제를 더한다. */
function optionalText(
  table: TomlTable,
  key: string,
  place: string,
  problems: string[],
): string | undefined {
  const value = table[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    problems.push(`${place}: 글자여야 한다`);
    return undefined;
  }
  return value;
}

function portalOf(
  value: TomlValue | undefined,
  configDir: string,
  network: ContainerNetwork,
  problems: string[],
) {
  if (value === undefined) {
    problems.push("portal: 빠졌다");
    return undefined;
  }
  if (!isTable(value)) {
    problems.push("portal: 표여야 한다");
    return undefined;
  }
  const before = problems.length;
  problems.push(...unknownKeys(value, PORTAL_KEYS, "portal"));
  const publicOrigin = publicOriginOf(value, problems);
  const agentOsUrl = requiredServerUrl(value, "agent_os_url", problems);
  const widgetAdminUrl = requiredServerUrl(value, "widget_admin_url", problems);
  const adminUrl = optionalServerUrl(value, "admin_url", problems);
  const privateKey = requiredText(value, "private_key", "portal.private_key", problems);
  const kid = requiredText(value, "kid", "portal.kid", problems);
  const host = hostOf(value, network, problems);
  const port = portOf(value, problems);
  if (
    problems.length > before ||
    publicOrigin === undefined ||
    agentOsUrl === undefined ||
    widgetAdminUrl === undefined ||
    privateKey === undefined ||
    kid === undefined ||
    host === undefined ||
    port === undefined
  ) {
    return undefined;
  }
  return {
    publicOrigin,
    agentOsUrl,
    widgetAdminUrl,
    adminUrl: adminUrl ?? defaultAdminUrl(publicOrigin),
    privateKeyPath: resolve(configDir, privateKey),
    kid,
    host,
    port,
  };
}

/**
 * 서버 주소 칸(`agent_os_url`, `widget_admin_url`, `admin_url`). http 나 https 이고 사용자 정보 자리와 질의와 조각이 없어야 한다. 끝 슬래시는
 * 떼어 낸다. 어긋난 값은 진단에 싣지 않는다. 필수 칸이 비면 문제로 적고, 선택 칸이 비면 문제가 아니고 undefined 다.
 */
function requiredServerUrl(portal: TomlTable, key: string, problems: string[]): string | undefined {
  const place = `portal.${key}`;
  return checkedServerUrl(requiredText(portal, key, place, problems), place, problems);
}

function optionalServerUrl(portal: TomlTable, key: string, problems: string[]): string | undefined {
  const place = `portal.${key}`;
  return checkedServerUrl(optionalText(portal, key, place, problems), place, problems);
}

function checkedServerUrl(
  text: string | undefined,
  place: string,
  problems: string[],
): string | undefined {
  if (text === undefined) {
    return undefined;
  }
  const url = serverUrl(text);
  if (url === undefined) {
    problems.push(`${place}: 사용자 정보와 질의가 없는 http 나 https 주소여야 한다`);
  }
  return url;
}

/** 글자 그대로 `http://` 나 `https://` 로 시작하고 공백과 질의·조각 표지(`?`, `#`)가 없는 꼴. `new URL` 은 이 꼴 밖도 받는다. */
const SERVER_URL_SHAPE = /^https?:\/\/[^\s?#]+$/u;

function serverUrl(text: string): string | undefined {
  if (!SERVER_URL_SHAPE.test(text)) {
    return undefined;
  }
  try {
    const url = new URL(text);
    const web = url.protocol === "http:" || url.protocol === "https:";
    if (
      !web ||
      url.username !== "" ||
      url.password !== "" ||
      url.search !== "" ||
      url.hash !== ""
    ) {
      return undefined;
    }
    return text.replace(/\/+$/u, "");
  } catch {
    return undefined;
  }
}

/** 관리 화면의 주소를 적지 않았을 때의 값. 공개 주소와 같은 방식(http 나 https)과 이름에 관리 화면용 기본 포트를 붙인다. */
function defaultAdminUrl(publicOrigin: string): string {
  const { protocol, hostname } = new URL(publicOrigin);
  return `${protocol}//${hostname}:${DEFAULT_ADMIN_PORT}`;
}

function publicOriginOf(portal: TomlTable, problems: string[]): string | undefined {
  const origin = requiredText(portal, "public_origin", "portal.public_origin", problems);
  if (origin === undefined) {
    return undefined;
  }
  const rule = originRule(origin);
  if (rule !== null) {
    problems.push(
      `portal.public_origin: 브라우저가 Origin 헤더에 싣는 표기가 아니다(규칙 ${rule}). 사이트 파일의 허용 출처와 같은 표기로 적는다`,
    );
    return undefined;
  }
  return origin;
}

/**
 * 듣는 호스트. 루프백 둘은 늘 받고, `0.0.0.0` 하나는 표지 파일이 있고 환경 변수가 `1` 일 때만 더 받는다. 환경 변수의 값이
 * 어긋났으면 그 진단이 이미 있어(`parseConfig`) 호스트는 판정하지 않는다. 진단은 경우마다 다르다. 환경 변수만 있고 표지 파일이
 * 없으면 이미지 밖에서는 켜지지 않는다고 말하고, 표지 파일만 있고 환경 변수가 없으면 그 환경 변수를 알린다.
 */
function hostOf(
  portal: TomlTable,
  network: ContainerNetwork,
  problems: string[],
): string | undefined {
  const value = portal["host"];
  if (value === undefined) {
    return envProblems(network).length > 0 ? undefined : DEFAULT_HOST;
  }
  if (typeof value !== "string") {
    problems.push("portal.host: 글자여야 한다");
    return undefined;
  }
  if (envProblems(network).length > 0) {
    return undefined;
  }
  if (LOOPBACK_HOSTS.includes(value)) {
    return value;
  }
  const enabled = network.imageMarker && network.env === "1";
  if (enabled && value === CONTAINER_HOST) {
    return value;
  }
  if (enabled) {
    problems.push(
      `portal.host: 루프백이나 컨테이너 네트워크 주소만 받는다(${[...LOOPBACK_HOSTS, CONTAINER_HOST].join(", ")}). 받은 값: ${value}`,
    );
    return undefined;
  }
  const base = `portal.host: 루프백만 받는다(${LOOPBACK_HOSTS.join(", ")}). 받은 값: ${value}`;
  problems.push(value === CONTAINER_HOST ? `${base}${exceptionHint(network)}` : base);
  return undefined;
}

/** 예외로 열리는 주소를 받았는데 켜지지 않았을 때 진단에 더할 문장. 더할 것이 없으면 빈 글이다. */
function exceptionHint({ imageMarker, env }: ContainerNetwork): string {
  if (imageMarker) {
    return `. 이미지 안에서 ${CONTAINER_HOST} 에 묶으려면 환경 변수 ${CONTAINER_NETWORK_ENV}=1 도 준다`;
  }
  if (env === "1") {
    return `. ${CONTAINER_NETWORK_ENV} 는 이미지 밖에서는 켜지지 않는다(표지 파일 ${IMAGE_MARKER} 가 없다)`;
  }
  return "";
}

function portOf(portal: TomlTable, problems: string[]): number | undefined {
  const value = portal["port"];
  if (value === undefined) {
    problems.push("portal.port: 빠졌다");
    return undefined;
  }
  if (typeof value !== "bigint" || value < 1n || value > BigInt(MAX_PORT)) {
    problems.push(`portal.port: 1 이상 ${String(MAX_PORT)} 이하의 정수여야 한다`);
    return undefined;
  }
  return Number(value);
}
