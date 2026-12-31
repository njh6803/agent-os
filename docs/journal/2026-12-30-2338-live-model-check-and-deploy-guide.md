# 일지: 로그인한 사람의 질문에 실제 모델이 답하는 것을 확인하고 배포 안내를 쓴다 (portal-login 09)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 만든 것이고 앱은 "사용자 입력이 아니다"라고 표시했다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/portal-login/issues/09-live-model-check-and-deploy-guide.md
>
> 다음 작업: .scratch/portal-login/issues/09-live-model-check-and-deploy-guide.md. 로그인한 사람의 질문에 실제 모델이 답하는 것을 확인하고 배포 안내를 쓴다
> 다음 단계: 구현
> 어디서: 새 세션
> 시작 프롬프트: /implement .scratch/portal-login/issues/09-live-model-check-and-deploy-guide.md
> 브랜치: feature/09-live-model-check-and-deploy-guide
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-30-0901-logout-at-the-login-server-too.md의 "다음"
> 이어받을 상태: 없음
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지

인계로 연 세션의 첫 메시지(next-session 지시문). 첫 줄의 `implement` 안내는 위와 같아 줄였고, 앱은 "사용자 입력이 아니다"라고 표시했다.

> 다음 작업: .scratch/portal-login/issues/09-live-model-check-and-deploy-guide.md. 로그인한 사람의 질문에 실제 모델이 답하는 것을 확인하고 배포 안내를 쓴다. 구현은 끝났고 PR부터 남았다
> 이어받을 상태: 인계: 커밋 뒤. 티켓은 이미 done이고 구현, 셀프 리뷰, 검증, 푸시가 끝났다. implement 스킬의 시작 단계(티켓을 in-progress로 바꾸기, 구현)는 다시 밟지 않는다. 남은 것은 PR 열기(base dev), next-session merge.md 2(봇 회차), 일지의 회고와 "다음", 병합, 뒷정리, 다음 작업 정하기다. 병합은 사용자에게 먼저 묻는다. 일이 끝나거나 막히면 session_01HXNnb3h4VbnV21RvkH6Bzr 에 결과를 한 줄 보낸다.
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 한 일

- 실제 모델 e2e(`web/apps/portal/e2e/calc.llm.ts`)에 로그인 모드 사이트(`gated`)의 사례를 더했다. 그 사이트가 계산 에이전트를 열게 `sites.ts`에 `usesLlmAgent` 표시를 더하고 `stack.ts`의 `agentOf`가 그것을 본다. 로그인 단추를 누르는 단계는 `e2e/login-steps.ts`로 옮겨 `login.e2e.ts`와 함께 쓴다.
- `tests/test_portal_llm.py`는 사례마다 화면의 글과 그 실행의 출력을 요청 문장으로 짝짓는다. 모델 없이 그 짝짓기를 보는 시험 여섯을 먼저 써 빨강(`NameError`)을 봤다.
- 배포 안내(`deploy/standalone/README.md`)에 로그인 서버에 닿는지 보는 명령, 사설 인증 기관, 이름 보이기, 새 창의 실패 글, 모든 로그인 끝내기, 신원 확인 방식을 바꿀 때를 더했다.
- 기능 단락 `docs/release-notes/features/portal-login.md`를 쓰고, 앞 기능의 원고 두 문장을 걷고(정식 판 `v0.1.0`은 원격 태그에 없다), 루트 `README.md`의 위젯 테스트 페이지 설명을 맞췄다. 기능 계획에 `**끝:** 2026-12-30`을 적고 판을 내지 않기를 권하는 구간의 문단을 걷은 뒤 `tools/plan_table.py`를 돌렸다.

## 본 것

