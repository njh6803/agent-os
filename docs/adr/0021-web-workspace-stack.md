---
status: accepted
date: 2026-09-28
---

# web 워크스페이스의 스택과 API 클라이언트는 계약에서 생성해 커밋한다

`tech.md`는 웹을 "Next.js, pnpm 워크스페이스, `web/`"까지만 적고 나머지는 슬라이스 3 인터뷰로 넘겼다. 넘긴 것은 pages의 자리와 일지 2026-09-19의 09-20 절이 남긴 스택 선택이다. 의존성을 더하려면 ADR을 남긴다. **`web/`은 pnpm 11 워크스페이스이고 Node 24, TypeScript 5.9다(ADR 0020). 관리 화면은 Next 16과 React 19다. 스타일은 Tailwind와 직접 만든 atoms이고 아이콘은 lucide-react를 서브패스로 import한다. (바뀜: 이력 2026-10-03 "관리 화면은 스타일과 아이콘을 들이지 않았고 design-system이 처음 들인다") 서버 데이터는 SWR, 클라이언트 상태는 Zustand다(persist를 sessionStorage에 걸고 토큰만 partialize). (바뀜: ADR 0026 이력 2026-10-12 "관리 화면의 테마는 설정 화면에서 고르고 그 브라우저의 localStorage에 둔다") (바뀜: ADR 0062) `packages/api-client`는 openapi-typescript와 openapi-fetch로 `openapi.json`에서 생성하고, 생성물을 커밋해 최신성을 검사한다. 린트는 ESLint(typescript-eslint, eslint-plugin-boundaries)이고 포맷은 Prettier다. 테스트는 Vitest(jsdom)와 MSW이고, 끝에서 끝은 픽스처로 띄운 `agent-os serve`에 대고 Playwright가 돈다.** 생성물을 커밋하는 이유는 `openapi.json`을 커밋하는 이유와 같다(ADR 0010). 계약을 바꾸는 PR에 생성 diff가 함께 보이고, 설치하지 않은 리뷰어와 봇도 그것을 읽는다.

## Considered Options

- **@hey-api/openapi-ts.** 3.1 원본을 받고 재귀 `Json`도 정상이며 SSE 클라이언트를 함께 낸다. 그러나 그 클라이언트는 409와 끊김에 `POST /runs`를 다시 보내, 실행을 일으키는 요청이 두 번 갔다. 생성물에 `any` 4줄과 `as` 35줄이 있어 판정 범위에서 빼야 한다(`.scratch/web-admin/probes/gen_run.mjs`). 재시도 상한은 기본값이 없다. 이것은 재지 않고 생성된 `core/serverSentEvents.gen.ts`를 읽은 것이다. `sseMaxRetryAttempts`를 주지 않으면 상한 검사를 건너뛴다. 거부했다.
- **orval(SWR 훅까지 생성).** 손으로 쓰는 훅 층이 사라진다. 그러나 `itemSchema`에서 3.1 원본을 거부하므로 앱이 3.2.0을 선언해야 하고(계약 변경), 그렇게 해도 SSE의 200이 타입에서 빠진다. 거부했다. openapi-generator는 3.1을 거부하고 3.2를 아예 모르며, 판별자 없는 `PluginRow`를 두 필드가 모두 required인 인터페이스 하나로 만든다. 거부했다.
- **TanStack Query.** 쓰기 뒤 무효화가 SWR보다 편하다. 그러나 09-20 씨앗의 훅 규칙(키 팩토리, null 키 조건부 요청, `isLoading`과 `isValidating`의 구분)이 SWR의 말로 적혀 있고, 이 화면의 쓰기는 스위치와 결정 둘뿐이다. 거부했다.
- **Zustand 없이 작은 스토어.** 클라이언트 상태가 토큰 둘뿐이라 의존성 하나를 아낀다. 사용자가 씨앗 그대로(persist와 partialize)를 골랐다.
- **shadcn/ui를 atoms로.** 빠르다. 그러나 Radix 의존성이 위젯과 나눌 공유 atoms(`packages/ui`)로 따라가는데, 위젯의 기술은 아직 정해지지 않았다. 거부했다. CSS Modules는 디자인 토큰과 유틸을 직접 써야 해서 거부했다.
- **Biome 하나.** 린트와 포맷이 한 도구다. 그러나 아토믹 층 경계를 전용 규칙 없이 경로별 import 제한으로 적어야 하고, 원칙 III의 판정은 typescript-eslint가 한다(ADR 0020). 거부했다.
- **생성물을 커밋하지 않는다.** 설치나 빌드 때 생성한다. 저장소는 가벼워지지만 리뷰어와 봇이 생성 결과를 보지 못한다. 거부했다.
- **Storybook을 처음부터 들인다.** atoms마다 스토리를 같은 폴더에 둔다(씨앗). 그러나 의존성 트리와 Next 통합 설정이 들고, 공유 atoms가 실제로 생기는 것은 위젯이다. 거부했다. 슬라이스 4에서 다시 본다.

