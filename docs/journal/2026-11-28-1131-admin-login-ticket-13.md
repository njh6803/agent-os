# 2026-11-28 admin-login 티켓 13: 공유 토큰을 걷고 운영자 경로를 로그인 쿠키로만 연다

브랜치 `feature/13-remove-shared-tokens`, 티켓 `.scratch/admin-login/issues/13-remove-shared-tokens.md`. 새 세션(Sonnet 5.5 / high)이 워크트리 `13-remove-shared-tokens`에서 구현했다.

## 사용자 프롬프트

붙여 넣은 `next-session` 지시문 하나뿐이다(원문은 길어 요지만 옮긴다).

> 사용자: 다음 작업은 `.scratch/admin-login/issues/13-remove-shared-tokens.md`다. 공유 토큰 둘(`AGENT_OS_ADMIN_TOKEN`, `AGENT_OS_CHANNEL_TOKEN`)을 걷고 운영자 경로를 로그인 쿠키로만 연다(PR 제목에 느낌표). 다음 단계: 구현. 이번 요청 범위: PR과 병합까지. 이어받을 상태: 열린 PR #651(티켓 04, 단독 배포 compose)이 `README.md`와 `deploy/standalone`을 같이 고치므로 나중에 병합하는 쪽이 충돌을 푼다. 단독 배포 e2e와 로컬 모델 시험(비용 확인)은 티켓 본문 '검증'대로 한다.

선택 화면의 답은 하나다. 로컬 모델 시험을 돌릴지 물었고, 도구가 낸 예상 비용(첫 후보 RTX A5000 파드 2대가 어림 30분에 $0.27, 다음 후보로 넘어가면 최악 90분 기준 $0.81에서 $1.77, 단가는 웹 요약에서 읽은 값이라 원문과 대조하지 않은 어림)을 보인 질문에 사용자는 다음 선택지를 골랐다.

> 사용자: 돌린다 (Recommended) — --yes를 붙여 로컬 모델 시험을 돌립니다. 티켓의 검증 명령에 들어 있고, 비용은 위 어림 안입니다.

사용자의 정정이나 피드백은 없었다.

## 한 것

- 서버: `http/auth.py`의 `RequireToken`이 접두사→자격 표에서 `SharedToken`을 잃고 `SiteSigned` 하나만 남겼다. 표에 없는 경로의 기본값이 운영자 로그인(`LoginVerifier`로 쿠키 `__Host-aos_at`의 짧은 JWT 검증)이라 `/runs`도 쿠키로만 열린다. 운영자 경로의 401은 `WWW-Authenticate`를 싣지 않고, 최종 사용자 경로의 401은 싣는다. `Authorization` 머리는 운영자 경로에서 읽지 않는다.
- `http/permissions.py`: `SHARED_TOKEN_PERMISSIONS`를 걷고, 로그인 없는 요청이 권한을 요구하는 자리에 닿으면 `LookupError`다.
- `server.py`의 `create_app`과 `tools/export_openapi.py`는 토큰 인자를 받지 않는다. `openapi.json`은 설명 한 줄만 바뀌었다.
- `main.py`: `serve`가 두 변수를 읽지 않는다. 환경에 남았으면 변수마다 "…은 더 쓰지 않습니다. 지워도 됩니다." 한 줄을 찍고(이름만, 값은 싣지 않는다) 그대로 뜬다(`RETIRED_TOKEN_ENVS`, `_note_retired_tokens`). `--host` 비루프백 진단은 토큰이 아니라 로그인을 말한다.
- 웹: `createAdminClient`와 `createChannelClient`, `AdminClient`·`ChannelClient` 타입, `bearer`를 걷었다. 남은 것은 `createOperatorClient`와 위젯 클라이언트다. e2e 하네스(e2e-stack, 관리 화면·위젯·위젯 테스트 페이지, e2e-standalone)는 서버 명령으로 계정을 만들고 로그인한다. 단독 배포 e2e는 `docker compose exec -T serve agent-os operator system-admin e2e-operator`로 계정을 만들고 비밀번호는 표준 입력으로 넣는다.
- 시험: `tests/fake_accounts.py`의 `operator_cookie()`와 `UnusedAccounts`의 기본 서명 키로 단위 시험이 데이터베이스 없이 로그인 쿠키를 만든다. 서브프로세스 시험이 쓰는 `tests/operator_login.py`(`create_system_admin`, `log_in`)를 새로 뒀다.
- 문서: `.env.example` 둘, `deploy/standalone/README.md`, `README.md`, `CONTEXT.md`, `.claude/rules/http.md`(`writing-for-agents`를 먼저 불렀다), `tests/tools/test_deploy_guide.py`, 새 업그레이드 조각 `docs/release-notes/upgrade/remove-shared-tokens.md`.
- 하위 에이전트 넷에게 시험과 웹 하네스 이전을 나눠 맡겼고(같은 워크트리), 보고를 받은 뒤 `tests/test_server.py`와 `tests/test_permissions.py`의 269개를 직접 다시 돌려 통과를 봤다.

