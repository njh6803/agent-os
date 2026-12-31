# merge-md-split-release-path: merge.md를 티켓 PR의 병합 길과 출시·핫픽스의 길 두 파일로 가른다

**What to build:** 티켓 PR 하나를 병합하는 세션이 `.claude/skills/next-session/merge.md`를 열면 출시 PR, 판 내기, 운영에서 개발로 합치기의 절까지 함께 실린다. 그 세 절과, 출시 PR과 운영에서 개발로 합치기 PR에 드는 보호 설정 문단을 `.claude/skills/next-session/release.md`로 옮기고, `merge.md`에는 병합 전, 병합 방법(종류별 표), 워크트리에서 병합할 때를 남긴다. `SKILL.md`는 티켓 PR이면 `merge.md`를, 핫픽스(머리가 `hotfix/*`)·출시 PR(dev→main)·운영에서 개발로 합치기면 `release.md`를 열게 한다. 두 파일을 가리키는 살아 있는 문서를 함께 고친다.

**대기열:** merge-md-read-whole-for-ticket-merge

**Status:** done

## 수용 기준

- [x] `merge.md`에 "출시 PR", "판 내기를 기다린다", "운영에서 개발로 합치기" 절이 없고 `release.md`에 있다. 두 파일에 같은 문장을 두지 않는다
- [x] 나누기 전후 `merge.md`와 `release.md`의 글자 수를 `## Comments`에 적고, 티켓 PR이 여는 `merge.md`가 나누기 전보다 작다
- [x] `SKILL.md`의 상황마다 여는 파일 표와 순서 1, 결정표의 시작 프롬프트가 새 파일을 가리킨다
- [x] 옮긴 절을 `merge.md`로 가리키는 살아 있는 문서의 잔존이 0이다(`CLAUDE.md` 작업 규약 4)
- [x] 옮긴 본문을 원천으로 든 카나리아를 새 파일로 고쳐 다시 돌리고, `SKILL.md`가 핫픽스·출시의 길에서 `release.md`를 열게 하는지 새 카나리아로 본다
- [x] 검증 명령이 모두 초록이다

## Comments

- 글자 수(Python `len`, 줄끝 LF): 나누기 전 `merge.md` 23,155자, 나눈 뒤 `merge.md` 11,362자와 `release.md` 12,511자.
- 일지: `docs/journal/2026-12-29-1933-merge-md-split-release-path.md`. 카나리아 열한 명세의 최신 결과는 각 파일 머리 주석.
- ADR 0043·0056 본문의 `merge.md`는 그 결정 때의 계획을 적은 문장이라 두었다. ADR 본문은 `(바뀜: …)` 포인터 말고는 글자를 고치지 않고(`.claude/rules/adr.md`), 절이 어느 파일에 있는지는 결정이 아니라 포인터도 달지 않는다.
- 마지막 기준(검증 명령)은 손으로 치는 다섯을 커밋의 pre-commit이 갈음하고, 그 커밋이 통과해야 이 티켓이 들어간다.
