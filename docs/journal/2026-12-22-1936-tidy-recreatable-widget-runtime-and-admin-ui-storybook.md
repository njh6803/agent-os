# 2026-12-22 정리 도구가 위젯의 값 파일과 위젯 관리 화면의 Storybook 빌드를 다시 만들 수 있는 것으로 본다 (harness tidy-recreatable-widget-runtime-and-admin-ui-storybook)

지시문 없이 연 세션이다. 주 체크아웃(`C:\project\agent`)에서 시작해 `/tidy-checkouts`를 돌았고, 그 보고 끝의 물음에 사용자가 답해 이 티켓을 시작했다. 브랜치 `chore/tidy-recreatable-widget-runtime-and-admin-ui-storybook`, 워크트리 `tidy-recreatable-paths`, 세션 제목은 인계 전까지 `chore/tidy-recreatable-widget-runtime-and-admin-ui-storybook`이었다.

> 사용자: /tidy-checkouts

이 세션이 그 보고 끝에 물었다. "두 경로가 다시 만들어지는 파일인지 확인한 뒤 정리 도구의 목록에 더하는 일을, 이 세션에서 하네스 티켓으로 진행할까요?"

> 사용자: 진행해 주세요

## 계기가 된 정리 (주 체크아웃 세션일 때)

- 주 체크아웃은 당기지 못했다. 루트는 `dev` `48ce5843`이었고 커밋하지 않은 `docs/journal/2026-12-22-1512-release-portal-admin.md`(다른 세션의 일지)가 있었다(`git status --porcelain`의 출력으로 봤다).
- `uv run python tools/tidy_checkouts.py judge`를 손으로 돌렸다. 지운 것은 로컬 브랜치 `claude/funny-matsumoto-65411e` 하나다(`remove-branch`의 출력 "지웠다 브랜치").
- 워크트리 51개는 모두 남았다. `judge`의 출력에서 도구가 찍은 까닭을 손으로 세면 이렇다. 위젯의 값 파일(`web/apps/widget/public/runtime.json`)이나 위젯 관리 화면의 Storybook 빌드(`web/apps/widget-admin-ui/storybook-static/`) 때문인 것 25(값 파일 21, 빌드 5, `09-site-register-and-delete` 하나는 둘 다), 프로브의 `out/` 폴더 4, 바뀐 파일 11, 병합된 PR 없음 8, 앱의 표지 3.
- 등록 없는 폴더 둘(`elegant-dijkstra-aaddb9`는 `grep.exe.stackdump`, `open-session-window-title`은 `cmd.exe`가 쥠)과 브랜치 `main`·`worktree-answer-eval-design`도 남았다.
- `git fetch`가 "too many unreachable loose objects; run 'git prune'"을 알렸다. 치지 않았다.

## 결정

- 두 자리를 `tools/tidy_checkouts.py`의 `RECREATABLE_PATHS`에 자리째로 더한다. 값 파일은 시작 래퍼가 띄울 때마다 사이트 파일에서 새로 쓰고(`web/apps/widget/tools/runtime.ts`의 `writeRuntimeValues`를 읽었다), Storybook 빌드는 `storybook build`가 다시 짓는다(`web/apps/widget-admin-ui/package.json`의 `build-storybook`을 읽었다). 둘 다 루트 `.gitignore`가 앵커를 붙여 무시한다(50행과 54행을 읽었다).
- 프로브의 `out/` 폴더 넷과 등록 없는 폴더의 덤프 파일은 이 티켓에서 다루지 않는다. 등록 없는 폴더의 판정은 덤프 접미사를 일부러 보지 않는다.
- 대기열(`.scratch/retro-queue/`)에 이 내용을 다룬 항목이 없어(Grep으로 봤다) 티켓의 `**대기열:**`은 `없음`이다. 같은 일을 하는 다른 세션도 없었다(`ListAgents`와 `list_sessions`로 봤다).

## 한 것 (모두 커밋 전)