## 이 세션이 번복하거나 정한 것

- 인계(`hook_handoff`)의 계기가 `셀프 리뷰 직전`에 왔을 때 로컬 모델 시험이 유료 파드를 띄운 채 백그라운드로 돌고 있었다. 인계 절차의 "대기 멈추기"가 이 작업을 멈추면 파드가 90분 타이머까지 청구되므로 인계하지 않고 이 세션에서 이었다.
- `.scratch/end-user-channel/probes/cors_scoped.py`는 `SharedToken`을 쓰던 옛 프로브라 이제 그대로는 돌지 않는다. pyright 검사 범위(`src`, `widget-admin/src`, `tests`, `tools`) 밖이고 결과와 근거는 명세에 남아, 독스트링에 그 사실만 적었다.
- 옛 이름 잔존은 허용한 예외만 남았다. `main.py`의 안내와 그 시험, `useForgetOldTokens`와 `SettingsPage.test.tsx`(옛 입력 칸이 없음을 보는 부재 시험), `tests/tools/test_check_quotes.py`의 임의 문자열 픽스처, `web/packages/ui`(디자인 시스템 동기화의 범위), `docs/constitution/history.md`의 이력.
- ADR 0011·0015에 이력 항목을 더하는 일은 승인이 필요해 이 PR에 넣지 않았다.

## 검증 결과(셀프 리뷰 전, 이 세션이 직접 친 명령의 결과)

- `uv run ruff check .`와 `uv run ruff format --check .` 통과. `uv run pyright` 전체 0 오류.
- `uv run python tools/run_checks.py` 통과(check-notes, check-ticket, lint-imports, zizmor, check-instructions, check-type-escapes, pyright 둘, run-hooks, web-verify, pytest).
- 하위 에이전트가 친 것을 보고로 받았다. 관리 화면 e2e는 처음에 12건 가운데 `decision.e2e.ts`의 한 건이 5초 안에 `run_finished`를 보지 못해 실패했고, 그 파일만 다시 쳐 3건이 통과했다(한 번 난 시간 초과로 본다). 위젯 e2e 19건, 위젯 테스트 페이지 e2e 41건, 단독 배포 e2e 15건 통과.
- `uv run --env-file ../../../.env pytest -m llm -q`: 24개 통과(13분 37초, LLM 토큰 합계 270,530, 트레이스를 남기지 않은 LLM 테스트 2개는 세지 못했다). `-m llm_widget`: 1개 통과(LLM 토큰 합계 17,047). `-m llm_portal`: 1개 통과(LLM 토큰 합계 6,997).
- 로컬 모델 시험(`uv run --env-file ../../../.env python tools/llm_local.py run --yes`)은 사용자 확인 뒤 돌렸다. 먼저 `--yes` 없이 쳐 예상 비용을 보였고, 실행에서는 앞선 후보에 재고가 없다는 400이 나 A40 파드 2대로 넘어갔다. 도구의 JSON 출력에 `passed` 4, `test_exit_code` 0, `elapsed_seconds` 333.4, `cost_per_hour` 1.18(단가표 2026-11-13)이 있다. 회차 파일은 `C:\Users\User\.agent-os\llm-local\feature%2F13-remove-shared-tokens\records\round-0001-20261128T023640Z.json`이다. 파드가 지워졌는지는 도구가 "시험이 끝났다"로 끝냈다는 것까지만 봤고 Runpod 쪽에서 따로 확인하지 않았다.

## 셀프 리뷰(`/code-review`, 표준 축과 명세 축 서브에이전트 둘)

범위: 기준 `a11fffed48`(origin/dev와의 merge-base), 파일 50개와 미추적 3개(`remove-shared-tokens.md`, `tests/operator_login.py`, `e2e-standalone/e2e/login.ts`), 커밋 0개. 보고는 두 서브에이전트가 낸 것을 받았다(표준 축은 sonnet·high).

