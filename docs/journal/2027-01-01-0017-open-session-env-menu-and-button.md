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
- **켜진 폴더가 둘일 때의 안내**(두 축): "켜진 항목은 누르지 않는다"가 따를 수 없는 말이었다. "그 항목이 이미 켜져 있으면 누르지 않고 함께 켜진 다른 폴더만 끈다"로 고쳤다.
- **주석·문서의 사실**: 폴더 버튼 이름의 출처 문장("`환경` 하위 메뉴"를 "`환경:` 메뉴"로 잘못 옮김), "메뉴가 스스로 닫혔다"의 근거(이 저장소 프로브는 닫힘을 찍지 않는다), "4개"·"2개" 인용의 출처와 단정, 프로브 README 세 행, `composer_folder_source.ps1` 머리의 "환경 메뉴", 시험 이름 둘, 열린 대기열 `handoff-failed-open-asks-to-send-leftover`의 옛 인용.
- **프로브**(표준 Minor): `composer_folder_toggle.ps1`의 `fix`가 화면이 이미 `-Folder`일 때 0으로 끝나던 것을 `측정 아님`(1)으로, 고치기 전 판을 `origin/dev`가 아니라 커밋 `46c6f9db`로 가리키게 고쳤다. 이 고친 판은 실제 앱에서 다시 돌리지 않았다.
- **대기열 승인 줄**: 티켓의 수용 기준 문장을 한 것에 맞게 고쳤다. `env-button`의 13·14회차는 2026-12-31의 gemma4 일지 둘에 적힌 열기 실패를 이 작업에서 세어 더한 것이고, `env-menu-item`은 더할 새 사건을 2026-12-30 이후의 일지에서 찾지 못했다(손으로 grep).

### 카나리아

`uv run python tools/canary.py --control-commit bea74a07 .scratch/harness/probes/canary/open_session_folder_check.toml <출력>`(claude 2.1.325): 통과 4, 실패 0, "없음" 섞임 0. 대조군을 분기점 `46c6f9db`로 처음 잡았을 때는 `folder=<폴더>`가 그 판에도 있어 도구가 아무것도 돌리지 않았다.

### 커밋

첫 커밋의 pre-commit은 pytest에서 셋이 실패했다(3512.6초). `test_check_md_tables`의 시간 단언(2.05초 < 1.0초), `test_rerun_runner`의 동시 실행 시험, `test_worker_process`의 데이터베이스 시험이다. 셋만 따로 돌리면 통과했다(84초). 그때 다른 세션의 커밋 셋(`queue-approval-line-per-round`, rag-engine 워크트리 둘)이 함께 돌고 있었다(`Get-CimInstance Win32_Process`로 손으로 봤다). 부하 탓으로 보지만 재지 않았다. 다른 검사가 끝나기를 기다려 다시 커밋한다.

## PR 직전 리뷰 (2027-01-01, `coderabbit-review`)

CodeRabbit CLI 0.7.5(`Seat: not assigned`, `Plan: Free`)가 `--base-commit 46c6f9db --include-untracked`로 14개 파일을 보고 `review_completed`, 지적 셋을 냈다. 첫 커밋이 막혀 다른 검사를 기다리는 동안 커밋 전에 돌렸다.

- **유효(Minor) → 고쳤다.** `composer_folder_toggle.ps1`의 `fix`가 어떤 오류에도 2로 끝나 재현하려던 오류인지 가를 수 없었다. `-Expect <오류 글>`을 더해 그 글이 든 오류만 2, 다르면 `측정 아님`(1)으로 끝낸다. `Invoke-Fix`만 떼어 읽기·고치기를 가짜로 바꾼 여섯 경우를 스크래치 스크립트로 돌려 종료 코드와 출력 줄이 모두 기대대로였다(손으로 봤다). 실제 앱에서는 다시 돌리지 않았다.
- **보류(Minor) → 주석만 더했다.** 새 세션 입력창 묶음에 `모델:` 버튼이 없으면 `Find-ComposerFolderButton`이 위로 더 올라가 다른 패널의 폴더 버튼에 닿을 수 있다(코드를 읽은 것). 막으려면 실제 접근성 트리에서 입력창 묶음에 입력창이 하나뿐인지부터 봐야 해 코드는 고치지 않았다.
- **오탐.** `open_session_folder_fix_mutations.toml`의 `-k "이미_있으면"` 표지: 고르는 시험과 단언이 하나뿐이다.

### 남긴 것

- `Find-ComposerFolderButton`과 `Find-ComposerButton`의 조상 오르기 모양이 겹친다(판단 항목). 하나는 올라가고 하나는 올라가지 않는 것이 이 티켓의 고침이라 합치지 않았다.
- `Select-ComposerFolder`의 `$press` 해시테이블은 스크립트 블록에서 값을 돌려받는 길이라 그대로 두었다.

### PR 직전 리뷰에 밀 주장

반영하며 새로 쓴 문장이다. 원문은 `tools/open_session.ps1`의 `Send-Prompt`·`Repair-ShownFolder`·`Find-ComposerFolderButton`·`Select-ComposerFolder` 주석과 `open-session` 3단계의 부탁 줄이다.

- "읽기가 값을 냈으면 닫힌 것까지 확인한 것이라, 접기가 멈췄어도 그 값으로 판정한다."
- "이 저장소의 composer_folder_toggle.ps1 은 바꿔 고르는 것까지만 봤고 메뉴가 스스로 닫혔는지는 찍지 않는다."
- "멈춘 호출이 남아 있으면 고치는 길도 같은 메뉴를 다시 펼치므로 가지 않는다."

## 아직 하지 않은 것

커밋(pre-commit), `tools/sibling_overlap.py`, `open_session_folder_fix_mutations.toml` 전체 실행 한 번, 푸시와 PR(dev), PR 리뷰, 병합, 회고와 지시문이 남았다. 이 브랜치의 `origin/dev`는 분기 뒤 앞서 있고, 겹치는 파일은 없었다(2027-01-01에 `tools/sibling_overlap.py`로 봤다).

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
