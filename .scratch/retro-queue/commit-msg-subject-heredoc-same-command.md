# commit-msg-subject-heredoc-same-command: 같은 Bash 호출의 heredoc으로 쓴 커밋 메시지 파일은 훅이 제목 길이를 못 봐, 73자 제목이 14분짜리 pre-commit이 끝난 뒤에야 막혔다

**상태:** 만료 2026-12-26 (ADR 0036)
**어디로:** `tools/hook_bash_commit_msg.py`(고침. 새 훅이 아니다): 같은 호출에서 `cat > <파일> <<EOF`로 쓴 파일을 `git commit -F <그 파일>`이 쓰면, heredoc 본문의 첫 줄을 제목으로 `tools/check_commit_msg.py`의 판정에 대 본다. 그 훅의 독스트링 "못 보는 것"이 줄어든다.
**승인:** 자체 승인 2026-12-11, 222의 4회차(0222는 3회차에서 닫혔다), 일지 2026-12-10-2347-standalone-backup-restore-roundtrip.md. ADR 불필요

사건: 이 PR의 봇 회차 커밋에서 `cat > /tmp/msg14.txt <<'EOF' … EOF`로 메시지 파일을 쓰고 같은 호출에서 `git commit -F /tmp/msg14.txt`를 쳤다. 제목이 73자였고, pre-commit이 815.69초(pytest 734초, web-verify 814초)를 돈 뒤 commit-msg 단계가 "제목 73자 > 72자"로 막아 같은 게이트를 한 번 더 돌았다. `CLAUDE.md` 환경 함정이 "커밋 메시지는 Bash heredoc이나 파일(`git commit -F`)로 넘긴다"고 안내하므로 이 길이 가장 자연스럽다.

근거의 종류: 0222의 닫힘 줄이 "같은 명령에서 쓰는 파일"을 거짓 양성을 막으려고 거른다고 적었고(읽은 것), 훅 독스트링이 heredoc 본문 줄을 비운다고 적었다(읽은 것). 이번 호출에서 훅이 실제로 어떻게 판정했는지는 훅 로그로 보지 않았다. 문턱은 다섯 번째 반복이고 그 전에는 회차를 센다(4단계).
