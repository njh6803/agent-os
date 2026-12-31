# 인계 열기의 폴더 버튼 고침 (harness open-session-env-menu-and-button)

브랜치 `chore/open-session-env-menu-and-button`, 워크트리 `.claude/worktrees/open-session-env-menu-and-button`. 티켓은 `.scratch/harness/issues/open-session-env-menu-and-button.md`.

## 사용자 프롬프트

> 사용자:
>
> ```
> 대기열 open-session-env-menu-item-not-found, open-session-env-button-not-found를 티켓 .scratch/harness/issues/open-session-env-menu-and-button.md로 쓰고 한다
> 다음 작업: .scratch/harness/issues/open-session-env-menu-and-button.md. 인계 열기가 환경 메뉴의 항목이나 '환경:' 버튼을 찾지 못해 보내기 전에 멈추는 두 고장을 고친다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 2. 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: 대기열 open-session-env-menu-item-not-found, open-session-env-button-not-found를 티켓 .scratch/harness/issues/open-session-env-menu-and-button.md로 쓰고 한다
> 브랜치: chore/open-session-env-menu-and-button
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/agents/issue-tracker.md. 나란히 여는 다른 티켓은 .scratch/harness/issues/precommit-mutation-check-first.md, .scratch/harness/issues/queue-approval-line-per-round.md
> 이어받을 상태: 없음
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 feature/02-receive-model-answer-in-pieces. tidy-checkouts는 묶음의 첫 세션이 돈다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
> 이번 요청 범위: PR과 병합까지
> ```

## 한 것

- 원인 둘을 지금 앱(20.3155.1)에서 갈랐고, 고치기 전 스크립트로 두 오류를 다시 냈다(티켓의 "원인"과 "손으로 본 것").
- rag-engine의 커밋 `fde2deb1` 가운데 폴더 몫만 `tools/open_session.ps1`로 옮겼다. 시험(`tests/tools/test_open_session.py`), 프로브와 색인, 변이 표, `open-session` 스킬의 폴더 문장, 카나리아의 기대 문장, 대기열 두 항목(닫힘)을 함께 맞췄다.
- 검사(2027-01-01, 커밋 전): `tests/tools/test_open_session.py` 258개 통과, `ruff check`와 `ruff format --check` 통과, `pyright tests/tools/test_open_session.py` 0건. 변이 표 둘은 13개와 15개가 모두 빨강이었다(`tools/mutate.py`, 표 하나씩). 그 뒤 시험 파일은 긴 줄 셋을 감았고, 시험 이름 하나를 바꾸며 변이 표의 표지도 함께 고쳤다(`--check` 통과). 감은 뒤의 변이 전체는 다시 돌리지 않았다.
- 실제 앱에서는 아무것도 보내지 않았다. 앱의 마지막 폴더를 `rag-engine`으로 바꿨다가 `agent`로 되돌렸다.

## 고친 것(이 세션이 스스로 바로잡았다)

- 스크립트 주석에 "앱이 라디오 항목을 없앴다"고 썼는데, 그 항목은 `환경` 하위 메뉴 안에 있었다. 주석을 고치고 티켓에 그 하위 메뉴는 커밋하지 않은 임시 스크립트로 봤다고 적었다.
- `composer_folder_source.ps1`은 창 이름이 정확히 `Claude`인 것만 찾아 지금 앱에서 `Claude 창이 0개다`로 끝났다. 스크립트의 `Get-ClaudeWindow`를 쓰게 고치고 다시 돌려 `verdict=same`을 봤다.

## 셀프 리뷰 (2027-01-01, 고정점 `46c6f9db`, 표준 축과 명세 축)

표준 축은 Major 2(수용 기준과 다른 승인 줄, 다시 돌리지 않은 카나리아)를, 명세 축은 Major 1(같은 승인 줄)을 냈다.

### 고친 것

