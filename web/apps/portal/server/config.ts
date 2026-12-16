/**
 * 위젯 테스트 페이지 설정 읽기(pilot-portal 명세 "위젯 미리보기 페이지 설정" 절. 명세의 제목은 옛 이름 그대로다). TOML 글을 받아 칸과 규칙을 판정하는 순수 함수다. 파일을
 * 읽는 것도, 사이트 파일과 개인 키를 대 보는 것도 하지 않는다. 그 둘은 `load.ts` 가 한다.
 *
 * - `schema_version = "3"` 이 필수이고 모르는 칸은 거부한다(사이트 파일과 같은 규약). 판 "1" 과 "2" 는 받지 않는다. 판 "2" 에서
 *   사이트 표의 칸 여섯(`agent`, `heading`, `intro`, `theme`, `mode`, `notice`)이 빠지고 위젯 설정(위젯 관리 서버)이 들게 됐다.
 *   판 "3" 은 시작 값 둘(`portal.agent_os_url`, 없어도 되는 `portal.admin_url`)을 더했다. 진단이 판을 올리고 더할 것을 말하고, 판 "1" 이면
 *   여섯을 위젯 설정으로 옮기라고도 말한다(넣는 길로 단독 배포 안내를 가리킨다).
 * - 어긋남은 첫 것에서 멈추지 않고 모두 모아 `<자리>: <까닭>` 줄로 낸다. 자리는 `sites[0].agent`, `portal.public_origin`
 *   꼴이고 까닭에 어긋난 값은 싣지 않는다. 예외는 루프백 밖의 `portal.host` 하나다(받은 값을 싣는다. 호스트는 비밀이
 *   아니고 위젯의 시작 래퍼도 싣는다).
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
const NAME_SHAPE = /^[a-z][a-z0-9-]{1,62}$/u;

export const ASSURANCES = ["anonymous", "login", "both"] as const;
export type Assurance = (typeof ASSURANCES)[number];

export interface PortalSite {
  /** 경로와 쿠키 경로에 쓰는 이름. 위젯에 `site` 로 넘기는 값이고 위젯 설정의 이름과 같다. */
  readonly name: string;
  /** 사이트 파일의 항목을 고르는 열쇠. */
  readonly issuer: string;
  readonly assurance: Assurance;
  readonly reportUrl: string | undefined;
}

export interface PortalConfig {
  readonly publicOrigin: string;
  /** Agent OS 서버의 주소(끝 슬래시 없음). 운영자의 로그인을 물을 때 쓴다. */
  readonly agentOsUrl: string;
  /** 관리 화면의 주소(끝 슬래시 없음). 들어오는 문의 링크가 새 탭으로 연다. */
  readonly adminUrl: string;
  /** 설정 파일의 폴더에서 푼 절대 경로. */
  readonly privateKeyPath: string;
  readonly kid: string;
  readonly host: string;
  readonly port: number;
  readonly sites: readonly PortalSite[];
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

const FILE_KEYS: readonly string[] = ["schema_version", "portal", "sites"];
const PORTAL_KEYS: readonly string[] = [
  "public_origin",
  "agent_os_url",
  "admin_url",
  "private_key",
  "kid",
  "host",
  "port",
];
const SITE_KEYS: readonly string[] = ["name", "issuer", "assurance", "report_url"];
// 판 "1" 의 사이트 표에 있던 칸 가운데 판 "2" 부터 빠진 여섯. 모르는 칸이라 하지 않고 어디로 옮기는지 말한다.
const MOVED_SITE_KEYS: readonly string[] = ["agent", "heading", "intro", "theme", "mode", "notice"];
const MOVE_HINT =
  '위젯 설정(위젯 관리 서버)으로 옮긴다. 위젯 관리 화면이 아직 없어 배포 파일 묶음의 안내(README.md)의 "위젯 설정 넣기" 절차로 넣는다';
// 로그인 확인이 더한 시작 값 둘의 안내. 판 "2" 와 "1" 의 거절 글이 함께 쓴다.
const ADD_HINT =
  "[portal] 에 Agent OS 서버의 주소(agent_os_url)를 더한다. 관리 화면의 주소(admin_url)는 공개 주소의 이름에 관리 화면용 기본 포트를 붙인 값이 맞지 않을 때만 더한다";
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
  const problems: string[] = [
    ...envProblems(network),
    ...unknownKeys(document, FILE_KEYS, ""),
    ...versionProblems(document["schema_version"]),
  ];
  const portal = portalOf(document["portal"], configDir, network, problems);
  const sites = sitesOf(document["sites"], problems);
  if (problems.length > 0 || portal === undefined || sites === undefined) {
    return { problems };
  }
  return { ...portal, sites };
}

function parseFailure(error: unknown): string {
  if (error instanceof TomlError) {
    const [head = error.message] = error.message.split("\n");
    return `${head} (${String(error.line)}행 ${String(error.column)}열)`;
  }
  return error instanceof Error ? error.message : String(error);
}

function versionProblems(version: TomlValue | undefined): readonly string[] {
  if (version === undefined) {
    return ["schema_version: 빠졌다"];
  }
  if (version === "1") {
    return [
      `schema_version: 판 "1" 은 받지 않는다. 판을 "3" 으로 올리고 [[sites]] 의 칸 여섯(${MOVED_SITE_KEYS.join(", ")})을 지운 뒤 그 값을 ${MOVE_HINT}. 그리고 ${ADD_HINT}`,
    ];
  }
  if (version === "2") {
    return [
      `schema_version: 판 "2" 는 받지 않는다. 판을 "3" 으로 올리고 ${ADD_HINT}. [[sites]] 는 그대로 둔다`,
    ];
  }
  return version === "3" ? [] : ['schema_version: 글자 "3" 이어야 한다'];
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
  const adminUrl = optionalServerUrl(value, "admin_url", problems);
  const privateKey = requiredText(value, "private_key", "portal.private_key", problems);
  const kid = requiredText(value, "kid", "portal.kid", problems);
  const host = hostOf(value, network, problems);
  const port = portOf(value, problems);
  if (
    problems.length > before ||
    publicOrigin === undefined ||
    agentOsUrl === undefined ||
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
    adminUrl: adminUrl ?? defaultAdminUrl(publicOrigin),
    privateKeyPath: resolve(configDir, privateKey),
    kid,
    host,
    port,
  };
}

