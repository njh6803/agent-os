/**
 * 위젯의 시작 래퍼. 앱의 `dev`·`build`·`start` 스크립트가 이것을 거친다(ADR 0024 의 "Next는 루프백에만 선다").
 *
 * - `dev`·`start` 는 관리 화면의 래퍼와 같은 모양이다. 바인딩 호스트가 루프백이 아니면 next 를 부르기 전에 구성
 *   오류로 끝나고 SSH 포트 포워딩을 안내한다. 호스트를 주지 않으면 `127.0.0.1` 이다. `next dev`·`next start` 는 인자
 *   없이 `0.0.0.0` 과 `[::]` 에 서서, 위젯이 nginx 와 TLS 를 거치지 않고 LAN 에 평문으로 열린다. 컨테이너 이미지 안에서는
 *   예외 하나로 `0.0.0.0` 도 받는다(표지 파일과 환경 변수가 함께 있을 때만, 아래 `ContainerNetwork`).
 * - `dev`·`build` 는 next 를 부르기 전에 빌드 준비물을 준비한다. 글꼴 파일을 `public/fonts/` 에 복사하고(`@agent-os/ui/fonts`),
 *   페이지 안 번들을 `public/element.js` 로 짓는다(`element.ts`). `start` 는 빌드 산출물과 그 `public/` 을 그대로 낸다.
 *   `dev` 도 번들을 한 번 지을 뿐 고칠 때마다 다시 짓지 않는다. 짓는 모듈(Vite 와 Tailwind 의 Vite 플러그인을 부르는
 *   `element.ts` 와 글꼴 복사)은 이 준비 안에서 늦게 불러온다. 뜬 뒤의 이미지에는 그 도구가 없어 `start` 의 길은 그것을
 *   불러오지 않아야 한다(widget-runtime-values 명세 "시작 래퍼의 세 명령", 티켓 02).
 * - 서는 `dev`·`start` 는 그 전에 사이트 파일을 읽어 값 파일 `public/runtime.json` 을 쓰고 받은 값을 한 줄로 알린다
 *   (`runtime.ts`, widget-runtime-values 티켓 01). 위젯은 열릴 때 이 파일을 `/widget/runtime.json` 으로 받아 입력창의 상한과
 *   허용 출처로 쓴다. 값 파일을 쓰는 단계가 `dev` 의 준비보다 앞서, 사이트 파일이 틀렸을 때 글꼴을 복사하거나 번들을 짓기 전에
 *   끝난다. 서지 않는 `build` 는 값 파일을 쓰지 않는다.
 * - 빌드는 사이트 파일을 읽지 않고 응답 머리를 `frame-ancestors 'none'` 으로 굳힌다(설정 파일 `next.config.ts` 가 단계를 보고
 *   그렇게 한다). 래퍼가 빌드 때 응답 머리 목록의 원본을 남기고(`manifest.ts` 의 `keepOriginalOnExit`, 까닭은 그 파일의 머리
 *   주석), `start` 는 값 파일을 쓴 뒤 그 원본에서 허용 출처를 넣은 사본을 Next 가 읽는 자리에 쓴다. 바꿀 자리가 기대와
 *   다르면 사본을 쓰지 않고 까닭을 찍은 채 종료 코드 1로 끝난다. 그래서 한 번 지은 산출물을 사이트 파일만 바꿔 가며 다시 띄운다.
 * - 사이트 파일(티켓 04)은 값 파일을 쓰는 코드와, 개발 서버 단계의 설정 파일(`next.config.ts`)이 `AGENT_OS_SITE_FILE` 로
 *   읽는다. 래퍼는 상대 경로를 부른 자리 기준의 절대 경로로 바꿔 둘에 넘긴다. next 를 이 프로세스에서 부르므로 변수는 그대로
 *   이어진다. 읽지 못하면 `dev`·`start` 는 값 파일을 쓰는 단계가 그 진단을 찍고 next 를 부르지 않은 채 종료 코드 1로
 *   끝난다. `build` 는 사이트 파일을 읽지 않아 그 변수가 틀려도 영향이 없다. `build` 와 `start` 는 `start.spawn.test.ts` 가 실제
 *   프로세스로 보고, 단계의 차례와 실패하면 next 를 부르지 않는 것은 `start.test.ts` 가 본다. `dev` 는 실제 프로세스로 보지
 *   않았다.
 *
 * 받는 인자는 `--hostname`(`-H`)과 `--port`(`-p`) 둘뿐이고 `build` 는 둘 다 받지 않는다. next 에 넘기는 인자는 받은
 * 것을 옮기지 않고 판정한 값으로 다시 짓는다. 다른 인자가 필요하면 `next` 를 직접 띄운다. 그것은 래퍼가 막지 못한다.
 *
 * 공유 자리로 옮기지 않고 위젯이 자기 래퍼를 둔다(web-widget 티켓 03 이 정했다). 관리 화면의 래퍼(apps/admin/tools)를
 * 옮기면 관리 화면의 e2e 와 시험까지 고치게 되고, 위젯의 래퍼는 빌드도 맡아 하는 일이 다르다. 대가로 루프백 목록이
 * 여섯 벌이 된다(`serve` 의 `src/agent_os/main.py` 의 `LOOPBACK_HOSTS`, 관리 화면의 `tools/loopback.ts`, 이 파일,
 * 위젯 테스트 페이지의 `web/apps/portal/server/config.ts`, 위젯 관리 서버의
 * `widget-admin/src/widget_admin/main.py`, 위젯 관리 화면의 `web/apps/widget-admin-ui/tools/loopback.ts`). 앱 사이 import 는 층
 * 경계가 막는다. 목록과 이미지 안의 예외(아래 `ContainerNetwork`)를 바꾸면 여섯을 함께 고치고, 예외의 판정은 사례 표
 * `tests/fixtures/container_network/cases.json` 이 여섯을 잠근다.
 *
 * 판정을 지나면 next CLI 를 이 프로세스에서 부른다. 신호와 종료 코드가 next 의 것 그대로다(관리 화면의 래퍼와 같다).
 *
 * 사용: node tools/start.ts <dev|build|start> [--hostname <호스트>] [--port <포트>]
 */

