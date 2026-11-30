# 2026-11-28 (14:14) 위젯 이미지를 미리 지어 두고 단독 compose가 위젯에 읽기 전용 루트를 준다

브랜치 `feature/03-prebuilt-widget-image-and-read-only-compose`, 워크트리 `.claude/worktrees/03-prebuilt-widget-image-and-read-only-compose`. 모델 Sonnet 5.5(지시문의 high). 기능 widget-runtime-values의 티켓 03(`.scratch/widget-runtime-values/issues/03-prebuilt-widget-image-and-read-only-compose.md`)이고 이 기능의 마지막 티켓이다. 기준은 `origin/dev` `475774501`(PR #661 병합)이다.

## 사용자 프롬프트

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/widget-runtime-values/issues/03-prebuilt-widget-image-and-read-only-compose.md
>
> 이번 요청 범위: PR과 병합까지

(지시문에는 02의 CI에서 `tests/tools/test_rerun_runner.py::test_파일럿에서는_인계로_멈추지_않는다`가 한 번 빨갰다는 인계가 있었다. 사용자의 직접 교정은 없었다. 그 뒤 메시지는 시스템 알림뿐이다.)

## 한 것

- **이미지.** `deploy/images/widget.Dockerfile`을 여러 단계로 다시 썼다. 순서는 `base`, `manifests`, `deps-full`(빌드용 전체 의존성), `deps-prod`(`pnpm install --frozen-lockfile --prod --filter "@agent-os/widget..."`), `build`(사이트 파일 없이 시작 래퍼의 `build`), `image`다. 뜰 때의 빌드, 워크스페이스 전체 의존성, `chown`, `next typegen`, tini의 `-g`를 덜어 냈다. 앱 폴더 안의 두 자리(`.next/routes-manifest.json`, `public/runtime.json`)는 `/run/agent-os-widget/` 안을 가리키는 심볼릭 링크이고, 그 폴더는 이미지에서도 `agentos`(10001) 소유 0700이다. `widget.Dockerfile.dockerignore`에 `apps/widget/public/runtime.json`을 더했다. 시작 명령은 `AGENT_OS_SITE_FILE`을 넘기고 `node tools/start.ts start`만 부른다.
- **compose.** `deploy/standalone/compose.yaml`의 `widget`에 `read_only: true`와 `tmpfs: ["/run/agent-os-widget:uid=10001,gid=10001,mode=0700"]`를 줬고 `start_period: 300s`를 지워 공통 값(30초)을 쓴다. 메모리 제한은 두지 않는다. 주석을 "이미지를 지을 때 빌드해 두고 뜰 때는 사이트 파일을 읽어 파일 둘만 쓴다"로 고쳤다.
- **값 파일 쓰기(01이 보류한 Minor 둘).** `web/apps/widget/tools/runtime.ts`에 `realTarget`(링크를 따라가 실제 자리를 찾는다. 따라가는 횟수 상한 8)과 `writeWhole`(같은 폴더의 임시 파일에 쓴 뒤 이름을 바꾼다)을 더했다. 링크는 그대로 남고, 읽는 쪽은 잘린 내용을 받지 않는다. 폴더당 서비스 하나가 전제라는 것은 머리 주석에 적었다. `runtime.test.ts`에 임시 파일이 남지 않는 사례와 링크 사례 넷(링크를 따라가 쓰기, 끊긴 링크, 링크가 링크를 가리키는 상대 경로, 돌고 도는 링크의 오류)을 더했다(17개 통과).
- **배포 안내.** `deploy/standalone/README.md`의 "서버의 메모리", "4. 띄우기와 확인", "사이트 파일이나 위젯 테스트 페이지 설정을 고쳤을 때"(502 문장의 시간과 "이미 열어 둔 화면은 새로 고쳐야 새 값을 받는다" 포함), 문제 해결 "위젯과 관리 화면"(응답 머리 목록의 모양이 기대와 다르면 앞 판으로 되돌리고 알린다)을 고쳤다. `tests/tools/test_deploy_guide.py`는 낱말 "1.6GiB"를 "75MiB"로 바꿨고, 변이 표 `.scratch/release-image/probes/deploy_guide_mutations.toml`도 맞췄다(`--check` 종료 0).
- **단독 배포 e2e.** `deployment.e2e.ts`에 사례 넷을 더했다. (1) 위젯 컨테이너가 읽기 전용 루트로 빌드 없이 뜬다(healthy, `ReadonlyRootfs`, tmpfs 옵션, 시작 유예 30초, 메모리 폴더만 쓰기 가능, 받은 값을 알리는 한 줄이 있고 빌드 머리말이 없다). (2) 허용 출처의 페이지만 위젯 페이지를 품고 다른 출처의 페이지는 품지 못한다. (3) 사이트 파일의 상한을 고치고 배포 안내의 명령(`docker compose restart serve widget portal`)으로 다시 띄우면 값 파일과 입력창이 새 상한을 따르고 끝에 되돌린다. 재시작 시간은 표본 추출기(`sampling`)가 프록시를 거쳐 위젯을 부르며 재고, 사례가 끝날 때(`finally`) 추출기를 멈춘다. (4) 지은 이미지에서 시작 래퍼 없이 Next만 부르면 이름을 준 컨테이너가 종료 1로 끝나고 출력에 `ENOENT`와 `.next/routes-manifest.json`이 든다(`finally`에서 컨테이너를 지운다). 사례 (1)은 이미지의 `node_modules/.pnpm`에 playwright·vitest·vite·typescript 폴더가 없다는 것도 본다. `env.ts`의 `UP_WAIT_SECONDS`는 줄이지 않고 420으로 두었다(첫 판에서 180으로 줄였다가, 줄일 근거인 찬 러너의 시간을 재지 못했다는 셀프 리뷰 명세 축의 지적으로 되돌렸다).
- **옛 말.** "뜰 때 빌드", "다시 빌드", "사이트 파일로 빌드"를 저장소 전체에서 찾아 살아 있는 문서와 주석을 고쳤다(`widget.Dockerfile`, `compose.yaml`, `README.md`, `deploy/standalone/site/sites.toml` 2행, `deployment.e2e.ts`, `env.ts`). 남은 것은 기록(일지, 끝난 기능의 명세와 티켓)과 "빌드하지 않는다"는 새 문장이다. `ci.yml`의 `e2e-standalone` 잡 주석에는 옛 말이 없었다.
- **release-image 프로브 둘.** `widget_build/phases.mjs`는 `element.buildElement()`로, `widget_runtime/element_build.mjs`는 `buildElement(outDir)`로 호출을 맞췄다. 번들이 더는 사이트 파일을 읽지 않아 이 프로브가 재던 값(사이트 파일에 따라 달라지던 것)이 옛 기록과 같지 않다는 주석을 달았다. 프로브를 다시 돌려 새 수치를 얻지는 않았다(호출만 고쳤다).
- **기능을 닫는 것.** 기능 계획에 `**끝:** 2026-11-30`(커밋하는 날)을 적었고 기능 단락 `docs/release-notes/features/widget-runtime-values.md`(278자 한 단락)를 실었다.

## 잰 것(이 세션이 돌린 명령의 결과다)

근거의 종류. 이미지를 짓는 시간·크기·안에 든 패키지와 옛 compose로 띄운 결과는 이 세션이 손으로 친 명령으로 본 것이다. 메모리는 손으로 친 `docker stats`다. 다시 띄우는 시간과 e2e 통과 수와 시간은 단독 배포 e2e가 찍은 출력이다. 찬 러너(캐시 없는 CI)에서의 시간과 오래 띄운 위젯의 메모리는 재지 않았다.

- **이미지.** 짓는 데 34초(캐시가 따뜻할 때), 크기 724MB(시제품과 같다). 이미지 안에 `vite`, `vitest`, `typescript`, Tailwind의 Vite 플러그인이 없고 `next`는 있다. 처음 지은 이미지에는 `@playwright/test`·`playwright`·`playwright-core`(약 20MB)가 들어 있었다. pnpm이 Next의 선택 피어 의존성 `@playwright/test`를 위젯의 개발 의존성에서 찾아 `--prod` 설치에도 풀어 놓은 것이다. 셀프 리뷰 명세 축이 짚어 `deps-prod` 단계에서 그 세 폴더를 지웠고(`rm -rf .../.pnpm/@playwright+test@* playwright@* playwright-core@*`), 단독 배포 e2e 사례 (1)이 이미지에 그 폴더가 없다는 것을 본다. Next 쪽의 링크는 끊긴 채 남지만 위젯은 정상으로 선다(e2e가 healthy와 값을 받은 줄로 확인).
- **뜬 직후 메모리.** `docker stats`로 73.6~75.5MiB. 명세의 프로브 최고치는 77.7~96.2MiB였다. 배포 안내에는 손으로 잰 값에 맞춰 "75MiB 안팎"으로 적었다(처음에는 프로브 최고치를 섞어 90MiB로 적었다가, 셀프 리뷰가 잰 값과 어긋난다고 짚어 고쳤다. 오래 띄운 메모리는 재지 않았다).
- **안내의 명령으로 다시 띄우기.** 처음에는 위젯만 다시 띄우는 사례였고 1478ms·1776ms(응답 못 한 구간 108ms·112ms)였다. 셀프 리뷰 명세 축이 배포 안내의 명령(`docker compose restart serve widget portal`)과 사례가 다르다고 짚어 사례를 그 명령으로 바꿨다. 바꾼 뒤 사례를 다섯 번 돌려 e2e가 찍은 줄을 손으로 봤다(`pnpm -C web/packages/e2e-standalone exec playwright test`). 새 값까지 1569ms, 6420ms, 5392ms, 1937ms, 7881ms이고 프록시가 위젯에 응답하지 못한 구간은 0ms, 5512ms, 4519ms, 1232ms, 6308ms였다(셋째만 그 사례 홀로이고 나머지는 e2e 전체 안이다. 넷째는 `origin/dev`를 한 번 합친 뒤, 다섯째는 한 번 더 합친 뒤이고 그때는 web 검증과 pytest가 같은 PC에서 함께 돌았다). 갈리는 까닭은 가르지 않았다. 배포 안내의 문장은 이 범위로 적었다("1.6초에서 7.9초", "0초에서 6.3초").
- **단독 배포 e2e.** `pnpm -C web/packages/e2e-standalone exec playwright test`: 19개 통과(15 + 새 사례 4), 3.3분(201초, 이미지 넷 짓기 포함, 캐시가 따뜻하다). 첫 실행은 18개 통과였고 허용 출처 사례가 실패했다. 응답 대기(`page.waitForResponse`)가 90초 시간 초과였다. 두 번째 페이지가 같은 `/widget` 주소를 브라우저 캐시에서 받아 응답이 없었던 것으로 본다(어림이다. 캐시를 끄고 대조하지는 않았다). 응답 대기를 걷고 틀의 주소 목록(`chrome-error://chromewebdata/`)을 `expect.poll`로 보게 고쳤고 응답 머리는 앞의 `request.get`으로 확인한다. 고친 뒤 전체가 초록이다.
- **배치를 내렸다 올리는 사례.** 22.3초(데이터베이스 볼륨이 남은 채). 찬 러너에서 처음 올리는 시간은 재지 못해 `UP_WAIT_SECONDS`는 420 그대로다. 첫 판을 내며 CI의 이 시간을 재 본 뒤에 줄인다(아래 "다음").
- **옛 compose로 한 번 띄우기.** 새 이미지를 옛 `compose.yaml`(읽기 전용 루트도 tmpfs도 없고 시작 유예가 300초)로 띄우니 섰다. 이미지 안의 `/run/agent-os-widget`이 앱 사용자 소유라서다. 그래서 PR 제목에 느낌표를 붙이지 않고 `docs/release-notes/upgrade/`에 원고를 싣지 않는다.

## 고친 것(검증 중 나온 실패)

- 타입 단언이 든 도우미(`as { requestChars?: unknown }`)를 `typeof`와 `in` 판정으로 바꿨다(원칙 III).
- eslint 둘(`no-unnecessary-template-expression`, `no-unnecessary-condition`)을 고쳤다. 뒤의 것은 반복 표지를 객체 속성(`sampling.active`)으로 바꿨다.
- 위 허용 출처 사례의 실패.

## 이야기 값

명세의 사용자 이야기 2(뜰 때의 메모리)는 74~76MiB(손으로 친 `docker stats`)로, 6(다시 띄워도 끊기는 시간이 몇 초)은 안내의 명령으로 다시 띄운 다섯 번에서 응답 불가 구간 0~6.3초와 새 값까지 1.6~7.9초(단독 배포 e2e가 찍은 줄)로 같은 PC에서 봤다. 위젯만 다시 띄우던 첫 사례의 0.1초 안팎은 안내의 명령이 아니라 쓰지 않는다. 15(네트워크 없이 서기), 16(이미지 크기), 17(끄는 시간)은 프로브가 잰 것으로 받친다. 이 실행에서는 크기(724MB)만 다시 봤고 나머지는 다시 재지 않았다. 네트워크 없이 서는지는 래퍼 없이 Next를 부르는 사례가 `--network none`으로 도는 것으로만 본다(그 사례는 서지 못하는 쪽을 본다).

## 확인한 것

이 세션이 돌린 명령의 결과다.

- `uv run ruff check .`, `uv run ruff format --check .`: 종료 0.
- `uv run python tools/run_checks.py`(첫 실행, 1058초): `check-ticket`, `check-notes`, `zizmor`, `lint-imports`, `check-instructions`, `check-type-escapes`, `pyright`, `pyright-linux`, `run-hooks` 통과. 빨간 것이 둘이었다. (1) `web-verify`가 `apps/widget/tools/runtime.ts`의 Prettier 서식에서 멈췄다. `prettier --write`로 고쳤다. (2) pytest 8,899개 중 `tests/test_plan_status.py` 하나가 빨갰다. 기능 계획에 `**끝:**` 줄을 더하고 티켓을 `done`으로 바꿨는데 `.scratch/plan.md`를 다시 만들지 않아서다. `uv run python tools/plan_table.py`를 쳐 고쳤고 그 시험을 홀로 돌려 통과했다.
- `pnpm -C web verify`(고친 뒤 다시 침, 종료 0): 171개 파일, 3,260개 통과, 1개 건너뜀.
- 위젯 e2e `pnpm -C web/apps/widget exec playwright test`: 22개 통과(1.7분). 위젯 테스트 페이지 e2e `pnpm -C web/apps/portal exec playwright test`: 41개 통과(55초).
- 실제 모델 e2e: `-m llm_widget` 1개 통과(157.58초, 토큰 합계 17,047(입력 16,785, 출력 262), 트레이스 2개, 모델 호출 4건), `-m llm_portal` 1개 통과(254.39초, 토큰 6,997(입력 6,925, 출력 72), 트레이스 1개, 모델 호출 2건).
- 단독 배포 e2e: 19개 통과, 3.3분(위 "잰 것"). 셀프 리뷰 반영 뒤(playwright 폴더 제거, 안내의 명령으로 재시작, 곧은 `UP_WAIT_SECONDS`) 전체를 다시 돌려 19개 통과(2.7분)였다. 이미지 안 폴더 단언은 처음 판이 Next 폴더 이름의 `@playwright+test` 글자에 걸려 한 번 빨갰고, 이름이 `playwright`·`@playwright`로 시작하는 폴더만 보게 고쳐 통과했다.
- 두 번째 `origin/dev` 합치기(PR #663 공유 토큰 걷기와 병합 PR 둘): 충돌 없이 합쳐졌다. 합친 뒤 안내 시험 58개 통과, 단독 배포 e2e 25개 통과(3.8분), `pnpm -C web verify` 종료 0.
- 첫 `origin/dev`(PR #651, 위젯 관리 서버) 합치기: 글자 충돌 셋(`.scratch/plan.md`는 `plan_table.py`로 다시 만들었고, `README.md`의 "4. 띄우기와 확인" 문단은 dev의 위젯 관리 서버 문장에 내 "뜰 때 빌드하지 않는다" 문장을 합쳤으며, `deployment.e2e.ts`는 dev의 위젯 관리 서버 사례와 내 사례 넷을 함께 두었다). 합친 뒤 안내 시험 58개 통과, 단독 배포 e2e 25개 통과(2.5분. dev 사례가 들어 19개에서 늘었다).
- 셀프 리뷰 반영 뒤 `pnpm -C web verify` 종료 0, `uv run pytest -q tests/tools/test_deploy_guide.py` 34개 통과, `uv run python tools/mutate.py --check .scratch/release-image/probes/deploy_guide_mutations.toml` 종료 0.
- 로컬 모델 시험(`llm_local`)은 돌리지 않았다. `operations.md` LLM 테스트의 범위 경로(`adapters/`, `core/loop.py`·`model.py`·`run.py`, `channel/`, `main.py`, 로컬 모델 시험 자신, `langchain-openai`·`openai`의 판)에 드는 변경 파일이 없다(`git diff --name-only HEAD`를 이 세션이 대조했다).
- 사진 비교(`pnpm -C web visual:widget`)는 돌리지 않았다. 위젯의 화면 코드(`apps/widget`의 컴포넌트와 스타일)를 바꾸지 않았고 `tools/runtime.ts`는 값 파일을 쓰는 시작 길의 코드다. 이 판단은 어림이고 CI의 `visual` 잡이 확인한다.
- `git fetch origin` 뒤 `origin/dev`는 `4757745`로 이 브랜치의 기준과 같은 커밋이다(합칠 것이 없다). `sibling_overlap`은 번호 겹침 없음(형제의 가장 높은 헌법 판 3.1.11, 이 브랜치는 판을 올리지 않았다). 같은 파일을 고치는 열린 PR이 있다(PR #651과 #663이 `deploy/standalone/README.md`, `compose.yaml`, `test_deploy_guide.py`, `deployment.e2e.ts`, `env.ts`를 고친다). 나중에 병합하는 쪽이 글자 충돌을 푼다.

## 회고

후보 여섯을 냈고 승인 셋, 기각 셋, 넘김 없음이다. 승인 셋은 모두 이미 열린 항목에 회차를 더한 것이라 이 세션에서 반영한 것은 없다(그래서 티켓에 `회고 반영` 줄을 더하지 않았다).

**승인(회차로 센다).**

1. 인계에 실패한 뒤에도 `hook_handoff`가 단계 경계마다 계기를 다시 넣었다. 사건: `인계 못함 셀프 리뷰 직전`을 적은 뒤 계기가 여섯 번쯤 다시 와서 그때마다 `handoff.md`를 읽어 넘기지 않는다고 판정했다. 층: 이미 `handoff.md`의 "`인계 못함` 줄이 있다" 판정이 있고, 훅이 그 줄을 보고 계기를 건너뛰게 하는 것이 처방이다. 간 자리: `.scratch/retro-queue/0518.md`에 14회차를 더했다(도구가 세는 승인 줄 수로는 21).
2. 인계 열기 호출을 자동 모드 분류기가 거부했다. 사건: `open_session.ps1`을 부른 호출이 "Unsanctioned Communication"으로 거부되어 제목을 되돌리고 이 세션에서 이었다(우회하지 않았다). 간 자리: `open-session-send-denied-despite-allow-rule.md`에 22회차를 더했다.
3. 서식 검사가 pre-commit의 느린 검사 뒤에서야 걸렸다. 사건: 셀프 리뷰 뒤에 고친 `deployment.e2e.ts`가 `prettier --check`에 걸려 한 바퀴를 더 돌렸다(`ruff format`은 설정에서 `parallel-checks` 앞에 있다). 층: 훅이 이미 있는 자리라 스테이지된 web 파일만 보는 값싼 훅을 앞에 두는 것이 가장 높은 층의 처방이다. 간 자리: `precommit-cheap-checks-after-slow.md`에 3회차를 더하고 그 항목의 "어디로"에 이 길을 덧붙였다.

**기각.**

4. `e2e-standalone`의 초록이 base가 dev인 PR에서는 건너뜀이라는 것. 에이전트의 실수가 아니라 이 세션이 `gh run view`로 찾아 "다음"에 적은 기존 설계이고, 첫 출시 PR이 처음 보여 준다.
5. 훅이 그 자리에서 막은 명령 셋(`cd web`, 72자를 넘긴 커밋 제목, `.env`에 닿는 Grep 글롭). 이미 있는 훅이 막거나 알렸다.
6. 운영 이미지에 playwright가 없다는 e2e 단언의 정규식이 Next의 폴더 이름까지 잡은 것. 사건 하나이고 그 시험을 쓰는 세션의 검증(`.pnpm` 목록을 직접 본 것)이 잡았다.

**만료.** 승인 줄의 가장 늦은 날짜가 2026-11-16 전인 여덟 항목(`0568`, `adr-section-citation-check`, `design-line-leaves-interview-questions`, `probe-delete-arg-guard-again`, `probe-pid-kill-guard-again`, `sibling-same-feature-folder-edit`, `spec-body-count-claim-again`, `ui-design-confirm-omits-artifact-only`)을 닫았다. 로컬 기준과 `--ref origin/dev` 기준의 두 출력에 모두 있던 것이다.

## 다음

- **이 PR의 `e2e-standalone` 초록은 건너뜀이다.** 그 잡은 main 푸시와 base가 main인 PR에서만 시험을 돌리고(`ci.yml`의 첫 단계 조건), 이 PR(base dev)에서는 잡 전체가 4초(2026-11-30 02:06:35~02:06:39 UTC)에 끝나 어느 단계도 실제로 돌지 않았다(`gh run view 46338813235 --json jobs`의 단계 시각이 모두 같은 초다). 그러니 CI가 위젯 이미지를 짓는 시간과 단독 배포 e2e 25개가 찬 러너에서 도는 시간은 첫 출시 PR(dev→main)이 처음 보여 준다. 그 PR에서 이 잡이 빨가면 이 티켓의 이미지·compose·e2e 사례를 먼저 의심한다(이 PC에서는 25개가 통과했다).
- **첫 판 내기 세션이 위젯 이미지를 짓는 시간을 적는다.** 이 기능이 든 첫 판을 내는 세션은 판 내기와 CI의 `e2e-standalone` 잡이 위젯 이미지를 짓는 데 걸린 시간을 그 일지에 적는다(명세 Further Notes "첫 판 내기에서 볼 것"). 이 세션의 34초는 캐시가 따뜻한 로컬 값이라 찬 러너의 값이 아니다. 그 잡의 `timeout-minutes: 20`이 찬 러너에서 모자라지 않는지와 `env.ts`의 `UP_WAIT_SECONDS`(420초)를 줄여도 되는지도 같은 자리에서 본다.
- **후속 후보(보류, PR 직전 리뷰에서): 위젯의 하드닝.** `tmpfs`에 `size=1m`을 주는 것(고치면 e2e의 `HostConfig.Tmpfs` 기대와 프로브 README의 옵션 문구도 함께 고친다)과 `cap_drop: [ALL]`·`no-new-privileges`를 위젯에 거는 것이다. `prebuilt_start` 프로브는 두 옵션을 건 채로 잰 값이다.
- **후속 후보(보류, 02에서 넘어옴): `start.ts`.** `launch`의 `manifest === "fill"` 판정과 `LaunchSteps`의 다섯 단계 만들기, `next.config.ts`의 `ancestorsOf`와 `manifest.ts`의 `fillAncestors` 중복이다. 이 티켓은 `start.ts`를 만지지 않아 그대로 남는다.
- **deploy-package 행.** 계획 9행이 이 기능의 값을 이미 적어 두었고 이번 값(뜬 직후 74~76MiB)과 어긋나지 않아(그 행은 명세 프로브의 시작 0.60~1.96초와 최고치 77.7~96.2MiB를 근거로 적었다) 고치지 않았다. 5행의 "위젯은 뜰 때마다 빌드하며 1.6GiB 가까운 메모리를 쓰므로"는 그 행의 설계 인터뷰가 9행을 보고 고친다.

## 셀프 리뷰(`/code-review`, 고정점 `origin/dev`)

표준 축(sonnet·high)과 명세 축을 나란히 돌렸다. 아래는 반영한 결과다.

- **고친 것.** (1) 값 파일 쓰기의 링크 따라가기 상한이 경계에서 하나 모자랐다. 상한 번째 링크의 끝이 보통 파일이어도 오류로 끝났다. 반복을 `hops <= MAX_LINK_HOPS`로 고치고 `MAX_LINK_HOPS`를 내보내 경계 사례 둘(상한 길이의 사슬은 찾고, 하나 더 긴 사슬은 오류)을 더했다. (2) 배포 안내의 재시작 문장이 안내의 명령과 달랐다. 사례를 안내의 명령(`restart serve widget portal`)으로 바꾸고 표본 추출기를 `finally`에서 멈추게 했으며 문장을 세 번의 범위로 적었다. (3) 운영 이미지에 든 playwright 약 20MB를 `deps-prod`에서 지우고 e2e가 없는 것을 본다. (4) 래퍼를 건너뛴 Next 사례가 종료 코드와 `ENOENT`와 경로를 단언하고 이름 준 컨테이너를 `finally`에서 지운다. (5) 메모리 문장을 손으로 잰 75MiB로 맞췄다. (6) Dockerfile 머리 주석의 "e2e가 본다"는 말을 사례가 실제로 보는 것(ENOENT 종료 1)에 맞췄다. (7) `UP_WAIT_SECONDS` 180 줄이기를 되돌렸다.
- **남긴 것.** `serveImage()` 도우미가 한 줄을 넘기는 Middle Man이라는 표준 축 Minor는 그대로 둔다(호출 지점 다섯이 이름으로 읽히고 이 티켓의 범위 밖이다). `realTarget` 상한 8은 고른 값이다.
- **다시 돌린 명령.** 위 "확인한 것"에 적었다. 커밋 직전의 손으로 치는 다섯(pytest, pyright, ruff, lint-imports, web)은 커밋의 pre-commit 결과로 갈음한다. 결과는 커밋 뒤 PR 본문에 적는다.

## PR 직전 리뷰(`coderabbit-review` 서브에이전트)

CodeRabbit CLI는 0건이었고(`Plan: Free`, 끝까지 돌았다), 서브에이전트가 코드와 기록을 직접 대조해 Critical·Major 없이 Minor 4와 Nit 3을 냈다. 합치기 커밋의 글자 충돌 해결 셋은 양쪽 부모와 대 보고 이상 없다고 했다.

- **고친 것.** (1) 릴리스 노트의 "2~7초"를 배포 안내의 범위와 같은 "1.6~6.4초"로 맞췄다(두 번째로 `origin/dev`를 합친 뒤 다섯째 값 7.9초가 나와 둘 다 "1.6~7.9초"로 넓혔다). (2) 릴리스 노트의 "메모리 1.6GiB를 따로 볼 필요가 없고"를 "뜰 때 빌드하느라 위젯이 쓰던 메모리 1.6GiB는 더 들지 않고(뜬 직후 75MiB 안팎이고 오래 띄운 뒤의 메모리는 재지 않았다)"로 고쳤다. (3) `runtime.ts`의 임시 파일을 지우는 `catch` 길을 지키는 시험을 더했다(값 파일의 자리가 폴더이면 이름 바꾸기가 실패한다). `rmSync` 줄을 빼 손으로 돌리니 그 시험 하나만 빨개졌고(`runtime.json.<pid>.tmp`가 남았다) 되돌린 뒤 20개가 통과했다.
- **남긴 것.** (a) 위젯의 `tmpfs`에 크기(`size=1m`)를 주는 것은 티켓이 옵션 문자열(`uid=10001,gid=10001,mode=0700`)을 정했고 e2e와 프로브가 그 문자열을 본다. 위젯이 쓰는 파일은 몇 KB 둘이라 이번에는 넣지 않고 후속 후보로 둔다. (b) 위젯에 `cap_drop: [ALL]`과 `no-new-privileges`가 없다. 프록시와 PostgreSQL만 쓰고 앱 서비스는 쓰지 않는 기존 관례와 같다. 후속 후보다. (c) 개발 모드에서 프로세스가 강제로 죽으면 `public/runtime.json.<pid>.tmp`가 남을 수 있다. 내용은 비밀이 아닌 같은 값이고 이미지에서는 닿지 않아 `.gitignore`는 건드리지 않았다. (d) 빌드에서 `.next/cache`를 지우고 뜰 때는 루트가 읽기 전용이다. 지금은 Next의 `fetch` 캐시와 이미지 최적화를 쓰지 않는다. `widget-login-state`가 위젯 쪽에서 설정을 `fetch`로 받으면 그 티켓이 볼 일이다.

## 인계(셀프 리뷰 직전)

컨텍스트가 인계 문턱(20만 토큰)을 넘은 채 `셀프 리뷰 직전` 경계에 와서 인계한다. 사용자의 새 말은 없었다(마지막 사용자 메시지는 "다시 시도해 주세요" 하나이고, 앞 실행이 끊긴 것을 이어 가라는 뜻으로 읽었다). 시작 프롬프트는 위 "사용자 프롬프트"와 같은 지시문이고 범위는 "PR과 병합까지"다. 이 세션의 제목은 `feature/03-prebuilt-widget-image-and-read-only-compose`였고 `... (인계함)`으로 바꾼다.

구현, 문서, 검증("확인한 것"), 티켓 체크박스(52행만 남김), 기능을 닫는 것(`**끝:**` 줄과 기능 단락)까지 마쳤고 **커밋하지 않았다**. 위 "다음" 절은 이 세션이 미리 쓴 초안이다. 새 세션이 병합 직전에 최종으로 고친다.

남은 일(새 세션).
1. 셀프 리뷰 `/code-review`(고정점 `origin/dev`, 이 세션이 본 `origin/dev`는 `4757745`)와 Critical·Major 반영. 아래 "밀 주장"을 두 브리프에 올린다.
2. 커밋 직전의 `git branch --show-current`와 `uv run python tools/sibling_overlap.py`, 커밋(`git commit -F` 파일, 끝에 `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`). pre-commit 러너는 18분쯤 걸리므로(첫 실행 1058초) 백그라운드로 돌리고 끝 알림을 기다린다.
3. 티켓 `.scratch/widget-runtime-values/issues/03-prebuilt-widget-image-and-read-only-compose.md`의 52행(기능의 마지막 티켓) 체크박스가 남았다. 병합 직전에 `git fetch origin` 뒤 기준 브랜치를 합치고 저장소 상태 시험(`test_이_저장소의_…`)을 돌린 뒤 채운다. 끝 줄과 기능 단락은 이미 이 브랜치에 있다.
4. 푸시 전에 `git fetch origin`으로 기준을 본다. 열린 PR #651과 #663이 같은 파일(`deploy/standalone/README.md`, `compose.yaml`, `tests/tools/test_deploy_guide.py`, `web/packages/e2e-standalone/e2e/deployment.e2e.ts`, `env.ts`)을 고친다. 먼저 병합되면 기준을 합칠 때 글자 충돌을 푼다. 병합 커밋 메시지의 타입은 `chore:`다(대기열 `merge-commit-message-type-rejected`).
5. PR(제목 접두 `feat:`, 느낌표 없음. 새 이미지가 옛 `compose.yaml`로도 선 것을 위 "잰 것"에 적었다). 본문 끝에 `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. 그 뒤 `get_status`와 필요하면 `bind_pr`, `merge.md` 2(봇 회차), 병합("워크트리에서 병합할 때"), 일지의 `## 다음` 최종본, 회고(`retro`)다.
6. 이 PR의 CI에서 `tests/tools/test_rerun_runner.py::test_파일럿에서는_인계로_멈추지_않는다`가 또 빨가면 새 사례로 일지에 적는다(지시문의 인계). 이 세션의 전체 pytest 8,899개에서는 그 시험이 통과했다.

밀 주장(PR 본문과 리뷰에 올릴, 이 세션이 새로 쓴 사실 문장. 근거의 종류는 위 "잰 것"의 첫 문단).
- `deploy/standalone/README.md`: "재 본 PC에서 뜬 직후 위젯이 쓴 메모리는 75MiB 안팎이었습니다"(손으로 친 `docker stats` 73.6~75.5MiB). "위의 명령을 치고 프록시를 거쳐 새 값이 나가기까지 다섯 번 재어 1.6초에서 7.9초가 걸렸고, 그동안 프록시에서 위젯이 응답하지 않은 구간은 0초에서 6.3초였습니다"(e2e가 찍은 1569·6420·5392·1937·7881ms와 0·5512·4519·1232·6308ms).
- `web/packages/e2e-standalone/e2e/env.ts`의 "이 PC에서 잰 것은 데이터베이스 볼륨이 남은 채 배치를 내렸다 올리는 사례 전체의 22초(2026-11-28)뿐이다"(e2e 출력 22.3초).
- `docs/release-notes/features/widget-runtime-values.md`의 "몇 초 안에(재 본 PC에서 1.6~7.9초) 새 값을 따르고", "뜬 직후 75MiB 안팎이고 오래 띄운 뒤의 메모리는 재지 않았다".
- `deploy/images/widget.Dockerfile`의 `deps-prod` 주석("pnpm이 Next의 선택 피어 의존성 `@playwright/test`를 위젯의 개발 의존성에서 찾아 운영 설치에도 풀어 놓는다", "playwright와 그 코어(약 20MB)"). 이 세션이 이미지 안에서 `ls`와 `du`로 손으로 본 것이다. 이 풀이의 원인(위젯의 개발 의존성에서 찾는다는 것)은 pnpm의 동작을 읽은 어림이고 껐을 때의 대조는 하지 않았다.
- `deploy/images/widget.Dockerfile`의 주석(링크 두 개와 폴더 소유·권한, 래퍼를 건너뛰면 Next가 ENOENT로 종료 코드 1이 된다는 것은 이 세션이 래퍼 없이 Next를 부르는 e2e 사례와 이미지를 손으로 지어 본 것으로 봤다).
- `web/apps/widget/tools/runtime.ts`의 머리 주석("폴더당 서비스 하나가 전제"). `realTarget`의 따라가는 횟수 상한 8은 이 세션이 고른 값이고 근거 측정은 없다.
- release-image 프로브 둘의 주석("번들이 더는 사이트 파일을 읽지 않아 재던 값이 옛 기록과 같지 않다". 프로브를 다시 돌려 새 값을 재지는 않았다).
- 이 세션이 돌리지 않은 것: 사진 비교(`pnpm -C web visual:widget`, 판단은 위 "확인한 것"), 로컬 모델 시험(범위 밖), CI의 `e2e-standalone` 잡(찬 러너의 이미지 짓는 시간).

- 이 세션의 제목을 `feature/03-prebuilt-widget-image-and-read-only-compose (인계함)`으로 바꾼다(바꾸기 전 제목은 `feature/03-prebuilt-widget-image-and-read-only-compose`).
- 백그라운드로 도는 작업은 없다(검증이 모두 끝났다). `git worktree unlock`으로 이 워크트리의 잠금을 푼다.
- 경계는 `셀프 리뷰 직전`이다. 일지 경로는 `docs/journal/2026-11-28-1414-prebuilt-widget-image-and-read-only-compose.md`다.
- open-session을 부른다 2026-11-29T23:43Z
- 인계 못함 셀프 리뷰 직전: open-session의 스크립트 호출을 자동 모드 권한 분류기가 거부했다(사유 Unsanctioned Communication). 제목은 되돌렸고 이 세션이 셀프 리뷰부터 잇는다. 위 "인계(셀프 리뷰 직전)" 절의 남은 일 1~6은 이 세션이 한다.
