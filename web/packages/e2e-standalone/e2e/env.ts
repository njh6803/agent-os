// 단독 배포 e2e 의 환경 변수 이름. 입력은 시험을 돌리는 사람이 주고, 출력은 준비(stack.ts)가 시험(워커)에 넘긴다.
// 적고 읽는 길은 패키지 `@agent-os/e2e-stack` 이 낸다(`publish`, `received`).

import { delimiter } from "node:path";
import { received } from "@agent-os/e2e-stack";

// 입력. 이미지의 이름공간과 태그. 둘 다 주면 이미지를 짓지 않고 그 이미지로 띄운다(첫 판을 지켜보는 세션이 레지스트리에서
// 받은 이미지로 같은 시험을 돌린다. 명세 Testing Decisions 의 넷째). 둘 다 없으면 저장소에서 이미지 여섯을 지어 지역 이름공간
// `LOCAL_NAMESPACE` 와 `LOCAL_VERSION` 으로 띄운다. 하나만 주면 던진다.
export const NAMESPACE_ENV = "AGENT_OS_STANDALONE_NAMESPACE";
export const VERSION_ENV = "AGENT_OS_STANDALONE_VERSION";
export const LOCAL_NAMESPACE = "agent-os-e2e";
export const LOCAL_VERSION = "0.1.0-rc.1";

// 입력. `1` 이면 프로젝트 `llm` 이 더해지고 준비가 모델 제공사의 API 키(`ANTHROPIC_API_KEY`)를 serve 의 환경 변수 파일에
// 싣는다. 키가 없으면 준비가 던진다. 감싸는 파이썬 시험은 두지 않았다(이 패키지의 명령으로 직접 켠다).
export const LLM_ENV = "AGENT_OS_STANDALONE_LLM";
export const API_KEY_ENV = "ANTHROPIC_API_KEY";

// 입력. `1` 이면 컨테이너마다 커널의 IPv6 를 끄는 덧씌움(`compose.no-ipv6.yaml`)을 얹어 IPv6 가 없는 환경에서도 배치가
// 서는지 본다. 사례는 그대로 돈다.
export const NO_IPV6_ENV = "AGENT_OS_STANDALONE_NO_IPV6";

// 출력.
export const PROJECT_ENV = "AGENT_OS_STANDALONE_E2E_PROJECT";
/** 준비가 compose 명령마다 더한 덧씌움 파일들(경로 구분자로 이은 글). 없으면 빈 글이다. */
export const FILES_ENV = "AGENT_OS_STANDALONE_E2E_FILES";
export const DIR_ENV = "AGENT_OS_STANDALONE_E2E_DIR";
export const VERSION_OUT_ENV = "AGENT_OS_STANDALONE_E2E_VERSION";
/** 준비가 서버 명령으로 만든 시스템 관리자 계정의 이름과 비밀번호. 시험이 관리 화면의 중계로 로그인한다. */
export const ACCOUNT_NAME_ENV = "AGENT_OS_STANDALONE_E2E_ACCOUNT_NAME";
export const ACCOUNT_PASSWORD_ENV = "AGENT_OS_STANDALONE_E2E_ACCOUNT_PASSWORD";
export const FIXTURE_AGENT = "echo";
/** 위젯 테스트 페이지의 첫 사이트 이름. 픽스처 에이전트를 연다. */
export const PREVIEW_SITE = "preview";
export const CALC_SITE = "calc";
export const CALC_AGENT = "calc";
/** 계산 사이트의 위젯 설정에 넣는 제목. 위젯이 머리에 그린다. */
export const CALC_HEADING = "계산 에이전트";

/** 프록시가 443 으로 닿는 공개 출처. 인증서의 이름과 사이트 파일의 허용 출처, 위젯 테스트 페이지의 공개 출처가 모두 이것이다. */
export const ORIGIN = "https://localhost";
/**
 * 프록시가 관리 화면용 포트(호스트의 8443, 컨테이너 안의 9443)로 여는 관리 화면. 운영자가 쓰는 길이다. 인증서의 이름이 아니라
 * 주소(`127.0.0.1`)로 열지만 준비가 지은 인증서의 SAN 에 그 주소가 있다.
 */
export const ADMIN_ORIGIN = "https://127.0.0.1:8443";
/**
 * 프록시가 위젯 관리 화면용 포트(호스트의 8444, 컨테이너 안의 9444)로 여는 위젯 관리 화면. 운영자가 쓰는 길이고 ADMIN_ORIGIN 과
 * 같은 인증서를 쓴다.
 */
export const WIDGET_ADMIN_UI_ORIGIN = "https://127.0.0.1:8444";
/** 서버의 127.0.0.1 에만 발행하는 관리 화면의 3000. 프록시를 거치지 않는다. */
export const ADMIN_DIRECT_ORIGIN = "http://127.0.0.1:3000";

/**
 * `docker compose up --wait` 가 모든 컨테이너를 기다리는 상한(초). 위젯은 뜰 때 빌드하지 않으므로(widget-runtime-values 티켓
 * 03) 이 값이 위젯의 빌드를 담을 까닭은 없어졌다. 그래도 줄이지 않고 그대로 둔다. 줄일 근거가 되는 시간, 곧 찬 러너에서
 * 이미지를 받고 데이터베이스를 처음 채우며 올리는 시간을 재지 못했다. 이 PC에서 잰 것은 데이터베이스 볼륨이 남은 채 배치를
 * 내렸다 올리는 사례 전체의 22초(2026-11-28)뿐이다. 첫 판을 내며 CI 의 이 시간을 재 본 뒤에 줄인다.
 */
export const UP_WAIT_SECONDS = 420;

export function deployment(): {
  readonly project: string;
  readonly dir: string;
  readonly files: readonly string[];
  readonly version: string;
  readonly accountName: string;
  readonly accountPassword: string;
} {
  const files = process.env[FILES_ENV] ?? "";
  return {
    project: received(PROJECT_ENV),
    dir: received(DIR_ENV),
    files: files === "" ? [] : files.split(delimiter),
    version: received(VERSION_OUT_ENV),
    accountName: received(ACCOUNT_NAME_ENV),
    accountPassword: received(ACCOUNT_PASSWORD_ENV),
  };
}
