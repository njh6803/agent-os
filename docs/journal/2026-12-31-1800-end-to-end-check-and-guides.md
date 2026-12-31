# 로그인 안내부터 답까지의 전체 과정을 확인하고 안내서를 쓴다(step-up-login 10)

## 받은 지시문

next-session 지시문으로 연 세션이다. 사용자의 첫 메시지는 아래와 같다(붙여 넣은 글).

> 사용자: ".claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/step-up-login/issues/10-end-to-end-check-and-guides.md
>
> 다음 작업: .scratch/step-up-login/issues/10-end-to-end-check-and-guides.md. 로그인 안내부터 답까지 전체 과정을 시험으로 확인하고 운영자·사이트 개발자 안내서를 쓰는 step-up-login 마지막 티켓
> 다음 단계: 구현
> 어디서: 새 세션. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: /implement .scratch/step-up-login/issues/10-end-to-end-check-and-guides.md
> 브랜치: feature/10-end-to-end-check-and-guides
> 모델: Sonnet 5.6 / high
> 읽을 것: .scratch/plan.md
> 이어받을 상태: 없음
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다. 클라우드 세션이 이 티켓을 맡았는지는 세션 목록의 제목으로만 보았다(그 이름의 세션은 없었다)
> 이번 요청 범위: PR과 병합까지"

## 디자인 시스템 웹 편집 확인

화면 코드를 처음 고쳤다는 훅의 알림으로 `/sync-design-system 확인`을 불렀다. 판정은 `clean`이었고 결정은 `continue`였다. 웹에 보낸 것은 없다.

## 한 것

- 워크트리 `.claude/worktrees/10-end-to-end-check-and-guides`에서 `origin/dev`(`4af3274b`)를 기점으로 브랜치를 땄다.
- **브라우저 e2e:** 위젯 테스트 페이지 e2e에 명세 (가)의 첫 사례를 더했다(`login.e2e.ts`). 둘 다 사이트에서 로그인이 필요한 도구에 닿은 질문이 안내를 보이고, 안내의 단추로 로그인해 돌아오면 같은 대화에 답이 선다. 앞서 `recall` 에이전트가 도구(`fixture:add`)를 부르는 갈래를 더했고 규칙 파일에 `allow`와 `require_login`을 함께 적었다(`plugins.ts`). 새 사례는 구현 뒤에 돌려 통과했고(playwright 출력), `require_login` 줄을 지우는 변이로 빨강을 봤다(`tools/mutate.py`의 출력, 기준선 초록, 변이 빨강, 2026-12-31).
- **실제 모델 시험:** `tests/test_portal_llm.py`가 실행 둘이 끝나는 사례를 다루게 고쳤다(구현 전에 모델 없는 시험 8개가 빨간 것을 pytest 출력으로 봤다). `calc.llm.ts`에 셋째 사례를 더했다. `calc`를 다른 이름(`calc-login`)으로 복사한 에이전트를 시험용 플러그인 폴더에만 두고 `allow`와 `require_login`을 적는다. 저장소의 `calc` 표는 그대로다.
- **안내서:** `plugins/README.md`에 10절 "로그인한 사람만 쓰는 도구 정하기"를 더했다. `EMBED.md`는 처음부터 읽었고 사이트 개발자의 항목은 앞선 티켓이 이미 모두 적어 두어, "지킬 것"의 이름 목록에 새 클레임 둘을 더했다. `deploy/standalone/README.md`에 이미지 안의 안내서를 읽는 명령을 한 줄 더했다. `deploy/reference/README.md`는 아직 없다.
- **10절의 예시 확인:** 예시 규칙 파일을 `FilesystemPlugins.read_rules`로 읽고 `applied_rule`에 넣어 10절 표의 결과가 나오는 것을 손으로 봤다(`calc`의 `get-sum`은 `require_login`과 `allow`, `echo`는 둘 다 `allow`, `crm`은 `require_login`과 `default`).

## 사용자 스토리를 채우는 안내서 문장

