// 통합 배포 e2e 의 환경 변수 이름과 시험이 함께 쓰는 값. 입력은 시험을 돌리는 사람이 주고, 출력은 준비(stack.ts)가 시험에
// 넘긴다. 적고 읽는 길은 패키지 `@agent-os/e2e-stack` 이 낸다(`publish`, `received`).

import { received } from "@agent-os/e2e-stack";

// 입력. Agent OS 이미지의 이름공간과 태그. 둘 다 주면 짓지 않고 그 이미지로 띄운다. 둘 다 없으면 저장소에서 여섯을 짓는다.
export const NAMESPACE_ENV = "AGENT_OS_REFERENCE_NAMESPACE";
export const VERSION_ENV = "AGENT_OS_REFERENCE_VERSION";
// 입력. 컨테이너가 바깥으로 나가는 TLS 를 가로채는 기계에서, 임베딩 서버가 모델을 받을 때 믿을 인증 기관 파일.
export const CA_BUNDLE_ENV = "AGENT_OS_REFERENCE_CA_BUNDLE";
// 입력. 임베딩 모델(약 2.2GiB)을 두는 폴더의 절대 경로. 그 아래 `model/` 에 두고 실행마다 다시 받지 않게 남긴다. 없으면
// `~/.cache/agent-os-e2e-reference` 다. CI 는 그 `model/` 을 캐시에 둔다.
export const MODEL_CACHE_ENV = "AGENT_OS_REFERENCE_MODEL_CACHE";

// 출력.
export const BUNDLE_ENV = "AGENT_OS_REFERENCE_E2E_BUNDLE";
export const ACCOUNT_NAME_ENV = "AGENT_OS_REFERENCE_E2E_ACCOUNT_NAME";
export const ACCOUNT_PASSWORD_ENV = "AGENT_OS_REFERENCE_E2E_ACCOUNT_PASSWORD";
export const MODEL_PORT_ENV = "AGENT_OS_REFERENCE_E2E_MODEL_PORT";
/** 처음 채우기에 준 가짜 모델 서버의 키. */
export const MODEL_KEY_ENV = "AGENT_OS_REFERENCE_E2E_MODEL_KEY";
/** 넣은 문서에만 있는 글자. 가짜 모델의 대본에는 없다. */
export const MARKER_ENV = "AGENT_OS_REFERENCE_E2E_MARKER";

/** 처음 채우기에 주는 서버 이름. 세 화면과 위젯 테스트 페이지가 이 이름의 포트 넷이다. */
export const SERVER_NAME = "localhost";
export const ORIGIN = `https://${SERVER_NAME}`;
export const ADMIN_ORIGIN = `https://${SERVER_NAME}:8443`;
export const WIDGET_ADMIN_ORIGIN = `https://${SERVER_NAME}:8444`;

/** 두 서버를 잇는 네트워크. 관리 명령이 만든다. */
export const JOIN_NETWORK = "agent-os-doc-search";
export const AGENT = "assistant";
export const SITE_NAME = "main";
/** 넣는 문서의 파일 이름(확장자 앞). 문서 검색 서버가 결과의 제목으로 낸다. */
export const DOCUMENT_TITLE = "rules";
export const QUESTION = "육아휴직은 얼마나 쓸 수 있나요?";
export const ANSWER_SENTENCE = "육아휴직은 자녀 1명당 최대 1년까지 쓸 수 있습니다.";
/** 가짜 모델이 도구 결과를 받은 뒤에 내는 답. 출처의 제목은 넣은 문서의 것이다. */
export const ANSWER = `${ANSWER_SENTENCE} [1]\n\n출처\n1. ${DOCUMENT_TITLE}, 전문`;
export const MODEL_NAME = "fake-model";

export function deployment(): {
  readonly bundle: string;
  readonly accountName: string;
  readonly accountPassword: string;
  readonly modelPort: number;
  readonly modelKey: string;
  readonly marker: string;
} {
  return {
    bundle: received(BUNDLE_ENV),
    accountName: received(ACCOUNT_NAME_ENV),
    accountPassword: received(ACCOUNT_PASSWORD_ENV),
    modelPort: Number(received(MODEL_PORT_ENV)),
    modelKey: received(MODEL_KEY_ENV),
    marker: received(MARKER_ENV),
  };
}