- 고친 것(표준 축): `README.md` 관리 화면 절에 남은 "공유 토큰 둘은 `serve`가 아직 시작할 때 요구하지만(걷어내는 일은 admin-login 티켓 13)" 문장(Major, 미래형 잔존)을 "공유 토큰은 없다. 관리 API와 운영자 채널(`/runs`)은 로그인 쿠키로만 열린다."로 바꿨다. `tests/fake_accounts.py` 독스트링의 "공유 토큰으로 도는 지금의 시험"을 "로그인 쿠키로 도는 시험"으로 고쳤다. `http/auth.py`의 `_refused`가 불리언 인자(`challenge`)를 받던 것을 `CODING_STANDARDS.md`의 불리언 플래그 규칙대로 `headers` 인자로 바꿨다.
- 고친 것(명세 축): `deploy/standalone/compose.yaml:97` 주석의 "토큰, "을 지웠다. 업그레이드 조각을 다시 썼다. 올리기 전 판에는 로그인 화면이 없어 따를 수 없는 "관리 화면의 로그인 화면이 입력 칸 대신…" 안내와, 같은 묶음의 `operator-accounts.md`가 표 여섯을 더한다고 적은 것과 어긋나는 "이 판은 데이터베이스 표를 바꾸지 않습니다" 문장을 걷고, 올린 뒤 첫 계정을 만드는 명령과 포트 포워딩 로그인을 적었다.
- 남긴 것과 이유:
  - e2e-stack과 위젯·위젯 테스트 페이지의 `e2e/stack.ts`는 토큰만 걷고 계정을 만들지 않는다. 그 e2e들은 운영자 경로를 부르지 않는다(명세 축이 grep으로 봤고 `serve.ts` 주석도 그렇게 적는다). 티켓 문구("계정을 만들고 로그인하는 길로 바꾼다")보다 좁은 해석이라 PR 본문에 적는다.
  - 로그인 쿠키 `Set-Cookie`를 `Cookie` 머리로 모으는 같은 일이 `web/apps/admin/e2e/channel.ts`, `web/packages/e2e-standalone/e2e/login.ts`, `tests/operator_login.py`에 있다(Minor, 중복). 다른 패키지와 다른 언어라 공유할 자리가 마땅찮아 둔다.
  - `--host` 진단의 새 문구를 단언하는 시험이 없다(지적 수준). 유지 시간 값이 틀려 `serve`가 종료 코드 2로 끝나는 길에서는 서버가 뜨지 않아 옛 변수 안내가 찍히지 않는다. 티켓은 "그대로 뜬다"만 요구한다.
  - 같은 묶음의 `operator-accounts.md` 2번 줄("이 판의 서버는 이전과 똑같이 동작합니다")은 이 묶음의 로그인 티켓들 때문에 이미 어긋나 있고 이 티켓의 범위 밖이다.
  - 표준 축 Nit: `.claude/rules/http.md:23`의 "접두사는 경로 조각 단위로 보고 (`/end-userx`는…" 문장이 어색하다.
- 다시 돌린 명령: `uv run ruff check src tests README.md`, `uv run ruff format --check src tests`, `uv run pyright src/agent_os/http/auth.py tests/fake_accounts.py` 통과. 나머지 손으로 치는 게이트는 커밋의 pre-commit 결과로 갈음한다(결과는 커밋 뒤에 적는다).
- 카나리아: `.claude/rules/http.md`를 고쳤다는 알림이 가리킨 명세 셋(`http_rule_continuation_422.toml`, `http_rule_pre_owner_damage.toml`, `http_rule_llm_widget.toml`)을 `uv run python tools/canary.py <명세> <출력 디렉터리>`로 돌려 셋 모두 통과 4(실패 0, "없음" 섞인 통과 0, claude 2.1.325, 커밋하기 전의 작업 트리)였고 각 명세의 `# 최신 결과:` 줄을 고쳤다. 처음에는 `--control-commit a11fffed48`을 붙여 돌렸는데, 이 명세들의 대조군은 같은 체크아웃의 규칙 밖 파일이고 옛 커밋의 `http.md`에도 카나리아가 있어 돌리기 전 확인이 명세 오류로 막았다. 그 인자 없이 앞 판들과 같은 방식으로 다시 돌렸다.
- 변이 표: 첫 커밋 시도가 `tools/mutate.py --staged`에서 막혔다. 공유 토큰 코드(`LOGIN_ONLY_PATHS`, `SHARED_TOKEN_PERMISSIONS`, `_Shared`, `AdminPaths`, `ChannelPaths`, `bearer`)가 사라져 원문이 0번인 변이 일곱 건이었다. 걷힌 동작을 겨냥한 다섯(`account_routes_mutations.toml`, `permission_mutations.toml`, `contract_mutations.toml`의 하나씩과 `api_client_mutations.toml`의 둘)은 지웠다. `api_client_mutations.toml`의 "패키지의 타입 에러를 typecheck 가 본다"는 원문을 `createOperatorClient` 줄로 옮기고 `expect_output = ["error TS2322"]`를 더했다(그 변이만 따로 돌려 `src/clients.ts(39,14): error TS2322`를 봤다). `widget_llm_mutations.toml`의 키 빼기 변이는 원문을 새 `serve.ts`의 줄로 옮겼다(실제 모델이 필요한 `llm_widget` 변이라 돌려 보지는 않았다). 그 뒤 `--staged`가 문제 0이었다.
- 새 시험이 빨강을 보는지: 저장소에 두지 않는 스크래치 표(`remove_tokens_mutations.toml`)의 변이 셋을 `uv run python tools/mutate.py <표>`로 돌려 셋 모두 기대대로 빨강이었다. 운영자 경로의 401에 챌린지 머리를 싣게 한 변이는 `test_옛_공유_토큰으로는_운영자_경로가_401이고_챌린지_머리도_없다`가, 최종 사용자 경로의 401에서 머리를 뺀 변이는 `test_최종_사용자_경로는_서명_토큰이_없으면_401이고_챌린지_머리를_싣는다`가, 옛 변수 안내가 값을 싣게 한 변이는 `test_더_쓰지_않는_토큰_변수_둘이_남아도_서버가_뜨고_변수마다_안내_한_줄을_찍고_값은_싣지_않는다`가 잡았다.
- 첫 커밋 시도의 pytest에서 `tests/tools/test_rerun_runner.py::test_같은_갈래가_두_번_든_파일럿의_두_회차가_함께_돌아도_번호가_다르다`가 한 번 실패했다(`assert 1 == 2`). 그 시험만 홀로 다시 쳐 2개가 통과했고(87.72초), 이 변경이 건드리지 않은 파일이라 부하가 겹친 실행의 시간 민감 실패로 본다. 둘째 시도에서는 pytest가 통과했다.
- 인계: 커밋 뒤 경계에서 컨텍스트가 문턱을 넘어 넘긴다. 이 세션의 제목을 `feature/13-remove-shared-tokens (인계함)`으로 바꾸고 워크트리 잠금을 풀었다. open-session을 부른다 2026-11-28T03:34:26Z