- 43(로그인하기 전의 이름에 적으면 안 되는 것과 로그아웃할 때 할 일): `EMBED.md`의 "이 브라우저가 로그인하지 않은 채 받은 토큰의 `sub`만 적는다"와 "로그아웃하면 로그인하지 않은 사람에게 적는 `sub`를 새로 지으라".
- 58(쓰기 도구가 한 번 더 불릴 수 있다): `plugins/README.md` 10절의 "두 번 불리면 안 되는 도구에도 `require_login`을 적는다".
- 60(`require_login`과 `allow`를 함께 적으면 안 되는 때): 같은 절의 "무언가를 바꾸는 도구에는 `require_login`과 `allow`를 함께 적지 않는다".
- 64(바꾸는 차례): 같은 절의 "켜는 차례".
- 65(앞의 판으로 되돌릴 때): 같은 절의 "앞의 판으로 되돌릴 때".
- 69(뒤에 올 기능이 같은 실패 원인과 안내를 다시 쓴다)는 설계로 채워 안내서 문장이 없다.

## 옛 동작을 적은 글

`주체가 바뀌`, `앞 사람의 대화`, `사람이 달라`, `첫 실행의 주체`, `첫 실행의 것`, `첫 실행의 칸`으로 저장소를 Grep 도구로 훑고 걸린 줄을 읽었다. 기록(`.scratch/`, `docs/journal/`, ADR) 밖에서 걸린 코드 주석과 문서는 읽어 본 바로 모두 지금 동작과 맞았다. 앞선 티켓이 고쳤거나, 로그아웃과 다른 사람으로 바뀌는 때를 말하는 문장이다. 고친 것은 없다.

## 검사

- `pnpm -C web exec vitest run packages/e2e-stack apps/portal`: 658 통과, 1 건너뜀(명령 출력). `pnpm -C web typecheck`와 `eslint apps/portal/e2e packages/e2e-stack` 통과(종료 코드).
- `uv run --env-file ../../../.env pytest -m llm_portal -p no:cacheprovider -q`: `1 passed`, 183.63초. `LLM 토큰 합계 28,426(입력 28,120, 출력 306). 트레이스 5개, 모델 호출 8건.` 셋째 사례에서 모델이 `get-sum`을 불러 로그인 안내가 섰고, 로그인한 뒤 같은 대화에서 답을 받았다.
- `uv run pytest -q tests/test_assistant_plugin.py tests/tools/test_deploy_guide.py tests/test_portal_llm.py tests/tools/test_release.py`: `259 passed, 1 deselected`(명령 출력). `ruff format --check tests/test_portal_llm.py`, `pyright tests/test_portal_llm.py`, `tools/check_md_tables.py` 통과(종료 코드).
- `prettier --check`가 `login.e2e.ts` 하나를 걸러 `--write`로 맞췄다(명령 출력). 그 뒤의 `--check`는 돌리지 않았고 커밋의 pre-commit이 본다.
- 위젯 테스트 페이지 e2e 전체(`pnpm -C web/apps/portal exec playwright test`)는 인계하면서 도중에 멈췄다. 처음부터 다시 돌린다. 멈추기 전 로그에서 82개 중 앞의 48개가 `ok`였고, 09의 "앞의 대화가 남음" 사례와 이 티켓이 더한 "안내의 단추로 로그인해 답이 섬" 사례가 그 안에 있었다(로그 파일을 읽었다). 이어받은 세션이 처음부터 다시 돌려 `82 passed (3.8m)`였다(로그 파일, 아래 셀프 리뷰를 반영하기 전의 코드).

## 셀프 리뷰 (이어받은 세션)

`/code-review`, base `4af3274b`, 파일 14개, 커밋 0, 미추적 2. 표준 축(sonnet·high) Major 1, Minor·Nit 8. 명세 축 Major 1, Minor 3, Nit 1.

**고친 것**

- Major(표준): `docs/constitution/operations.md`의 `llm_portal` 설명이 사례 둘이었다. 사례 셋으로 고치고 ADR 0060에 이력 "2026-12-31 실제 모델 시험은 calc 예시의 사본으로 수락 조건을 본다"와 본문 포인터를 더하고 헌법 판을 3.4.14로 올렸다. **헌법 개정이라 사용자 승인을 받기 전에는 병합하지 않는다.**
- Major(명세): 릴리스 단락에 명세 "판을 올릴 때" 첫 항목의 둘(테스트 페이지에서 대화가 남는 것, 로그인 창을 위젯 페이지로 보내는 사이트의 빈 대화)과 앞의 판이 새 판의 실행을 못 읽는다는 주의가 없었다. 더했고 379자다.
- (가) e2e가 앞의 질문이 남는 것을 단언하지 않았다. `요청: before-the-gate` 단언을 더했다.
- 안내서 10절: 로그인 없이 쓰는 사이트로 첫 문장을 좁혔고, 로그인 주소가 없는 위젯의 문구를 "그 대신"으로 갈랐고, 배열·공통 표 이름의 오타는 파일 오류라고 적었고(`read_rules`에 넣어 봤다), 사용 한도는 `sub`가 바뀔 때만 새로 센다고 고쳤고, 예시로 파일을 통째로 바꾸지 말라는 문장을 더했고, "돌려 본 것" 절을 10절 밖(`##`)으로 뺐다.
- `tests/test_portal_llm.py`: 불리언 인자 `blocked`를 `_write_finished`로 갈랐고 `CASES`를 `REQUESTS`로 바꿨다.
- 브라우저 시험의 안내 locator와 단추를 `login-steps.ts`로 옮겼다.

