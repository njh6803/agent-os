# 2026-12-24 (14:30) 세션을 옆 패널에 붙이는 명령과 앞에 띄우는 명령이 이름이 바뀐 사이드바에서도 세션의 행을 찾게 한다 (harness open-session-finds-renamed-sidebar-rows)

브랜치 `chore/open-session-finds-renamed-sidebar-rows`(`origin/dev`의 `c419dda3`에서 땄다), 워크트리 `.claude/worktrees/split-esc-only-when-menu-opened`(앞 티켓의 폴더를 그대로 쓴다). 모델 Opus 5.6. PR 765를 병합한 세션이 이어서 했다.

## 사용자 프롬프트

앞 보고의 물음은 "`split`과 `focus`가 바뀐 사이드바에서 세션 행을 찾도록 고치는 작업을 이어서 할까요?"였고, 메뉴 안의 이름을 알려면 작업 중에 앱 사이드바의 세션 메뉴를 잠깐 열어 봐야 한다는 것과 새 티켓과 브랜치로 하겠다는 것을 함께 적었다.

> 사용자: 응, split이랑 focus 고치는 작업 이어서 해줘

## 원인

앱 19.39161.7의 사이드바는 스크립트가 찾던 모양이 아니다. 옵션 버튼의 이름은 `<제목> 추가 옵션`이고(스크립트는 `<제목>에 대한 더 많은 옵션`을 찾았다), 세션의 행은 버튼이 아니라 이름이 `<제목> <상태>`인 링크다(스크립트는 제목으로 끝나는 버튼을 찾았다). 그래서 이 판에서는 `split`과 `focus`가 언제나 행을 찾지 못한다.

## 한 일

- **행 찾기를 새로 썼다**(`Find-SessionRow`). 이름이 정확히 `<제목> 추가 옵션`인 버튼에서 두 단까지 올라가며 그 제목의 링크를 찾는다. 메인 화면 제목 줄에도 이름이 같은 버튼이 있는데 둘레에 그 제목의 링크가 없어 빠진다.
- **제목이 같은 행이 여럿일 때.** 링크의 상태가 `실행 중`인 것이 하나면 그것을 고르고, 아니면 고르지 않고 몇 개인지 알리며 끝난다. 그때 이 PC에 `feature/01-… (인계함)`이 셋 있었다.
- **`split`에서 키를 없앴다.** 메뉴, 하위 메뉴, `분할 보기`를 모두 패턴으로 누르고, 듣지 않으면 8초에 끊는다. 이 메뉴에는 `보관`과 `삭제`도 있다.
- **찾은 행을 바로 누른다.** 이름으로 창에서 다시 찾던 `Invoke-Row`와 `Find-RowByTitle`, `Find-RowMenuButton`을 지웠다.
- `open-session` 스킬 5의 문장을 바뀐 동작에 맞췄고, 대기열 `open-session-inherited-title-row-not-found`를 닫았다.
- 앱의 이름과 구조를 찍는 프로브 `.scratch/harness/probes/sidebar_row_menu.ps1`을 더했다.

**번복한 설계.** 첫 판은 옵션 버튼과 링크가 같은 묶음에 나란히 있다고 보고 한 단만 올라갔다. 실제 앱에서 이 세션의 행을 찾지 못했다. 옵션 버튼이 묶음 하나 더 안쪽에 있는 행이 있었다. 마우스가 올라간 행이라서인지 의심해 프로브로 봤는데 아니었고, 무엇이 가르는지는 모른다. 그래서 두 단까지 올라가며 링크의 이름을 본다.

## 확인한 것

- **실제 앱(19.39161.7).** 이 뒤로 인계까지 스크립트에서 고친 것은 주석뿐이다. 셀프 리뷰를 반영한 판의 확인은 아래에 따로 있다.
  - `split -Title chore/open-session-finds-renamed-sidebar-rows`: `split=14:22:26.025 attempt=1`, 종료 코드 0. 창 배치에서 이 세션이 두 번째 패널에 있었다.
  - `focus -Title 'Agent-OS 저장소 비교 분석'`: `focus=14:22:32.096 via invoke`, 종료 코드 0. 메인 패널이 `focused: true`였다.
  - 이미 옆 패널에 있는 세션에 `split`을 다시 돌리면 하위 메뉴에 `분할 보기`가 없어 세 번 시도한 뒤 포커스로 끝난다(`focus=14:24:49.352 via invoke (옆 패널에 붙이지 못해 …)`, 종료 코드 0).
  - 메뉴를 여는 프로브 두 회차에서 옵션 버튼은 열기 전과 접은 뒤 `Collapsed`, 열린 동안 `Expanded`였다. PR 765의 CodeRabbit이 확인하라고 한 것이다.