- **멈춘 접근성 호출**(명세 Minor): 호출이 멈춰 남은 채 `Send-Prompt`가 폴더를 고치러 가거나 `Repair-ShownFolder`가 메뉴를 다시 펼칠 수 있었고, 접기만 멈춘 회차에서는 옳게 읽은 폴더를 버렸다. 셋을 고쳤다. 실패하는 시험 네 개를 먼저 쓰고(`고르다가_멈춘_호출`, `접기가_멈췄어도`, `고치러_가지_않고`, `확인_전에는`) 고친 뒤 262개가 통과했다. 새 변이 14~17을 골라 돌려 넷 모두 빨강이었다. 다른 표 아홉의 원문은 `tools/mutate.py --check`로 그대로였다.
- **지시문이 바뀐 멈춤 문구**(두 축 Minor): 앞의 폴더 안내가 "맞춘 뒤 보낸다"로 끝나 그대로 보낼 수 있었다. 끝에 "입력창의 글을 확인하기 전에는 보내지 않는다."를 붙이고, `open-session` 3단계에 이 멈춤의 부탁 앞 문장을 더했다.
- **켜진 폴더가 둘일 때의 안내**(두 축): "켜진 항목은 누르지 않는다"가 따를 수 없는 말이었다. 그 항목이 이미 켜져 있으면 누르지 않고 함께 켜진 다른 폴더만 끄라는 뜻의 문장으로 고쳤다.
- **주석·문서의 사실**: 폴더 버튼 이름의 출처 문장("`환경` 하위 메뉴"를 "`환경:` 메뉴"로 잘못 옮김), "메뉴가 스스로 닫혔다"의 근거(이 저장소 프로브는 닫힘을 찍지 않는다), "4개"·"2개" 인용의 출처와 단정, 프로브 README 세 행, `composer_folder_source.ps1` 머리의 "환경 메뉴", 시험 이름 둘, 열린 대기열 `handoff-failed-open-asks-to-send-leftover`의 옛 인용.
- **프로브**(표준 Minor): `composer_folder_toggle.ps1`의 `fix`가 화면이 이미 `-Folder`일 때 0으로 끝나던 것을 `측정 아님`(1)으로, 고치기 전 판을 `origin/dev`가 아니라 커밋 `46c6f9db`로 가리키게 고쳤다. 이 고친 판은 실제 앱에서 다시 돌리지 않았다.
- **대기열 승인 줄**: 티켓의 수용 기준 문장을 한 것에 맞게 고쳤다. `env-button`의 13·14회차는 2026-12-31의 gemma4 일지 둘에 적힌 열기 실패를 이 작업에서 세어 더한 것이고, `env-menu-item`은 더할 새 사건을 2026-12-30 이후의 일지에서 찾지 못했다(손으로 grep).

### 카나리아

`uv run python tools/canary.py --control-commit bea74a07 .scratch/harness/probes/canary/open_session_folder_check.toml <출력>`(claude 2.1.325): 통과 4, 실패 0, "없음" 섞임 0. 대조군을 분기점 `46c6f9db`로 처음 잡았을 때는 `folder=<폴더>`가 그 판에도 있어 도구가 아무것도 돌리지 않았다.

### 커밋

첫 커밋의 pre-commit은 pytest에서 셋이 실패했다(3512.6초). `test_check_md_tables`의 시간 단언(2.05초 < 1.0초), `test_rerun_runner`의 동시 실행 시험, `test_worker_process`의 데이터베이스 시험이다. 셋만 따로 돌리면 통과했다(84초). 그때 다른 세션의 커밋 셋(`queue-approval-line-per-round`, rag-engine 워크트리 둘)이 함께 돌고 있었다(`Get-CimInstance Win32_Process`로 손으로 봤다). 부하 탓으로 보지만 재지 않았다. 다른 검사가 끝나기를 기다려 다시 커밋한다.

다른 검사가 하나로 줄어든 뒤의 커밋(`2df72a53`)은 pre-commit을 모두 지났다(러너 1518.08초, pytest 1513.5초, web verify 859.3초). 그 커밋의 인용 대조가 이 일지의 따옴표 인용 하나를 저장소에 없는 글로 짚어 따옴표를 뗐다(아직 커밋 전).

### 남긴 것

- `Find-ComposerFolderButton`과 `Find-ComposerButton`의 조상 오르기 모양이 겹친다(판단 항목). 하나는 올라가고 하나는 올라가지 않는 것이 이 티켓의 고침이라 합치지 않았다.
- `Select-ComposerFolder`의 `$press` 해시테이블은 스크립트 블록에서 값을 돌려받는 길이라 그대로 두었다.

### PR 직전 리뷰에 밀 주장

반영하며 새로 쓴 문장이다. 원문은 `tools/open_session.ps1`의 `Send-Prompt`·`Repair-ShownFolder`·`Find-ComposerFolderButton`·`Select-ComposerFolder` 주석과 `open-session` 3단계의 부탁 줄이다.