import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { SITE_FILE_ENV } from "@agent-os/site-file";
import { keepOriginalOnExit, writeServedManifest } from "./manifest.ts";
import { type RuntimeValuesFile, writeRuntimeValues } from "./runtime.ts";

const APP = dirname(import.meta.dirname);
// 순서가 진단의 문장이 된다. serve 의 진단과 같은 순서다.
const LOOPBACK_HOSTS: readonly string[] = ["127.0.0.1", "::1"];
const DEFAULT_HOST = "127.0.0.1";
// 루프백 규칙의 예외. 아래 `ContainerNetwork` 가 설명한다.
const IMAGE_MARKER = "/etc/agent-os/image";
const CONTAINER_NETWORK_ENV = "AGENT_OS_CONTAINER_NETWORK";
const CONTAINER_HOST = "0.0.0.0";
const SERVING: readonly string[] = ["dev", "start"];
const USAGE =
  "위젯의 시작 래퍼는 dev·build·start 하나를 받고, dev 와 start 만 --hostname(-H), --port(-p)를 받는다.";

/**
 * 응답 머리 목록으로 할 일. `keep` 은 빌드가 끝날 때 원본을 남기는 것, `fill` 은 서비스 시작이 원본에서 `frame-ancestors` 값을
 * 허용 출처로 바꾼 사본을 쓰는 것이다(`manifest.ts`). 개발 서버는 산출물이 없어 목록을 다루지 않는다.
 */
export type ManifestStep = "keep" | "fill" | null;

/**
 * next CLI 에 넘길 인자와 그 전에 할 일, 또는 띄우지 않을 까닭. `prepare` 는 빌드 준비물(글꼴 파일과 페이지 안 번들)을 준비할지,
 * `runtime` 은 사이트 파일을 읽어 값 파일을 쓸지다(`runtime.ts`). 서지 않는 `build` 는 값 파일을 쓰지 않는다. `manifest` 는
 * 응답 머리 목록으로 할 일이다.
 */
export type NextCommand =
  | {
      readonly args: readonly string[];
      readonly prepare: boolean;
      readonly runtime: boolean;
      readonly manifest: ManifestStep;
    }
  | { readonly problem: string };

/**
 * 래퍼가 받은 인자를 판정한다. `defaultPort` 는 포트를 주지 않았을 때 next 가 쓸 포트이고 SSH 안내에만 싣는다. `network` 는
 * 루프백 규칙의 예외를 켜는 두 입력이다(`ContainerNetwork`). `build` 는 서지 않아 보지 않는다.
 */
export function nextCommand(
  argv: readonly string[],
  defaultPort: string,
  network: ContainerNetwork,
): NextCommand {
  const parsed = parse(argv);
  if ("problem" in parsed) {
    return parsed;
  }
  const { positionals, values } = parsed;
  const [command] = positionals;
  if (positionals.length !== 1 || command === undefined) {
    return { problem: `${USAGE} 받은 명령: ${positionals.join(" ") || "없음"}` };
  }
  if (command === "build") {
    if (values.hostname !== undefined || values.port !== undefined) {
      return { problem: `${USAGE} build 는 서지 않아 호스트와 포트를 받지 않는다` };
    }
    return { args: ["build"], prepare: true, runtime: false, manifest: "keep" };
  }
  if (!SERVING.includes(command)) {
    return { problem: `${USAGE} 받은 명령: ${command}` };
  }
  const host = values.hostname ?? DEFAULT_HOST;
  const problem = bindingProblem(host, values.port ?? defaultPort, network);
  if (problem !== null) {
    return { problem };
  }
  const port = values.port === undefined ? [] : ["--port", values.port];
  return {
    args: [command, "--hostname", host, ...port],
    prepare: command === "dev",
    runtime: true,
    manifest: command === "start" ? "fill" : null,
  };
}

