# 위젯 테스트 페이지 용어 정리 (chore/widget-test-page-term-leftovers)

세션 제목: chore/widget-test-page-term-leftovers (인계하기 전 제목)

## 사용자 프롬프트 원문

> 사용자: 대기열 widget-test-page-term-leftovers-before-portal-admin을 티켓 .scratch/harness/issues/widget-test-page-term-leftovers.md로 쓰고 한다
>
> 다음 작업: 받는 세션이 쓸 .scratch/harness/issues/widget-test-page-term-leftovers.md. 살아 있는 코드와 문서에 남은 옛 이름 "위젯 미리보기 페이지"를 "위젯 테스트 페이지"로 바꾼다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 4 중 1. (…) 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고 (…) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 브랜치: chore/widget-test-page-term-leftovers
> 모델: Sonnet 5.5 / high
> 이번 요청 범위: PR과 병합까지

## 한 일

- `tidy-checkouts`를 돌았다. 주 체크아웃(루트)을 `origin/dev`로 당겼고(깨끗했고 로컬 커밋이 없었다), 병합된 워크트리 둘(`check-quotes-false-warnings`, `precommit-slow-run-breakdown`)을 쉬는 세션의 프로세스를 끄고 지웠다. 휴지통에 남은 `node_modules` 둘은 실행 중인 node와 esbuild 프로세스가 쥐고 있어 못 비웠다(다음 정리가 다시 본다).
- 워크트리 `.claude/worktrees/widget-test-page-term-leftovers`에 들어가 브랜치 `chore/widget-test-page-term-leftovers`를 땄다(기준 `c2da7f440`).
- 티켓 `.scratch/harness/issues/widget-test-page-term-leftovers.md`를 썼다(`Status: in-progress`, 수용 기준 체크박스는 아직 비어 있다).
- 옛 이름 "위젯 미리보기 페이지"를 새 이름으로 바꿨다. 치환 스크립트는 스크래치(`rename_term.py`)에만 있고 커밋하지 않는다. 범위는 `docs/journal/`, `docs/adr/`, `.scratch/` 바깥의 추적 파일 전부이고 `CONTEXT.md`는 뺐다(피할 말 두 줄이 옛 이름을 적는 것이 일이다). 갈라진 꼴(`위젯` 끝에서 줄을 바꾼 주석)과 밑줄 꼴(시험 함수 이름) 넷도 정규식으로 따로 찾아 바꿨다. 바뀐 파일은 65개다.
- 프로브·카나리아 세 군데는 바뀐 시험 이름과 규칙 문장에 맞췄다: `.scratch/pilot-portal/probes/page_and_static_mutations.toml`의 `-t` 필터 둘, `.scratch/web-widget/probes/canary/http_rule_llm_widget.toml`과 `tests_rule_llm_widget.toml`의 `expect` 한 줄씩.

## 결정과 번복

- 처음에는 아직 끝나지 않은 기능(portal-admin, portal-login 등)의 `.scratch` 계획·명세·티켓도 바꿨다가 되돌렸다. 그 글들은 ADR 결정 제목을 따옴표로 인용하고("ADR 0064 결정 "위젯 미리보기 페이지 설정…""), "옛 이름 위젯 미리보기 페이지"처럼 옛 이름 자체를 말하는 문장도 있어, 기계적으로 바꾸면 인용이 ADR 본문과 어긋나고 뜻이 뒤집힌다(`portal-login` 계획의 "미리보기 페이지는 테스트 페이지로 이름이 바뀌고"가 "테스트 페이지는 테스트 페이지로"가 되었다). 그래서 `.scratch` 본문은 대기열이 센 범위(63파일 135줄은 `.scratch` 제외)대로 두고, 티켓 "바꾸지 않는 것"에 까닭을 적었다.
- ADR 이력 한 줄을 다는 일은 하지 않기로 했다. 용어집의 "피할 말"이 대응을 이미 알리고 이 일은 결정을 바꾸지 않는다(대기열 항목이 그 판단을 이 세션에 맡겼다).

## 검증 결과

아래의 통과·실패와 수는 모두 이 세션이 손으로 친 명령의 출력을 읽은 것이다(커밋한 프로브가 다시 내는 값이 아니다). 부하 탓이라는 해석은 어림이다.

