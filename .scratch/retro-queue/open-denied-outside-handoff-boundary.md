# open-denied-outside-handoff-boundary: **새 세션 열기를 분류기가 막았을 때의 길이 `handoff.md` 4에만 있고, 병합 뒤 열기(`SKILL.md` 순서 4, `merge.md`)에는 없다**

**상태:** 열림
**어디로:** `.claude/skills/next-session/SKILL.md`(순서 4의 열기)와 `.claude/skills/next-session/merge.md`: 열기 호출을 분류기가 막았을 때 `handoff.md` 4의 "분류기가 열기 호출을 막았을 때"를 가리키게 한다. 가리키는 한 줄이면 되는지, 그 불릿을 따로 떼어 세 곳이 함께 읽게 하는지는 그 chore가 정한다
**승인:** 자체 승인 2026-11-30, 1회차(open-session-send-denied-despite-allow-rule의 14회차: portal-admin 화면 세션이 PR 590을 병합한 뒤 명세 세션을 열려던 열기를 분류기가 거부했고 사람이 지시문을 붙여 넣어 열었다. open-session-denied-path의 PR 봇 claude-review가 같은 틈을 Minor로 짚었다(PR #671의 코멘트). 이 PR은 `handoff.md` 4만 고치고 이 틈은 남겼다), 일지 2026-11-30-1443-open-session-denied-path.md. ADR 불필요