**남긴 것:** `calc.llm.ts`와 `login.e2e.ts`의 두 실행을 단언하는 덩어리가 비슷하다(판단 항목). 에이전트 이름과 도구와 주체가 사례마다 달라 뽑지 않았다.

## 반영 뒤의 검사 (이어받은 세션)

- `pnpm -C web typecheck`, `eslint apps/portal/e2e`, `prettier --check apps/portal/e2e` 통과(종료 코드). `uv run pytest -q tests/test_portal_llm.py tests/test_screen_text.py`: `17 passed, 1 deselected`. 고친 파이썬 파일의 `ruff check`, `ruff format --check`, `pyright` 통과(종료 코드). `tools/check_adr_pointers.py`, `tools/check_md_tables.py` 통과(종료 코드).
- 더한 `요청: before-the-gate` 단언의 첫 판은 숨긴 접두어를 빼고 찾아 빨갰고(playwright 출력), 고친 뒤 그 사례만 `1 passed (1.3m)`였다.
- `uv run --env-file ../../../.env pytest -m llm`: `25 passed, 11706 deselected in 478.41s`. `LLM 토큰 합계 300,406(입력 294,114, 출력 6,292). 트레이스 34개, 모델 호출 69건.` 트레이스를 남기지 않은 시험 2개는 세지 못했다(명령 출력).
- 위젯 e2e `58 passed (3.4m)`, 위젯 관리 화면 e2e `13 passed (1.7m)`(playwright 출력).
- `-m llm_widget`: `2 passed`, 122.90초, `LLM 토큰 합계 24,055(입력 23,715, 출력 340). 트레이스 3개, 모델 호출 6건.` `-m llm_portal`: `1 passed`, 111.47초, `LLM 토큰 합계 28,426(입력 28,120, 출력 306). 트레이스 5개, 모델 호출 8건.`(명령 출력)
- 단독 배포 e2e `42 passed (16.6m)`(playwright 출력). 시험이 지은 이미지 `agent-os-e2e/agent-os-runtime:0.1.0-rc.1`의 `/usr/share/agent-os/plugins/README.md`는 저장소의 `plugins/README.md`와 `sha256sum`이 같다(손으로 `docker run --entrypoint sha256sum`을 쳤다). `deploy/standalone/README.md`에 더한 `docker compose run` 꼴 그대로는 치지 않았다.
- `-m llm_local`은 돌리지 않는다. 이 변경에는 병합 조건의 범위(`operations.md` LLM 테스트의 "범위")에 든 경로가 없다. 위 "남은 일" 4는 해당하지 않는다.

- 커밋의 pre-commit이 처음에 둘로 빨갰다(명령 출력). `check-mutations`는 `.scratch/portal-login/probes/llm_login_mutations.toml`의 원문(`usesLlmAgent: true,`)을 이 변경이 깨서였고, 새 원문(`llmAgent: LLM_AGENT,`)으로 고쳐 `tools/mutate.py --staged`가 `문제 0`이었다. 그 변이는 실제 모델을 불러 다시 돌리지 않았다. pytest는 `tests/tools/test_manage.py`의 `test_한쪽의_env_를_고치지_못하면_그쪽은_띄우지_않고_다른_쪽을_띄운다` 하나였다. 이 PC의 Git Bash는 임시 폴더를 `/tmp/…`로 부르는데 시험이 `C:/…`를 기대해서다(출력과 `mount`를 손으로 봤다). `origin/dev`의 CI(리눅스)는 `c741524a`와 `8a833df9`에서 성공이었다(`gh run list`).

