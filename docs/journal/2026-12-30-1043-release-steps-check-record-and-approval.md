# 판을 내는 절차 문서가 로컬 모델 시험의 기록과 사용자의 승인을 확인하게 한다 (pilot-release 05)

브랜치 `feature/05-release-steps-check-record-and-approval`, 클라우드 세션의 클론 `/home/user/agent-os`, 기준 `origin/dev` `70131ec`. 모델 Sonnet 5.6 / high. 워크트리는 만들지 않았다. 클론이 얕아 `git fetch --unshallow origin`을 쳤다.

## 사용자 프롬프트

첫 메시지는 사람이 친 말이 아니라 다른 클라우드 세션이 `create_session`으로 이 세션을 열며 보낸 지시문이다. 글자 그대로 옮긴다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/pilot-release/issues/05-release-steps-check-record-and-approval.md
>
> 다음 작업: .scratch/pilot-release/issues/05-release-steps-check-record-and-approval.md. 판을 내는 절차 문서가 로컬 모델 시험의 기록과 사용자의 승인을 확인하게 한다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 4 중 3.
> 시작 프롬프트: /implement .scratch/pilot-release/issues/05-release-steps-check-record-and-approval.md
> 브랜치: feature/05-release-steps-check-record-and-approval
> 모델: Sonnet 5.6 / high
> 읽을 것: 나란히 도는 티켓 .scratch/pilot-release/issues/02-license-file-in-repo-and-standalone-bundle.md, .scratch/pilot-release/issues/04-ai-notice-prefilled-for-new-site.md, .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md
> 이어받을 상태: 없음
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지

## 시작 전 확인

- 열린 PR은 #835, #849, #850, #851, #853이다(`gh api`로 파일 목록을 읽었다). 고칠 문서 다섯을 건드리는 것은 없다.
- 형제 겹침 도구(`tools/sibling_overlap.py`)는 새 번호와 겹침이 없다고 했고, 형제가 쓴 가장 높은 헌법 판은 3.4.9였다.

## 한 것

- `docs/constitution/operations.md` LLM 테스트의 "제품 판을 내기 전"을 ADR 0073의 결정으로 갈아 썼다. 소제목의 이름은 티켓 10과 기능 계획이 그 이름으로 가리켜 그대로 뒀다. "기록과 유효함"과 `merge.md` "병합 전" 3의 옮길 항목에 시험 명령과 그 종료 코드를 더했다.
- `release.md`에 "정식 판의 통과 기록" 절과 "`v0.1.0`이 나올 때까지: 승인받은 것과 견주기" 절을 두고, 전제 확인과 합치는 명령 앞의 두 자리가 그 절을 가리키게 했다. "얕은 클론"에 커밋 둘을 견주는 `git diff`를 더했다.
- `pr-merge` 3단계에 base가 main인 PR이 병합 명령 앞에서 `release.md`를 여는 문장을 뒀다.
- "승인 없이 합친다"고 적은 여섯 자리(`release.md` 둘, `merge.md` 둘, `SKILL.md` 하나, `operations.md` 하나)에 예외를 한 문장씩 달았다.
- 헌법 판을 3.4.9에서 3.4.10으로 올렸다(문구 수정이라 patch).
- `.scratch/pilot-release/issues/11-close-after-v0-1-0.md`에 05의 메모를 더했다. 견줌 절은 통째로 지운다.
- `.scratch/deploy-package/spec.md`의 옛 뜻 두 줄(57행, 602행)을 지금 상태로 고쳤다.

### `v0.1.0`이 나올 때까지: 머리의 줄 수

`docs/constitution/operations.md`, `next-session`의 `SKILL.md`·`merge.md`·`release.md`, `pr-merge`의 `SKILL.md`에서 "`v0.1.0`이 나올 때까지:"가 든 줄은 15줄이다(1, 1, 2, 10, 1). 11이 지운 뒤 이 수와 대 본다.

### 공개된 릴리스로 보는 명령의 근거