- 티켓 `.scratch/harness/issues/tidy-recreatable-widget-runtime-and-admin-ui-storybook.md`를 썼다. Status는 `in-progress`이고 수용 기준의 체크박스는 아직 비어 있다.
- 시험을 먼저 썼다(`tests/tools/test_tidy_checkouts.py`). 도구를 고치기 전에 `uv run pytest -q tests/tools/test_tidy_checkouts.py -k "다시_만들_수 or 접는다 or 접지_않는다 or 풀어 or 두_자리 or 값_파일 or 빌드 or 번들" -p no:cacheprovider`로 고른 38개 가운데 14개가 실패했고(종료 1), 상수에 두 자리를 더한 뒤 같은 명령에서 `38 passed, 249 deselected`가 나왔다.
- `tools/tidy_checkouts.py`는 상수 두 줄과 그 위 주석만 바꿨다.
- 판정을 깨려는 입력으로 시험을 넓혔다. 두 자리 옆의 커밋하지 않은 파일, 다른 앱이나 루트의 같은 이름, 값 파일 자리의 폴더와 빌드 폴더 자리의 파일, 끝에 점이 붙은 이름(`runtime.json.`), 빌드 폴더 안의 링크, 추적 파일이 든 빌드 폴더, 두 자리에 놓인 링크다. 워크트리 판정과 등록 없는 폴더 판정 양쪽에 넣었다. 넓힌 뒤 `-k "두_자리 or 값_파일 or 빌드"`로 고른 시험에서 `24 passed, 267 deselected`가 나왔다.
- 끝에 점이 붙은 값 파일(`runtime.json.`)을 진짜 값 파일 옆에 둔 워크트리를 도구가 `남긴다 — 바뀐 파일이 있다`로 내는 것을 시험이 단언하고, 이 PC(윈도, git 2.32)에서 통과했다.

## 돌린 것

- `uv run pytest -q tests/tools/test_tidy_checkouts.py -p no:cacheprovider`: `291 passed in 171.20s`.
- `uv run ruff check .`: `All checks passed!`. `uv run ruff format --check .`: `2991 files already formatted`.
- `pnpm -C web install --frozen-lockfile`: 종료 0. 이 워크트리에 `web/node_modules`가 없어 pre-commit의 web 검사가 돌 수 있게 깔았다.
- 아직 돌리지 않았다: `tools/run_checks.py` 전체, `uv run pyright`, `uv run lint-imports`, `tools/sibling_overlap.py`, `/code-review`.

## 확인하지 못한 것

- 바꾼 도구의 `judge`를 이 저장소에서 실제로 돌려 그 스물다섯의 판정이 바뀌는 것을 보는 일. 워크트리 세션이라 도구가 종료 2로 거부했고(`주 체크아웃 세션에서 돈다: 이 폴더는 워크트리다. 주 체크아웃 세션에서 돈다`), 앱의 가드가 다른 워크트리의 `git -C <경로> status`도 거부했다. 병합 뒤 주 체크아웃 세션의 `/tidy-checkouts`가 본다.
- 두 자리에 놓인 링크 시험의 리눅스 갈래(심볼릭 링크를 git이 어떻게 찍는지). 이 PC에서 돌리지 못했고 CI가 처음 본다.
- 도구 주석의 "병합된 워크트리 스물다섯". `judge`가 그 스물다섯에 판정 2의 까닭(다시 만들 수 없는 무시된 항목)을 찍은 데서 미루어 쓴 말이다. 병합된 PR이 없는 워크트리에는 판정 1의 까닭이 먼저 찍힌다는 것은 출력으로만 봤고 코드로 대 보지 않았다.

## 이 세션이 번복하거나 고친 것