- 아래 답대로 그 단언만 bash가 `cd` 뒤 `pwd`로 내는 폴더 이름(`_shell_path`)과 견주게 고쳤다. `uv run pytest -q tests/tools/test_manage.py`: `81 passed in 90.37s`. 고친 파일의 `pyright`, `ruff check`, `ruff format --check` 통과(종료 코드).

## 사용자의 결정 (이어받은 세션)

선택 화면 둘의 답을 그대로 옮긴다.

> 사용자: "이 PR에서 고치기 (추천)". 그 선택지의 설명: "그 검사 한 줄만 bash가 실제로 부르는 폴더 이름과 견주게 고칩니다. manage.sh는 그대로이고 리눅스에서의 판정도 같게 둡니다. 대신 다른 기능의 시험 수정이 이 PR에 섞입니다." 질문은 "커밋 전 전체 검사가 이 PC(윈도)에서만 실패하는 시험 하나에 막혔습니다…"였다.

> 사용자: "승인". 그 선택지의 설명: "설명, 판 번호 3.4.14, ADR 0060 이력이 지금 내용 그대로 병합됩니다." 질문은 "병합 전에 헌법(docs/constitution) 개정 3.4.14를 승인해 주시겠어요?…"였다. 위 "셀프 리뷰"의 "승인을 받기 전에는 병합하지 않는다"는 이 답으로 풀렸다.

## 디자인 시스템 확인 (이어받은 세션)

화면 코드 알림이 이 세션에도 와서 `/sync-design-system 확인`을 불렀다. 아티팩트가 다른 조직 소속으로 표시돼 읽을 때마다 사용자 승인이 필요해, 내용은 읽지 않았다. 대신 `get_artifact`의 메타데이터로 지금 판이 `1798599600-b685`임을 봤다. 앞부분을 유닉스 시각으로 읽으면 2026-12-30 03:00Z이고 앞 세션의 `clean` 판정보다 앞선다(판 문자열의 뜻은 어림). 이 세션이 고친 화면 쪽 파일은 `web/apps/portal/e2e/`의 시험뿐이다.

## 정한 것

- 업그레이드 안내와 커밋 제목의 `!`는 넣지 않는다. 업그레이드할 때 운영자가 해야 하는 일이 없다고 판단했다(명세와 변경을 읽고 내린 판단).
- 이 티켓은 step-up-login의 마지막 열린 티켓이다. 티켓을 `done`으로 닫는 커밋에 `.scratch/step-up-login/plan.md`의 `**끝:** 2026-12-31`, 기능 단락(`docs/release-notes/features/step-up-login.md`, 썼다), `uv run python tools/plan_table.py`가 고친 `.scratch/plan.md`를 함께 싣는다. 티켓의 "검증 명령이 모두 초록이다" 상자는 코드 커밋이 pre-commit을 지난 뒤의 커밋에서 표시한다.

## 남은 일

1. `/code-review`(base `origin/dev` `4af3274b`, 커밋하지 않은 변경 전체와 미추적 파일 둘)와 반영.
2. e2e 넷: 위젯 테스트 페이지, 위젯, 위젯 관리 화면, 단독 배포. 단독 배포가 이미지를 지은 뒤 `deploy/standalone/README.md`에 더한 `cat` 명령이 이미지에서 안내서를 내는지 본다(아직 실제 이미지에 쳐 보지 않았다).
3. `-m llm`, `-m llm_widget`. `-m llm_portal`은 위에서 통과했다.
4. 로컬 모델 시험: `uv run --env-file ../../../.env python tools/llm_local.py run`을 `--yes` 없이 쳐 예상 비용을 사용자에게 보여 확인받은 뒤에만 `--yes`.
5. 린트, 타입체크, 커밋(pre-commit은 백그라운드), 푸시, PR, CI, 병합(`next-session` `merge.md`의 "워크트리에서 병합할 때").

## 끝 보고에 넣을 것: 시작할 때의 `tidy-checkouts`

주 체크아웃을 `4af3274b`로 당겼다. 병합된 워크트리 셋(`shared-database-design`, `09-test-page-keeps-the-conversation-after-login`, `mcp-trust-design`)과 자리표시 브랜치를 지웠고, 그 가운데 09와 `mcp-trust-design` 워크트리를 쥔 쉬는 세션의 프로세스를 끝냈다. 남긴 것은 `01-gemma4`, `13-end-to-end`, 앱이 관리하는 워크트리 셋, 병합된 PR이 없는 워크트리, 다시 만들 수 없는 무시된 `out/` 파일이 든 워크트리다(이 절은 압축 전 요약에서 옮겼고 명령 출력을 다시 보지 않았다).

