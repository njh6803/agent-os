// 시험이 쓰는 설정과 사이트 파일, 키의 도우미. 위젯 테스트 페이지의 시험은 파일을 임시 폴더에 짓고 키 파일은 커밋하지 않는다.
// 키는 `node:crypto` 가 짓고 같은 시험 프로세스 안에서는 두 벌만 만든다(2048 비트 RSA 키 생성은 느려서 시험마다 새로 만들지 않는다).

import { createPrivateKey, generateKeyPairSync } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Site } from "@agent-os/site-file";
import { stringify, type TomlValue } from "smol-toml";
import { type Assets, staticText } from "../server/assets.ts";
import type { JudgeBasis } from "../server/site-check.ts";

export const PUBLIC_ORIGIN = "http://portal.localhost:8080";
export const AGENT_OS_URL = "http://agent-os.localhost:8000";
export const WIDGET_ADMIN_URL = "http://widget-admin.localhost:8100";
/** `PUBLIC_ORIGIN` 의 이름에 관리 화면용 기본 포트를 붙인 주소. 설정이 `admin_url` 을 주지 않을 때의 값이다. */
export const DEFAULT_ADMIN_URL = "http://portal.localhost:8443";
export const ISSUER = "https://demo.example";
export const KID = "portal-1";

export interface KeyMaterial {
  /** PKCS#8 PEM. 키 만들기 명령이 쓰는 꼴이다. */
  readonly pkcs8: string;
  /** PKCS#1 PEM(`BEGIN RSA PRIVATE KEY`). */
  readonly pkcs1: string;
  /** 사이트 파일의 `pem` 에 싣는 SPKI PEM. */
  readonly spki: string;
}

const KEYS = new Map<number, KeyMaterial>();

/** `slot` 마다 다른 RSA 키 한 벌. 같은 `slot` 은 같은 키다. */
export function rsaKey(slot = 0): KeyMaterial {
  const known = KEYS.get(slot);
  if (known !== undefined) {
    return known;
  }
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const pkcs1 = createPrivateKey(privateKey).export({ type: "pkcs1", format: "pem" });
  const made = { pkcs8: privateKey, pkcs1: pkcs1.toString(), spki: publicKey };
  KEYS.set(slot, made);
  return made;
}

/** RSA 가 아닌 개인 키(타원 곡선)의 PKCS#8 PEM. */
export function ecPrivateKeyPem(): string {
  return generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  }).privateKey;
}

export interface SiteSpec {
  issuer: string;
  /** 주지 않으면 `agent-os` 다. */
  audience?: string;
  agents: string[];
  allowedOrigins: string[];
  keys: { kid?: string; pem: string }[];
}

/** 사이트 파일의 글. 발급자마다 한 사이트다. */
export function siteFileToml(sites: readonly SiteSpec[]): string {
  return stringify({
    schema_version: "1",
    sites: sites.map(({ issuer, audience, agents, allowedOrigins, keys }) => ({
      issuer,
      audience: audience ?? "agent-os",
      agents,
      allowed_origins: allowedOrigins,
      public_keys: keys,
    })),
  });
}

export interface ConfigDoc {
  schema_version: TomlValue;
  portal: Record<string, TomlValue>;
  /** 판 "4" 파일에는 없다. 옛 판이 남긴 사이트의 목록을 시험이 덧붙일 때만 쓴다. */
  sites?: Record<string, TomlValue>[];
}

/** 맞는 위젯 테스트 페이지 설정(판 "4"). 시험이 한 칸씩 고쳐 stringify 한다. 부를 때마다 새 객체다. */
export function configDoc(): ConfigDoc {
  return {
    schema_version: "4",
    portal: {
      public_origin: PUBLIC_ORIGIN,
      agent_os_url: AGENT_OS_URL,
      widget_admin_url: WIDGET_ADMIN_URL,
      private_key: "keys/portal.pem",
      kid: KID,
      port: 8080,
    },
  };
}

export function configToml(doc: ConfigDoc): string {
  return stringify(doc);
}