/**
 * 루프백 규칙의 예외를 켜는 두 입력(ADR 0056 결정 "루프백 규칙의 예외"). 둘이 함께 있을 때만 켜지고, 켜지면 듣는 주소로
 * `0.0.0.0` 하나가 늘 뿐이다. 판정은 이 값만 보고 파일도 환경도 읽지 않는다. `env` 가 undefined 이면 환경 변수가 없다.
 * 같은 규칙을 `serve`, 위젯 관리 서버, 관리 화면, 위젯 테스트 페이지, 위젯 관리 화면이 따로 들고, 사례 표
 * (`tests/fixtures/container_network/cases.json`)가 여섯이 같은 판정을 내는지 잠근다. 환경 변수 `HOSTNAME` 으로는 받지 않는다(Docker 가 그 변수에 컨테이너 ID 를 넣는다).
 */
export interface ContainerNetwork {
  readonly imageMarker: boolean;
  readonly env: string | undefined;
}

/** 지금 프로세스의 두 입력. 판정과 달리 파일과 환경을 읽는 자리다. */
export function currentNetwork(): ContainerNetwork {
  return { imageMarker: existsSync(IMAGE_MARKER), env: process.env[CONTAINER_NETWORK_ENV] };
}

/** 환경 변수의 값이 `1` 도 빈 값도 아니면 그 구성 오류. 오타가 조용히 꺼짐으로 읽히지 않게 한다. */
function envProblem({ env }: ContainerNetwork): string | null {
  if (env === undefined || env === "" || env === "1") {
    return null;
  }
  return [
    `${CONTAINER_NETWORK_ENV} 는 비우거나 1 만 받는다. 받은 값: ${env}`,
    "  오타가 조용히 꺼짐으로 읽히지 않게 시작 자리에서 끝낸다.",
  ].join("\n");
}

/** 예외로 열리는 주소를 받았는데 켜지지 않았을 때 진단에 더할 한 줄. 더할 것이 없으면 빈 열이다. */
function exceptionHint({ imageMarker, env }: ContainerNetwork): readonly string[] {
  if (imageMarker) {
    return [
      `  이미지 안에서 ${CONTAINER_HOST} 에 묶으려면 환경 변수 ${CONTAINER_NETWORK_ENV}=1 도 준다.`,
    ];
  }
  if (env === "1") {
    return [
      `  ${CONTAINER_NETWORK_ENV} 는 이미지 밖에서는 켜지지 않는다(표지 파일 ${IMAGE_MARKER} 가 없다).`,
    ];
  }
  return [];
}

/** 위젯이 설 호스트의 구성 오류. 받으면 null. `port` 는 SSH 안내에 싣는다. */
function bindingProblem(host: string, port: string, network: ContainerNetwork): string | null {
  const invalid = envProblem(network);
  if (invalid !== null) {
    return invalid;
  }
  if (LOOPBACK_HOSTS.includes(host)) {
    return null;
  }
  const enabled = network.imageMarker && network.env === "1";
  if (enabled && host === CONTAINER_HOST) {
    return null;
  }
  const ssh = `  원격에서 보려면 SSH 포트 포워딩을 쓴다: ssh -L ${port}:127.0.0.1:${port} <서버>`;
  if (enabled) {
    return [
      `--hostname 은 루프백이나 컨테이너 네트워크 주소만 받는다(${[...LOOPBACK_HOSTS, CONTAINER_HOST].join(", ")}). 받은 값: ${host}`,
      `  컨테이너 네트워크 주소는 ${CONTAINER_HOST} 하나다. 다른 주소와 이름은 받지 않는다.`,
      ssh,
    ].join("\n");
  }
  return [
    `--hostname 은 루프백만 받는다(${LOOPBACK_HOSTS.join(", ")}). 받은 값: ${host}`,
    "  벗어나면 위젯이 nginx 와 TLS 를 거치지 않고 LAN 에 평문으로 열린다.",
    ssh,
    ...(host === CONTAINER_HOST ? exceptionHint(network) : []),
  ].join("\n");
}

function parse(argv: readonly string[]) {
  try {
    return parseArgs({
      args: [...argv],
      options: {
        hostname: { type: "string", short: "H" },
        port: { type: "string", short: "p" },
      },
      allowPositionals: true,
      strict: true,
    });
  } catch (error: unknown) {
    return { problem: `${USAGE}\n  ${error instanceof Error ? error.message : String(error)}` };
  }
}