- `uv run ruff check .`, `uv run ruff format --check .`: 통과.
- `PYTHONUTF8=1 uv run python tools/mutate.py --check`로 변이 표 넷(pilot-portal 셋, release-image의 deploy_guide): 모두 원문이 한 번씩 있다. `tools/canary.py --shape`와 `--preflight`로 카나리아 둘: 통과. `claude -p`는 돌리지 않았다.
- `uv run python tools/plan_table.py`: `.scratch/plan.md`가 바뀌지 않았다.
- `uv run python tools/run_checks.py`(약 20분): `check-notes`, `check-ticket`, `lint-imports`, `check-instructions`, `check-type-escapes`, `pyright`(둘), `web-verify`가 통과했고 pytest는 9650 통과, 2 실패였다. 실패 둘(`tests/tools/test_probe_kit.py`의 배출 제한 시간, `tests/tools/test_rerun_runner.py`의 같은 갈래 두 회차)은 이름 바꾸기와 무관한 시간 의존 시험이고, 둘을 단독으로 다시 돌리니 78 통과였다. 다른 세션이 함께 돌던 20분 동안 부하 속에서만 난 것으로 본다(근거: 같은 파일 단독 재실행의 결과를 손으로 봤다).
- `pnpm -C web/apps/portal exec playwright test`(위젯 테스트 페이지 e2e): 인계 전 실행은 끝 알림이 없어 결과가 없었다. 이어받은 세션이 다시 돌렸고 36개가 모두 통과했다(2.4분, 손으로 로그 끝을 읽었다).

## 셀프 리뷰

이어받은 세션이 `code-review`를 돌렸다. 범위는 기준 `c2da7f440`, 변경 68파일(144줄 추가·144줄 삭제), 미추적 2, 커밋 0이다. 표준 축(sonnet·high)과 명세 축 모두 Critical·Major가 없었다. 두 축은 갈래 꼴·밑줄 꼴 잔존 0, 화면 글과 시험의 일치, 변이 표 `-t` 필터와 카나리아 `expect`의 일치를 각자 명령으로 확인했다고 보고했다(서브에이전트의 보고이고 이 세션이 그 명령을 다시 치지는 않았다. 이 세션이 손으로 본 것은 `git grep "미리보기 페이지"`의 잔존이 `CONTEXT.md`의 "피할 말" 두 줄과 일지뿐인 것과 e2e 36개 통과다).

- 고친 것: (1) 티켓의 "약 4분의 3"은 portal-admin 계획에서 옮겨 온 수인데, 앱·e2e 둘·`deploy/` 세 범주를 다시 세니 변경 144줄 중 85줄(약 59%)이라 "절반이 넘는 줄"로 고치고 센 결과를 적었다(이 세션이 `git diff --numstat`를 손으로 쳤다. 서브에이전트는 기준 커밋에서 센 84/135로 약 62%를 냈다). (2) `page_and_static_mutations.toml` 3줄의 따옴표 안 이름이 바꾼 `-t` 필터와 어긋나 새 이름으로 맞췄다(`mutate.py --check` 22개 변이 모두 원문 한 번씩). (3) 수용 기준 6번의 "글자 수가 늘어"는 새 이름이 한 글자 짧아 틀린 전제라 고쳤다.
- 남긴 것: 대기열 항목의 머리 문장에 든 "약 4분의 3"은 항목을 만들 때의 기록이라 그대로 둔다. ADR 0050 이력은 티켓의 "이력 한 줄을 다는 일도 하지 않는다"가 이미 답한다. 카나리아 명세의 "최신 결과" 주석은 `claude -p`를 돌리지 않았고 티켓이 요구하지 않아 갱신하지 않았다.
- 다시 돌린 명령: 커밋이 부르는 pre-commit의 결과로 갈음한다(결과는 커밋 뒤에 적는다).

## 인계

경계 `셀프 리뷰 직전`. 다음 세션이 할 일: 커밋하지 않은 변경을 `/code-review`로 보고 Critical·Major를 고친다. 위젯 테스트 페이지 e2e를 다시 돌린다. 티켓 수용 기준을 채우고 상태를 `done`으로 바꾼다. 대기열 항목 `widget-test-page-term-leftovers-before-portal-admin`의 상태를 `닫힘 (...)`으로 고친다. 커밋하고 PR을 열고 병합까지 간다(병합은 워크트리 사본의 next-session `merge.md` "워크트리에서 병합할 때"를 Read로 열어 따른다).

open-session을 부른다 2026-12-14T18:32:54Z