## Consequences

- **계약 파일은 바뀌지 않는다.** (바뀜: ADR 0014 이력 2026-09-28 "결정은 그것이 답하는 일시정지를 트레이스 안의 자리로 가리킨다") openapi-typescript는 3.1.0 선언을 그대로 받고, 3.1과 3.2의 생성물이 바이트까지 같다. 기본 모드에서는 태그가 생성물을 바꾸지 않아 태그도 붙이지 않는다(ADR 0010의 2026-09-28 이력). `--immutable`로 필드가 readonly가 되고, 열거는 리터럴 유니온이다. (바뀜: 이력 2026-09-29 "`--immutable`을 거둔다 — openapi-fetch가 readonly 배열을 배열로 보지 못한다")
- **SSE는 손으로 받는다.** 잰 생성기 넷 중 `itemSchema`를 쓰는 것이 없다. openapi-fetch는 기본 설정에서 SSE 200에 `SyntaxError`를 던지므로 `parseAs: "stream"`으로 받아 `data:` 줄을 파싱한다. `JSON.parse`의 `any`는 `no-unsafe-*`가 막으므로(ADR 0020), 항목은 판별자만 보는 타입 술어로 `Event`가 된다. 객체인지, `type`이 계약의 종류 중 하나인지만 본다. 종류 목록은 `satisfies Record<Event["type"], true>`로 두어 컴파일러가 생성 타입과 대조한다. 손으로 쓴 목록이지만 어긋날 수 없다.
- **브랜드 식별자를 두지 않는다.** `as`가 금지되어 브랜드를 만드는 길은 패턴을 보는 타입 술어뿐이고, 그러면 서버의 식별자 패턴이 TS에 한 번 더 산다. 09-20 씨앗의 Brand 규칙은 채택하지 않는다.
- **화면은 `components/pages/`의 클라이언트 컴포넌트이고, `app/**/page.tsx`는 라우팅과 레이아웃만 한다.** 데이터를 브라우저가 가져오므로(ADR 0019) 화면은 클라이언트 컴포넌트다. 그래서 09-20 씨앗의 근거(서버 컴포넌트는 Vitest가 보지 못한다)가 그대로 서고, `tech.md` 프론트 구성 행의 미결이 이것으로 닫힌다.
- **09-20 씨앗은 강제력 높은 층부터 들인다.** 층 경계와 앱 간 import, barrel import, TS `enum` 금지, 아이콘 서브패스 import는 ESLint 설정이 판정한다. 판단 기준만 `.claude/rules/web-*.md` + `paths`에 둔다. 스토리 규칙은 Storybook을 들이는 날 다시 보고, Brand 규칙은 위와 같이 채택하지 않는다. (바뀜: ADR 0026)
- **검증 명령이 다섯이 된다.** `pnpm -C web verify`(린트, 타입, 단위 테스트, 생성물 최신성)를 늘 친다. (바뀜: ADR 0035 이력 2026-12-24 "문서만 바꾼 커밋은 문서를 읽는 시험만 돌린다") 파이썬 티켓도 `openapi.json`을 바꾸면 생성물의 최신성을 깨기 때문이다. e2e는 별도 명령이다. pre-commit과 CI의 `verify` 잡이 둘 다 돌고, 필수 검사는 `verify` 하나 그대로다. (바뀜: 이력 2026-10-01 "CI를 잡 셋으로 나누고 필수 검사 `verify`가 그 결과를 모은다") (바뀜: ADR 0035 이력 2026-12-24 "문서만 바꾼 커밋은 문서를 읽는 시험만 돌린다") (바뀜: ADR 0035 이력 2026-12-25 "dev로 가는 문서만의 PR은 CI도 문서를 읽는 시험만 돌린다") 워크플로 변경은 별도 PR로 먼저 병합한다(`operations.md`). (바뀜: 이력 2026-09-28 "CI의 web 단계는 뼈대와 같은 PR에 들고, e2e도 `verify` 잡이 돈다")
- **`next dev`의 에이전트 파일을 끈다.** `next dev`는 에이전트를 감지하면 앱 폴더에 `AGENTS.md`와 `@AGENTS.md` 한 줄짜리 `CLAUDE.md`를 만들거나 그 안에 블록을 끼워 넣는다(Next 16.3.6 `server/lib/start-server.js`, 설정 `agentRules`, 기본 true). 중첩 `CLAUDE.md`와 `@` 임포트는 지침을 `.claude/rules/*.md` + `paths`에 둔다는 결정을 조용히 우회하므로 `agentRules: false`로 끈다. (바뀜: 이력 2026-09-29 "`next dev`가 만드는 파일이 실리는 길") 블록의 요지(Next 코드를 쓰기 전에 `node_modules/next/dist/docs/`의 해당 가이드를 읽는다)는 web 규칙 한 줄로 옮긴다.
- **화면 문구는 한국어이고 용어집의 말을 쓴다.** 예를 들어 실행 상태 "결말 없음"을 "실행 중"으로 옮기지 않는다.