- **고치기 전의 스크립트로 새 시험 33건을 돌리니 30건이 실패했다.** 통과한 3건은 `Invoke-PatternTimed`의 펼치기, 접기, 고르기로, 고치기 전에도 있던 동작이다.
- **고친 뒤 `tests/tools/test_open_session.py` 242건이 모두 통과했다(36.22초).** 그 전 회차에서 `test_focus_는_행을_누르지_못하면_까닭을_알리고_멈춘다`가 실패했는데 까닭은 시험의 가짜 창이었다. 행이 하나면 PowerShell이 바깥 배열을 풀어 `[제목, 상태]`를 행 둘로 읽었다. `@()`로 감싸 고쳤다. 고치기 전의 스크립트에서 이 시험이 빨갰던 것도 이 까닭 때문일 수 있어, 그 빨강은 근거로 세지 않는다.
- `ruff check`, `ruff format --check`, `pyright tests/tools/test_open_session.py`, `tools/check_instructions.py`, `tools/check_md_tables.py`가 통과했다. `tools/mutate.py --check`는 `split`(22), `regression`(23), `pattern_timed`(5) 표의 원문이 모두 한 번씩 있다고 했다. 나머지 `open_session_*` 표 여덟은 마지막 편집 전에 봤다.

## 아직 하지 않은 것 (인계 때)

- **변이는 하나도 돌리지 않았다.** `tools/mutate.py`의 규칙대로 리뷰를 반영하고 커밋한 뒤에 한 번 돌린다. 돌릴 표는 `open_session_split_mutations.toml`, `open_session_regression_mutations.toml`, `open_session_unread_mutations.toml`이다. 표마다 이 작업 트리의 파일을 고쳤다 되돌리므로 셋을 함께 돌리지 않는다.
- **`.scratch/harness/probes/README.md` 48행과 50행에 자리표시 `@REGRESSION@`과 `@SPLIT@`이 남아 있다.** 변이 결과로 바꿔야 한다. 그대로 커밋하면 안 된다. 커밋이 변이보다 먼저면 "아직 돌리지 않았다"로 바꿔 두고, 결과를 얻은 커밋에서 다시 고친다.
- `focus`가 행을 누르지 못했을 때를 보는 변이가 있는지 확인하지 않았다. 표의 "행을 누르지 못한 것을 앞에 띄운 것으로 알린다"는 `split`의 갈래다.
- 티켓의 수용 기준은 하나도 체크하지 않았고 Status는 `in-progress`다. PR을 열기 전에 `done`으로 바꾼다.
- 셀프 리뷰, PR 직전 리뷰, 회고, "다음", 커밋.

## 인계 (셀프 리뷰 직전)

세션 컨텍스트가 인계 문턱을 넘어 셀프 리뷰부터 새 세션에 넘긴다. 아무것도 커밋하지 않았다. 새 파일 둘(티켓, 프로브)은 diff에 보이도록 `git add -N`만 해 두었다. 이 일지는 미추적이다. 바꾸기 전의 제목은 `chore/open-session-finds-renamed-sidebar-rows`다. 이 일은 지시문 없이 위 사용자의 답으로 시작했다.

- **무거운 실행은 슬롯을 받아 돌린다.** 세션 "커밋 실패 중재 처리"(`local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0`)에 SendMessage로 요청하고 신호를 받은 뒤 한 번에 하나만 돌린다. 커밋(pre-commit 전체), 전체 pytest, 변이, 파일 하나짜리 시험이 모두 든다. 정적 검사와 편집은 슬롯 없이 한다. 끝나면 "슬롯 반납"을 보낸다. 공용 컨테이너 `agent-os-test-postgres`는 내리지 않는다. 중재하는 세션이 정한 규칙이고 사용자가 정한 것은 아니다. 이 세션의 시험 슬롯은 반납했고, 다음 요청은 셀프 리뷰를 반영한 뒤의 커밋 슬롯이라고 알려 두었다. 새 세션이 제 이름으로 요청한다.
- **옆 패널.** 이 세션이 앱 창의 옆 패널에 붙어 있다(위 `split` 확인의 흔적). `close_split`은 이 세션이 연 패널이 아니라며 거절했다. 사용자가 닫기 버튼으로 닫으면 되고, 마지막 보고에 적는다. 새 세션을 연 뒤 이 세션을 다시 `split`하면 위 셋째 확인처럼 포커스로 끝난다.
- **PR 765의 브랜치에는 더 커밋하지 않는다.** 병합됐다.