- `-m llm_portal`(실행): `1 passed, 6 deselected in 48.80s`. LLM 토큰 합계 13,994(입력 13,850, 출력 144), 트레이스 2개, 모델 호출 4건. 컨테이너에 `mcp-server-everything` 2.3.0을 전역에 깔았다. 키는 `AGENT_OS_ANTHROPIC_KEY`에서 옮겨 담았다.
- 새 로그인 사례는 기능이 선 뒤에 써 빨강을 본 적이 없어 변이 둘(`.scratch/portal-login/probes/llm_login_mutations.toml`)로 봤다. 식별자 주장 대신 `sub`를 쓰는 변이와 `gated`의 `usesLlmAgent`(돌릴 때의 이름은 `llmAgent`)를 지우는 변이가 모두 빨강이고 표지도 맞았다(실행). 기준선은 초록이었다. 첫 판은 표의 꼴(`[[mutation.edit]]`)이 틀려 아무것도 쓰지 않고 2로 끝났다.
- 계약 파일: 티켓 01~08의 커밋 여덟이 바꾼 파일 115개에 `src/agent_os/sdk/`, 루트 `openapi.json`, `widget-admin/openapi.json`, `web/apps/widget/EMBED.md`가 없다(실행, `git log --grep="(portal-login 0"`). 처음 조회는 얕은 복제(50커밋)라 `git fetch --unshallow` 뒤에 다시 봤다.

### 사설 인증 기관의 예시를 묶음에 얹어 본 것

