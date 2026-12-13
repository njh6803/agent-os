# 2026-12-13 (22:27) 폴더 묶음 멤버가 자기를 가리키는 링크인 백업도 글 한 줄로 실패한다 (ops-backup-upgrade 17)

브랜치 `feature/17-bundle-self-link-recursion`, 워크트리 `.claude/worktrees/17-bundle-self-link-recursion`(기준 `origin/dev` `08014d31e`). 모델 Opus 5.5.

## 사용자 프롬프트

> 사용자: 티켓 진행해줘

지시문 없이 연 세션이다. 시작할 티켓을 찾았으나 `origin/dev`의 모든 티켓(기능 폴더 254장, harness 85장)이 done이었다(`git grep`으로 `Status:` 줄을 셌다. 장 수는 셀프 리뷰의 지적으로 이어받은 세션이 `git ls-tree -r --name-only 08014d31e`로 다시 세어 고쳤다. 처음에는 기능 폴더를 338장이라 적었다). 주 체크아웃의 로컬 `dev`는 `eb402761e`로 `origin/dev`보다 다섯 커밋 뒤라(`git rev-list --count eb402761e..08014d31e`가 5다. 처음에는 여섯이라 적었다), 로컬에는 15와 16이 `ready-for-agent`로 보였다. 원격에서는 15(PR #708)와 16(PR #706)이 병합되었고 `ops-backup-upgrade` 기능 계획에 `**끝:** 2026-12-11`이 있으며 판 v0.1.0-rc.8까지 나왔다(`gh release view`로 봤다). 프론티어는 `portal-admin`(명세 있음, 티켓 없음)과 `portal-login`(설계 줄 있음, 명세 없음)이고 둘 다 사용자만 부르는 스킬(`/to-tickets`, `/to-spec`)이 다음 단계다. 나란히 도는 세션 가운데 이 둘을 맡은 세션은 없었다(ListAgents).

선택 화면으로 물었다. 질문: "지금 바로 시작할 수 있는 티켓이 저장소에 하나도 없습니다. (...) 무엇을 진행할까요?"

> 사용자(고른 라벨): 복원 명령의 작은 틈 고치기 (추천)
>
> 그 설명: Agent OS 쪽 백업 파일 안의 폴더 묶음이 자기 자신을 가리키는 링크이면, 복원 명령의 검사 단계가 '백업이 깨졌다'고 알리지 못하고 파이썬 RecursionError가 잡히지 않은 채 올라갑니다(이 PC에서 탐침으로 RecursionError를 확인했고, 화면에 어떻게 보이는지는 어림입니다). 깨지거나 조작된 백업에서만 나는 일이고, 티켓 16 일지가 후속 후보로 남겨 두었습니다. 제가 같은 기능에 새 티켓(17번)을 쓰고 시험부터 짜서 고친 뒤 PR까지 갑니다.

고르지 않은 둘은 `portal-admin` 티켓 나누기와 `portal-login` 명세 쓰기였다.

로컬 모델 시험의 비용을 선택 화면으로 물었다. `uv run --env-file ../../../.env python tools/llm_local.py run`(`--yes` 없이, 종료 코드 4, 아무것도 띄우지 않았다)이 찍은 후보 차례는 RTX A5000 두 대(어림 30분 $0.27·최악 90분 $0.81), RTX 3090 두 대($0.50·$1.50), A40 두 대($0.59·$1.77), 공유 A40 한 대($0.29·$0.88)였다. 질문 문장은 첫 후보를 공유 A40 한 대라고 잘못 적었고, 훅에 막힌 뒤 "돌리기" 선택지의 설명에 바로잡은 차례를 적어 다시 띄웠다(질문 문장은 훅이 다시 막지 않게 그대로 두었다).

> 사용자(고른 라벨): 돌리기
>
> 그 설명: `--yes`를 붙여 로컬 모델 시험을 돌립니다. 단, 위 질문의 '첫 후보' 설명을 바로잡습니다: 명령이 찍은 후보 차례는 RTX A5000 두 대(어림 30분 $0.27·최악 90분 $0.81) → RTX 3090 두 대($0.50·$1.50) → A40 두 대($0.59·$1.77) → 공유 A40 한 대($0.29·$0.88)이고, 가장 비싼 경우는 최악 $1.77입니다. 통과하면 일지에 기록하고 PR과 병합까지 갑니다.

## 한 일

- 티켓 `.scratch/ops-backup-upgrade/issues/17-bundle-self-link-recursion.md`를 `in-progress`로 쓰고, 브랜치를 `feature/17-bundle-self-link-recursion`으로, 세션 제목을 같은 이름으로 바꿨다.
- 시험 넷을 먼저 썼다(`tests/test_backup_restore_command.py`). 고치기 전 코드에서 넷 모두 `RecursionError`로 빨갰다(`uv run pytest -q tests/test_backup_restore_command.py -k 자기를_가리키는_링크`, 손으로 봤다).
- `src/agent_os/adapters/backups.py`의 `_bundle`이 멤버를 열기 전에 `getmember(member).isfile()`을 보고 아니면 `_MissingMember`를 올리게 했다. 같은 파일 68개가 모두 통과했다(손으로 봤다).
- `.claude/rules/adapters.md`의 복원 항목은 "덤프 멤버가 일반 파일이 아닌 백업(디렉터리, 링크)은 (...) 글 한 줄의 실패"라고 덤프 멤버만 적는다. 고친 뒤에도 틀린 문장이 아니고, 규칙을 고치면 카나리아(`claude -p` 회차)를 다시 돌려야 해 고치지 않았다. 폴더 묶음 쪽은 코드 주석과 티켓 17이 적는다.

## 검증(여기까지의 결과)

- `uv run ruff check .`는 `All checks passed!`, `uv run ruff format --check .`는 종료 코드 0이었다(손으로 쳤다).
- `uv run python tools/run_checks.py`(셀프 리뷰 전, 커밋하지 않은 작업 트리): 인계할 때 열한 줄 가운데 열 줄이 `Passed`였다(`check-notes`, `check-ticket`, `lint-imports`, `zizmor`, `check-instructions`, `check-type-escapes`, `pyright-linux`, `pyright`, `run-hooks`, `pytest` 603.7초. 로그를 읽었다). 남은 한 줄 `web-verify`도 제목을 바꾼 직후 `Passed`(697.5초)로 끝나 열한 줄이 모두 통과했고 종료 코드는 0이었다(로그와 작업 출력을 읽었다).
- `-m llm`과 로컬 모델 시험(`llm_local.py run --yes`)은 아직 치지 않았다. 로컬 모델 시험은 사용자가 비용을 승인했다(위 "돌리기").

## 인계(셀프 리뷰 직전)

컨텍스트가 인계 문턱을 넘은 채 `셀프 리뷰 직전` 경계에 와서(`code-review`를 부르자 훅이 알렸다) 새 세션에 넘긴다. 이 세션의 제목은 넘기기 전 `feature/17-bundle-self-link-recursion`이다. 커밋하지 않았고 `## 다음`도 쓰지 않았다. 새 세션이 이 파일을 이어 쓰고 커밋한다.

이 세션이 번복하거나 고친 것: 비용 질문의 문장이 첫 후보를 공유 A40 한 대라고 잘못 적어, 훅에 막힌 뒤 선택지 설명에 바로잡은 차례를 적었다(위 사용자 프롬프트 절). 그 밖의 번복은 없다.

남은 일(새 세션이 차례로 한다).

1. 셀프 리뷰(`/code-review`, 고정점 `git merge-base origin/dev HEAD`)와 반영. 명세는 티켓 17이다. 요구에는 위 사용자 프롬프트 절의 두 답(라벨과 설명 글자 그대로)을 넣는다.
2. `uv run --env-file ../../../.env pytest -m llm`(어댑터를 고쳐 계기에 든다).
3. 티켓을 `done`으로 바꾸고 `uv run python tools/plan_table.py`를 돌려 커밋한다. `ops-backup-upgrade`는 끝 줄이 이미 있는 done 기능이라 끝 줄과 기능 단락은 더하지 않는다.
4. 커밋한 HEAD에서 `uv run --env-file ../../../.env python tools/llm_local.py run --yes`(사용자가 승인한 비용은 위 절. 후보 차례나 단가가 그와 달라지면 다시 묻는다). 결과를 이 일지와 티켓 검증 칸에 적는다.
5. PR을 열고 병합한다(`next-session` `merge.md`). 병합 뒤 `llm_local.py sweep`.

전체 검사는 인계 직전에 끝나(위 검증 절) 멈출 백그라운드 작업이 남지 않았다. 셀프 리뷰가 코드를 고치면 커밋의 pre-commit이 같은 러너를 다시 돈다.

지시문:

```
다음 작업: .scratch/ops-backup-upgrade/issues/17-bundle-self-link-recursion.md. 폴더 묶음 멤버가 자기를 가리키는 링크인 백업도 복원 명령이 트레이스백 없이 글 한 줄로 실패하게 한다
다음 단계: 구현
어디서: 새 세션. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 티켓 진행해줘
브랜치: feature/17-bundle-self-link-recursion
모델: Opus 5.5 / xhigh. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-13-2227-bundle-self-link-recursion.md 전체. 끝의 "인계(셀프 리뷰 직전)" 절이 남은 일이다
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경(티켓 17, tests/test_backup_restore_command.py의 시험 넷, src/agent_os/adapters/backups.py의 _bundle 고침, 일지)이 워크트리에 있고 셀프 리뷰(/code-review, 고정점 git merge-base origin/dev HEAD)부터 한다. 사용자가 로컬 모델 시험의 비용을 승인했고("돌리기") 커밋한 HEAD에서 --yes로 친다. docs/journal/2026-12-13-2227-bundle-self-link-recursion.md
확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: PR과 병합까지
```

- 제목을 `feature/17-bundle-self-link-recursion (인계함)`으로 바꿨다. 워크트리 잠금은 `git worktree unlock`이 출력 없이 끝났다.
- open-session을 부른다 2026-12-13T13:44:44Z

## 이어받은 세션(22:45부터)

지시문으로 연 새 세션이다(사용자 프롬프트는 지시문을 붙여 넣은 것이라 위 절의 것과 같은 "티켓 진행해줘"다). 모델 Opus 5.5.

- 제목을 `feature/17-bundle-self-link-recursion`으로 바꾸고 `tidy-checkouts`를 돌았다. 루트 `dev`를 `eb402761e`에서 `08014d31e`로 당겼다(`git rev-parse HEAD`가 `origin/dev`와 같았다). 워크트리 `01-agent-os-backup-create-and-list-commands`와 그 브랜치, 로컬 브랜치 `feature/16-agent-os-restore-same-gaps`를 지웠다. 나머지는 `judge`가 남겼다(바뀐 파일, 다시 만들 수 없는 무시된 항목 `web/apps/widget/public/runtime.json`, 쥔 프로세스, 앱의 표지, 병합된 PR 없음). 등록 없는 폴더 `elegant-dijkstra-aaddb9`는 커밋에 없는 `grep.exe.stackdump` 하나 때문에 남았다. 그 뒤 `EnterWorktree`로 이 워크트리에 들어왔다.

### 셀프 리뷰(`/code-review`, base `08014d31e`, 추적 파일 2개·미추적 2개·커밋 0개)

표준 축(sonnet·high): 문서화된 표준의 강한 위반은 없다. 지적과 판정은 아래와 같다.

- Duplicated Code(Minor, 판단 항목): `_bundle`과 `_copy_member`가 "일반 파일인지 보고 열고, `None`이면 `_MissingMember`" 세 줄을 되풀이한다. → 고친다. 두 곳이 함께 부르는 도우미 하나로 뽑는다.
- 주석 "`_copy_member`와 같다."가 무엇이 같은지 말하지 않는다(Nit). → 위 도우미의 독스트링 한 곳으로 옮겨 함께 고친다.
- 티켓의 시험 항목 `[x]` "`restore_folder`는 폴더를 비우기 전에 실패해야 하는지도 본다"가 구현 메모("비운 뒤에 실패한다. 바꾸지 않았다")와 어긋나 보인다(Minor). → 고친다. 체크 항목의 문장을 본 것과 판정(비운 뒤에 실패하고 차례는 바꾸지 않았다)으로 바꾼다.
- 하드 링크·디렉터리 멤버 갈래에 시험이 없다(Minor). 티켓이 "링크·하드 링크·디렉터리 멤버 모두"라고 적으므로 → 고친다. 어댑터 수준 시험에 멤버 종류를 매개변수로 더한다(덤프 멤버 쪽 시험과 같은 모양).
- 티켓 16의 "후속 티켓 후보다"(58행)와 "표 3행은 디렉터리 멤버에만 맞는다"(49행)가 이 티켓으로 닫힌다(Nit). → 남긴다. 티켓 16은 done인 기록이고(`docs/constitution/operations.md` 문서 위치), 티켓 17이 16을 가리킨다.
- 하드 링크 멤버의 의미가 바뀐다(Nit, 판단 항목): 앞선 정상 멤버를 가리키는 하드 링크도 이제 열지 않고 거절한다. → 남긴다. 만들기 쪽은 바깥 tar에 링크 멤버를 넣지 않고(`_add_bytes`와 `_add_file`만 기본 종류의 `TarInfo`로 `addfile`한다. 코드를 읽었다), 덤프 멤버의 `_copy_member`(티켓 16)와 같은 판정이다.
- 없는 멤버는 지금도 `KeyError: filename ... not found` 글로 끝나 "찾지 못했다."와 글이 다르다. → 남긴다. 이 변경 전부터 그렇고 글 한 줄의 실패라는 틈은 이미 닫혀 있다.
- 표준 축이 손으로 대 본 것(그 서브에이전트의 보고이고 이 세션은 다시 돌리지 않았다): 링크·하드 링크·디렉터리·문자 장치 멤버 모두 `verify_bundle`과 `restore_folder`가 `ok=False`, `"plugins.tar.gz를 찾지 못했다."`였고 예외가 없었다(스크래치 스크립트). `restore_folder`는 실패 뒤 폴더가 비었고 `verify_bundle`은 그대로였다. 위젯 쪽 `_bundle`은 grep 0건이다.

명세 축(Opus 5.5): Critical·Major·범위 넘침·틀린 구현은 없다. 지적과 판정은 아래와 같다.

- 체크 항목 "폴더를 비우기 전에 실패해야 하는지도 본다"와 구현 메모의 어긋남(Minor). 표준 축과 같은 지적이다. → 고쳤다(아래).
- 결과가 바뀐 유일한 갈래인 "정상 멤버를 가리키는 링크나 하드 링크"를 지키는 시험이 없다(Minor). 기준 커밋에서는 그 백업이 복원에 성공했다고 서브에이전트가 보고했다. → 고쳤다(아래).
- 일지의 "기능 폴더 338장"과 "여섯 커밋 뒤"가 틀렸다(Nit). → 고쳤다. 이 세션이 `git ls-tree -r --name-only 08014d31e`로 기능 폴더 티켓 254장·harness 85장을, `git rev-list --count eb402761e..08014d31e`로 5를 손으로 봤다.
- 명령 수준 시험의 `"Traceback" not in captured.err`는 아무것도 막지 않는다(Nit). 예외는 `capsys`로 가지 않고 `main` 밖으로 올라가 시험이 그 자리에서 실패하기 때문이다. → 남긴다. 해가 없고 티켓 16의 선례 시험과 같은 꼴이다.
- 묶음 안쪽 항목이 자기를 가리키는 링크면, 심볼릭 링크를 만들 권한이 없는 윈도에서 `tarfile`의 대체 경로가 같은 순환에 들 수 있다는 짐작(범위 밖, 서브에이전트가 코드를 읽은 어림이고 재지 않았다). 이 PC에서는 정상으로 풀렸다고 보고했다. → 남긴다. 운영 환경은 리눅스이고 재지 않은 짐작이라 티켓 후보로 올리지 않는다.
- 명세 축이 손으로 대 본 것(그 서브에이전트의 보고이고 탐침은 스크래치패드에 있으며 커밋하지 않았다): 비정상 꼴 아홉 가지(자기 링크, `./`를 붙인 자기 링크, 다른 멤버를 가리키는 링크, 서로 가리키는 두 링크, 대상이 없는 링크, 앞 멤버를 가리키는 하드 링크, 자기를 가리키는 하드 링크, 디렉터리, FIFO)가 두 메서드 모두 `plugins.tar.gz를 찾지 못했다.` 한 줄이었다. 기준 커밋의 `_bundle`로 새 시험 넷이 `RecursionError`로 빨갰다. 명령의 표준 에러는 `복원하지 않았다: 플러그인 묶음을 끝까지 풀지 못했다. plugins.tar.gz를 찾지 못했다.` 한 줄이고 종료 코드는 1이었다.

### 반영

고친 것:

- `src/agent_os/adapters/backups.py`: `_copy_member`와 `_bundle`이 함께 부르는 `_open_file_member`를 뽑았다. 종류 검사와 `None` 검사는 그 도우미 한 곳에 있고, 주석 "`_copy_member`와 같다."는 지웠다.
- `tests/test_backup_restore_command.py`: 어댑터 수준 시험의 이름을 `test_폴더_묶음_멤버가_일반_파일이_아니면_글_한_줄로_실패한다`로 바꾸고 멤버 종류 넷(자기를 가리키는 링크, 앞선 정상 묶음 `other.tar.gz`를 가리키는 링크와 하드 링크, 디렉터리)을 매개변수로 더했다. 도우미의 종류 검사를 잠시 빼고 `uv run pytest -q tests/test_backup_restore_command.py -k "일반_파일이_아니면 or 자기를_가리키는_링크인" -p no:randomly`를 치자 8개가 빨갛고 2개(디렉터리 갈래)가 초록이었다. 되돌린 뒤 `uv run pytest -q tests/test_backup_restore_command.py`가 `74 passed`였다(둘 다 손으로 봤다).
- 티켓 17: 시험 항목의 문장을 본 것과 판정으로 바꾸고, 구현 메모에 넓힌 시험과 도우미를 적었다.
- 이 일지: 위 Nit 둘(장 수, 커밋 수).

PR 직전 리뷰(`bug-perf-review`)에 밀 주장으로 넘길, 반영으로 새로 쓴 사실 문장(원문):

- `_open_file_member` 독스트링: "링크를 따라 열면 자기를 가리키는 링크에서 순환에 걸려 `RecursionError`가 난다(티켓 16·17)."
- 시험 독스트링: "앞선 정상 묶음(`other.tar.gz`, 빈 gzip tar)을 가리키는 링크도 따라가 열지 않고 거절한다(덤프 멤버와 같다, 티켓 16)."
- 티켓 17 구현 메모: "정상 묶음을 가리키는 링크는 고치기 전에 따라가 열려 성공하던 갈래라, 이 티켓으로 결과가 바뀐 갈래다(명세 축 리뷰가 기준 커밋의 코드로 대 봤다)."
- 티켓 17 구현 메모: "디렉터리는 `extractfile`이 `None`을 돌려줘 옛 검사로도 막힌다"

남긴 것과 이유는 위 두 축의 "남긴다" 줄이다.

다시 돌린 명령: `uv run ruff check .`는 `All checks passed!`, `uv run ruff format --check .`는 `2886 files already formatted`였다(손으로 쳤다). 손으로 치는 나머지(pytest, pyright, lint-imports)는 커밋의 pre-commit(`tools/run_checks.py`)으로 갈음한다. 결과는 커밋 뒤 여기 적는다.

### 검증(이어받은 세션)

- `uv run --env-file ../../../.env pytest -m llm`: `24 passed, 9615 deselected in 373.35s`, 종료 코드 0. LLM 토큰 합계 271,550(입력 265,934, 출력 5,616), 트레이스 30개, 모델 호출 64건. 트레이스를 남기지 않은 LLM 테스트 2개는 세지 못했다(명령의 출력을 읽었다).
- 커밋 전 `git branch --show-current`는 `feature/17-bundle-self-link-recursion`, `uv run python tools/sibling_overlap.py`는 "번호 겹침 없음", "함께 고친 파일 없음"이었다. `uv run python tools/plan_table.py`는 `.scratch/plan.md`를 바꾸지 않았다(기능이 이미 done이다).