지시문은 아래다.

```
다음 작업: .scratch/harness/issues/open-session-finds-renamed-sidebar-rows.md. 세션을 옆 패널에 붙이는 명령과 앞에 띄우는 명령이 이름이 바뀐 사이드바에서도 세션의 행을 찾는다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 대기열 open-session-inherited-title-row-not-found를 티켓 .scratch/harness/issues/open-session-finds-renamed-sidebar-rows.md로 하던 일을 셀프 리뷰(/code-review)부터 이어서 병합까지 한다
브랜치: chore/open-session-finds-renamed-sidebar-rows
모델: Opus 5.6 / xhigh. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-24-1430-open-session-finds-renamed-sidebar-rows.md 전부
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 일지는 docs/journal/2026-12-24-1430-open-session-finds-renamed-sidebar-rows.md이고 커밋하지 않았다. 프로브 README에 자리표시 둘이 남았고 변이는 돌리지 않았다(일지 "아직 하지 않은 것"). 시험, 변이, 커밋은 일지 인계 절의 슬롯 규칙대로 신호를 받은 뒤에 한다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-24T05:31:16Z

## 셀프 리뷰 (인계를 받은 세션)

본 범위: base `c419dda3`, 파일 아홉, 커밋 0, 미추적 하나(이 일지).

**표준 축: Major 1, Minor 4, Nit 3.**

1. **Major.** `tools/open_session.ps1`의 잠금 주석이 `split`은 포커스를 준 뒤 키(Enter, →)를 보낸다고 남아 있다. 옛 표현 잔존이다. 인계를 받은 세션도 리뷰를 띄운 사이 grep으로 같은 자리를 찾았다.
2. **Minor.** 프로브 README가 "`-TimeoutSec`를 넘기지 않는 변이는 10초 고정과 같은 것이 되어"라고 적었는데 거짓이다. `Wait-For`의 `$Seconds` 기본값이 `$TimeoutSec`라, 인자를 빼면 10초가 아니라 같은 값이다. 변이 이름 "넘기지 않는다"도 실제 편집(10으로 고정)과 다르다.
3. **Minor.** `sidebar_row_menu.ps1`이 `-Open`에서 하위 메뉴를 보지 못한 회차도 종료 코드 0으로 끝난다.
4. **Minor.** 행이 둘이라 가르지 못하면 `split`이 "행도 못 찾았다"로 알리고, 이 갈래에 시험이 없다.
5. **Minor.** `focus`는 제목이 같은 행이 둘이면 제한 시간을 기다리지 않고 첫 탐색에서 끝나고, 그때 스킬 4의 `cwd`와 모델 확인이 빠진다.
6. **Nit.** `Split-Session`의 대체 길과 `Focus-Session`이 같은 순서를 되풀이한다.
7. **Nit.** `Find-SessionRow` 주석의 "그 둘레에는 링크가 없었고"는 "그 제목의 링크가"까지만 근거가 있다.
8. **Nit.** "이미 화면에 있는 세션의 하위 메뉴에는 `분할 보기`가 없어"는 옆 패널에 있던 세션만 본 것이다.

**명세 축: Major 2, Minor 5, Nit 1.** 표준 축과 겹치는 것은 번호만 적는다. 서브에이전트가 "불렀다"고 한 것은 스크래치에서 가짜 앱으로 함수를 직접 부른 것이다.

1. **Major.** 잠금 주석의 키(표준 1). 같은 문단의 "입력창에 키를 넣는지는 재지 않았다"도 남았다.
2. **Minor.** 스킬 5. `focus`가 가르지 못하고 끝나면 4의 확인을 건너뛴다(표준 5). 이미 옆 패널에 있는 세션을 다시 `split`하면 실패로 읽힌다.
3. **Minor.** 영어 화면의 행 이름(`More options for …`)을 뺐는데 티켓에 없고, 남은 `Open in`·`Split view`에는 닿지 못한다.
4. **Major.** `focus`가 `-TimeoutSec`를 지키지 않는다. 제목이 같은 쉬는 행이 둘 있고 새 행이 셋째 탐색에 나타나게 부르니, 제한 10초인데 0.2초에 던졌다. 쉬는 행이 하나면 옛 세션을 누르고 성공으로 알렸다(옛 판도 첫 행을 골랐다). 스킬 1은 도는 세션만 막으므로 닿는 갈래다.
5. **Minor.** 메뉴를 연 뒤 같은 제목이 둘 다 돌게 되면, 빈 `catch {}`가 까닭을 삼켜 "행도 못 찾았다"만 나온다(표준 4).
6. **Minor.** `open_session_split_mutations.toml` 첫 변이의 표지가 고른 시험의 어느 사례에도 나오지 않는다.
7. **Minor.** 프로브 README의 `-TimeoutSec` 문장(표준 2).
8. **Nit.** 제목 줄 둘레의 링크(표준 7).

**고친 것.** 새로 쓴 사실 문장은 PR 직전 리뷰에 밀 주장으로 넘기려고 원문으로 옮긴다.

- 표준 1, 명세 1. 잠금 주석: "`focus` 는 사이드바 행의 링크를 누르고, `split` 은 행의 옵션 메뉴를 펼쳐 '분할 보기'를 누르며, 붙이지 못하면 `focus` 처럼 행의 링크를 누른다. 모두 패턴 호출이라 다른 열기의 입력창에 키를 넣지 않는다. 다른 열기의 새 세션 화면을 옮겨 놓는지는 재지 않았다."
- 명세 4, 표준 4·5·6, 명세 5. `Show-SessionRow`를 새로 두어 `focus`와 `split`의 대체 길이 함께 쓴다. 하나로 가르지 못하는 동안에도 제한까지 기다리고, 끝까지 가르지 못하면 그 까닭을 낸다. `split`이 둘 다 못 했을 때의 글은 "옆 패널에 붙이지 못했고 앞에 띄우지도 못했다. <까닭> 새 세션은 열려 있다."이다. 쉬는 세션이 하나만 보일 때 옛 세션을 고르는 것은 옛 판에도 있던 한계라 고치지 않고 `Find-SessionRow` 주석과 시험으로 고정했다: "제목이 같은 쉬는 세션이 하나만 보이면 그것이 행이다. 새 세션이 아직 이름을 붙이지 않은 때에 부르면 옛 세션을 고른다."
- 표준 2, 명세 7. README의 문장과 변이 이름: "행 찾기가 10초를 고정하는 변이는 `focus`가 스킬이 넘긴 시간 대신 10초를 쓰는 변이와 같은 편집이 되어 하나만 두었고"
- 표준 3. 프로브는 하위 메뉴를 보지 못한 회차를 1로 끝낸다.
- 표준 7, 명세 8. "그 둘레에 그 제목의 링크는 없었고, 다른 링크가 있어도 행으로 치지 않게 이름을 본다."
- 표준 8. 메인 패널에 있던 때도 봤다: "메인 패널이나 옆 패널에 이미 있는 세션의 하위 메뉴에는 `분할 보기` 가 없어, 세 번 시도한 뒤 포커스로 끝난다(2026-12-24 에 둘 다 손으로 봤다)."
- 명세 2. 스킬 5: "그때는 그 명령을 다시 돌리지 않고, 4의 확인(제목, `cwd`, 모델)은 이어서 하며, 배치를 바꾸지 못한 까닭을 6의 보고에 적는다."와 "이 세션이 이미 메인 패널이나 옆 패널에 있으면 메뉴에 `분할 보기`가 없어 언제나 이렇게 끝난다"
- 명세 3. 영어 이름을 모두 지우고 티켓에 한국어 화면만 찾는다고 적었다.
- 명세 6. 변이 표지를 고른 시험이 실제로 내는 글로 바꾸고, 새 길의 변이 셋을 더했다(스물다섯).

**남긴 것.** 없다.

## 실제 앱에서 다시 확인한 것 (19.39161.7, 셀프 리뷰를 반영한 스크립트)

- `focus -Title chore/open-session-finds-renamed-sidebar-rows`: `focus=14:46:01.392 via invoke`, 종료 코드 0. 창 배치에서 이 세션이 메인 패널에 `focused: true`였다.
- `split -Title chore/open-session-finds-renamed-sidebar-rows`(이미 메인 패널에 있던 때): `focus=14:46:45.392 via invoke (옆 패널에 붙이지 못해 포커스로 대신했다. 마지막 오류: 6초 안에 '분할 보기' 메뉴 을(를) 찾지 못했다.)`, 종료 코드 0.
- `sidebar_row_menu.ps1 -Open`(같은 때): 옵션 버튼은 `Collapsed`, `Expanded`, `Collapsed` 차례였고 하위 메뉴에는 `새 창`, `탐색기`, `VS Code`만 있었다. 종료 코드 0.
- **실제 앱에서 보지 못한 것.** 제목이 같은 행이 둘인 상황은 예약 세션의 행이 사이드바에 없어 만들지 못했다(가짜 앱 시험만 있다). `split=`으로 끝나는 길은 인계 전 판으로만 봤고, 그 뒤 메뉴 이름에서 영어를 뺀 것이 이 길에 닿는 변경의 전부다.

## 카나리아

바꾼 스킬 문장이 새 세션에 실리는지 `.scratch/harness/probes/canary/open_session_row_unclear.toml`로 봤다. 통과 4, "없음" 섞임 0이다(실험군 셋은 이 워크트리의 커밋 전 사본, 대조군 하나는 주 체크아웃 `7ffcae37`). 대조군은 첫 물음에 없음, 둘째 물음에 옛 문장으로 답했다.

## 다시 돌린 명령

- 기준 브랜치의 새 커밋 `7ffcae37`(PR 766)을 커밋 전에 받았다. 겹치는 파일은 없었다.
- `uv run pytest -q tests/tools/test_open_session.py`: 245건 통과(38.95초).
- `ruff check .`, `ruff format --check .`, `pyright tests/tools/test_open_session.py`, `tools/check_instructions.py`, `tools/check_md_tables.py`, `tools/mutate.py --check`(`open_session_*` 표 열하나) 통과. 나머지 검증 명령은 커밋의 pre-commit으로 갈음한다.

## 첫 커밋 시도

pre-commit에서 변이 표 검사 하나가 막았다(나머지는 통과했고, pytest는 1142.4초, web-verify는 584.3초였다. 다른 세션의 전체 pytest가 겹쳐 돌았다). 이름과 편집을 바꾼 `open_session_regression_mutations.toml`의 변이에 `expect_output`이 없었다. 고르지 않은 `--check`는 원문만 보고, 이 판정은 `--staged`와 `--since`로 고른 `--check`가 한다. 앞 절에서 통과로 적은 `--check`는 고르지 않은 것이었다. 칸을 채우고 `tools/mutate.py --staged`로 문제 0을 봤다. 다시 커밋하기 전에 PR 직전 리뷰를 먼저 돌렸다.

## PR 직전 리뷰 (CodeRabbit CLI)

CLI 0.7.5, `Plan: Free`, `Seat: not assigned`이고 `review_completed`로 끝까지 돌았다. 기준 `7ffcae37`, 본 파일 열하나, 지적 2건(유효 1, 오탐 1), 둘 다 Minor다.

- **유효, 고쳤다.** `sidebar_row_menu.ps1`이 메뉴와 하위 메뉴가 열렸는지를 창 전체에 새로 생긴 요소의 수로 판정했다. 도는 세션의 출력이 화면을 바꾸면 메뉴와 상관없는 요소로도 1 이상이 된다. 새로 생긴 메뉴 항목만 세는 `menu-items=`와 `submenu-items=`를 표지로 삼았다. 실제 앱에서 다시 돌린 결과는 `menu-new=23 menu-items=10`, `submenu-new=8 submenu-items=4`, 종료 코드 0이다. 없는 이름을 `-Submenu`로 준 회차는 `측정 아님`과 종료 코드 1이었다.
- **오탐.** 옵션 버튼을 사이드바 안에서만 찾아 대화 화면의 PR 줄을 빼라는 것. 세션의 제목이 PR 제목과 글자까지 같아야 닿고, `Find-SessionRow` 주석이 못 보는 것으로 적었다. 사이드바를 가릴 이름도 본 적이 없다.

다시 돌린 회차 때 이 세션은 화면에 없었고(창 배치로 확인했다), 하위 메뉴에 `분할 보기`가 `Invoke`를 지원하는 항목으로 있었다. 사용자가 다른 세션을 보고 있어 화면을 바꾸는 `split`은 다시 돌리지 않았다.
