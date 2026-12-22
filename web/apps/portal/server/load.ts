/**
 * 시작 검사(pilot-portal 명세 "시작 검사와 진단", portal-admin 명세 "사이트마다의 검사와 닫힌 사이트"). 설정과 사이트 파일과 개인
 * 키를 읽고, 셋이 모두 읽힐 때만 설정을 낸다. 어긋남은 모두 모아 `<자리>: <까닭>` 줄로 낸다.
 *
 * - 설정의 모양(`parseConfig`)과 사이트 파일이 `site-file` 패키지의 판정을 지나는지, 개인 키가 읽히는 RSA 키인지를 본다.
 * - 설정에는 사이트의 목록이 없다(판 "4"). 사이트마다의 판정(발급자, 허용 출처, 키가 맞는지)은 사이트의 값을 받아 올 때마다
 *   `site-check.ts` 의 `judgeSite` 가 한다. 어긋난 사이트는 서버가 뜨는 것을 막지 않고 그 사이트만 닫는다.
 *
 * 두 파일과 키는 시작 때 한 번 읽는다. 운영 중에 바꾸면 다시 띄워야 한다(ADR 0050).
 */

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { KeyObject } from "node:crypto";
import { readSiteFile, type SiteFile } from "@agent-os/site-file";
import {
  CONTAINER_NETWORK_ENV,
  type ContainerNetwork,
  IMAGE_MARKER,
  type PortalConfig,
  type Problems,
  parseConfig,
} from "./config.ts";
import { readPrivateKey } from "./site-check.ts";

/** 시작 검사를 지난 결과. 요청을 받을 때 쓰도록 시작 때 읽어 둔 개인 키(토큰 서명)와 사이트 파일(`audience`)을 함께 든다. */
export interface LoadedPortal {
  readonly config: PortalConfig;
  readonly privateKey: KeyObject;
  readonly siteFile: SiteFile;
}

/**
 * 지금 프로세스의 루프백 규칙의 예외를 켜는 두 입력(`config.ts` 의 `ContainerNetwork`). 판정(`parseConfig`)과 달리 파일과 환경을
 * 읽는 자리다. 표지 파일은 이미지를 지을 때 root 소유로 굽고, 환경 변수는 compose 가 준다.
 */
export function currentNetwork(): ContainerNetwork {
  return { imageMarker: existsSync(IMAGE_MARKER), env: process.env[CONTAINER_NETWORK_ENV] };
}

/** 두 파일의 경로에서 서로 맞는 설정을, 또는 어긋난 곳들을 읽는다. `network` 는 `portal.host` 의 예외를 켜는 입력이다. */
export function loadPortal(
  configPath: string,
  siteFilePath: string,
  network: ContainerNetwork,
): LoadedPortal | Problems {
  const text = textOf(configPath);
  const parsed =
    typeof text === "string"
      ? parseConfig(text, dirname(resolve(configPath)), network)
      : { problems: [`설정 파일: ${text.problem}`] };
  const siteFile = readSiteFile(siteFilePath);
  const first = [
    ...("problems" in parsed ? parsed.problems : []),
    ...("problems" in siteFile
      ? siteFile.problems.map((problem) => `사이트 파일: ${problem}`)
      : []),
  ];
  if ("problems" in parsed || "problems" in siteFile) {
    return { problems: first };
  }
  const read = privateKeyOf(parsed.privateKeyPath);
  if ("problem" in read) {
    return { problems: [read.problem] };
  }
  return { config: parsed, privateKey: read.key, siteFile };
}

function privateKeyOf(path: string) {
  const text = textOf(path);
  if (typeof text !== "string") {
    return { problem: "portal.private_key: 읽지 못한다" };
  }
  return readPrivateKey(text);
}

/** 파일의 글. 읽지 못하면 까닭을 낸다. 내용이나 시스템 오류 문구는 싣지 않는다. */
function textOf(path: string): string | { readonly problem: string } {
  let bytes;
  try {
    bytes = readFileSync(path);
  } catch (error: unknown) {
    return {
      problem:
        error instanceof Error && "code" in error && error.code === "ENOENT"
          ? "파일이 없다"
          : "읽을 수 없다",
    };
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { problem: "읽을 수 없다(UTF-8 이 아니다)" };
  }
}