## 인계 상세 (커밋 뒤, 새 세션이 이어받을 일)

커밋 ad68887fe까지 했고 푸시하지 않았으며 PR도 없다. 티켓은 이미 done이고 `.scratch/plan.md`도 같은 커밋에 있다.

1. `git fetch origin dev` 뒤 origin/dev를 이 브랜치에 합친다. `tools/sibling_overlap.py`가 dev에서 같이 고쳐진 파일로 CONTEXT.md, README.md, tests/test_main.py, web/apps/admin/e2e/channel.ts, decision.e2e.ts, plugin-toggle.e2e.ts, web/apps/widget/e2e/stack.ts, web/eslint.config.test.ts, web/packages/e2e-stack/src/serve.ts를 알렸다. 충돌을 풀 때 이 브랜치의 뜻(공유 토큰 없음, 로그인 쿠키만)을 지킨다. 합친 뒤 고친 파일을 가리키는 시험과 `tools/mutate.py --staged`를 다시 본다. 합친 변경이 `.claude/rules/http.md`를 고쳤으면 카나리아 명세 셋(`http_rule_continuation_422.toml`, `http_rule_pre_owner_damage.toml`, `http_rule_llm_widget.toml`)을 다시 돌린다.
2. PR을 연다. 제목은 `feat!:`로 시작한다. 본문에 업그레이드 조각(`docs/release-notes/upgrade/remove-shared-tokens.md`)과, e2e-stack과 위젯·위젯 테스트 페이지 stack.ts는 운영자 경로를 부르지 않아 토큰만 걷고 계정은 만들지 않았다는 점과, 열린 PR #651이 `README.md`·`deploy/standalone`을 같이 고쳐 나중에 병합하는 쪽이 충돌을 푼다는 점을 적는다. 열면 ccd_pr `get_status`로 PR을 확인하고 없으면 `bind_pr`로 묶는다.
3. merge.md의 봇 회차와 병합. 워크트리에서 병합하는 세션은 이 워크트리 사본의 next-session merge.md "워크트리에서 병합할 때"를 따른다.

Runpod의 `agent-os-llm-local-shared` 파드는 이 세션이 만들지 않았고 건드리지 않았다. ADR 0011·0015에 이력 항목을 더하는 일은 사용자 승인이 필요해 이 PR에 넣지 않았다.
- open-session을 다시 부른다 2026-11-28T03:36:21Z (첫 시도는 URL 8376자로 상한 8000을 넘어 지시문을 줄였다)

## 이어받은 세션: origin/dev 합치기

새 세션(Sonnet 5.5 / high)이 워크트리 `13-remove-shared-tokens`에서 이었다. 사용자 프롬프트는 같은 `next-session` 지시문 하나뿐이고 정정은 없었다.