- 티켓의 수용 기준 "바꾼 도구의 `judge`를 이 저장소에서 실제로 돌려 본다"를 뺐다. 위 까닭으로 이 세션이 채울 수 없어 티켓의 "확인하지 못한 것" 문단으로 옮겼다.
- 중간 보고에서 워크트리를 52개라고 했다가 51개(루트를 포함해 52줄)로 바로잡았다.
- 독스트링 두 줄이 101자라 ruff E501을 훅이 두 번 알렸고, 줄을 다시 감았다.
- 등록 없는 폴더의 반박 시험이 임시 폴더에 `runtime.json.`을 남겼다(pytest의 임시 폴더 정리가 윈도에서 이 이름을 지우지 못했다). 시험에 `try/finally` 정리를 더했고, 앞선 두 실행(`pytest-29626`, `pytest-29627`)이 남긴 두 파일은 `\\?\` 접두 경로로 지웠다. 이 세션의 시험이 만든 파일이다.

## 인계

셀프 리뷰를 부른 순간 컨텍스트 문턱 계기가 왔다(`셀프 리뷰 직전`, 훅이 적은 세션 컨텍스트는 335,932 토큰). 넘기지 않는 다섯 경우에 들지 않았다. 계기를 낸 호출이 실패하지 않았고, 받은 범위는 PR과 병합까지이고, 이 세션은 지시문 없이 열렸고, `인계 못함` 줄이 없고, 곁 세션이 아니다(`get_session`의 `self`에 `parentSessionId`가 없다).

넘기기 전에 본 것 둘.

- 주 체크아웃은 여전히 `dev` `48ce5843`이고 `origin/dev`는 `feb516ea`다(`git worktree list --porcelain`과 `git rev-parse`의 출력).
- 주 체크아웃의 `tools/open_session.ps1`은 창을 이름 `Claude`로만 찾는 옛 판이다(61행을 읽었다. 고친 판은 PR 748에 있다). `Send-Prompt`는 딥링크를 쏘기 전에 창을 찾으므로(238행이 255행보다 앞이다), 창을 찾지 못하면 세션을 만들지 않고 멈춘다.

지시문은 아래다.

```
다음 작업: .scratch/harness/issues/tidy-recreatable-widget-runtime-and-admin-ui-storybook.md. 정리 도구가 위젯의 값 파일과 위젯 관리 화면의 Storybook 빌드를 다시 만들 수 있는 것으로 보게 한다
다음 단계: 구현
어디서: 새 세션. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 진행해 주세요
브랜치: chore/tidy-recreatable-widget-runtime-and-admin-ui-storybook
모델: Fable 5.2 / xhigh. 2의 잇는 지시문
읽을 것: 워크트리 안의 docs/journal/2026-12-22-1936-tidy-recreatable-widget-runtime-and-admin-ui-storybook.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 일지는 docs/journal/2026-12-22-1936-tidy-recreatable-widget-runtime-and-admin-ui-storybook.md 이고 커밋 전이라 그 워크트리에만 있다. 시작 프롬프트는 앞 세션이 물은 "하네스 티켓으로 진행할까요"에 사용자가 한 답이다
확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: PR과 병합까지
```

제목을 `chore/tidy-recreatable-widget-runtime-and-admin-ui-storybook (인계함)`으로 바꿨고, 이 세션이 띄운 백그라운드 작업은 남은 것이 없었고(web 의존성 설치는 종료 0으로 끝나 있었다), 워크트리의 잠금을 풀었다(`git worktree unlock`이 출력 없이 끝났다).

open-session을 부른다 2026-12-22T10:37:46Z

주 체크아웃의 `tools/open_session.ps1`로 보냈다. 출력은 `fired=19:38:26.631`, `folder=C:\project\agent`, `model=Fable 5.2 원래 Fable 5.2`, `effort=xhigh 원래 xhigh`, `sent=19:38:32.500 via invoke`, `restored=바뀐 것 없음`이었다. 옛 판이 창을 찾지 못할 것이라는 위의 걱정은 이번에는 맞지 않았다.

## 이어받은 세션 (셀프 리뷰부터)

위 지시문으로 연 새 세션이다. 주 체크아웃(`C:\project\agent`)에서 시작해 제목을 브랜치 이름으로 바꾸고, `tidy-checkouts`를 돈 뒤 `EnterWorktree`로 이 워크트리에 들어왔다. 사용자의 첫 메시지는 위 지시문 그대로이고 새 결정은 없었다.

### 들어오기 전의 정리

- 주 체크아웃은 `dev` `feb516ea`이고 `origin/dev`와 같아 당길 것이 없었다(`git rev-parse HEAD origin/dev`의 출력이 같았고 `git merge --ff-only --no-overwrite-ignore origin/dev`가 `Already up to date.`를 냈다). 앞 세션이 본 `48ce5843`에서 그사이 다른 세션이 당긴 것이다.
- `uv run python tools/tidy_checkouts.py judge`를 실행 중 세션 셋의 제목과 쉬는 세션 열둘의 id로 돌렸다. 지울 것은 하나도 나오지 않았다. 워크트리 52곳과 등록 없는 폴더 `elegant-dijkstra-aaddb9`가 모두 `남긴다`였고, 브랜치 `main`도 남았다. 출력에서 손으로 세면 값 파일이나 위젯 관리 화면의 Storybook 빌드 때문인 것이 25(값 파일 21, 빌드 5, `09-site-register-and-delete`는 둘 다)로 앞 세션이 센 수와 같다.
- 같은 일을 맡은 다른 세션은 없었다(`ListAgents`와 `list_sessions`로 봤다). `uv run python tools/sibling_overlap.py`는 `번호 겹침 없음`, `함께 고친 파일 없음`을 냈다. `origin/dev`는 이 브랜치의 기점 `2c83b349`보다 커밋 하나(`feb516ea`, 일지와 대기열 항목 셋) 앞서 있고, 그 셋은 이 브랜치가 고친 파일이 아니다(`git diff --name-only HEAD...origin/dev`).

### 무거운 실행의 차례

중재 세션(`커밋 실패 중재 처리`)이 이 PC의 무거운 실행(커밋의 pre-commit, 전체 pytest, web 검증)을 한 번에 한 세션씩 돌리는 규칙을 알려 왔다. 규칙을 받기 전에 `uv run python tools/run_checks.py`를 이미 백그라운드로 띄운 상태였고, 그 사실을 알리자 중재 세션이 그 실행을 이 세션의 전체 시험 차례로 인정했다. 셀프 리뷰 서브에이전트 둘에게는 그 뒤로 시험을 새로 띄우지 말라고 전했다. 표준 축은 그 전에 고른 시험을 한 번 돌렸다(`42 passed, 249 deselected`, 그 보고가 적었다).

### 셀프 리뷰 (`/code-review`)

본 범위: 기점 `2c83b3496f23d0283b9a1807b9a9795966d0cbd1`, 추적 파일 둘(`tools/tidy_checkouts.py`, `tests/tools/test_tidy_checkouts.py`), 커밋 0, 미추적 둘(티켓, 이 일지).

**표준 축의 보고.** Critical 없음, Major 1, 나머지는 Nit이다.

- Major: 변이 표 `.scratch/harness/probes/tidy_checkouts_mutations.toml`의 변이 "다시 만들 수 있는 자리: 워크트리 판정이 파일 자리를 보지 않는다"의 표지가 `Left contains one more item: 'web/apps/widget/public/element.js'`인데, 시험 목록에 값 파일이 늘어 그 변이에서 남는 항목이 둘이 되므로 pytest의 문구가 달라진다. 표준 축은 변이한 함수를 직접 부르고 pytest의 문구를 소스에서 읽었고 `mutate.py`는 돌리지 않았다.
- Nit(판단 항목): 휴지통으로 옮긴 이름을 모으는 `rename` 감싸개가 새 시험에 또 복사됐다, 링크 시험의 `(action, suffix, code)`가 함께 다닌다, `_위젯을_띄운_워크트리`의 생성식 변수 `name`이 인자 `name`과 겹친다, `assert values.exists() or relative.startswith(…)`의 `or` 절은 값 파일 자리의 폴더 사례에서도 `values`가 폴더로 있어 필요 없다.
- Nit(근거 표기): 도구 주석의 "스물다섯"에 손으로 센 것이라는 말이 없다, 링크 시험 독스트링의 리눅스 git 동작이 이 PC에서 돌리지 않았는데 사실처럼 적혔다, "pytest 가 임시 폴더를 치울 때 그 이름을 지우지 못하므로"는 윈도에서만의 일이다, 이 일지의 "한 것"에서 첫 실행이 모은 시험은 287(38+249)이고 넓힌 뒤는 291(24+267)이라 넓히며 더한 사례는 수로는 넷이다.
- 맞다고 본 주장: `RECREATABLE_PATHS`의 열셋이 모두 루트 `.gitignore`에 앵커 줄로 있다, 21+5−1=25, 값 파일은 `dev`와 `start`에서 쓰고 `build`에서는 쓰지 않으며 사이트 파일을 읽지 못하면 쓰지 않고 next도 띄우지 않는다, `judge`는 병합된 PR의 판정을 무시된 항목의 판정보다 먼저 한다(도구 주석의 "병합된"이 선다).

**명세 축의 보고.** Critical·Major 없음. 판정을 깨는 입력을 찾지 못했다고 했다. 시험은 돌리지 않았고 코드 읽기와 순수 함수 호출(`uv run python -c` 두 번)로 본 것이다.

- Minor: 수용 기준의 "끝에 점이 붙은 이웃 이름" 가운데 빌드 폴더의 것(`storybook-static./`)이 등록 없는 폴더 시험에만 있고 워크트리 판정 시험에는 값 파일의 것(`runtime.json.`)만 있다.
- Minor: "검증 명령이 모두 초록이다"가 아직 차지 않았고 티켓이 `in-progress`에 체크박스가 비어 있다. PR 전에 `done`이어야 한다.
- Nit: 두 자리가 함께 든 워크트리(실제 `09-site-register-and-delete`의 꼴)를 지우는 시험이 없고 따로만 있다. 다시 판정하는 자리 가운데 `_remove_dead`와 `end-holders`에는 새 입력이 없다(둘 다 같은 함수 `gather_stray`·`judge`를 쓴다).
- Nit: 링크 시험 `test_judge_와_remove_는_두_자리에_놓인_링크의_바깥을_옮기지도_지우지도_않는다`의 독스트링이 "빌드 폴더 자리의 정션은 폴더째 무시된 것으로 찍혀"라고 적는데 그 표지를 단언하지 않는다. 윈도의 `지운다` 갈래는 `suffix`가 빈 문자열이라 `endswith`가 늘 참이다.
- Nit: 이 일지의 인용 `주 체크아웃 세션에서 돈다: 이 폴더는 워크트리다`가 잘렸다. 실제 출력은 뒤에 `. 주 체크아웃 세션에서 돈다`가 붙는다(도구의 그 두 줄을 Grep으로 봤다).
- 리눅스 갈래는 코드를 따라가 본 것이고 돌리지 않았다. 단언과 어긋나는 자리를 찾지 못했다고 했다. 빌드 폴더 자리의 심볼릭 링크는 폴더 전용 무시 줄에 맞지 않아 `??`로 찍혀 `바뀐 파일이 있다`로 남고, 값 파일 자리의 링크는 `!!`로 찍혀 링크만 옮겨 지워지며, 등록 없는 폴더의 셋은 `_walk_stray`의 `is_symlink`로 단언과 같다는 것이다.
- 재현하지 못했다고 적은 입력: 윈도의 파일 심볼릭 링크가 값 파일 자리에 있을 때(`지운다`로 나오고 링크만 옮겨 지울 것으로 예상), 빌드 폴더 안의 다른 저장소(폴더째 지워진다. 이미 목록에 있던 `storybook-static/` 자리들과 같은 전제다). 대소문자만 다른 이름, 짧은 이름, 끝 공백, 역슬래시는 순수 함수에 넣어 모두 남았다고 했다.
- 맞다고 본 주장: `.gitignore` 50·54행, 값 파일을 손으로 두는 파일로 쓰는 자리가 `web/`·`deploy/`·`docs/constitution/`에 없다, `deploy/images/widget.Dockerfile` 111행의 링크, `tidy-checkouts` 스킬에 옛 목록의 잔존이 없다.

요약: 표준 축은 Major 1(변이 표의 표지)과 Nit 여덟, 명세 축은 Minor 2와 Nit 3이다.

### 리뷰의 반영

고친 것.

- 변이 표의 표지를 `Left contains 2 more items, first extra item: 'web/apps/widget/public/element.js'`로 바꿨다(표준 축 Major).
- 이 일지의 잘린 인용을 도구의 문구대로 고쳤다(명세 축 Nit).
- 워크트리 판정의 이웃 시험에 끝에 점이 붙은 빌드 폴더(`storybook-static./index.html`) 사례를 더했다(명세 축 Minor). 그 폴더는 `long_path`로 만들고 끝에서 걷는다. 같은 시험의 끝 단언은 진짜 빌드의 `index.html` 내용이 그대로인지 보게 바꿨다. 점 붙은 이름으로 쓴 것이 진짜 빌드 폴더를 덮어썼다면 여기서 드러난다.
- 값 파일과 빌드가 함께 든 워크트리를 지우는 시험 `test_judge_와_remove_는_값_파일과_빌드가_함께_든_워크트리를_지운다`를 더했다(명세 축 Nit). git이 두 자리를 따로 무시된 것으로 찍는 줄을 먼저 단언한다.
- 링크 시험의 `(action, suffix, code)`를 `_링크의_판정`(NamedTuple)으로 묶고, git이 그 링크를 찍은 줄(`listed`)을 더해 먼저 단언한다(표준 축 Nit의 함께 다니는 값, 명세 축 Nit의 표지 없는 독스트링). 윈도 쪽 줄은 `!! …/storybook-static/`와 `!! …/runtime.json/`, 리눅스 쪽 줄은 `?? …/storybook-static`와 `!! …/runtime.json`으로 적었다. 리눅스 쪽 줄은 명세 축이 코드를 따라가 낸 예상에서 옮긴 것이고 이 PC에서 돌리지 못했다. CI가 처음 본다.
- `_위젯을_띄운_워크트리`의 생성식 변수를 `entry`로 바꿔 인자 `name`과 겹치지 않게 했다(표준 축 Nit).
- `assert values.exists() or …`의 필요 없는 `or` 절을 뺐다(표준 축 Nit).
- 도구 주석의 "스물다섯"에 근거의 종류를 붙였다(`judge` 를 손으로 돌려 그 출력에서 셌다). 두 시험의 독스트링은 "윈도에서는 pytest 가 … 지우지 못하므로"로 고치고, 링크 시험의 독스트링에 리눅스 쪽 값을 이 PC에서 돌리지 못했다고 적었다(표준 축 Nit).

반영으로 새로 쓴 사실 문장(PR 직전 리뷰에 밀 주장으로 넘긴다).

- 도구 주석: "2026-12-22 에 병합된 워크트리 스물다섯을 남겨 더했다(`judge` 를 손으로 돌려 그 출력에서 셌다, harness 티켓 tidy-recreatable-widget-runtime-and-admin-ui-storybook)"
- 새 시험의 독스트링: "2026-12-22 에 두 자리 때문에 함께 남은 워크트리(`09-site-register-and-delete`)의 꼴이다. 값 파일만 든 미추적 `public/` 과 폴더째 무시된 빌드가 한 워크트리에 있어도 워크트리째 지운다. 첫 두 단언은 git 이 두 자리를 따로 무시된 것으로 찍는지(재려는 상황의 표지)다."
- 링크 시험의 독스트링: "첫 단언은 git 이 그 링크를 찍은 줄(재려는 상황의 표지)이다. 리눅스 쪽 값은 이 PC(윈도)에서 돌리지 못했고 CI 의 리눅스 러너가 이 단언으로 본다."
- `_링크의_판정`의 독스트링: "두 자리 가운데 하나에 놓인 링크를 git 이 찍는 줄(`listed`)과 그때 도구가 내는 판정."
- 이웃 시험의 독스트링: "끝에 점이 붙은 이름은 윈도의 경로 정규화가 점 없는 이름으로 읽는 이웃이라 진짜 값 파일이나 진짜 빌드 폴더와 나란히 둔다. 윈도에서는 pytest 가 임시 폴더를 치울 때 그 이름을 지우지 못하므로 끝에서 걷는다."

남긴 것과 이유.

- `rename` 감싸개의 복사(표준 축 Nit, 판단 항목): 같은 감싸개가 이 시험 파일의 다른 시험 다섯에 이미 있고 본문이 조금씩 다르다. 하나로 모으는 일은 기존 시험을 고치는 리팩터링이라 이 티켓의 범위 밖으로 둔다.
- `_remove_dead`와 `end-holders`에 새 입력을 넣는 시험(명세 축 Nit): 두 자리의 판정은 두 길이 함께 쓰는 `gather_stray`와 `judge`에서 나고, 그 함수의 시험에 새 입력을 넣었다. 길마다 같은 입력을 되풀이하지 않는다.
- 일지 "한 것"의 수(표준 축 Nit): 앞 세션의 기록이라 어느 사례가 언제 들어갔는지는 이 세션이 가를 수 없다. 표준 축이 센 수(첫 실행 287, 넓힌 뒤 291)를 위에 그대로 옮겨 두었다.
- 윈도의 파일 심볼릭 링크가 값 파일 자리에 있는 입력(명세 축이 재현하지 못했다고 적었다): 이 PC에서 권한 없이 만들 수 없어 시험으로 넣지 못했다. 정션(폴더 링크)과 리눅스의 심볼릭 링크는 시험이 본다.
- 빌드 폴더 안의 다른 저장소: 이미 목록에 있던 `storybook-static/` 자리 셋과 같은 전제(빌드 폴더는 폴더째 산출물이다)라 이 티켓이 넓힌 것이 아니다.

돌린 것.

- `uv run python tools/run_checks.py`(반영 전의 판, 변이 표의 표지만 고친 뒤): 종료 0. `pytest Passed (969.8s)`, `web-verify Passed (556.0s)`, `run-hooks Passed (128.0s)`, `pyright`와 `pyright-linux` `Passed (68.7s)`, `check-notes`·`check-ticket`·`lint-imports`·`zizmor`·`check-instructions`·`check-type-escapes`도 `Passed`.
- 반영 뒤: `uv run ruff check tools/tidy_checkouts.py tests/tools/test_tidy_checkouts.py`가 `All checks passed!`, `uv run ruff format --check` 같은 두 파일이 `2 files already formatted`, `uv run pyright`가 `0 errors, 0 warnings, 0 informations`.
- 반영 뒤 고친 시험과 새 시험(중재 세션의 차례 신호를 받은 뒤): `uv run pytest -q tests/tools/test_tidy_checkouts.py -p no:cacheprovider -k "두_자리 or 값_파일 or 빌드 or 풀어 or 접는다 or 접지_않는다 or 다시_만들_수"`가 `44 passed, 249 deselected in 36.16s`. 반영 전의 같은 선택은 42였고, 늘어난 둘은 끝에 점이 붙은 빌드 폴더 사례와 두 자리가 함께 든 워크트리 시험이다. 링크 시험의 윈도 쪽 줄(`!! …/storybook-static/`, `!! …/runtime.json/`)과 새 시험의 표지 두 줄도 이 실행에서 맞았다.
- 변이 표의 고친 표지: `uv run python tools/mutate.py .scratch/harness/probes/tidy_checkouts_mutations.toml 177`이 `== 177. 다시 만들 수 있는 자리: 워크트리 판정이 파일 자리를 보지 않는다: 기대 빨강, 결과 빨강`과 `변이 1 모두 기대대로`를 냈다. 번호 177은 표의 `[[mutation]]` 줄을 Grep으로 세어 1992행이 177번째인 것을 보고 골랐다.

### 커밋 제목의 꼬리

이 티켓의 이름은 54자다. `chore: <설명> (harness <티켓 이름>)` 꼴에서 `chore: `(7자)와 빈칸 하나와 꼬리(64자)를 더하면 72자라, 설명을 한 글자도 넣지 못한 채 커밋 제목의 상한(`tools/check_commit_msg.py`의 `MAX_SUBJECT = 72`)에 닿는다. 그래서 로컬 커밋의 제목은 설명만 쓰고 티켓 이름은 본문 첫 줄에 적었다. PR 제목은 CI가 길이를 재지 않으므로(`tools/check_notes.py`의 독스트링 판정 (가)가 "길이 상한과 끝 마침표는 보지 않는다"고 적는다) 꼬리를 붙인다. squash 병합의 커밋 제목은 PR 제목이다.
