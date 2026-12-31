# 일지: 얕은 클론에서 출시 판정이 틀리는 것을 고친다 (harness next-session-unshallow)

## 사용자 프롬프트 (원문)

> ## 할 일
>
> `.claude/skills/next-session/SKILL.md`의 "다음 작업 결정표" 첫 두 줄(main→dev 합치기, dev→main 출시 PR)은 `git merge-base --is-ancestor origin/main origin/dev`와 `git log origin/main..origin/dev -G'^\*\*끝:\*\*' --format='%h %s' -- '.scratch/*/plan.md'`로 판정합니다. 클라우드 세션의 클론은 얕은 클론이라 이 명령이 틀린 답을 낼 수 있습니다. 조건을 보기 전에 `git rev-parse --is-shallow-repository`가 `true`면 `git fetch --unshallow origin`을 먼저 치게 고쳐 주세요. 같은 명령을 쓰는 `.claude/skills/next-session/release.md`도 함께 확인해 주세요.
>
> ## 실제로 본 것 (2026-12-30, 클라우드 세션)
>
> - 얕은 클론에서 위 `git log`가 `3d901a07`(PR #789) 한 줄을 냈습니다. 출시 PR 줄의 조건이 맞는 것처럼 보였습니다.
> - `gh api repos/njh6803/agent-os/compare/main...3d901a07`은 `status: behind, ahead_by: 0`이었습니다. 그 커밋은 이미 main에 있었습니다(출시 PR #790으로 병합됨).
> - `git fetch --unshallow origin` 뒤 같은 `git log`는 아무것도 내지 않았습니다.
>
> ## 규칙
>
> - 저장소의 `CLAUDE.md`와 `docs/agents/issue-tracker.md`를 따릅니다. 버그 고침이라 사건 하나로 반영하고, harness 티켓(`.scratch/harness/issues/<slug>.md`)을 써서 기준 브랜치 `dev`로 PR을 올립니다.
> - 스킬을 고치기 전에 `writing-for-agents` 스킬을 부릅니다.
> - `.scratch/retro-queue/0141.md`(닫힘)가 얕은 클론을 이미 언급합니다. 이어 적을지 확인해 주세요.

## 본 것

2026-12-30 클라우드 컨테이너(claude 2.1.358)에서 main `734efb00`, dev `6db99add`로 손으로 봤다.

- 얕은 클론: 결정표의 `git log`가 `3d901a07` 한 줄을 냈다.
- `git fetch --unshallow origin` 뒤: 같은 명령이 빈 출력이고 `git merge-base --is-ancestor 3d901a07 origin/main`이 0이었다.
- 전체 클론에서 `git fetch --unshallow origin`은 `fatal: --unshallow on a complete repository does not make sense`(종료 128)였다. 그래서 `true`일 때만 친다.
- `git merge-base --is-ancestor origin/main origin/dev`는 전후 모두 0이었다. 이 명령이 얕은 클론에서 틀리는 것은 보지 않았다.

## 고친 것

- `next-session` `SKILL.md` 결정표 머리에 문단 하나, `release.md`에 "얕은 클론" 절 하나. `release.md`는 시작 프롬프트가 바로 가리키는 파일이라 명령을 그 파일에도 적고, 까닭은 `SKILL.md`에만 둔다.
- 카나리아 둘(`next_session_unshallow_row.toml`, `next_session_unshallow_release.toml`): 통과 4씩. 대조군은 `6db99add`.

## 갈린 곳

- 대기열 0141: 상태가 닫힘이 아니라 `만료 2026-10-29`다. 남은 몫이 `gh pr …`의 클라우드 길이라 이 버그(git 이력)와 달라 이어 적지 않았다.
- 워크트리가 `origin/main` 위에 만들어져(`release.md`가 없었다) `origin/dev` 위로 옮긴 뒤 다시 고쳤다.
- 브랜치: 이 클라우드 세션이 받은 푸시 브랜치는 `claude/admiring-mendel-y0sqsb`이지만, 그 이름은 커밋 검사가 티켓 작업의 커밋을 막는다(`open-session/cloud.md` 3에서 읽었다. 이 브랜치에서 막히는지 돌려 보지는 않았다). 사용자가 따르라고 한 `issue-tracker.md`의 이름 `chore/next-session-unshallow`를 썼다.

## 셀프 리뷰

범위는 base `6db99add`, 고친 파일 둘과 미추적 넷. 두 축 모두 Critical·Major 0.

- 고침(두 축, Minor): `git fetch --unshallow origin`이 실패했을 때의 갈래가 없었다. 두 파일에 한 문장씩 더했다. PR 직전 리뷰에 밀 주장: `SKILL.md`의 "받지 못하면 첫 두 줄은 고르지 않고 그 오류를 보고에 쓴다.", `release.md`의 "받지 못하면 그 판정을 하지 않고 오류를 보고에 써 사용자에게 넘긴다."
- 고침(Nit): `release.md` 카나리아의 `expect`가 절 제목뿐이라 `git log <a>..<b>`를 더했다. 본문과 `expect`만 고쳐 사전 확인으로 갈음한다(`operations.md` 카나리아 항목).
- 보류(표준 축 Minor, 중복): `release.md`가 명령을 다시 적는다. 시작 프롬프트가 `release.md`를 바로 가리키므로, 다른 파일의 문단을 가리키기만 하면 꼭 필요한 명령이 빠질 수 있다(`writing-for-agents`의 context pointer 절). 까닭은 `SKILL.md`에만 뒀다.
- 보류(명세 축 Minor): 판정 자리마다 되짚는 말을 두지 않았다. `release.md`는 Read로 파일째 여는 길이고 그 절이 판정 자리보다 위에 있다.

다시 돌린 것: 커밋 `408bdbc1`의 pre-commit이 초록이었다(`parallel-checks` 990.6s). 그 커밋에서 `Skipped`였던 `uv run ruff check .`와 `uv run ruff format --check .`는 손으로 쳐 초록이었다.

## PR 직전 리뷰

CodeRabbit CLI는 이 컨테이너에 없다(`command -v coderabbit`이 빈 출력). 커밋 뒤 `origin/dev`(`7da6d7d5`)를 합치고(`214f796d`) 대체 둘을 돌렸다. `origin/HEAD`가 없어 `git remote set-head origin dev`를 쳤다.

- `/security-review`: High·Medium 0건. 판별 서브에이전트 하나가 diff를 읽었고, 지적이 없어 거르는 서브에이전트는 띄우지 않았다.
- `bug-perf-review`: 0건(유효 0, 보류 0), 오탐 3건. 밀 주장 둘에 반례를 찾지 못했다고 보고했다. `SKILL.md` 문장은 임시 저장소에서 git 명령으로 확인했고 `release.md` 문장은 코드를 읽었다고 한다. 고친 것과 남긴 것은 없다.

## 회고

후보 여섯: 승인 3(모두 회차로 셈), 기각 3, 넘김 0. 만료할 항목은 작업 트리와 `origin/dev` 두 판정 모두 없음.

- 승인(회차): 결정표의 `gh pr list --base main --head dev --state open`이 클라우드에서 HTTP 403(종료 1)이었다(손으로 쳤다). 열린 `skills-call-gh-pr-blocked-in-cloud`가 같은 처방을 들어 13회차를 더했다. 이 PR의 범위(이력 판정)가 아니라 여기서 고치지 않는다.
- 승인(회차): 카나리아를 돌린 뒤 첫 커밋이 `` `pre-commit` not found``로 막혔다. 공용 git 훅의 `INSTALL_PYTHON`이 지워진 대조군 폴더(`/tmp/canary-control-…`)를 가리켰다(커밋 로그와 훅 파일을 손으로 봤다). `canary-control-session-rewires-git-hooks` 5회차. `/home/user/agent-os/.venv/bin/python -m pre_commit install`로 되돌렸다.
- 승인(회차): 같은 때 `pre-commit.legacy`와 `commit-msg.legacy`가 이 워크트리의 파이썬을 가리킨 채 남아 있었다(손으로 봤다). `concurrent-hook-install-leaves-legacy-hook` 4회차. `install -f`로 치웠다.
- 기각: `EnterWorktree`가 워크트리를 `origin/main` 위에 만들었다. 편집 뒤 `sibling_overlap`의 함께 고친 파일 알림으로 드러났고, 그대로 푸시했으면 `hook_push_behind_main`이 막을 자리였다(코드의 판정을 읽었다. 돌려 보지 않았다). 원인은 확인하지 않았다(`origin/HEAD`가 없는 것과 관계있을 수 있다는 것은 어림이다).
- 기각: `.env`를 빼지 않은 `grep -r`을 훅이 막았다(가드가 막았다).
- 기각: `.env`를 `ls`한 명령이 권한 거부됐다(가드가 막았다).

## 인계 (커밋 뒤)

- 지금 제목: `chore/next-session-unshallow`.
- 커밋까지 했다(`408bdbc1`, dev 합치기 `214f796d`, 일지 `a7d02c92`와 이 절). PR은 아직 열지 않았다.
- 남은 것: `dev`로 PR 열기(사용자의 첫 요청이다), `merge.md`의 봇 회차. 병합은 사용자에게 먼저 묻는다.
- PR 본문의 확인 칸에 옮길 것: 위 "셀프 리뷰"와 "PR 직전 리뷰". 카나리아는 셀프 리뷰 반영 뒤 사전 확인(`--preflight`)으로 갈음했다.
- PR #835와 #843이 같은 대기열 항목 파일을 고쳐, 먼저 병합되면 글자 충돌이 날 수 있다(`sibling_overlap`의 알림).
- 사용자가 답하지 않은 질문은 없다. 이어 쓸 스크래치패드 파일은 없다. 이 세션은 사용자의 PC에 붙어 있지 않았다.

## 다음

병합 뒤 `next-session` 결정표를 따른다.