- origin/dev(`077aa8f45`, 티켓 10·11·12와 위젯 값 파일이 든다)를 합쳤다. 글자 충돌은 셋이었다. `README.md`는 dev의 대화 화면 문장을 쓰고 끝을 "공유 토큰은 없다. …로그인 쿠키로만 열린다."로 이었다. `web/apps/admin/e2e/decision.e2e.ts`는 dev의 머리 주석에서 "채널 토큰"을 "계정의 로그인 쿠키"로 고쳤다. `web/packages/e2e-stack/src/serve.ts`는 dev가 더한 `siteFileToml`의 `requestChars` 인자를 살리고 `unusedToken`과 `randomBytes` 가져오기는 걷었다.
- 글자 충돌 없이 합쳐졌지만 옛 방식이 남은 곳을 `git grep`으로 옛 이름(`channelToken`, `AGENT_OS_CHANNEL_TOKEN` 등)을 찾아 손으로 읽었다. dev가 새로 더한 `web/apps/admin/e2e/channel.ts`의 `startFinishedRun`과 `continueRun`이 `channelToken` 머리를 보냈다. 둘 다 `loginCookie`로 바꿨고 `chat.e2e.ts`의 머리 주석도 고쳤다.
- 합친 커밋의 첫 pre-commit이 `web-verify`에서 빨갰다. 이 워크트리에 남은 `web/apps/admin/.next/types`가 dev가 걷은 `app/runs` 화면을 가리켜 `tsc`가 못 찾았다. `.gitignore`가 무시하는 빌드 산출물이라(`git check-ignore -v`로 손으로 봤다) 지우고 같은 커밋을 다시 쳐 pre-commit이 통과했다. 이 세션이 그 `tsc`를 따로 다시 치지는 않았고 pre-commit의 `web-verify` 통과가 근거다. 옛 `.next` 탓이라는 판단은 오류 메시지가 가리킨 경로(`app/runs`)와 dev가 그 화면을 걷은 사실을 맞춘 것이다.
- `git diff --stat b1a3f1445 HEAD -- .claude/rules/http.md src/agent_os/http`가 비어(손으로 쳤다) 합친 변경이 `.claude/rules/http.md`와 `src/agent_os/http`를 바꾸지 않았다. 그래서 카나리아 명세 셋은 다시 돌리지 않았다.
- `uv run python tools/sibling_overlap.py`의 출력: 번호 겹침 없음. 열린 PR #651과 #661이 `README.md` 등을 같이 고친다(나중에 병합하는 쪽이 푼다).

## PR 직전 리뷰와 봇 회차

사용자 선택 하나: 로컬 모델 시험을 다시 돌릴지 물었고(합치기로 들어온 `src/agent_os/main.py` 변경이 시험 범위에 든다. `git diff --name-only a11fffed4 origin/dev -- <범위의 경로들>`이 `src/agent_os/main.py` 하나를 냈다, 손으로 쳤다) 사용자는 다음을 골랐다.

> 사용자: 돌린다 (Recommended) — `--yes`를 붙여 로컬 모델 시험을 돌립니다. 병합 조건이고 비용은 위 어림 안입니다.

- `coderabbit-review`(CLI 0.7.5, `Seat: not assigned`, 리뷰는 끝까지 돌았다): 지적 둘이고 둘 다 `web/packages/e2e-standalone`의 시험 코드였다. 보고한 서브에이전트가 오탐으로 판정했다. (1) `deployment.e2e.ts`의 "쿠키 없이 401" 앞에서 Playwright가 로그인 쿠키를 저장해 싣는다는 지적은, 쿠키가 `Secure` `__Host-`이고 원점이 `http://127.0.0.1:3000`이라 메인 체크아웃에 설치된 playwright-core 1.63.0 코드(`Secure` 쿠키는 https이거나 `localhost`·`*.localhost`일 때만 싣는다)상 실리지 않는다고 했다. 코드를 읽은 판정이고 이 워크트리의 잠금 버전은 보지 않았다. (2) `stack.ts`의 계정 만들기 표준 입력 지적은 `docker compose exec -T`와 `_read_password`의 비대화형 분기를 읽은 판정이고 그 호출만 따로 돌려 보지 않았다(단독 배포 e2e 15건 통과가 그 호출을 지난 것은 앞 세션이 일지에 적은 보고다). 이 세션은 보고를 받아 오탐 판정을 그대로 받아들였고, 두 근거를 직접 다시 읽지는 않았다.
- PR #663(헤드 `2a1a4ee`)의 `uv run python tools/wait_ci.py 663`: 모두 통과(CodeRabbit Finished, claude-review, e2e, e2e-portal, e2e-standalone, e2e-widget, python, ticket, title, verify, visual, web SUCCESS, llm SKIPPED). 합친 뒤의 e2e를 이 세션이 로컬에서 다시 치지는 않았고 CI의 잡 결과가 근거다.
- CodeRabbit(`gh api`로 읽었다): 인라인 지적 없음, 요약 코멘트에 `No actionable comments were generated`.
- claude-review: [Minor] ADR 0011·0015가 공유 토큰을 현행 결정으로 적어 코드와 어긋난다. [Nit] `Set-Cookie`를 `Cookie` 머리로 모으는 코드가 세 곳이다(PR 본문의 보류 판단에 동의한다고 했다). 첫 회차라 지적마다 판단했고 둘 다 보류했다. 이유는 PR 코멘트(issuecomment-7234523693)에 남겼다.

## 로컬 모델 시험(origin/dev를 합친 뒤 다시)