- 위젯 테스트 페이지 이미지를 마지막 커밋의 깨끗한 사본(`git archive HEAD`)에서 지었다. 클라우드 컨테이너의 도커 빌드는 프록시 인증서를 믿지 않아, 저장소 밖의 임시 Dockerfile에 `ca-bundle.crt`를 더하고 끝에서 `NODE_EXTRA_CA_CERTS`를 비웠다. 저장소의 Dockerfile은 고치지 않았다. 그래서 이 이미지는 커밋한 Dockerfile 그대로의 이미지가 아니다.
- 단독 배포 묶음의 사본에서 `portal` 서비스만 띄우고(`--no-deps`), 사설 인증 기관이 서명한 인증서를 쓰는 시험용 https 서버를 같은 네트워크에 뒀다. 안내의 확인 명령이 override 없이 `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, 안내의 `compose.override.yaml`을 얹으면 `200`이었고, `AGENT_OS_CONTAINER_NETWORK=1`도 그대로 합쳐졌다(실행). 읽히지 않는 인증서 파일은 `Warning: Ignoring extra certs from ... Permission denied`를 남기고 다시 `UNABLE_TO_VERIFY_LEAF_SIGNATURE`였다.
- 안내의 표에 적은 코드도 같은 컨테이너에서 봤다: `ENOTFOUND`, `ECONNREFUSED`, `UND_ERR_CONNECT_TIMEOUT`(연결만 받고 답하지 않는 서버), `DEPTH_ZERO_SELF_SIGNED_CERT`, `ERR_TLS_CERT_ALTNAME_INVALID`. 처음에 답이 없는 주소(`10.255.255.1`)로 본 것은 클라우드의 프록시가 가로채 `SELF_SIGNED_CERT_IN_CHAIN`이 났다.
- 키를 덮어쓰는 명령(이미 `root:10001 640`인 파일)은 소유와 권한이 그대로였다.
- **자동 모드의 거부 하나.** 첫 스크립트가 묶음 사본에 값을 담은 `.env`를 만들려다 사용자 거부 규칙에 막혔다. 우회하지 않고 `.env`를 만들지 않는 방식(같은 값을 셸 환경 변수로 줌)으로 바꿨다.

## 헌법의 설명 (제안만 하고 고치지 않았다)

`docs/constitution/operations.md` LLM 테스트의 `llm_portal` 설명은 익명 사례 하나만 적는다. 틀리지는 않았고 로그인 사례가 빠졌다. 헌법 개정은 ADR과 사용자 승인이 필요하고 에이전트는 제안만 하므로(원칙의 거버넌스) 이 브랜치에서 고치지 않았다. 처음에 고쳤다가 `tools/sibling_overlap.py`가 판 번호를 올리지 않았다고 알려 걷어 냈다. 제안하는 문장은 아래다.

> 그다음 사례 둘을 돈다. 하나는 첫 사이트(익명)의 것이고, 다른 하나는 로그인 모드 사이트에서 로그인하기 전에 입력창이 없는 것을 보고 시험용 가짜 로그인 서버로 로그인한 뒤의 요청과 실행 주체 `<사이트의 발급자>|<식별자>`를 본다.

## 셀프 리뷰

`/code-review`, 고정점 `f7bcd47c`(`origin/dev`), 커밋 0, 파일 13, 미추적 3. 표준 축(sonnet·high) Major 1·Minor 6·Nit 5, 명세 축 Major 1·Minor 3·Nit 5. 두 축의 Major는 같은 자리다.

**고친 것**

- Major: 배포 안내의 "돌아온 창이 응답하지 않는다" 줄이 `portal`만 닿지 못하는 경우를 방화벽·인증서로 들었다. 그 창까지 왔으면 설정 문서는 이미 받았으므로 확인 명령이 `200`을 찍어 운영자가 막힌다. 토큰 끝점과 공개 키 주소를 찍는 명령과 절을 새로 더했다.
- 안내의 좁은 닫힌 주장: "로그인 서버가 받아들이지 않았다"(`error`가 붙은 모든 답), 거절의 셋째 까닭(안전하지 않은 큰 정수), "설정이 바뀌었다"의 확인할 칸, "로그아웃할 로그인을 찾지 못했다"의 원인, 모든 로그인을 끝낸 뒤의 화면(로그인해 있던 화면만), 설정 문서를 기억하는 때(쓸 수 있는 문서만).
- 확인 명령이 리다이렉트를 따라가 `portal`과 달랐다. `{redirect:'manual'}`을 넣고 3으로 시작하는 번호의 줄을 더했다. 두 명령을 안내에서 뽑아 그대로 컨테이너에서 돌려 `200`·`302`와 두 끝점을 봤다(실행).
- 모든 로그인을 끝내는 절차: 바꿀 `pem`을 `kid`가 아니라 지금의 공개 키로 고르게 했다(다른 서명자가 같은 `kid`를 쓰면 함께 바뀐다).
- 화면 라벨("로그인 서버에 요청할 정보 (Scopes)", "나머지 설정"), 로그아웃 창 본문 글을 글자 그대로, 인증서 경고가 나는 자리, 오타 하나.
- 루트 `README.md`의 끊긴 문장과 끝점 목록, `login.e2e.ts`에 남은 주석, `sites.ts`의 표시 이름(`llmAgent` → `usesLlmAgent`, `stack.ts`의 에이전트 이름과 가른다), 프로브 README의 표에 새 변이 표의 줄.

**남긴 것**

- Minor(중복 코드): `tests/test_portal_llm.py`의 짝짓기가 `tests/test_widget_llm.py`와 거의 같다. 그 파일의 머리 독스트링이 같은 코드를 따로 두었다고 적고(위젯 쪽 변이 표가 그 글자를 겨눈다), 공용 모듈로 빼는 일은 이 티켓의 요구가 아니다.
- 명세 축의 "정식 판의 노트를 지어 두 문장이 없는 것을 본다"는 커밋 뒤에 한다(아래 검사).
- 명세 축의 "티켓을 같은 커밋에서 `done`으로"는 `implement` 스킬대로 pre-commit이 지난 다음 커밋에서 끝 줄·기능 단락과 함께 한다.

## 검사

- 커밋 전: `ruff check` 0, `ruff format` 위반 하나를 고치고 0, `pyright` 0, `tests/test_portal_llm.py` 6 통과, `pnpm -C web lint`·`typecheck`·`format` 0(실행).
- 위젯 테스트 페이지 e2e(실행, 셀프 리뷰 반영 전 트리): 81 통과.
- 첫 커밋의 pre-commit은 빨갰다(실행). pytest 1 실패·11,453 통과(`test_안내가_적은_소유의_그룹은…`가 `sudo chmod 640`이 2번이어야 하는데 3번)와 변이 표 원문 확인 1(`deploy_guide_mutations.toml`의 `sudo chown` 줄이 2번). 새 "모든 로그인 끝내기" 절이 3-3의 소유·권한 명령을 되풀이한 탓이다. 시험은 고치지 않고 안내를 고쳤다. 새 절은 그 두 명령을 빼고 덮어쓴 파일의 소유와 권한이 남는 것을 적었다(`sudo openssl genpkey`로 덮어써도 `root:10001 640`이 그대로인 것을 실행으로 봤다).
- 첫 커밋(`2fcf2a52`)의 pre-commit은 통과했다(실행).
- 반영 뒤의 코드로 다시 돌린 것(실행): 위젯 테스트 페이지 e2e 81 통과, `-m llm_portal` `1 passed, 6 deselected in 52.03s`(LLM 토큰 합계 13,994(입력 13,850, 출력 144), 트레이스 2개, 모델 호출 4건).
- 단독 배포 e2e: 42 통과(실행, `2fcf2a52`). 이미지 여섯은 `git archive HEAD`의 사본에서, 각 `FROM` 뒤에 프록시 인증서를 `ARG`로 더한 임시 Dockerfile로 지었다(최종 이미지의 환경에는 남지 않는다). 저장소의 Dockerfile 그대로의 이미지는 아니다.
- `llm_local`은 돌리지 않았다. 이 변경은 `tests/`, `web/apps/portal/e2e/`, 문서라 `docs/constitution/operations.md`의 병합 조건 범위에 들지 않는다.
- `tools/release.py notes --number 0.1.0 --head HEAD`로 정식 판의 노트를 지어, 두 문장("아직 되지 않는다", "뒤의 판부터 됩니다")이 0건이고 portal-login-admin의 단락이 실린 것을 봤다(실행).

## PR 직전 리뷰

이 컨테이너에 CodeRabbit CLI 가 없어(`coderabbit: command not found`, 실행) 대체 둘을 `origin/dev...HEAD`(커밋 3)에 돌렸다.

- `/security-review`: 지적 0건(서브에이전트가 diff 를 읽은 판정이고 아무것도 돌리지 않았다). 제품 코드(`src/`, 앱과 서버 코드, `compose.yaml`, Dockerfile, 워크플로)는 바뀌지 않았고, 배포 안내의 새 명령과 `compose.override.yaml` 예시에서 비밀을 드러내거나 TLS 검증을 약하게 하는 것을 찾지 못했다. `tests/test_portal_llm.py`는 시험 코드라 줄 단위로 보지 않았다.
- `bug-perf-review`: 유효 2건(Major 1, Minor 1). 코드와 시험에는 지적이 없었다. 둘 다 고쳤다.
  - Major: 배포 안내의 사설 인증 기관 절에서 `portal/login-ca.pem`만 고치고 `docker compose up -d --wait`를 다시 치면 `portal`이 다시 뜨지 않는데, 확인 명령은 새 node 프로세스라 `200`을 찍을 수 있다. 작은 compose 프로젝트(`node:24-slim`, 디렉터리 bind mount)에서 파일을 바꾼 뒤 `up -d`는 컨테이너 ID가 그대로였고 `--force-recreate portal`은 새 ID였다(손으로 봤다, Docker Compose 5.8.1). 3번의 명령을 `docker compose up -d --wait --force-recreate portal`로 바꾸고 까닭을 적었다. 고친 명령을 안내의 묶음에 다시 얹어 보지는 않았다.
  - Minor: 확인 명령 표의 "`CERT`가 든 글" 줄이 만료된 인증서까지 사설 인증 기관 절로 보냈다. 유효 기간을 벗어난 인증서를 만들어 Node 24.24.0에서 `CERT_HAS_EXPIRED`와 `CERT_NOT_YET_VALID`가 찍히는 것을 보고 줄을 더했다(스크래치 스크립트를 돌려 봤다).
- 반영 뒤 `tests/tools/test_deploy_guide.py`와 `test_repo_docs.py`가 통과했다(실행). 단독 배포 e2e는 다시 돌리지 않았다. 고친 것은 안내의 글이고, 그 e2e가 글을 읽는 두 곳(`files.test.ts`의 고지 줄과 고지 전문)은 손대지 않았다(코드를 읽었다).

## 봇 회차 (PR #857)

PR 을 연 세션은 제목이 같은 `feature/09-live-model-check-and-deploy-guide`이고, 인계로 `커밋 뒤`를 넘겨받았다. `PR 연 뒤`의 인계 계기는 `get_session`의 `lineage`가 `depth` 7, `limit` 8 이라 넘기지 않았다(`handoff.md`의 클라우드 조건).

첫 회차(`f7e02c4e`). CodeRabbit Minor 2, claude-review Minor 2, Critical·Major 0.

- CodeRabbit 둘은 고쳤다. 돌아온 창이 응답하지 않을 때에도 `portal`이 그 사이에 다시 떴으면 설정 문서를 다시 받는다(`oidc.ts`의 `matchingMetadata`를 읽었다). 서명 키를 바꾼 뒤 열린 위젯은 창으로 돌아오거나 질문을 보낼 때 바뀐다(`useTokenWatch.ts`와 `drivers.ts`의 401 처리를 읽었다). 둘 다 화면에서 재현해 보지는 않았다.
- claude-review 의 중복 코드(`tests/test_portal_llm.py`와 `tests/test_widget_llm.py`의 짝짓기)는 남겼다. 티켓의 요구가 아니고 위젯 쪽 변이 표가 그 글자를 겨눈다. 아래 "다음"에 적었다.
- claude-review 의 `operations.md` `llm_portal` 설명은 위 "헌법의 설명"의 제안 그대로이고 사용자 승인이 필요하다. 병합을 물을 때 함께 묻는다.

CI: `e2e-widget-admin`이 한 번 실패했다(`walkthrough.e2e.ts` 6단계, 위젯 테스트 페이지의 위젯 제목 `끝까지 간 위젯`이 5초 안에 서지 않았다. 12 통과 1 실패, 잡 로그를 읽었다). 이 PR 은 `widget-admin-ui`, `e2e-stack`, 서버 코드를 바꾸지 않았다(`git diff --stat`). 실패한 `ci` 실행을 훑어 같은 시험의 앞 실패를 찾지 못했다(API 로 셋 쪽의 실패 실행을 받아 가장 새 80개의 잡을 본 스크립트를 돌렸다). 원인은 가르지 못했다. 따로 다시 돌리지 않았고 다음 푸시의 CI 가 다시 돈다. 같은 시험이 또 빨가면 diagnosing-bugs 로 간다.

## 회고

후보 8. 승인 4(모두 열린 항목에 회차를 더했다), 기각 2, 넘김 1, 일지에만 1. 만료할 항목은 없다(`tools/queue_open_rows.py`를 돌렸다).

- 승인(열린 항목의 회차): 클론에 `origin/HEAD`가 없어 `/security-review` 앞에서 `git remote set-head origin dev`를 손으로 쳤다. `cloud-session-clone-has-no-origin-head` 28회차.
- 승인(회차): 클라우드의 도커 빌드가 프록시 인증서를 믿지 않아 저장소 밖의 임시 Dockerfile 로 이미지 여섯을 지었다. 이번에는 `ARG`로 더해 최종 이미지의 환경에 남지 않았다. `standalone-e2e-cloud-build-needs-proxy-ca` 7회차.
- 승인(회차): 화면 코드가 아닌 `web/apps/portal/e2e/` 편집에 디자인 시스템 웹 편집 확인 알림이 떴다. `web-edit-hook-flags-server-code-again` 7회차.
- 승인(회차): 넘길 깊이가 없는 세션에 인계 계기가 `PR 연 뒤`에도 왔다. `handoff-trigger-repeats-at-depth-limit` 2회차.
- 기각: 배포 안내가 3-3 의 명령을 되풀이해 첫 커밋의 pre-commit 이 빨갰다. 있던 시험과 변이 표 원문 확인이 그 자리에서 막았다.
- 기각: 리뷰가 안내의 사실 오류 넷(`bug-perf-review` 2, CodeRabbit 2)을 잡았다. 리뷰가 제 몫을 했고 검사로 옮길 꼴이 아니다.
- 넘김: `operations.md`의 `llm_portal` 설명에 로그인 사례를 넣는 것(헌법).
- 일지에만: `walkthrough.e2e.ts`의 CI 실패 한 번. 원인을 가르지 못해 `0306`의 갈래(부하에서 빨간 시간 시험)인지는 어림이다.

### 선택 화면의 답 (2026-12-30 23:04 UTC 무렵)

둘째 회차 뒤에 병합, 출시 PR, 헌법 문장을 한 화면에서 물었다. 그 전에 중재 세션(`session_01HXNnb6bSz8uZ1y3GkiEVCV`)이 "병합을 묻지 말고 진행하라"는 사용자의 말을 옮겨 왔다. 다른 세션이 옮긴 말은 승인으로 치지 않아 직접 물었다. 질문과 답의 라벨, 그 설명은 아래 그대로다.

> 질문 1: PR #857(…)을 dev 브랜치에 병합할까요?
> 답: "dev에 병합 (추천)" — 커밋 하나로 합쳐(squash) dev에 넣습니다. 중재 세션이 '묻지 말고 병합'이라는 말씀을 전해 왔지만, 다른 세션이 옮긴 말이라 직접 여쭙니다.
>
> 질문 2: …이 세션에서 출시 PR까지 이어 갈까요?
> 답: "이번에는 병합까지만" — 출시 PR은 열지 않고, dev 병합과 다음 작업 세션 열기까지만 합니다.
>
> 질문 3: …'로그인한 뒤 묻는 사례'가 더해졌는데, 설명에도 넣을까요?
> 답: "다음 정리 작업에서 넣기 (추천)" — 이 PR은 그대로 두고, 다음 하네스 정리 작업에서 결정 기록과 함께 문장을 더합니다.

넘김 하나(`operations.md`의 설명)는 승인으로 바뀌어 대기열 `constitution-llm-portal-login-case`에 적었다(사용자 승인).

## 회고에서 볼 것

- 클라우드의 도커 빌드가 프록시 인증서를 믿지 않아, 이번에도 저장소 밖의 임시 Dockerfile로 이미지 여섯을 지었다(대기열 `standalone-e2e-cloud-build-needs-proxy-ca`). 이번에는 `ARG`로 더해 최종 이미지의 환경에 남지 않았다.
- 화면 코드가 아니라 e2e 파일(`web/apps/portal/e2e/`)을 고쳤는데 디자인 시스템 웹 편집 확인 알림이 떴다. 화면을 고치지 않아 `/sync-design-system 확인`은 돌리지 않았다(대기열 `web-edit-hook-flags-server-code-again`과 같은 일로 본다).
- 배포 안내에 3-3의 명령을 되풀이한 새 절이 안내 시험과 변이 표 원문을 깨 첫 커밋의 pre-commit(약 16분)이 한 번 헛돌았다. 셀프 리뷰 두 축은 이것을 내지 않았다.

## 인계 (커밋 뒤)

이 세션의 제목은 `feature/09-live-model-check-and-deploy-guide`다. 마감 커밋 뒤에 세션 컨텍스트가 인계 문턱을 넘었다는 계기를 받아 넘긴다(계기 문장의 값 609,290 토큰).

- 한 것: 커밋 `2fcf2a52`(시험과 배포 안내)와 `bc434333`(티켓 done, 끝 줄, 기능 단락), 그리고 이 일지의 커밋을 푸시했다. 검증은 위 "검사"에 있다.
- 남은 단계: PR 열기(base `dev`, `.github/PULL_REQUEST_TEMPLATE.md`), `next-session` `merge.md` 2(봇 회차), 일지의 회고와 "다음", 병합, 뒷정리, 다음 작업 정하기.
- PR 본문에 적을 것: 위 "헌법의 설명"의 제안은 사용자 승인이 필요해 이 PR에 없다. 이미지는 저장소의 Dockerfile 그대로가 아니다. 계약은 바뀌지 않는다.
- 병합은 사용자에게 먼저 묻는다.
- 답을 기다리는 질문은 없다. 사용자의 PC에는 붙어 있지 않았다. 새 세션이 이어서 쓸 스크래치패드 파일은 없다(이미지 짓기와 사설 인증 기관 확인의 스크립트는 다시 돌릴 일이 없다).

## 다음

1. PR #857 병합. 사용자가 선택 화면에서 승인했다(위 "선택 화면의 답").
2. 병합한 뒤의 결정표: main 을 dev 에 합칠 일은 없다(`git merge-base --is-ancestor origin/main origin/dev`가 0, 실행). 이 PR 이 portal-login 의 `**끝:**` 줄을 dev 에 올리므로 다음 줄은 출시 PR(`next-session` `release.md` "출시 PR")인데, 사용자가 이번에는 열지 않기로 했다. `deploy/release.toml`에 `candidate_for = "0.1.0"`이 있어 출시 후보이고, 다음에 열 때 승인 기록과 견주는 절차는 타지 않는다.
3. 다음 작업은 하네스 chore 배치다. portal-login 의 마지막 티켓이었고 대기열에 회차 5 이상인 열린 항목이 있다(`tools/queue_open_rows.py`를 돌렸다). 사용자가 승인한 `constitution-llm-portal-login-case`를 함께 넣는다.
4. 뒤로 넘긴 일: `tests/test_portal_llm.py`와 `tests/test_widget_llm.py`의 짝짓기 코드는 세 번째 사본이 생기면 공용 모듈로 뺀다(claude-review 의 권고). `operations.md`의 `llm_portal` 설명은 위 "헌법의 설명"의 제안이다.
5. 이 세션의 클라우드 계열은 `depth` 7, `limit` 8 이다. 여기서 연 세션은 `depth` 8 이 되어 다시 세션을 열 수 없다.

