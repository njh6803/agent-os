# commit-msg-heredoc-subject-unjudged-again: 같은 Bash 호출의 heredoc으로 쓴 커밋 메시지 파일은 훅이 제목 길이를 못 봐, 99자 제목이 pre-commit이 끝난 뒤에야 막혔다

**상태:** 열림
**어디로:** `tools/hook_bash_commit_msg.py`(고침. 새 훅이 아니다): 같은 호출에서 `cat > <파일> <<EOF`로 쓴 파일을 `git commit -F <그 파일>`이 쓰면, heredoc 본문의 첫 줄을 제목으로 `tools/check_commit_msg.py`의 판정에 대 본다
**승인:** 자체 승인 2026-12-30, commit-msg-subject-heredoc-same-command의 5회차, 일지 2026-12-30-2332-constitution-lists-llm-portal-login-case.md. ADR 불필요

만료된 항목 `commit-msg-subject-heredoc-same-command`(222에서 이어졌다)의 처방을 잇는다. 그 훅의 독스트링은 커밋 앞의 단순 명령에 메시지 파일이 나오는 길을 못 보는 것으로 적는다. 이번에는 문서만 바꾼 커밋이라 버린 시간이 짧았다(검사 러너의 `parallel-checks` 36초와 그 뒤의 검사들).