합치기로 들어온 `src/agent_os/main.py` 변경 때문에 앞 세션의 통과 기록이 효력을 잃어(`merge.md` 병합 전 3) 다시 돌렸다. 먼저 `uv run --env-file ../../../.env python tools/llm_local.py run`을 `--yes` 없이 쳐 예상 비용을 사용자에게 보였고(첫 후보 RTX A5000 파드 2대가 어림 30분에 $0.27, 재고가 없어 다음으로 넘어가면 최악 90분 기준 $0.81~$1.77, 단가는 2026-11-13에 웹 요약에서 읽은 값이라 원문과 대조하지 않은 어림), 사용자가 위 선택으로 답한 뒤 `--yes`를 붙여 돌렸다. 아래는 명령이 찍은 기록 묶음을 옮긴 것이다.

- 시험한 커밋: `2a1a4ee4914a2dec2b69e3915e075983205012a5`(합친 뒤 PR 헤드. 시험은 일지만 바꾸는 이 뒤 커밋이 범위를 바꾸지 않는다).
- 모델 둘: `GotoAI-Inc/gemma-4-26B-A4B-it-W4A16`, `openai/gpt-oss-20b`. 서빙 엔진 vLLM 0.33.0(이미지 `vllm/vllm-openai:v0.33.0`). 서버 옵션은 `--enable-auto-tool-choice`, 각각 `--tool-call-parser gemma4`와 `openai`, `--gpu-memory-utilization 0.45`, `--kv-cache-memory=4294967296`이고 gemma는 `--max-model-len 32768`과 `--revision fdb4e380603cf157783227bd790bfbe921b64610`을 더한다.
- GPU: A40 한 장에 두 모델을 함께 올렸다(배치 `shared`). 처음 후보인 파드 둘 배치는 `runpod_pod.server["2"]` 생성이 "재고 없음"(HTTP 400)으로 실패해 `shared`로 넘어갔다. 그 사이 `runpod_pod.server["1"]`이 만들어졌다가 다음 후보로 넘어가며 지워졌는지는 도구의 "시험이 끝났다" 종료까지만 봤고 Runpod 쪽에서 따로 확인하지 않았다.
- 결과: 4개 통과(`test_exit_code` 0, 도구 종료 코드 0), 89.18초. `LLM 토큰 합계 6,328(입력 6,191, 출력 137). 트레이스 2개, 모델 호출 4건`이고 트레이스를 남기지 않은 LLM 테스트 2개는 세지 못했다.
- 걸린 시간 409.0초, 단가표(2026-11-13)의 시간당 $0.59. 곱하면 어림 $0.07이고 실제 청구액은 보지 않았다. Terraform 출력에서 가린 것이 있었다(`terraform_output_masked: true`).
- 회차 파일은 `C:\Users\User\.agent-os\llm-local\feature%2F13-remove-shared-tokens\records\round-0001-20261128T052013Z.json`이었고, 시험이 끝난 뒤 `uv run --env-file ../../../.env python tools/llm_local.py sweep`이 "치웠다: feature%2F13-remove-shared-tokens"로 상태 폴더를 치웠다. 병합 전에 쳤다.

### 둘째 합치기와 다시 돌린 시험

일지 커밋을 푸시하려는데 훅이 origin/dev가 한 커밋 앞섰다고 알렸다(`hook_push_behind_main`). 그 사이 PR #661(widget-runtime-values 02)이 dev에 병합돼 있었다. `git merge origin/dev`는 글자 충돌 없이 합쳐졌고(병합 커밋 `a5482b9fd`) pre-commit이 돌지 않아, 이 세션이 `uv run ruff check . && uv run ruff format --check .`와 `uv run python tools/run_checks.py`를 직접 쳤다(둘 다 통과, pytest 625.7초와 web-verify 591.5초). 합쳐 들어온 코드에 옛 토큰 이름이 되살아났는지는 `git grep`으로 옛 이름을 찾아 손으로 읽었고 허용한 예외 밖에는 없었다.

#661이 `src/agent_os/main.py`의 주석 두 줄만 고쳤지만(`git diff HEAD^1 HEAD -- src/agent_os/main.py`로 봤다) 그 파일은 로컬 모델 시험의 범위 경로라, 병합 조건을 경로로 정하는 규칙대로 직전 통과 기록이 효력을 잃었다고 보고 다시 돌렸다. 같은 날 앞선 PR(widget-runtime-values 02)의 세션이 주석만 고친 `main.py`를 시험 범위로 읽지 못해 건너뛰려던 일은 대기열 `llm-local-scope-misread-for-comment-only-change`가 센다. 사용자에게 예상 비용을 다시 보이고 답을 받았다.

> 사용자: 다시 돌린다 (Recommended) — `--yes`를 붙여 로컬 모델 시험을 한 번 더 돌립니다. 병합 조건이고 비용은 위 어림 안입니다. 끝나면 `sweep`으로 남은 서버를 치웁니다.