/**
 * 사이트 파일의 경로를 래퍼를 부른 자리 기준의 절대 경로로 바꾼다. next 를 부르기 전에 작업 폴더를 앱으로 옮기므로, 상대
 * 경로를 그대로 두면 설정 파일이 앱 폴더에서 풀어 운영자가 준 파일을 찾지 못한다. 비었거나 없으면 그대로 둔다. 그
 * 판정은 설정 파일(`@agent-os/site-file`을 부르는 `next.config.ts`)이 한다.
 */
export function absoluteSiteFile(value: string | undefined, cwd: string): string | undefined {
  return value === undefined || value === "" ? value : resolve(cwd, value);
}

/** 판정을 지난 인자로 next CLI 를 이 프로세스에서 부른다. next 의 진입점은 적재될 때 `process.argv` 를 읽는다. */
function runNext(args: readonly string[]): void {
  const load = createRequire(import.meta.url);
  const bin = load.resolve("next/dist/bin/next");
  process.chdir(APP);
  process.argv = [process.execPath, bin, ...args];
  load(bin);
}

/** 값 파일 쓰기, 사본 쓰기, 원본 처리기 등록, 빌드 준비물 준비, next 부르기. 시험은 다섯을 바꿔 끼워 차례를 본다. */
export interface LaunchSteps {
  /** 사이트 파일을 읽어 값 파일을 쓰고 받은 값을 한 줄로 알린 뒤 그 값을 돌려준다. 읽지 못하면 던진다. */
  readonly runtime: () => RuntimeValuesFile;
  /** 서비스 시작이 원본에서 허용 출처를 넣은 사본을 쓴다. 바꿀 자리가 기대와 다르면 아무것도 쓰지 않고 던진다. */
  readonly manifest: (values: RuntimeValuesFile) => void;
  /** 빌드가 끝나는 때 원본을 남기게 처리기를 등록한다. */
  readonly keep: () => void;
  readonly prepare: () => Promise<void>;
  readonly run: (args: readonly string[]) => void;
}

const REAL_STEPS: LaunchSteps = {
  runtime: () => writeRuntimeValues(process.env, APP, console.log),
  manifest: (values) => {
    writeServedManifest(APP, values);
  },
  keep: () => {
    keepOriginalOnExit(APP);
  },
  prepare: async () => {
    // 서비스 시작의 길은 스크립트를 짓는 도구(Vite, Tailwind 의 Vite 플러그인)를 불러오지 않는다. 뜬 뒤의 이미지에는 그 도구가
    // 없다(widget-runtime-values 명세 "위젯 이미지"). 그래서 짓는 모듈은 짓는 명령(dev, build)의 준비에서만 늦게 불러온다.
    const { copyFonts } = await import("@agent-os/ui/fonts");
    const { buildElement } = await import("./element.ts");
    copyFonts(join(APP, "public", "fonts"));
    await buildElement();
  },
  run: runNext,
};

/**
 * 판정을 지난 명령을 따른다. 차례는 이렇다. 값 파일을 쓸 명령이면 사이트 파일을 읽어 먼저 쓰고, 서비스 시작이면 그 값으로 응답
 * 머리 목록의 사본을 쓴다. 준비할 명령이면 빌드 준비물을 준비하고, 빌드면 그 뒤에 원본 처리기를 등록한다. 그 뒤에 next 를
 * 부른다. 어느 단계든 실패하면 그 뒤 단계와 next 를 부르지 않는다. 값 파일을 먼저 쓰는 까닭은 사이트 파일이 틀렸을 때 글꼴을
 * 복사하거나 번들을 짓기 전에 같은 진단으로 끝내려는 것이다.
 */
export async function launch(
  command: Exclude<NextCommand, { readonly problem: string }>,
  steps: LaunchSteps = REAL_STEPS,
): Promise<void> {
  if (command.runtime) {
    const values = steps.runtime();
    if (command.manifest === "fill") {
      steps.manifest(values);
    }
  }
  if (command.prepare) {
    await steps.prepare();
  }
  if (command.manifest === "keep") {
    steps.keep();
  }
  steps.run(command.args);
}

if (import.meta.main) {
  const command = nextCommand(
    process.argv.slice(2),
    process.env["PORT"] ?? "3000",
    currentNetwork(),
  );
  if ("problem" in command) {
    console.error(command.problem);
    process.exitCode = 1;
  } else {
    // 값 파일을 쓰는 준비와 개발 서버의 설정 파일이 같은 파일을 읽는다. 둘 다 부르기 전에 푼다.
    const siteFile = absoluteSiteFile(process.env[SITE_FILE_ENV], process.cwd());
    if (siteFile !== undefined) {
      process.env[SITE_FILE_ENV] = siteFile;
    }
    launch(command).catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
  }
}
