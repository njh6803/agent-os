# tidy-cannot-read-new-lock-text: Claude Code가 워크트리를 잠그며 적는 문구에 `start <수>`가 붙었는데 `tools/tidy_checkouts.py`는 옛 꼴만 읽어, 지워도 되는 워크트리를 사람에게 넘긴다

**상태:** 열림
**어디로:** `tools/tidy_checkouts.py`의 `_LOCK_PID`와 머리 독스트링의 판정 3, `tests/tools/test_tidy_checkouts.py`, `.scratch/harness/probes/tidy_checkouts_mutations.toml`(변이 하나가 `_LOCK_PID` 줄을 글자 그대로 찾는다): `(pid <N>)`과 `(pid <N> start <M>)`을 모두 읽는다. 그 밖의 꼴은 지금처럼 넘긴다. 고침이라 사건 하나로 반영한다
**승인:** 자체 승인 2026-12-31, 1회차(고침), 일지 2026-12-31-0322-tildes-bare-links-and-masked-names.md. ADR 불필요

클라우드 세션(claude 2.1.358)이 `EnterWorktree(name)`으로 만든 워크트리의 잠금 사유가 `claude session ds-upload (pid 2971 start 103)`이었다. 그 프로세스는 이미 없었는데 `judge`는 `잠금 사유에 pid 가 없다`며 넘겼다. `git worktree unlock`을 손으로 친 뒤에는 `지운다`가 나왔다. 넘기는 판정이라 잘못 지우는 일은 없고, 지울 것이 쌓인다.

`start` 뒤의 수는 프로세스가 시작한 시각(`/proc/<pid>/stat`의 스물두째 칸)으로 보인다. 대 보지 못한 어림이다. 맞으면 죽은 프로세스의 번호를 다른 프로세스가 이어받은 경우도 가릴 수 있다. 윈도에서 어떤 꼴인지는 보지 않았다.

지우는 판정을 바꾸는 일이다. 산 프로세스의 잠금을 죽은 것으로 읽는 길이 생기지 않는지 임시 저장소에서 반박해 본다(`.claude/skills/tidy-checkouts/SKILL.md`의 "하지 않는 것").
