# 단독 배포 안내의 위젯 관리 화면 로그인 차례 고침 (harness standalone-guide-widget-admin-login)

클라우드 세션. 브랜치 `chore/standalone-guide-widget-admin-login`, 워크트리 `.claude/worktrees/standalone-guide-widget-admin-login`, 기점 `77d9101d`. 티켓은 `.scratch/harness/issues/standalone-guide-widget-admin-login.md`.

## 사용자 프롬프트

> 사용자:
>
> ```
> `deploy/standalone/README.md` 의 위젯 관리 화면 안내를 고쳐 주세요.
>
> 관찰: "`https://<이름>:8444/`를 열어 운영자 계정으로 로그인합니다"처럼 8444 화면에서 로그인하라고 적은 곳이 둘 있습니다(사이트 등록 차례의 1번, 로그인 서버 등록 차례의 1번. `grep -n '8444/' deploy/standalone/README.md` 로 찾습니다). 8444에는 로그인 칸이 없습니다. 로그인하지 않은 브라우저에는 "로그인이 필요하다"와 "관리 화면에서 로그인" 단추가 뜨고, 로그인은 8443(관리 화면)에서 합니다. 통합 배포 안내의 프로브(`.scratch/deploy-package/probes/guide_real/`, 티켓 12의 브랜치 `feature/12-reference-deploy-guide`)에서 브라우저로 본 것입니다.
>
> 할 일: 두 문장을 화면에 실제로 뜨는 것에 맞게 고치고, `tests/tools/test_deploy_guide.py` 가 초록인지 봅니다. 이 파일은 단독 배포 묶음에 담기므로 `CLAUDE.md` 검증 명령 절의 단독 배포 e2e 조건을 봅니다.
> ```

> 사용자(첫 커밋을 지정 브랜치에 푸시한 뒤, 세션의 물음 "`chore/standalone-guide-widget-admin-login` 브랜치로도 푸시하고 `dev` 대상 PR을 열까요?"에):
>
> ```
> 응
> ```

> 사용자("PR 908의 CI와 리뷰를 지켜보며 지적을 반영할까요?"에):
>
> ```
> PR 908 지켜보기
> ```

> 사용자("PR 908을 dev에 병합할까요?"에):
>
> ```
> PR 908 병합하기
> ```

## 한 것

- 두 차례의 1번을, 관리 화면에서 로그인한 뒤 위젯 관리 화면을 여는 순서로 고쳤다.
- 프로브 브랜치는 원격에 없어 읽지 못했다. 화면의 글은 `LoginRequired.tsx`와 `OperatorScreen.tsx`를 읽고, 커밋된 사진 `templates-entryframe--signed-out-1280-light.png`를 열어 확인했다. 실제 배치의 8444 화면을 브라우저로 따라 밟지는 않았다.
- 검사(커밋 전): `tests/tools/test_deploy_guide.py` 113개 통과, `web/packages/e2e-standalone/e2e/files.test.ts`(안내를 읽는 vitest) 10개 통과, 단독 배포 e2e 42개 통과.
- 커밋 `e9070330`의 pre-commit은 전체 검사를 돌아 통과했다(pytest와 web-verify 포함, 커밋 출력으로 봤다).

## 단독 배포 e2e를 클라우드에서 돌린 길

그냥 돌리면 이미지 안의 `uv sync`가 `invalid peer certificate: UnknownIssuer`로 실패한다. 저장소 파일은 고치지 않고 이렇게 돌렸다.

1. 저장소 밖의 빈 폴더에 `/root/.ccr/ca-bundle.crt`를 복사하고, 그 폴더에 Dockerfile을 쓴다. `ARG BASE`와 `FROM ${BASE}` 뒤에 그 파일을 `/etc/ssl/certs/ca-certificates.crt`로 `COPY`하고, `ENV`로 `SSL_CERT_FILE`과 `NODE_EXTRA_CA_CERTS`를 그 경로로, `UV_SYSTEM_CERTS=1`을 둔다.
2. `serve.Dockerfile`의 `PYTHON_IMAGE`와 `admin.Dockerfile`의 `NODE_IMAGE` 값을 `BASE`로 주어 `ca-python:local`과 `ca-node:local`을 짓는다.
3. `e2e/stack.ts`의 `imagesToRun`과 같은 인자에 `--network host`와 바탕 이미지 인자를 더해 여섯 이미지를 `agent-os-e2e/<저장소 이름>:0.1.0-rc.1`로 짓는다. 이번에 돌린 명령은 `serve`와 `widget-admin`에 `--build-arg PYTHON_IMAGE=ca-python:local`과 `--build-arg NODE_IMAGE=ca-node:local`을 둘 다 주었고, 화면 이미지 넷에는 `NODE_IMAGE`만 주었다. 저장소 이름은 `deploy/standalone/compose.yaml`의 `image:` 줄에 있다.
4. `AGENT_OS_STANDALONE_NAMESPACE=agent-os-e2e AGENT_OS_STANDALONE_VERSION=0.1.0-rc.1`을 주고 e2e를 돌린다.

## 셀프 리뷰 (고정점 `77d9101d`, 표준 축과 명세 축)

본 범위: 파일 2개(하나는 미추적), 커밋 0개. 표준 축은 위반 0건에 제안 1건과 이번 변경 밖의 결함 1건을, 명세 축은 지적 0건을 냈다.

- 고친 것: 표준 축의 제안대로 첫 문장 끝에 "돌아오면 사이트 목록이 열립니다"를 붙였다(근거: `app/page.tsx`가 `/sites`로 보낸다).
- 남긴 것: "첫 사이트 등록하기"의 머리 문단이 "계정은 아래 \"관리 화면에 닿기\"에서 만들고"라고 적는데 그 절은 위에 있다. 이번 변경이 만든 것이 아니고 요청한 두 문장 밖이라 고치지 않고 사용자에게 알린다.

## PR 직전 리뷰 (헤드 `e21670d7`, 대체 둘)

CodeRabbit CLI가 이 컨테이너에 없어(`command -v coderabbit cr`) `/security-review`와 `bug-perf-review`를 돌렸다.

- `/security-review`: 발견 0건.
- `bug-perf-review`: Minor 1건. 위 "돌린 길" 3번이 `serve`에 인자 하나만 넘기면 되는 것처럼 읽혔다. 고쳤다. 1번에는 인증서 파일을 빌드 폴더에 먼저 복사한다는 말을 더했다. 고친 절차를 처음부터 다시 돌리지는 않았다.

## PR과 봇 회차 (njh6803/agent-os#908, 헤드 `0b74264d`)

- PR을 열기 전에 `origin/dev`의 새 커밋 1개를 합쳤다. 함께 고친 파일은 없었다.
- claude-review: 지적 없음. CodeRabbit: 시간당 한도로 리뷰 없음(`Review limit reached`). 보안·버그 축은 위 PR 직전 리뷰가 대신한다.
- CI: `verify`를 포함해 통과했고 `llm`과 CodeRabbit 검사는 건너뜀이다. 열린 리뷰 스레드 0개.
- 로컬 모델 시험: 병합 조건의 범위를 바꾸지 않아 돌리지 않았다.
- 이 일지 커밋을 푸시한 뒤, 그 헤드의 CI가 통과하면 squash로 `dev`에 병합한다.

## 회고

후보 5건: 승인(회차) 3, 기각 2, 넘김 0. 이 세션에서 반영한 것은 없다. 만료할 항목은 없었다(`tools/queue_open_rows.py`, 로컬과 `--ref origin/dev`).

1. 클라우드의 이미지 빌드가 프록시 인증서 때문에 실패했다 → 승인(회차). `standalone-e2e-cloud-build-needs-proxy-ca`에 회차를 더했다(11회차). 위의 "돌린 길"이 그 항목을 반영할 때의 재료다.
2. 지정 브랜치 `claude/clever-johnson-vdisnr`와 티켓 브랜치가 어긋났다 → 승인(회차). `cloud-session-designated-branch-conflicts-with-ticket-branch`에 회차를 더했다(3회차).
3. pytest 게이트를 `| tail` 뒤에서 한 번 쳤다 → 기각. 훅이 그 자리에서 알렸다. 같은 시험은 파이프 없이 먼저 통과했다.
4. `ss`가 없는 컨테이너에서 `|| echo "ports free"`가 "ports free"를 찍었다 → 기각. 세션이 파이썬 소켓으로 다시 확인했고 비용이 나지 않았다.
5. PR을 열고 병합하며, 스킬이 적은 `gh pr …` 명령이 클라우드에서 막혀 `gh api` 명령을 새로 지었다 → 승인(회차). 열린 항목 `skills-call-gh-pr-blocked-in-cloud`에 회차를 더했다(24회차).

## 다음

- 이 티켓에서 남은 일은 없다(PR 908의 병합까지).
- 고치지 않고 남긴 것: `deploy/standalone/README.md`의 "첫 사이트 등록하기" 머리 문단이 "아래 \"관리 화면에 닿기\""라고 적는데 그 절은 위에 있다. 따로 요청받으면 고친다.
- 주 체크아웃 미갱신: 루트는 claude/clever-johnson-vdisnr.
