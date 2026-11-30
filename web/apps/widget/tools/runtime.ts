/**
 * 값 파일(`/widget/runtime.json`)을 쓰는 코드. 위젯이 뜰 때 시작 래퍼(`start.ts`)가 사이트 파일을 읽어 위젯이 받아 갈 두 값을
 * 이 파일로 낸다(widget-runtime-values 명세 "값 파일", ADR 0064). 브라우저 쪽이 받는 길은 `lib/runtime.ts` 다.
 *
 * - 두 값은 `@agent-os/site-file` 의 `widgetValues` 가 낸다. 개발 서버의 설정 파일(`next.config.ts`)이 응답 머리를 낼 때 읽는
 *   같은 함수다. 모든 사이트의 허용 출처를 합친 목록과 가장 작은 요청 글자 수 상한이다. 읽지 못하면 그 함수가 진단을 든 오류를
 *   던진다.
 * - 키는 `allowedOrigins` 와 `requestChars` 둘뿐이다. 누구나 읽는 파일이라 사이트 파일의 다른 값(공개 키, 발급자, 열
 *   에이전트)은 싣지 않는다.
 * - 상한이 `Number` 로 바뀔 때 무한대가 되면(약 1.8×10^308 이상) 가장 큰 유한한 수로 쓴다. 무한대를 JSON 으로 쓰면 `null`
 *   이 되어, 읽는 쪽이 다시 시도로도 풀리지 않는 알림에 갇힌다.
 * - 쓰는 방법은 둘을 함께 지킨다. 읽는 쪽이 잘린 내용을 받지 않고, 이미지가 그 자리를 쓰는 폴더 안을 가리키는 링크로 두어도
 *   (widget-runtime-values 티켓 03) 링크가 그대로 남는다. 열면서 비우는 쓰기는 앞의 것을 깨고(동시에 읽는 쪽이 빈 파일이나 일부만
 *   받는 구간이 있다), 링크 자리에 이름을 바꿔 덮는 쓰기는 뒤의 것을 깬다(이름 바꾸기가 링크를 보통 파일로 바꿔 놓으려 해 읽기
 *   전용 루트에서 실패한다. 리눅스의 동작으로 아는 것이고 재지 않았다, 명세 "위젯 이미지"). 그래서 링크를 따라가 실제 파일의 자리를
 *   찾고, 같은 폴더에 임시 파일을 쓴 뒤 그 자리에 이름을 바꿔 놓는다. 이미지에서 그 폴더는 앱 사용자가 쓰는 메모리 폴더 하나다.
 * - 값 파일의 자리는 앱 폴더 안 한 곳이다. 같은 앱 폴더에서 사이트 파일이 다른 `start`나 `dev`를 둘 이상 띄우면 마지막에 쓴
 *   쪽의 값이 된다. 폴더당 서비스 하나가 전제다. 이미지에서는 컨테이너마다 앱 폴더가 따로라 닿지 않고, 닿는 길은 위젯 e2e와
 *   위젯 테스트 페이지 e2e를 한 기기에서 동시에 돌릴 때뿐이다(한 체크아웃에서 둘을 함께 돌리면 두 e2e의 빌드도 서로의
 *   산출물을 덮어쓴다).
 */

import { lstatSync, mkdirSync, readlinkSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { widgetValues } from "@agent-os/site-file";

/** 링크를 따라가는 상한. 이미지의 자리는 한 단이다. 돌고 도는 링크에서 끝없이 따라가지 않게 한다. */
export const MAX_LINK_HOPS = 8;

/** 앱 폴더 안 Next 의 공개 파일 폴더에 놓이는 값 파일의 이름. Next 가 `/widget/runtime.json` 으로 낸다. */
export const RUNTIME_FILE = "runtime.json";

/** 값 파일의 내용. */
export interface RuntimeValuesFile {
  readonly allowedOrigins: readonly string[];
  readonly requestChars: number;
}

/** 환경 변수가 가리키는 사이트 파일에서 값 파일의 내용을 끌어낸다. 읽지 못하면 진단을 든 오류를 던진다. */
export function runtimeValues(
  env: Readonly<Record<string, string | undefined>>,
): RuntimeValuesFile {
  const { allowedOrigins, requestChars } = widgetValues(env);
  return {
    allowedOrigins,
    requestChars: Number.isFinite(requestChars) ? requestChars : Number.MAX_VALUE,
  };
}

/** 운영자가 로그에서 고친 값이 들어갔는지 보는 한 줄. 합친 허용 출처와 상한만 싣는다. */
export function describeValues({ allowedOrigins, requestChars }: RuntimeValuesFile): string {
  const origins = allowedOrigins.length === 0 ? "없음" : allowedOrigins.join(" ");
  return `위젯이 받은 값: 허용 출처 ${origins}, 요청 글자 수 상한 ${String(requestChars)}`;
}

/**
 * 링크가 가리키는 실제 파일의 자리. 링크가 아니면 그 자리 그대로이고, 가리키는 파일이 아직 없어도(이미지가 지은 끊긴 링크)
 * 자리를 돌려준다. 상대 경로의 링크는 링크가 든 폴더 기준으로 푼다.
 */
export function realTarget(path: string): string {
  let current = path;
  // 링크를 상한만큼 따라간 뒤에도 그 자리를 한 번 더 본다(상한 번째 링크의 끝이 보통 파일일 수 있다).
  for (let hops = 0; hops <= MAX_LINK_HOPS; hops += 1) {
    const stat = lstatSync(current, { throwIfNoEntry: false });
    if (stat === undefined || !stat.isSymbolicLink()) {
      return current;
    }
    current = resolve(dirname(current), readlinkSync(current));
  }
  throw new Error(`링크를 ${String(MAX_LINK_HOPS)}번 따라가도 끝나지 않는다: ${path}`);
}

/** 같은 폴더의 임시 파일에 쓴 뒤 이름을 바꿔 놓는다. 읽는 쪽은 앞 내용이나 새 내용 전부만 받는다. 실패하면 임시 파일을 지운다. */
function writeWhole(path: string, text: string): void {
  const target = realTarget(path);
  const temp = `${target}.${String(process.pid)}.tmp`;
  try {
    writeFileSync(temp, text);
    renameSync(temp, target);
  } catch (error: unknown) {
    rmSync(temp, { force: true });
    throw error;
  }
}

/**
 * 값 파일을 `appDir/public/runtime.json` 에 쓰고 받은 값을 `log` 로 한 줄 알린다. 사이트 파일을 읽지 못하면 아무것도 쓰지
 * 않고 오류를 던진다.
 */
export function writeRuntimeValues(
  env: Readonly<Record<string, string | undefined>>,
  appDir: string,
  log: (line: string) => void,
): RuntimeValuesFile {
  const values = runtimeValues(env);
  const publicDir = join(appDir, "public");
  mkdirSync(publicDir, { recursive: true });
  writeWhole(join(publicDir, RUNTIME_FILE), JSON.stringify(values));
  log(describeValues(values));
  return values;
}