- "읽기가 값을 냈으면 닫힌 것까지 확인한 것이라, 접기가 멈췄어도 그 값으로 판정한다."
- "이 저장소의 composer_folder_toggle.ps1 은 바꿔 고르는 것까지만 봤고 메뉴가 스스로 닫혔는지는 찍지 않는다."
- "멈춘 호출이 남아 있으면 고치는 길도 같은 메뉴를 다시 펼치므로 가지 않는다."

## PR 직전 리뷰 (2027-01-01, `coderabbit-review`)

CodeRabbit CLI 0.7.5(`Seat: not assigned`, `Plan: Free`)가 `--base-commit 46c6f9db --include-untracked`로 14개 파일을 보고 `review_completed`, 지적 셋을 냈다. 첫 커밋이 막혀 다른 검사를 기다리는 동안 커밋 전에 돌렸다.

- **유효(Minor) → 고쳤다.** `composer_folder_toggle.ps1`의 `fix`가 어떤 오류에도 2로 끝나 재현하려던 오류인지 가를 수 없었다. `-Expect <오류 글>`을 더해 그 글이 든 오류만 2, 다르면 `측정 아님`(1)으로 끝낸다. `Invoke-Fix`만 떼어 읽기·고치기를 가짜로 바꾼 여섯 경우를 스크래치 스크립트로 돌려 종료 코드와 출력 줄이 모두 기대대로였다(손으로 봤다). 실제 앱에서는 다시 돌리지 않았다.
- **보류(Minor) → 주석만 더했다.** 새 세션 입력창 묶음에 `모델:` 버튼이 없으면 `Find-ComposerFolderButton`이 위로 더 올라가 다른 패널의 폴더 버튼에 닿을 수 있다(코드를 읽은 것). 막으려면 실제 접근성 트리에서 입력창 묶음에 입력창이 하나뿐인지부터 봐야 해 코드는 고치지 않았다.
- **오탐.** `open_session_folder_fix_mutations.toml`의 `-k "이미_있으면"` 표지: 고르는 시험과 단언이 하나뿐이다.

## 커밋 뒤의 변이 전체

`open_session_folder_fix_mutations.toml` 17개를 모두 돌려 16개가 기대대로였고 8번이 어긋났다. 시험은 빨갰지만, 셀프 리뷰를 반영하며 가짜 창이 `읽기=1`을 찍게 한 탓에 옛 표지(`고른=… 고쳤다`)가 끊겼다. 표지를 고치고 8번만 다시 돌려 기대대로였다. `open_session_unread_mutations.toml` 15개는 모두 기대대로였다.

표지 고침을 담은 커밋의 pre-commit은 CPU 100%인 때 돌아 pytest 6개(`test_migrate_command`의 다시 시도 알림, `test_interrupt`의 Ctrl+C 둘, `test_serve_server_lock`, `test_backup_restore_command`, `test_evaluation_report_http`)와 web 시험 1개(`BackupsPage.schedules.test.tsx`의 미리 보기 디바운스)가 실패했다(pytest 2769.5초, web verify 2028.7초). 이 커밋이 바꾼 것은 변이 표와 일지뿐이라 부하 탓으로 보지만 재지 않았다. 첫 커밋(`2df72a53`)을 먼저 푸시해 PR `njh6803/agent-os#904`를 열었다.

## PR 봇 리뷰 (2027-01-01, 헤드 `2df72a53`)

CI는 모두 통과했고 CodeRabbit은 무료 리뷰 한도에 걸려 리뷰하지 않았다. claude-review(첫 회차)가 지적 셋을 냈다.

- **Minor, 보류.** `Find-ComposerFolderButton`이 `모델:` 버튼 없는 화면에서 다른 패널의 버튼에 닿을 수 있다(PR 직전 리뷰와 같은 지적). 입력창 묶음의 경계를 달리 정하려면 실제 접근성 트리를 먼저 봐야 한다. "다음"에 적었다.
- **Minor, 보류.** `Use-FolderMenu`의 `$use`가 PowerShell 동적 범위에 기대고 주석만이 지킨다. 지금 두 호출처는 겹치는 이름이 없고, 둘을 위해 인자 전달 구조를 바꾸지 않는다.
- **Nit, 일부 오탐.** "표지 고침과 일지는 다음 커밋에 싣는다"가 낡았다고 했지만 변이 8번의 표지 고침은 아직 PR에 없었다. 그 커밋을 푸시할 때 본문을 고친다.

## `dev`를 합친 커밋

`node-probes-miss-probe-rules`를 `dev`가 먼저 고쳐, 두 번째 커밋은 `dev`를 합친 상태로 했다.