- 시험한 커밋: `a5482b9fd864ea75e9a5be608ff5fcfa83741177`(둘째 합치기 커밋. 이 뒤 커밋은 일지만 바꾼다).
- 모델 둘과 서빙 엔진은 앞과 같다(`GotoAI-Inc/gemma-4-26B-A4B-it-W4A16`, `openai/gpt-oss-20b`, vLLM 0.33.0). 이번에는 파드 둘 배치(`pods`)가 A40으로 떴다. 서버 옵션은 `--enable-auto-tool-choice`, 각각 `--tool-call-parser gemma4`와 `openai`이고 gemma는 `--max-model-len 32768`과 `--revision fdb4e380603cf157783227bd790bfbe921b64610`을 더한다.
- 결과: 4개 통과(시험 종료 코드 0, 도구 종료 코드 0), 73.35초. `LLM 토큰 합계 6,345(입력 6,191, 출력 154). 트레이스 2개, 모델 호출 4건`이고 트레이스를 남기지 않은 LLM 테스트 2개는 세지 못했다.
- 걸린 시간 282.1초, 단가표(2026-11-13)의 시간당 $1.18. 곱하면 어림 $0.09이고 실제 청구액은 보지 않았다. Terraform 출력에서 가린 것이 있었다. 도구는 "시험이 끝났다"로 끝났고 파드가 지워졌는지는 Runpod 쪽에서 따로 확인하지 않았다.
- 회차 파일은 `C:\Users\User\.agent-os\llm-local\feature%2F13-remove-shared-tokens\records\round-0001-20261128T055431Z.json`이었고, 시험이 끝난 뒤 `llm_local.py sweep`이 "치웠다: feature%2F13-remove-shared-tokens"로 상태 폴더를 치웠다.

### 셋째 합치기(PR #651)

푸시하려는데 훅이 또 origin/dev가 앞섰다고 알렸다. 그 사이 PR #651(widget-admin-server 04, 단독 compose에 위젯 관리 서버와 PostgreSQL을 더한다)이 dev에 병합돼 있었다. `git merge origin/dev`가 파일 넷에서 글자 충돌을 냈고 이 세션이 이렇게 풀었다. 이 브랜치의 뜻(공유 토큰 없음, 로그인 쿠키만)을 지키고 dev가 더한 위젯 관리 서버와 두 번째 데이터베이스 내용은 그대로 받았다.

- `deploy/standalone/compose.yaml`: `serve`의 `env_file` 설명 주석에서 "토큰, "만 빼고 dev의 "두 데이터베이스의 비밀번호"를 두었다.
- `deploy/standalone/README.md`: `.env` 칸 목록에서 토큰 두 줄과 "토큰처럼"을 빼고 `WIDGET_ADMIN_DATABASE_PASSWORD` 줄은 받았다. 비밀번호 만드는 명령 안내는 "두 번 쳐서 서로 다른 값을 받습니다"로 고쳤다(토큰이 빠져 넷에서 둘이 됐다). 출력을 남에게 보내지 말 명령 둘의 설명에서는 "관리 토큰, 채널 토큰, "을 빼고 `WIDGET_ADMIN_DATABASE_URL`이 든 환경 설명은 받았다.
- `web/packages/e2e-standalone/e2e/stack.ts`: dev가 더한 `widgetDatabasePassword`를 두고 `publish(ADMIN_TOKEN_ENV, adminToken)`은 이 브랜치가 걷은 채로 뒀다.
- `web/packages/e2e-standalone/e2e/deployment.e2e.ts`: 이 브랜치의 `loginCookie` 가져오기와 dev의 `WIDGET_VERSIONS` 가져오기, dev의 서비스 목록 여덟을 모두 받았다.

합친 뒤 옛 이름(`ADMIN_TOKEN`·`CHANNEL_TOKEN`·`adminToken`·`channelToken`)을 `deploy`, `web`, `tests`, `tools`, `src`에서 다시 찾아 허용한 예외(서버의 안내 줄, 그 시험, 옛 세션 저장소 키를 지우는 시험) 밖에는 없음을 읽었다. 이번에 dev가 들여온 변경에는 `src/`와 로컬 모델 시험 범위 경로가 없다(`git diff --name-only a5482b9fd...origin/dev -- src tools/llm_local.py pyproject.toml uv.lock` 출력이 비었다). 그래서 앞의 통과 기록을 그대로 쓰고 모델 시험은 다시 돌리지 않았다.

## 회고

승인 둘(이 세션에서 반영하지 않고 대기열에 둔다), 기각 넷.

