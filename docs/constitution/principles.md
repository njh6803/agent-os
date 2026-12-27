# Agent OS 헌법 · 원칙

Agent OS는 커스텀 에이전트, MCP 서버, 스킬, 모델을 플러그인으로 동적 로딩해 실행하는 플러그인 기반 에이전트 런타임이다. 태그라인은 "an agent OS". 이 파일은 항상 실린다. 스택은 `docs/constitution/tech.md`, 검증과 운영은 `docs/constitution/operations.md`, 색인은 `docs/constitution/README.md`. 여기 없는 결정은 `docs/adr/`에 쌓인다.

선행 저장소 `ai-agent-platform`과 `agent-runtime-platform`에서 코드는 가져오지 않고 결정과 교훈만 가져온다. 둘 다 LLM 호출 코드 0줄에서 멈췄다. 원칙 I은 그 사인에 대한 처방이다.

## I. 실행 먼저
LLM을 실제로 호출하는 테스트 하나가 통과하기 전에는 헌법, 훅, 게이트, 문서를 늘리지 않는다. 기한은 첫 커밋 후 3일이다. 기한을 넘기면 늘어난 것을 되돌리는 것이 아니라 멈추고 원인을 ADR로 남긴다.

## II. 테스트 먼저
구현 전에 실패하는 테스트를 쓴다. 테스트가 실패하면 테스트를 고치지 않고 멈춰 보고한다. 환경 부재로 skip된 테스트는 초록이 아니다.

## III. 타입 우회 금지
두 언어 모두 타입을 우회하지 않는다. 판정자는 언어마다 하나이고 테스트 코드도 대상이다.
- 파이썬: `Any`, `cast`, `type: ignore`, `pyright: ignore`를 쓰지 않는다. `tools/check_type_escapes.py`가 판정한다. pyright strict는 이 넷을 하나도 잡지 않는다(ADR 0013).
- TypeScript: `any`, 타입 단언(`as`와 꺾쇠, `as const`는 제외), 비null 단언 `!`, `@ts-ignore`, `@ts-nocheck`를 쓰지 않는다. `@ts-expect-error`는 타입 테스트 파일(`*.test-d.ts`)에서만 설명과 함께 쓴다. 판정자는 typescript-eslint이고 타입 기반 규칙까지 켜며 인라인 설정 주석을 끈다(`web/eslint.config.mjs`). 생성물도 판정 범위에서 빼지 않는다. tsconfig의 `strict`와 그 계열을 끄는 것도 우회이고 `web/tools/check-tsconfig.ts`가 본다(ADR 0020).

## IV. 코어는 바깥을 모른다
`agent_os.core`는 `agent_os.channel`, `agent_os.admin`, `agent_os.adapters`, `agent_os.http`, `agent_os.evaluation`, `agent_os.worker`, DB, 구체 파일 경로를 import하지 않는다. 플러그인은 `agent_os.sdk`만 import한다. 의존 방향은 `main → server → {channel | admin | adapters} → {http | evaluation} → core → sdk`, `main → worker → evaluation → core → sdk`, `plugins → sdk`뿐이다. 채널, 관리, 어댑터, worker는 서로를 import하지 않는다. 채널과 관리와 어댑터는 `main`과 `server`가 조립하고, worker는 `main`만 조립한다. `server`는 worker를 모르고, worker는 `evaluation`과 `core`와 `sdk`만 import해 HTTP 표면을 모른다. `http`는 채널과 관리가 함께 쓰는 HTTP 배관이고 어댑터는 `http`와 `worker`를 import하지 않는다. `evaluation`은 에이전트 평가의 규칙과 포트(저장소, 평가 실행의 트레이스, worker의 잠금)이고 파일시스템과 웹 프레임워크를 모른다. `http`와 `evaluation`은 서로를 import하지 않는다. 플러그인 경계는 `tests/test_plugins_boundary.py`가, 나머지는 import-linter가 판정한다. 포트와 어댑터의 세부는 `.claude/rules/core.md`와 `.claude/rules/adapters.md`.

## V. 실행은 이벤트 스트림이다
에이전트 실행은 반환값이 아니라 이벤트의 열이다. 모든 이벤트에 `run_id`가 붙는다. 트레이스는 이벤트를 저장한 것이지 별도 수집 층이 아니다. 이벤트와 로그에 API 키, 토큰, 비밀번호를 싣지 않는다.

## 거버넌스
- 이 헌법은 다른 모든 관행에 우선한다. 충돌하면 헌법을 고치거나 관행을 버린다.
- 개정은 ADR을 남기고 사용자가 승인한다. 에이전트는 제안만 한다. ADR은 버전 번호가 아니라 결정 단위로 하나이고, 같은 결정의 개정은 그 ADR의 이력에 쌓는다.
- 버전은 semver. 원칙 변경은 major, 절 추가는 minor, 문구 수정은 patch. 버전은 `docs/constitution/README.md`에 있다.
- 원격(GitHub), CI, PR은 첫날부터다. 혼자여도 같은 리듬으로 간다. 팀원이 생기면 리뷰 승인 필수와 CODEOWNERS를 더하고 ADR을 남긴다.
- 철수 조건: 연속 10일 커밋 0이면 접은 것으로 본다.
- 성공의 정의는 `docs/PRD.md`가 원천이다. 여기에는 원칙 I의 기한(첫 커밋 후 3일)만 둔다.