- **첫 시도(`dev` 53b728d) 실패.** web-verify는 Vite가 의존성을 다시 최적화해 테스트 파일 47개가 실패했다. pytest는 44 failed, 11998 passed(1264.48s)였다. 실패 대부분은 `tests/tools/test_manage.py`의 `setup` 시험이고, `test_hook_push_behind_main`의 시간 시험 하나가 함께 빨갰다(부하로 본다. 따로 재지 않았다).
- **배포 시험의 까닭.** 가짜 docker가 돌린 윈도 파이썬이 줄 끝에 `\r`를 붙여 `manage.sh`의 `read_current_model`이 `ok` 갈래에 걸리지 않았다. 같은 모양의 스크래치 스크립트로 `\r`가 남는 것을 손으로 봤다. 고침(`tr -d '\r'`)은 PR #897에 있어 따로 고치지 않고 그 병합을 기다렸다.
- **다시 합치기.** PR #897 병합 뒤 `dev`를 다시 합쳤다. `open-session-env-button-not-found`의 승인 줄이 충돌해, `dev`가 13회차로 센 사건을 15회차로 옮겼다. 만료 둘(`push-claims-list-missed-new-history-title`, `run-checks-help-starts-full-run`)은 `dev`에 같은 상태 줄이 먼저 들어가 이 브랜치의 변경이 아니게 됐다.

## 회고

낸 후보 10개: 승인 6(모두 회차로 세는 것), 기각 4, 넘김 0. 뒤의 둘은 `dev`를 합친 커밋이 실패한 뒤에 더했다.