## 인계

세션 컨텍스트가 인계 문턱을 넘어(`hook_handoff`, 경계 `셀프 리뷰 직전`) 새 세션에 넘긴다. 이 세션의 지금 제목은 `feature/10-end-to-end-check-and-guides`다. 이 세션의 사용자 프롬프트는 위 "받은 지시문" 하나다.

```
다음 작업: .scratch/step-up-login/issues/10-end-to-end-check-and-guides.md. 로그인 안내부터 답까지 전체 과정을 시험으로 확인하고 운영자·사이트 개발자 안내서를 쓰는 step-up-login 마지막 티켓
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/step-up-login/issues/10-end-to-end-check-and-guides.md
브랜치: feature/10-end-to-end-check-and-guides
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: 없음
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 구현과 안내서는 썼고, 남은 검사와 병합까지의 순서는 일지의 "남은 일" 절에 있다. 디자인 시스템 확인은 clean이었다. 일지: docs/journal/2026-12-31-1800-end-to-end-check-and-guides.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-31T09:03:42Z

## 인계 (두 번째, 커밋 뒤)

이어받은 세션이 코드와 안내서의 커밋(pre-commit 전부 통과, `git commit` 출력)을 마치고 세션 컨텍스트가 인계 문턱을 넘어(`hook_handoff`, 경계 `커밋 뒤`) 새 세션에 넘긴다. 이 세션의 지금 제목은 `feature/10-end-to-end-check-and-guides`다. 이 세션의 사용자 프롬프트는 위 "받은 지시문" 하나이고, 사용자의 결정은 위 "사용자의 결정" 절의 둘이다.

```
다음 작업: .scratch/step-up-login/issues/10-end-to-end-check-and-guides.md. 로그인 안내부터 답까지 전체 과정을 확인하고 안내서를 쓰는 step-up-login 마지막 티켓. 코드 커밋은 했고 티켓 닫기와 PR, 병합이 남았다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/step-up-login/issues/10-end-to-end-check-and-guides.md
브랜치: feature/10-end-to-end-check-and-guides
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: 없음
이어받을 상태: 인계: 커밋 뒤. 셀프 리뷰, 남은 검사, 코드와 안내서의 커밋까지 마쳤고 아직 푸시하지 않았다. 남은 것은 차례로 (1) 티켓 done 커밋(기능 계획의 끝 줄, 커밋하지 않은 docs/release-notes/features/step-up-login.md, tools/plan_table.py, 일지), (2) PR 직전 리뷰, (3) 푸시와 PR, CI, 병합, (4) 회고와 다음 지시문이다. 헌법 3.4.14 개정은 사용자가 승인했다. 일지: docs/journal/2026-12-31-1800-end-to-end-check-and-guides.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-31T10:29:35Z

## 티켓 닫기와 PR (셋째 세션)

이 세션의 사용자 프롬프트는 위 "인계 (두 번째, 커밋 뒤)"의 지시문 하나다(붙여 넣은 글).

- **PR 직전 리뷰:** `coderabbit-review` 서브에이전트가 CodeRabbit CLI 0.7.5를 돌렸다. `review_completed`, findings 0, 종료 코드 0이다(서브에이전트 보고). `coderabbit auth status`는 `Seat: not assigned`, `Plan: Free`였다. 범위는 `4af3274b`와의 merge-base 이후 커밋과 미추적 파일까지다. 유효, 오탐, 보류로 가를 지적이 없었다.
- **위젯 테스트 페이지 e2e:** 앞 절의 전체 실행은 셀프 리뷰를 반영하기 전 코드였고 반영 뒤에는 더한 사례만 다시 돌렸다. `97b4aa1c`의 코드로 `pnpm -C web/apps/portal exec playwright test`를 다시 돌려 `82 passed (3.9m)`였다(명령 출력).
- **티켓 닫기:** 티켓을 `done`으로 바꾸고 칸을 모두 표시했다. 기능 계획에 `**끝:** 2026-12-31`을 적고 `tools/plan_table.py`를 돌렸다. 기능 단락도 같은 커밋에 싣는다.