/**
 * 서버 주소 칸(`agent_os_url`, `admin_url`). http 나 https 이고 사용자 정보 자리와 질의와 조각이 없어야 한다. 끝 슬래시는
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

function sitesOf(value: TomlValue | undefined, problems: string[]) {
  if (value === undefined) {
    problems.push("sites: 하나 이상 있어야 한다");
    return undefined;
  }
  if (!Array.isArray(value)) {
    problems.push("sites: 표의 배열이어야 한다");
    return undefined;
  }
  if (value.length === 0) {
    problems.push("sites: 하나 이상 있어야 한다");
    return undefined;
  }
  const sites = value.map((entry, index) => siteOf(entry, index, problems));
  problems.push(...overlaps(value.map(identityOf)));
  const found = sites.filter((site) => site !== undefined);
  return found.length === sites.length ? found : undefined;
}

/** 사이트를 가르는 두 값. 칸 하나가 유효한 값이면 담고 아니면 비운다. */
interface Identity {
  readonly issuer: string | undefined;
  readonly name: string | undefined;
}

/** 다른 칸이 어긋난 사이트의 겹침도 함께 알리려고, 사이트가 통째로 유효한지와 상관없이 두 값만 뽑는다. */
function identityOf(entry: TomlValue): Identity {
  if (!isTable(entry)) {
    return { issuer: undefined, name: undefined };
  }
  const { issuer, name } = entry;
  return {
    issuer: typeof issuer === "string" && issuer.trim() !== "" ? issuer : undefined,
    name: typeof name === "string" && NAME_SHAPE.test(name) ? name : undefined,
  };
}

/** 앞선 사이트와 `issuer` 나 `name` 이 겹친 사이트의 자리. 신원 확인 방식과 상관없이 본다. */
function overlaps(identities: readonly Identity[]): readonly string[] {
  return identities.flatMap(({ issuer, name }, index) => {
    const earlier = identities.slice(0, index);
    return [
      ...(issuer !== undefined && earlier.some((other) => other.issuer === issuer)
        ? [`sites[${String(index)}].issuer: 앞선 사이트와 겹친다`]
        : []),
      ...(name !== undefined && earlier.some((other) => other.name === name)
        ? [`sites[${String(index)}].name: 앞선 사이트와 겹친다`]
        : []),
    ];
  });
}

function siteOf(entry: TomlValue, index: number, problems: string[]): PortalSite | undefined {
  const place = `sites[${String(index)}]`;
  if (!isTable(entry)) {
    problems.push(`${place}: 표여야 한다`);
    return undefined;
  }
  const before = problems.length;
  problems.push(...siteKeyProblems(entry, place));
  const name = nameOf(entry, `${place}.name`, problems);
  const issuer = requiredText(entry, "issuer", `${place}.issuer`, problems);
  const assurance = assuranceOf(entry, `${place}.assurance`, problems);
  const reportUrl = reportUrlOf(entry, `${place}.report_url`, problems);
  if (
    problems.length > before ||
    name === undefined ||
    issuer === undefined ||
    assurance === undefined
  ) {
    return undefined;
  }
  return { name, issuer, assurance, reportUrl };
}

/** 사이트 표의 모르는 칸. 판 "1" 에 있다 빠진 여섯은 모르는 칸이 아니라 옮길 칸이라고 말한다. */
function siteKeyProblems(site: TomlTable, place: string): readonly string[] {
  return Object.keys(site)
    .filter((key) => !SITE_KEYS.includes(key))
    .map((key) =>
      MOVED_SITE_KEYS.includes(key)
        ? `${place}.${key}: 판 "2" 부터 빠진 칸이다. 그 값을 ${MOVE_HINT}`
        : `${place}.${key}: 모르는 칸이다`,
    );
}

function nameOf(site: TomlTable, place: string, problems: string[]): string | undefined {
  const value = site["name"];
  if (value === undefined) {
    problems.push(`${place}: 빠졌다`);
    return undefined;
  }
  if (typeof value !== "string" || !NAME_SHAPE.test(value)) {
    problems.push(`${place}: 소문자로 시작하는 소문자·숫자·하이픈 2~63자여야 한다`);
    return undefined;
  }
  return value;
}

function assuranceOf(site: TomlTable, place: string, problems: string[]): Assurance | undefined {
  const value = site["assurance"];
  if (value === undefined) {
    problems.push(`${place}: 빠졌다`);
    return undefined;
  }
  const assurance = ASSURANCES.find((candidate) => candidate === value);
  if (assurance === undefined) {
    problems.push(`${place}: ${ASSURANCES.join(", ")} 가운데 하나여야 한다`);
  }
  return assurance;
}

function reportUrlOf(site: TomlTable, place: string, problems: string[]): string | undefined {
  const value = optionalText(site, "report_url", place, problems);
  if (value === undefined) {
    return undefined;
  }
  if (!isWebUrl(value)) {
    problems.push(`${place}: http 나 https 주소여야 한다`);
    return undefined;
  }
  return value;
}

function isWebUrl(text: string): boolean {
  try {
    const { protocol } = new URL(text);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}