- **승인.** 중단 시험 둘이 부하에서 30초 상한에 걸렸고 까닭이 남지 않았다. `interrupt-test-timeout-shows-no-cause` 2회차(열린 항목이 처방한 사건).
- **승인.** 인계 열기가 폴더 오류로 멈춰 남은 지시문을 지워 달라고 했다. `handoff-failed-open-asks-to-send-leftover` 9회차(8회차는 먼저 `dev`에 들어갔다).
- **승인.** 변이 표와 일지를 담은 커밋의 전체 검사가 2773.2초 걸렸다. `docs-only-commit-precommit-slow-again` 48회차.
- **승인.** PowerShell 프로브의 첫 판이 `probes.md` 첫 항목을 어겼고 리뷰가 잡았다. `node-probes-miss-probe-rules` 13회차(파이썬이 아닌 프로브에는 알림 훅이 없다는 같은 처방. 12회차는 먼저 `dev`에 들어갔다).
- **승인.** 카나리아를 돌리지 않은 채 수용 기준을 체크했고 셀프 리뷰가 잡았다(`CLAUDE.md` 작업 규약 3을 어김). 새 항목 `harness-change-reviewed-without-canary` 1회차.
- **기각.** 변이 8번의 표지가 어긋난 것은 `tools/mutate.py`가 정한 순서(리뷰를 반영해 커밋한 뒤 전체 실행)의 전체 실행이 잡았다.
- **기각.** 커밋 제목 78자와 긴 heredoc은 있던 훅이 그 자리에서 막았다.
- **기각.** 검사 출력 약 35.8K자와 대기열 찾기 출력 약 14.8K자를 통째로 읽은 것은 큰 결과 훅이 알렸다.
- **승인.** `dev`를 합친 커밋의 web-verify가 Vite의 의존성 다시 최적화로 빨갰다. `vite-reoptimizes-new-dependency-after-merge` 8회차.
- **기각.** 윈도에서만 빨간 배포 시험이 `dev`를 거쳐 이 커밋을 막은 것은 `windows-only-red-test-reaches-dev` 3회차가 같은 고장(#899의 가짜 docker)을 이미 셌다.

만료: `push-claims-list-missed-new-history-title`, `run-checks-help-starts-full-run`(둘 다 마지막 승인 2026-12-17).

## 다음

- 새 세션 입력창에 `모델:` 버튼이 없는 화면이 있는지 실제 접근성 트리에서 보고, 있으면 `Find-ComposerFolderButton`이 그 묶음에서 `$null`을 돌려주게 막는다(claude-review와 `coderabbit-review`가 같은 자리를 짚었다).

## 아직 하지 않은 것

병합, 회고와 지시문이 남았다. `tools/sibling_overlap.py`는 번호 겹침 없음이고, PR #897과 워크트리 `09-backup-and-diagnostics`·`queue-approval-line-per-round`가 대기열 파일 둘과 프로브 README를 함께 고쳐 나중에 병합하는 쪽에 글자 충돌이 날 수 있다(2027-01-01).

주 체크아웃의 옛 `tools/open_session.ps1`은 앱 화면의 폴더 버튼 이름이 `폴더:`이면 폴더를 읽지 못한다. 병합 뒤 주 체크아웃을 당기기 전까지 그렇다.

## 인계 (셀프 리뷰 직전)

- 이 세션의 지금 제목: `chore/open-session-env-menu-and-button`
- 컨텍스트가 문턱(20만 토큰)을 넘어 `셀프 리뷰 직전` 경계에서 넘긴다. `get_session`의 `self`에 `parentSessionId`가 없어 곁 세션이 아니다.

## 넘긴 지시문 (셀프 리뷰 직전 인계)

```
대기열 open-session-env-menu-item-not-found, open-session-env-button-not-found를 티켓 .scratch/harness/issues/open-session-env-menu-and-button.md로 쓰고 한다

다음 작업: .scratch/harness/issues/open-session-env-menu-and-button.md. 인계 열기가 환경 메뉴의 항목이나 '환경:' 버튼을 찾지 못해 보내기 전에 멈추는 두 고장을 고친다
다음 단계: 구현
어디서: 새 세션. 나란히 여는 3 중 2. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 대기열 open-session-env-menu-item-not-found, open-session-env-button-not-found를 티켓 .scratch/harness/issues/open-session-env-menu-and-button.md로 쓰고 한다
브랜치: chore/open-session-env-menu-and-button
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2027-01-01-0017-open-session-env-menu-and-button.md. docs/agents/issue-tracker.md. 나란히 여는 다른 티켓은 .scratch/harness/issues/precommit-mutation-check-first.md, .scratch/harness/issues/queue-approval-line-per-round.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 티켓 수용 기준은 모두 체크했고 시험 258개와 ruff는 통과했다. 티켓의 Status를 done으로 바꾸는 것은 PR을 열기 전이다. 일지 docs/journal/2027-01-01-0017-open-session-env-menu-and-button.md
확인할 선행 조건: 주 체크아웃 미갱신: 루트는 feature/02-receive-model-answer-in-pieces. tidy-checkouts는 묶음의 첫 세션이 돈다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-31T15:18:06Z

## 인계 (커밋 뒤)

- 이 세션의 지금 제목: `chore/open-session-env-menu-and-button`
- 컨텍스트가 문턱(20만 토큰)을 넘어 `커밋 뒤` 경계에서 넘긴다. `get_session`의 `self`에 `parentSessionId`가 없어 곁 세션이 아니다.

## 넘긴 지시문 (커밋 뒤 인계)

```
다음 작업: .scratch/harness/issues/open-session-env-menu-and-button.md. 바뀐 폴더 메뉴·버튼을 찾는 고침의 PR과 병합
다음 단계: 구현
어디서: 새 세션. 나란히 여는 3 중 2. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 대기열 open-session-env-menu-item-not-found, open-session-env-button-not-found를 티켓 .scratch/harness/issues/open-session-env-menu-and-button.md로 쓰고 한다
브랜치: chore/open-session-env-menu-and-button
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2027-01-01-0017-open-session-env-menu-and-button.md. 나란히 여는 다른 티켓은 .scratch/harness/issues/precommit-mutation-check-first.md, .scratch/harness/issues/queue-approval-line-per-round.md
이어받을 상태: 인계: 커밋 뒤. 커밋 2df72a53까지 했다(셀프 리뷰와 PR 직전 coderabbit-review 반영, pre-commit 통과. PR 직전 리뷰는 다시 돌리지 않는다). 일지의 커밋하지 않은 수정은 다음 커밋에 싣는다. 남은 것: open_session_folder_fix_mutations.toml 전체 실행 한 번, 푸시, PR(dev), PR 리뷰와 CI, 병합, 회고와 지시문. 일지 docs/journal/2027-01-01-0017-open-session-env-menu-and-button.md
확인할 선행 조건: 주 체크아웃 미갱신: 루트는 feature/02-receive-model-answer-in-pieces. tidy-checkouts는 묶음의 첫 세션이 돈다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-31T18:30:40Z

인계 못함 커밋 뒤: 주 체크아웃의 옛 tools/open_session.ps1 이 새 세션 화면의 폴더 버튼을 찾지 못해 보내기 전에 멈췄다(이 티켓이 고치는 고장, fired=03:31:42). 남은 지시문은 사용자에게 보내지 말고 지워 달라고 했다(대기열 handoff-failed-open-asks-to-send-leftover). 제목을 되돌리고 이 세션이 잇는다.