/**
 * 맞는 사이트 파일의 사이트. 설정의 `configDoc()` 이 가리키는 것이다. 사이트가 여는 에이전트(`calc`)는 사이트 파일에만 있고
 * 설정에는 없다. 어느 에이전트를 여는지는 위젯 설정이 정한다.
 */
export function siteSpec(): SiteSpec {
  return {
    issuer: ISSUER,
    agents: ["calc"],
    allowedOrigins: [PUBLIC_ORIGIN],
    keys: [{ kid: KID, pem: rsaKey().spki }],
  };
}

/** 읽은 사이트 파일의 사이트 하나. 기본은 `siteSpec()` 과 같은 값이고 `overrides` 로 고친다. */
export function fileSite(overrides: Partial<Site> = {}): Site {
  return {
    issuer: ISSUER,
    audience: "agent-os",
    agents: ["calc"],
    allowedOrigins: [PUBLIC_ORIGIN],
    publicKeys: [{ kid: KID, pem: rsaKey().spki }],
    requestChars: 2000,
    ...overrides,
  };
}

/** 사이트마다의 판정이 받는 것. 기본 사이트 파일과 `rsaKey()` 의 개인 키라 `fileSite()` 의 사이트는 열린다. */
export function judgeBasis(sites: readonly Site[] = [fileSite()]): JudgeBasis {
  return {
    siteFile: { sites },
    publicOrigin: PUBLIC_ORIGIN,
    kid: KID,
    privateKey: createPrivateKey(rsaKey().pkcs8),
  };
}

/**
 * 처리기 시험이 쓰는 작은 정적 파일 묶음. 실제 페이지나 Tailwind 산출을 짓지 않고 글 몇 줄과 가짜 글꼴 하나(경로는 디스크에
 * 없다. 처리기는 경로만 돌려준다)를 든다. 부를 때마다 같은 값이다.
 */
export function testAssets(): Assets {
  const css = "text/css; charset=utf-8";
  return {
    page: staticText("<!doctype html><title>시험</title>", "text/html; charset=utf-8"),
    pageScript: staticText("void 0;", "text/javascript; charset=utf-8"),
    pageCss: staticText(".pp-body{}", css),
    themeCss: staticText(":root{--bg:#fff}", css),
    fontsCss: staticText("@font-face{}", css),
    closeScript: staticText("void 0;", "text/javascript; charset=utf-8"),
    loginStartScript: staticText("void 1;", "text/javascript; charset=utf-8"),
    fonts: new Map([
      [
        "font-a.woff2",
        { path: join(tmpdir(), "portal-test-font-a.woff2"), etag: `"${"a".repeat(32)}"`, size: 3 },
      ],
    ]),
  };
}

export interface Setup {
  readonly dir: string;
  readonly configPath: string;
  readonly siteFilePath: string;
  readonly privateKeyPath: string;
}

export interface SetupEdits {
  config?: (doc: ConfigDoc) => void;
  sites?: (sites: SiteSpec[]) => void;
  /** 개인 키 파일의 글. 주지 않으면 `rsaKey()` 의 PKCS#8 이다. `null` 이면 파일을 쓰지 않는다. */
  privateKey?: string | null;
}

/** 임시 폴더에 설정, 사이트 파일, 개인 키를 쓴다. 기본은 서로 맞는 셋이다. */
export function writeSetup(edits: SetupEdits = {}): Setup {
  const dir = mkdtempSync(join(tmpdir(), "portal-"));
  const doc = configDoc();
  edits.config?.(doc);
  const sites = [siteSpec()];
  edits.sites?.(sites);
  const configPath = join(dir, "portal.toml");
  const siteFilePath = join(dir, "sites.toml");
  const privateKeyPath = join(dir, "keys", "portal.pem");
  writeFileSync(configPath, configToml(doc), "utf-8");
  writeFileSync(siteFilePath, siteFileToml(sites), "utf-8");
  if (edits.privateKey !== null) {
    writeKeyFile(privateKeyPath, edits.privateKey ?? rsaKey().pkcs8);
  }
  return { dir, configPath, siteFilePath, privateKeyPath };
}

function writeKeyFile(path: string, text: string): void {
  // `keys/` 폴더는 설정의 상대 경로(`keys/portal.pem`)가 가리키는 자리다.
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text, "utf-8");
}