## 이력

### 2026-09-28 CI의 web 단계는 뼈대와 같은 PR에 들고, e2e도 `verify` 잡이 돈다

`web-admin` 명세가 정했다. 위 Consequences의 "워크플로 변경은 별도 PR로 먼저 병합한다(`operations.md`)"는
전제가 좁았다.

- `operations.md`가 별도 PR을 요구하는 것은 `claude-code-review.yml` 하나다. 자기 파일을 바꾼 PR에서 리뷰가
  건너뛰기 때문이다. `ci.yml`만 바꾼 PR은 건너뛰지 않는다(PR #43).
- `web/`이 없는 main에 `pnpm -C web verify`를 먼저 넣으면 필수 검사 `verify`가 빨개진다. 경로 가드로 피하면
  "미매칭은 skip이 아니라 실패"를 어긴다.
- 지침 검사는 아무것도 가리키지 않는 `paths`를 빨강으로 본다. 그래서 web 규칙은 `web/`이 실재하는 커밋에서만 선다.

**`ci.yml`의 Node·pnpm 단계와 `pnpm -C web verify`는 web 워크스페이스의 뼈대를 만드는 첫 티켓의 PR에 함께
든다.** 이 기능은 `claude-code-review.yml`을 바꾸지 않는다.

**e2e는 CI `verify` 잡의 한 단계다.** 필수 검사는 `verify` 하나 그대로이고 e2e가 그 안에 든다. pre-commit에는
넣지 않는다. e2e는 여전히 `pnpm -C web verify` 밖의 별도 명령이다. 로컬에서는 중계, 시작 래퍼, api-client, 서버
라우트를 건드렸을 때 친다. 키도 비용도 들지 않으므로 LLM 테스트처럼 손에만 맡길 이유가 없다. 실제 `serve`,
중계의 SSE, 루프백 래퍼를 함께 보는 테스트는 이것 하나다. 대가는 CI 시간(브라우저 설치와 Next 빌드)이다.

거부한 안은 셋이다.

- **별도 PR을 먼저 병합하고 가드를 둔다.** 규칙에 예외가 는다.
- **뼈대 뒤에 별도 PR.** 한 PR 동안 다섯째 게이트가 CI에 없다.
- **e2e를 필수가 아닌 별도 잡으로.** 빨개도 병합을 막지 못한다. 초록 착시(`operations.md`)와 같은 자리다.

### 2026-09-28 화면을 그리는 테스트는 Testing Library로 쓰고 dev 의존성으로 선언한다

`web-admin` 명세를 쓰며 열렸다. 명세의 주 이음매는 `components/pages/`의 클라이언트 컴포넌트를 jsdom에
그리고 MSW에 붙인 것이다. 위 결정의 테스트 스택은 Vitest와 MSW까지이고, 컴포넌트를 그리고 역할과 글자로
찾는 층이 비어 있었다. **`@testing-library/react`와 그 피어 `@testing-library/dom`, 그리고
`@testing-library/user-event`를 `apps/admin`의 dev 의존성으로 선언한다.** 런타임 의존성은 바뀌지 않는다.

ADR 0010의 2026-09-22 이력이 `httpx`를 들인 것과 같은 자리다. 그리는 코드를 손으로 짜는 안(`react-dom/client`와
`act`)은 거부했다. 그 코드가 곧 자기는 테스트되지 않는 둘째 렌더러가 된다. 찾는 기준이 역할과 글자라서
테스트가 운영자가 보는 것을 단언하게 된다. 클래스 이름이나 구조를 단언하지 않는다. `@testing-library/jest-dom`의
단언은 편의라 들이지 않는다. Playwright의 컴포넌트 테스트는 실험 단계이고 브라우저가 필요해 거부했다.

### 2026-09-29 `next dev`가 만드는 파일이 실리는 길

위 Consequences는 중첩 `CLAUDE.md`와 `@` 임포트가 "지침을 `.claude/rules/*.md` + `paths`에 둔다는 결정을 조용히
우회하므로"라고 적었다. 이것을 공식 memory 문서와 `claude -p` 2.1.281 실측으로 좁힌다(일지 2026-09-29-03·04).

- Claude Code는 2.1.277부터 `AGENTS.md`를 직접 읽는다. 그러나 작업 디렉터리나 조상에 `CLAUDE.md`가 있으면 기본
  설정에서 읽지 않는다. 이 저장소는 루트에 `CLAUDE.md`가 있으므로, `next dev`가 만든 `AGENTS.md`는 곧바로 실리지
  않는다. 같이 생기는 `@AGENTS.md` 한 줄짜리 `CLAUDE.md`를 거쳐, 그 앱 폴더의 파일을 Read할 때 들어온다.
- 우회되는 것은 로드 시점이 아니라 루트 지침에 거는 검사(줄 수, 임포트 허용 목록)다. 그 안의 `@` 임포트가 따라와
  통째로 실리기 때문이다.
- `agentRules: false`와 결과를 보는 검사(`tools/check_instructions.py`의 중첩 지침 파일)는 그대로다. `next dev`의
  파일 생성은 이 체크아웃에 Next가 없어 다시 재지 않았다. 앱을 세우는 티켓(04)이 본다. (2026-09-30, 04가 쟀다.
  에이전트 세션에서 래퍼로 띄운 `next dev`가 `agentRules: false`로는 두 파일을 만들지 않았고, `true`로는 만들었으며
  중첩 지침 파일 검사가 둘을 빨갛게 봤다. 일지 2026-09-30-01)

### 2026-09-29 `--immutable`을 거둔다 — openapi-fetch가 readonly 배열을 배열로 보지 못한다

생성 클라이언트 티켓(03)이 구현하며 쟀다. 위 Consequences의 "`--immutable`로 필드가 readonly가 되고"는 생성물만
보고 정했고, 생성 타입이 openapi-fetch를 지난 뒤의 모양은 재지 않았다.

- openapi-fetch 0.17.0(최신)은 응답을 헬퍼 `openapi-typescript-helpers` 0.1.0의 `Readable<T>`로 감싼다. 배열을
  `T extends (infer E)[]`로 알아보는데 `readonly E[]`는 여기 들지 않고, 키를 재매핑하는 객체 갈래가 배열성을 지운다.
- 그래서 `GET /plugins`의 `data`를 순회할 수 없다(TS2488). 트레이스 상세의 `events`, 에러 봉투의 `violations`도
  같다. 가변 생성물에서는 셋 다 배열이다(`.scratch/web-admin/probes/immutable_readable.sh`, 스크립트로 쟀다).

**`--immutable` 없이 생성한다.** 열거는 그대로 리터럴 유니온이다(`--enum`을 주지 않는 기본값). 잃는 것은 생성
타입의 readonly다. 화면 코드가 서버 데이터를 제자리에서 바꾸는 실수를 타입이 막지 못한다.

거부한 안은 둘이다.

- **pnpm patch로 헬퍼의 `Readable`·`Writable`에 readonly 배열 갈래를 더한다.** 쟀을 때 세 자리가 모두 풀렸다(같은 프로브).
  그러나 판을 올릴 때마다 볼 패치가 생기고, 막을 것(제자리 변경)을 요구하는 화면이 아직 없다.
- **생성물을 두 벌(가변 `paths`, 불변 `components`)로 둔다.** 같은 계약의 타입이 두 벌이다.

**다시 켜는 조건.** openapi-fetch가 readonly 배열을 배열로 보면 다시 켠다. 클라이언트 타입 테스트
(`web/packages/api-client/src/clients.test-d.ts`)의 배열 순회가 그 자리다.

### 2026-10-01 CI를 잡 셋으로 나누고 필수 검사 `verify`가 그 결과를 모은다

위 2026-09-28 이력은 e2e를 "CI `verify` 잡의 한 단계"로 두고 대가로 CI 시간을 적었다. 그 시간이 쌓였다. 한
잡이 파이썬, web, e2e를 차례로 돌아 3분 10초 안팎이 걸렸다. 덩어리별로 파이썬 약 70초(pytest 47초), web 약
70초(`pnpm -C web verify` 55초), e2e 약 45초(시스템 의존성 17초, `next build`를 포함한 e2e 26초)다. 커밋
`3325e9a`(main), `da54c53`·`430cf60`(PR #116)의 CI 실행 `36865901921`, `36865322372`, `36863778245`에서 단계 시각을
`gh run view --json jobs`로 손으로 봤다. 셋은 서로의 산출물을 쓰지 않는다(옛 `ci.yml`의 단계 순서와 `web/apps/admin/e2e/stack.ts`를 읽었다).

**`ci.yml`은 `python`, `web`, `e2e` 잡을 함께 돌리고, `verify` 잡이 셋을 `needs`로 기다려 결과를 모은다.**
필수 검사는 `verify` 하나 그대로이고 보호 설정(`tools/protection.json`)은 바뀌지 않는다. e2e의 준비가 `uv run`으로
가상 환경의 인터프리터를 찾아 실제 `serve`를 띄우므로 `e2e` 잡은 uv와 pnpm을 둘 다 준비한다.

- **모으는 잡은 `if: always()`로 돌고, 셋의 결과가 모두 `success`일 때만 초록이다.** GitHub 문서는 건너뛴 잡이
  필수 검사여도 성공으로 보고되어 병합을 막지 않는다고 적는다(`docs.github.com`의 Actions 문서
  `control-jobs-with-conditions`를 읽었다). 앞 잡이 실패하면 `needs`로 이은
  잡은 기본적으로 건너뛰므로, 조건 없이 두면 빨강이 초록으로 보고된다. 초록 착시(`operations.md`)와 같은
  자리다. `failure`뿐 아니라 `cancelled`와 `skipped`도 빨강으로 본다.
- 위 이력이 거부한 "e2e를 필수가 아닌 별도 잡으로"와 다르다. 그 안의 결함은 빨개도 병합을 막지 못한다는
  것이었고, 여기서 e2e는 `verify`를 거쳐 필수 검사 안에 남는다.
- 준비 단계가 잡마다 되풀이되어 총 실행 분은 는다. 공개 저장소라 분량 제한이 없다(ADR 0005).
- **잡을 더하면 `verify`의 `needs`에 넣는다.** 빠뜨리면 그 잡은 필수 검사 밖에서 돈다. 아래 거부한 안의 약점이
  보호 설정에서 `needs`로 옮겨 온 것이지만, 같은 파일이라 잡을 더하는 diff에 함께 보인다. 모든 잡이 `needs`에
  드는지 보는 자동 검사는 두지 않았다. YAML을 읽으려면 새 의존성이 든다.

나눈 뒤 첫 실행(`6ccd491`, `36870392735`)은 1분 34초였다. 가장 긴 잡은 `python`(84초)이다. PR #117의 실험 커밋
둘에서 `web`을 `if: false`로 건너뛰게 한 실행(`36871174692`)과 `python`의 첫 단계를 실패시킨 실행(`36872184767`) 모두
`verify`가 `skipped`·`failure`를 찍고 빨갰다. 셋 다 `gh run view`로 손으로 봤고 실험 커밋은 되돌렸다.

거부한 안은 둘이다.

- **잡 셋을 각각 필수 검사로 건다.** 모으는 잡이 없으니 위 함정도 없다. 그러나 잡을 더하거나 이름을 바꿀
  때마다 보호 설정을 같이 바꿔야 하고, 빠뜨리면 새 잡이 필수 검사 밖에서 돈다.
- **pytest-xdist로 pytest를 프로세스 여럿에 나눈다.** 새 의존성이고, 저장소 상태를 보는 테스트가 동시에
  돌아도 안전한지 재야 한다. 잡을 나눈 효과를 먼저 본 뒤에 다시 본다.

### 2026-10-01 `verify`가 같은 실행의 잡 목록을 읽어 `needs` 밖의 잡을 빨강으로 본다

위 이력은 잡을 더하면 `verify`의 `needs`에 넣으라고 적고, 그것을 보는 자동 검사는 YAML을 읽으려면 새 의존성이
든다는 이유로 두지 않았다. 그런데 실행 중인 잡은 GitHub API로 같은 실행의 잡 목록을 읽을 수 있어, YAML 없이도
판정할 수 있다(대기열 89).

**`verify`는 `gh api`로 같은 실행의 모든 시도(`GITHUB_RUN_ID`, `filter=all`)의 잡 이름을 읽고, 자기 밖의 잡이
`needs`에 하나라도 없으면 빨강이다.** `actions: read`는 이 잡에만 준다. 잡에 `name:`을 두지 않으므로 API의 잡
이름은 잡 id와 같다. 끝난 실행 둘의 잡 목록을 `gh api repos/…/actions/runs/<id>/attempts/1/jobs`로 손으로 봤다.
`36877116756`은 네 잡이 이름 그대로 나왔고, `36871174692`에서는 건너뛴 `web`도 목록에 들었다.

- **지금 시도만 읽지 않는다.** 처음에는 `attempts/$GITHUB_RUN_ATTEMPT/jobs`를 읽었다. PR #119의 CodeRabbit이 실패한
  잡만 다시 돌리면 앞 시도의 잡이 비교에서 빠진다고 짚었다. 아래 실험 실행을 `gh run rerun --failed`로 다시 돌려
  보니, 다시 돈 `verify`가 읽은 순간의 둘째 시도 목록은 `["verify","web","extra"]`였다. 끝난 뒤에는 여섯 잡이 모두
  있었다. 앞 시도의 잡이 새 시도로 옮겨지는 중이었고, `extra`가 먼저 옮겨져 빨갰을 뿐 순서가 달랐다면 초록으로
  샜다. `filter=all`은 앞 시도에서 이미 끝난 잡을 늘 돌려준다. 이름은 중복을 지운다.

- 읽은 목록에 `verify` 자신이 없으면 빨강이다. API가 빈 목록을 돌려주면 비교할 것이 없어 조용히 초록이 되기
  때문이다.
- 잡에 `name:`을 붙이거나 matrix를 쓰면 이름이 id와 달라져 이 검사가 빨개진다. 그때 비교 기준을 고친다. 빨강으로
  드러나므로 조용히 새지는 않는다.
- 일부러 필수 검사 밖에 둘 잡이 생기면 이 단계에 그 이름을 예외로 적는다. 예외가 diff에 보인다.
- **`verify` 뒤에 도는 잡(`needs: [verify]`)은 첫 시도에서 이 검사가 보지 못한다.** `verify`가 도는 동안 그 잡은
  아직 목록에 없고(아래 실험), 순환이라 `needs`에 넣을 수도 없다. 그런 잡은 필수 검사 밖에서 돈다. 다시 돌린
  시도에서는 앞 시도의 그 잡이 `filter=all` 목록에 들어 빨개진다(`36881731015`의 목록에 건너뛴 `after`가 있었다).
  그런 잡을 두게 되면 예외로 적는다.

PR #119에서 이 단계를 실제로 돌렸다. 바꾼 커밋 그대로의 실행(`01c74d6`, `36880955836`)은 초록이었고, 도는 중의
`verify`가 자신을 포함한 네 잡을 목록에서 읽었다. 실험 커밋(`1db1ef1`, `36881731015`)에 `needs`에 없는 `extra`와
`needs: [verify]`인 `after`를 더하자, `verify`는 `["extra"]`를 찍고 빨갰으며 목록에 `after`는 없었다. 둘 다
`gh run view --log`로 손으로 봤고 실험 커밋은 되돌렸다. `filter=all`로 고친 뒤 다시 `extra`를 더한 실험
(`e8fb257`, `36943557322`)에서는 첫 시도와 `gh run rerun --failed`로 다시 돌린 둘째 시도 모두 `verify`가
`["e2e","extra","python","verify","web"]`를 읽고 `["extra"]`로 빨갰다. 이것도 손으로 봤고 실험 커밋은 되돌렸다.

거부한 안은 둘이다.

- **pytest의 저장소 상태 테스트가 `ci.yml`을 읽는다.** PyYAML은 `uv.lock`에 간접 의존(langchain-core, pre-commit)으로
  이미 있지만, 테스트가 쓰려면 직접 선언과 타입 스텁이 새로 든다. 위 이력의 "새 의존성"은 이 뜻이다. 정규식으로
  읽으면 들여쓰기 하나에 깨진다.
- **`verify`가 저장소를 체크아웃하고 러너 이미지의 `yq`로 `ci.yml`을 읽는다.** 새 의존성은 없다(ubuntu-24.04
  이미지 20260927.320의 목록에 `yq 4.53.6`이 있다, 이미지 README를 읽었다). 이미지의 도구에 기대는 것은 채택한 안의
  `gh`·`jq`도 같다. 갈리는 것은 모으는 잡이 작업 트리를 체크아웃하지 않고 `contents` 권한도 없다는 지금의 경계가
  사라지는 것이다.

### 2026-10-03 관리 화면은 스타일과 아이콘을 들이지 않았고 design-system이 처음 들인다

위젯 설계 인터뷰에서 손으로 확인했다. 위 결정은 "스타일은 Tailwind와 직접 만든 atoms이고 아이콘은 lucide-react를
서브패스로 import한다"고 적었다. 그러나 web-admin은 셋 중 아무것도 들이지 않고 닫혔다. `web/pnpm-lock.yaml`에
tailwind는 0건이고, 관리 화면에는 Tailwind와 lucide를 쓰는 파일이 없으며, `components/`에 `atoms/` 폴더가 없다
(`776b074`). 아이콘이 끝내 들어오지 않은 것은 web-admin이 web-widget에 넘긴 (8)이 이미 적었다.

**Tailwind는 design-system이 토큰과 함께 처음 들이고(ADR 0025), 위젯(ADR 0024)과 관리 화면이 그것을 쓴다. 관리
화면은 그때까지 지금처럼 둔다.** 관리 화면에 들이는 일은 `plan.md`의 admin-style로 따로 올린다. 기능 순서가
design-system을 web-widget보다 앞에 두므로, 처음 들이는 것은 위젯이 아니다. 측정은 위젯의 모양으로 했다
(`.scratch/web-widget/probes/widget_tailwind/`). 아이콘(lucide-react 서브패스)도 design-system이 처음
들이고, 그 티켓이 ADR 0024의 측정을 따른다.

**공유 atoms(`packages/ui`)와 Storybook은 web-widget이 정하지 않고 design-system 기능에 넘긴다.** 위 Considered
Options가 위젯에서 다시 보라고 넘긴 둘이다. 같은 인터뷰가 두 앱이 디자인 시스템 하나를 나누기로 해서(ADR 0025), 무엇을
어떤 패키지로 나눌지는 그 기능의 인터뷰가 정한다. `tech.md` 프론트 구성 행의 "위젯과 공유하는 atoms는
`web/packages/ui`"는 그 결정을 가리키는 말로 바꾼다.

### 2026-10-27 서버 데이터와 관리·채널 토큰은 pages가 읽고 organisms는 그 값을 props로 받는다

admin-style 티켓 02(`.scratch/admin-style/issues/02-admin-organisms-take-props.md`)가 관리 화면의 organisms를
옮기며 정했다. 그때까지 관리 화면의 organisms는 SWR 훅(`hooks/queries`)과 토큰 스토어(`stores/tokens`)를 직접
불렀고, 판정자(`web/eslint.config.mjs`의 층 정책)는 organisms가 `hooks/queries`와 생성 클라이언트를 import하는 것을
허락했다. `tech.md` 프론트 구성 행도 "API 호출은 organisms 이상만"이라 적었다. admin-style 명세(Testing Decisions
"모양")는 화면마다 그림의 상태를 Storybook 스토리 하나씩으로 두고, Storybook에 가짜 네트워크(`msw-storybook-addon`)를
들이지 않기로 했다. 그러려면 organisms가 보일 값과 처리기를 props로 받아야 한다. 위젯의 organisms는 처음부터
그렇다(`web/apps/widget/components/organisms/`).

**organisms와 templates는 `hooks/queries`, `stores`, `swr`, 생성 클라이언트 패키지(`@agent-os/api-client`),
`api/failure` 밖의 `api/` 도메인을 값으로 import하지 않는다. 서버 데이터와 토큰을 읽고 처리기를 만드는 것은
pages이고, organisms는 그 값과 처리기를 props로 받는다. templates는 지금처럼 슬롯만 받는다.** 판정자는 같은 층
정책이고 사례는 `web/eslint.config.test.ts`에 둔다. 경로와 무관하게 써서 두 앱에 함께 걸린다. 위젯의 organisms와
templates는 이것들을 import하지 않아 고칠 것이 없다(위젯에는 `hooks/queries`와 `stores`가 없고, 서버에 요청하는
함수는 `api/runs`에 있으며 pages가 부른다).

- **타입만 가져오는 `import type`은 지난다.** props의 모양이 그 타입이다(관리 토큰 넣는 자리의 알림 종류는 토큰
  스토어의 타입이다). 같은 줄의 `type` 지정자(`import { type X }`)는 값 import로 센다. `verbatimModuleSyntax`에서
  그 줄은 지워지지 않고 모듈을 싣는다. 판정자 사례가 두 모양을 하나씩 고정하고, 값만 막는 거름(`dependency`의
  `kind`)을 빼면 `import type` 사례가 빨개지는 것을 손으로 봤다(eslint-plugin-boundaries 7.2.0).
- **atoms와 molecules도 `stores`를 import하지 않는다.** 그 층은 이미 `api/`와 `hooks/queries`를 막았는데 스토어가
  층 정책의 요소가 아니어서 막히지 않았다. 스토어를 요소로 세우며 함께 막는다.
- **`swr`도 막는다.** `hooks/queries`를 거치지 않고 organism 안에서 `useSWR`로 요청 함수를 부르면 위 금지가 헛돈다.
  `swr`를 값으로 import하는 파일은 `hooks/queries`와 시험 도구뿐이다. 모듈 이름은 서브패스를 떼고 맞춰
  `swr/infinite`도 막힌다(판정자 사례가 잰다).
- **`api/`는 `api/failure`만 지난다.** organisms가 값으로 쓰는 `api/` 도메인은 실패 해석(`describeFailure`,
  `RequestFailure`, `isRejection`, `UNREACHABLE`)을 내는 `api/failure`뿐이고, 그 도메인에는 요청 함수가 없다.
  요청 함수가 든 도메인(`api/plugins`, `api/traces`, `api/approval`)에서는 타입만 `import type`으로 가져온다.
  그래서 요소 `api`가 도메인 이름을 잡고(`capture`) `failure` 밖의 도메인을 값으로 import하는 것을 막는다.
  요청 함수는 관리 토큰이나 채널 토큰을 인자로 받고, organisms가 쥐는 그 토큰은 관리 토큰과 채널 토큰을 넣는
  자리의 입력칸에서 막 받은 것뿐이다(지금 props로 그 토큰을 받는 organism은 없다). 그 토큰으로 `api/`의 요청
  함수를 바로 부르는 길이 이것으로 판정자에게 막힌다. 판정자는 import한 파일이 놓인 자리만 본다. 그래서 요청
  함수가 막지 않는 자리를 거쳐 organisms에 닿으면 지나보낸다. `api/failure`에 요청 함수를 두는 것,
  `hooks/queries` 밖의 훅이나 `lib/`의 함수가 요청 함수를 부르거나 다시 내보내는 것이 그 예다. 그 길은
  `web-workspace.md`의 지침과 리뷰가 본다.
- 훅이 아니어서 organisms가 쓰던 함수가 `hooks/queries`에 하나 있었다. 401을 거부로 읽는 규칙(`isRejection`)이고,
  실패를 해석하는 함수라 `api/failure`로 옮긴다.
- `web-workspace.md`의 "templates는 슬롯만 받는다. 데이터를 가져와 채우는 것은 pages다"는 판정자가 보지 못하는
  것을 적는 줄로 고친다. templates가 데이터를 props로도 받지 않는다는 것과, organisms가 서버 요청을 props로 받은
  처리기로만 일으키고 요청 함수는 `api/failure` 밖의 `api/` 도메인에, 그것을 부르는 훅은 `hooks/queries`에
  둔다는 것이다. `tech.md`의 "API 호출은 organisms 이상만"은 이 결정으로 고친다. 결정 자리의 꺼짐 미리 알림이
  읽는 플러그인 목록은 이제 pages가 읽어 넘기므로 `web-admin.md`의 그 경로 문장도 고친다.

Considered Options:

- **지침으로만 둔다.** `web-workspace.md`의 templates 줄을 organisms까지 넓힌다. 판정자가 이미 층 경계를 보는
  자리에 같은 종류의 규칙을 지침으로 두면, 규칙을 강제력이 가장 높은 층에 둔다는 기준(`CLAUDE.md` 교정 루프)에
  어긋난다. 거부했다. 사용자가 2026-10-27에 이 안 대신 판정자로 막는 쪽을 골랐다(티켓 02).
- **훅과 스토어만 막고 생성 클라이언트는 둔다.** organisms가 클라이언트를 직접 부르는 길이 훅보다 넓은 우회로로
  남는다. 거부했다.
- **`api/`는 막지 않고 지침에 둔다.** 이 이력의 첫 초안이 이 안이었다. 까닭으로 든 두 문장, 곧 요청 함수가 든
  barrel이 organisms가 쓰는 실패 해석도 낸다는 것과 막으려면 응답 타입과 실패 해석을 옮길 자리를 새로 짓고
  organisms의 import를 모두 바꿔야 한다는 것이 사실과 달랐다(실패 해석은 `api/failure`에 따로 있고, 응답 타입은
  `import type`이라 지난다). PR 직전 버그 축 리뷰가 찾았다. `failure` 하나를 여는 정책이 앱 코드를 고치지 않고
  서므로 거부했다. 사용자는 처음에 이 안이 든 초안을 승인했고, 같은 날 `api/`까지 막는 넓힘을 다시
  승인했다(티켓 02).
- **`api/` 전체를 막는다.** organisms가 쓰는 실패 해석을 `api/` 밖의 새 자리로 옮겨야 한다. 도메인 하나를 여는
  예외로 같은 틈이 닫힌다. 거부했다.
- **organisms만 막고 templates는 둔다.** templates는 organisms보다 위 층이고 이미 슬롯만 받는다(지침). 위 층이 더
  느슨할 까닭이 없다. 거부했다.
- **타입 import도 막는다.** props의 모양을 그 타입으로 적지 못해 같은 유니온을 organisms에 다시 적게 된다. 거부했다.