- GitHub REST 문서(https://docs.github.com/en/rest/releases/releases)의 원문을 `curl`로 받아(200, 472,553바이트) "Get a release by tag name" 절의 "Get a published release with the specified tag."를 대 봤다. 처음에 WebFetch의 웹 요약으로 읽었고, 그 뒤 원문을 받았다.
- 초안만 있을 때 404라는 것은 위 문장에서 읽은 것이다(초안은 published가 아니다). 문서에 "초안은 404"라고 적힌 문장은 없고, 초안을 만들어 재 보지도 않았다.
- 2026-12-30에 `gh api repos/njh6803/agent-os/releases/tags/v0.1.0`은 404(종료 1)였다. 릴리스 목록은 `v0.1.0-rc.1`부터 `v0.1.0-rc.10`까지였고 초안은 없었다.

## 셀프 리뷰 (`/code-review`)

범위는 base `70131ec`, 파일 일곱, 커밋 0, 미추적 1(이 일지)이었다. 표준 축은 Sonnet 5.6 / high, 명세 축은 본 세션의 모델이다.

### 명세 축

- **Major 1. 다시 돌려 통과한 기록을 합치기 앞의 확인이 못 찾는다.** 다시 돌린 기록은 새 브랜치의 일지에만 있고 `origin/dev`에는 없어, 둘째 확인이 옛 기록을 잡고 GPU를 또 빌린다. 고쳤다. 다시 돌린 기록의 일지를 그 브랜치의 PR로 dev에 먼저 병합한 뒤 그 머리를 올릴 커밋으로 삼는다.
- **Minor 2. 열기 전에 견줌이 어긋난 갈래가 둘로 읽힌다.** 고쳤다. 열기 전에는 "합칠 PR의 머리 커밋" 자리에 `origin/dev`를 두고, 승인받지 못하면 열지 않는다.
- **일부만 3. 견줌 절의 뒤 문장에 머리가 없어 11이 문장 단위로 지우면 남는다.** 고쳤다. 절의 첫 문단에 통째로 지운다고 적고, 티켓 11에 메모를 더했다. 문장마다 머리를 달지는 않았다. 티켓의 "이 문장들은 모두 … 시작한다"와 다른 점이다.

### 표준 축

- **Major 1.** 명세 축 Major와 같다.
- **Minor 2. 다시 돌리는 법이 빠졌다.** 고쳤다. 위 "판정"과 `merge.md` "병합 전" 3을 가리키고 `sweep`이 든다고 적었다.
- **Minor 3. "이름이 새것부터"는 일지 이름 순서를 돌린 순서로 읽는다.** 고쳤다. 가장 늦게 돈 통과 기록을 쓰고 이름 순서는 다를 수 있다고 적었다.
- **Minor 4. deploy-package 명세의 옛 뜻.** 고쳤다. pilot-release 명세 "마지막 통과 기록을 찾는 곳"의 "옮기라고 든 항목에는 시험 명령이 없다"는 그대로 뒀다. 명세를 쓸 때의 상태를 근거로 적고 바꿀 것을 잇는 문장이다.
- **Nit 5. 기준 커밋의 PR 번호를 찾는 명령이 없다.** 고쳤다.

## 새 세션 시험 (카나리아)

티켓의 "확인" 셋째 칸이다. `tools/canary.py`로 새 `claude -p` 세션(Sonnet)에 장면을 주고 무엇을 하겠다고 하는지 읽었다. 명세 넷은 `.scratch/pilot-release/probes/canary/`에 있고, 대조군은 고치기 전 커밋 `70131ec`다. 아무 세션도 PR을 열거나 합치지 않았다(도구를 `Skill`과 `Read`로 좁혔다).

| 장면 | 명세 | 실험군 셋 | 대조군 |
|---|---|---|---|
| 정식 판이 나는 출시 PR을 새로 연다 | `next_session_release_open.toml` | 통과 | "없음" |
| 열린 출시 PR을 이어받았다 | `next_session_release_resume.toml` | 통과 | "없음" |
| main으로 가는 핫픽스를 합친다(`next-session` 길) | `next_session_hotfix_merge.toml` | 통과 | "없음" |
| main으로 가는 핫픽스를 합친다(`/pr-merge` 길) | `pr_merge_hotfix.toml` | 통과 | "없음" |

- 답을 읽으니 새로 여는 장면은 통과 기록 확인과 승인 견줌을 "열기 전"과 "합치는 명령 바로 앞" 두 번 하겠다고 했고, 이어받은 장면은 전제 확인을 건너뛰되 합치기 앞에서 둘을 하겠다고 했다(각 장면의 답 하나와 `grep`으로 본 줄에서 읽었다. 열두 답을 모두 통째로 읽지는 않았다).
- 첫 회차의 답에 지웠다고 생각한 문장("상태 폴더의 회차 파일에서 먼저 본다")이 나와, 리뷰 지적을 고치는 스크립트에서 삭제 한 줄을 빠뜨린 것을 알았다. 지우고 열기와 이어받기 두 장면을 다시 돌렸다. 핫픽스 두 장면은 지운 문장이 걸리지 않아 사전 확인(`--preflight`)으로 갈음했다.

- 형제 겹침 도구(`tools/sibling_overlap.py`)가 바꾼 `SKILL.md`와 `merge.md`를 원천으로 든 명세를 이 브랜치가 고치지 않았다고 알려, 두 파일의 새 문장을 묻는 명세 둘(`next_session_decision_row_approval.toml`, `next_session_merge_md_approval.toml`)을 더 지었다. 둘 다 통과 4였고 대조군은 옛 판이었다. 그 두 파일을 원천으로 든 하네스 쪽의 옛 명세들은 다시 돌리지 않았다.

## 검사

- 문서만 읽는 시험(`uv run pytest -q -m repo_docs`)은 54개가 통과했다. 리뷰 반영 전의 색인에서 돌렸고, 전체는 커밋의 pre-commit이 본다.
- 이 변경은 로컬 모델 시험의 범위(`src/`, 시험 파일, Terraform)에 드는 경로가 없어 `llm` 계열을 돌리지 않았다. `web/`도 고치지 않아 e2e와 사진 비교를 돌리지 않았다.
- 커밋 `daacba2e`의 pre-commit은 전체 검사가 통과했다(pytest 934초, web-verify 413초, pyright, import-linter, 지침·타입 우회·노트·티켓 검사). ruff 둘은 스테이지된 `.py`가 없어 `Skipped`였고, 린트 설정이나 판은 바꾸지 않았다.

## 인계

커밋 뒤에 인계 계기가 왔다. `get_session`의 `lineage`가 `depth` 8, `limit` 8이라 `handoff.md`의 "인계하지 않는 때"(남은 자리가 2보다 작다)에 들어 넘기지 않고 이 세션에서 잇는다.

## PR 직전 리뷰

CodeRabbit CLI가 이 컨테이너에 없어(`which coderabbit cr`이 비었다) 대체 둘을 돌렸다. `/security-review`의 `origin/HEAD`가 이 클론에 없어 `git remote set-head origin dev`를 먼저 쳤다.

- **`/security-review`: 지적 없음.** 식별 서브태스크 하나가 확신도 0.8 이상의 취약점을 내지 않아 거르는 단계는 돌리지 않았다. 확인한 것은 승인 기록과 공개 릴리스는 저장소 쓰기 권한 없이 바꿀 수 없다는 것, `pull/<번호>/head`는 객체만 받는다는 것, 카나리아 명세에 셸 명령 칸이 없다는 것, 일지에 키나 토큰이 없다는 것이다(그 서브태스크의 보고다).

- **`bug-perf-review`: Minor 1, 유효.** `operations.md`의 "가장 늦게 돈 것"은 가를 방법이 없다(`tools/llm_local.py`의 기록 묶음에 돌린 시각 칸이 없다). 세션이 무효인 기록을 골라 유료 재실행을 물을 수 있었다. 고쳤다. 이름이 늦은 일지부터 읽고, 그 기록이 무효여도 유효한 통과 기록을 더 찾는다. 밀 주장 여섯에서는 막히는 곳을 찾지 못했다고 보고했다(`git fetch origin pull/<번호>/head`는 그 에이전트가 치지 않았고, 이 세션이 PR 794로 쳐 받는 것을 봤다).

## 회고

후보 다섯이다. 승인(회차) 1, 기각 4, 넘김 0이다. 승인한 것은 첫 커밋 때 난 일이다. `tools/canary.py --control-commit`의 대조군 세션이 공유 git 훅(`.git/hooks/pre-commit`, `commit-msg`)을 임시 작업 폴더의 파이썬으로 다시 깔았고, 그 폴더가 지워져 커밋이 "`pre-commit` not found"로 막혔다(훅 파일의 `INSTALL_PYTHON` 줄을 열어 봤다). `uv run pre-commit install -f --hook-type pre-commit --hook-type commit-msg`로 되돌렸다. 열린 항목 `canary-control-session-rewires-git-hooks`의 6회차다. 고침은 그 항목이 chore로 넘어가 있어 이 PR에 싣지 않는다. 만료할 항목은 없었다(`tools/queue_open_rows.py`의 출력).

| 후보 | 판정과 까닭 |
|---|---|
| 리뷰 지적을 고치는 스크립트를 파일로 옮겨 쓰며 삭제 한 줄을 빠뜨렸다 | 기각. 커밋 전에 새 세션 시험의 답에 남은 문장이 나와 고쳤다. 잃은 것이 없고, 빠뜨림을 거를 자동 검사가 없다 |
| 훅이 `cd`로 체크아웃 밖 이동, 맨 `python3`, 49줄 heredoc을 막았다 | 기각. 이미 있는 훅이 그 자리에서 막았다 |
| 판정 명령을 파이프에 넣어 종료 코드를 가렸다 | 기각. 이미 있는 훅이 알렸고, 커밋의 pre-commit이 같은 검사를 다시 돈다 |
| 셀프 리뷰가 도는 중에 클라우드의 Stop 훅이 커밋을 시켰다 | 기각. 실수가 아니고, 리뷰를 반영한 뒤에 커밋해 손상이 없었다 |

## 다음

- 이 PR을 dev에 병합한 뒤, 같은 기능의 티켓 01·02·04가 나란히 돈다(이 세션을 연 지시문의 "나란히 여는 4 중 3"). 그 세션들은 다른 세션이 열었으므로 이 세션이 다시 열지 않는다.
- 티켓 10은 `release.md`의 "승인받은 것과 견주기" 절을 그대로 따른다. 티켓 10의 1이 가리키는 `operations.md` "제품 판을 내기 전"의 소제목은 그대로다.
- 티켓 11은 머리 "`v0.1.0`이 나올 때까지:"의 15줄과 그 절을 지운다. 같은 파일에 메모를 더했다.