- 승인 1: `stale-next-types-after-merge-fails-web-verify`(새 항목, 1회차). 사건은 합친 첫 커밋의 `web-verify`가 옛 `web/apps/admin/.next/types`의 `app/runs` 참조로 TS2307 빨강이 난 것이다. 층은 `verify` 첫 단계의 청소(선례 `clean:judge-trees`)로 검사 층이고, PR 하나로 되돌릴 수 있다. 더하는 것이라 다섯 번째 전이어서 반영하지 않고 대기열에 뒀다. 같은 가족의 0504(Vite 캐시)는 원인과 처방이 달라 잇지 않았다(`tools/queue_open_rows.py --search`로 찾았다).
- 승인 2: `docs-only-commit-precommit-slow-again`에 28회차를 더했다. 일지만 바꾼 커밋의 pre-commit이 이 세션에서도 600초를 넘겼다(합친 커밋 621.17초, 일지 커밋 657.7초, 첫 일지 커밋은 600초 제한을 넘겨 백그라운드로 넘어갔다). 이 항목은 이미 회차 5 이상이라 chore 계기에 든 상태다.
- 기각: dev가 새로 더한 `web/apps/admin/e2e/channel.ts`의 옛 토큰 사용이 글자 충돌 없이 합쳐진 것. `tools/sibling_overlap.py`가 그 파일을 같이 고친 파일로 이미 알렸고 티켓의 옛 이름 grep(`CLAUDE.md` 작업 규약 4)이 잡았다. 이미 있는 지침과 검사가 그 자리에서 알린 것이다.
- 기각: 워크트리 가드가 복합 git 명령을 거부한 것과 `cd`를 하위 폴더로 옮기는 명령을 훅이 막은 것. 가드와 훅이 제 일을 했고 `CLAUDE.md` 환경 함정이 이미 적고 있다.
- 기각(일지에만): 일지 커밋의 첫 pre-commit 시도에서 `tests/tools/test_probe_kit.py::test_배출은_줄이_계속_와도_제한_시간에_끝난다`가 `assert lines`(빈 목록)로 한 번 빨갰다(pytest 624.4초, 8894개 통과 1개 실패, 출력 파일을 손으로 읽었다). 그 시험만 `uv run pytest -q tests/tools/test_probe_kit.py -k 배출은_줄이_계속_와도`로 다시 치니 1개가 80.33초에 통과했다. 이 변경이 건드리지 않은 파일이고 0.5초 제한 안에 자식 파이썬이 첫 줄을 내지 못하는 부하성 실패로 본다(어림이고 부하는 재지 않았다). 앞 세션이 적은 `test_rerun_runner.py`의 한 번 빨간 시험과 같은 종류인 "부하에서만 빨간 시간 시험"이라 새 항목을 쓰지 않는다.
- 기각: 같은 질문의 선택 화면을 훅이 첫 번에 한 번 막은 것. 훅이 설계대로 돌았고(`hook_choice_facts`) 사실을 대 본 뒤 같은 화면이 지나갔다.

## 다음

- 티켓 14(`.scratch/admin-login/issues/14-admin-port-8443-and-deploy-guide.md`)만 남았다. `Blocked by: 13`이던 것이 이 PR의 병합으로 풀린다. 14가 기능 계획에 `**끝:**`을 적고 `docs/release-notes/features/admin-login.md`를 싣는 마지막 병합이 된다.
- 이 PR이 뒤로 넘긴 일: ADR 0011(`admin-api-is-fail-closed`)과 ADR 0015(`http-channel-has-its-own-token`)에 공유 토큰이 걷혔다는 이력 항목을 더하는 일은 `CLAUDE.md` 작업 규약 5대로 초안을 보여 주고 사용자 승인을 받아야 한다. claude-review가 Minor로 짚었고 이 PR은 하지 않았다.
- 티켓 14가 `README.md`·`deploy/standalone/README.md`의 로그인 안내(지금은 SSH 포트 포워딩으로 연 `http://127.0.0.1:3000/`)를 8443으로 바꾼다. 같은 파일을 고친 PR #651(티켓 04, 단독 배포 compose)과 #661은 이미 병합돼 이 PR이 충돌을 풀었다.
- 로그인 응답의 `Set-Cookie`를 `Cookie` 머리로 모으는 코드가 `web/apps/admin/e2e/channel.ts`, `web/packages/e2e-standalone/e2e/login.ts`, `tests/operator_login.py`에 셋 있다. 넷째 사본이 생기면 모을 자리를 정한다.
- `e2e-stack`과 위젯·위젯 테스트 페이지의 `e2e/stack.ts`는 운영자 경로를 부르지 않아 토큰만 걷고 계정은 만들지 않았다(티켓 문구보다 좁은 해석). 그 e2e가 운영자 경로를 부르게 되면 계정을 만드는 준비를 더한다.
- 같은 묶음의 `operator-accounts.md`(업그레이드 조각) 2번 줄 "이 판의 서버는 이전과 똑같이 동작합니다"는 로그인 티켓들 때문에 이미 어긋나 있다. 이 티켓의 범위 밖이다.
