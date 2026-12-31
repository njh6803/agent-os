# hook-report-misses-numbered-command: **`tools/hook_report.py`가 세션 기록의 `hook_success` 첨부에서 훅 이름을 읽지 못해, 그날 발동한 `hook_handoff.py`까지 "뺄 후보"로 냈다**

**상태:** 열림
**어디로:** `tools/hook_report.py`: 첨부의 `command`가 명령 글이 아니라 `command hook 17` 꼴의 번호로 남은 기록에서도 훅을 가른다. 짝지은 계기의 글을 등록된 훅의 조각과 견주는 길(지금은 UserPromptSubmit과 막음에만 쓴다)을 함께 본다(고침). 고치기 전에는 이 도구의 "뺄 후보"를 훅을 빼는 근거로 쓰지 않는다
**승인:** 자체 승인 2026-12-23, 1회차(고침), 일지 2026-12-23-1347-public-demo-waits-for-rag-engine-0-1.md. ADR 불필요 자체 승인 2026-12-29, 2회차, 일지 2026-12-29-1034-login-button-reaches-the-login-server.md. 3회차 2026-12-31, 일지 2026-12-31-0322-tildes-bare-links-and-masked-names.md.

2026-12-23에 돌린 출력이 등록 훅 스물넷을 "뺄 후보"로 냈고 `hook_handoff.py`, `hook_journal_evidence.py`, `hook_bash_msys_pathconv.py`가 거기 들었다. 같은 날 이 브랜치의 세션 기록 넷에는 그 셋의 계기 글이 있었고, `hook_success` 첨부의 `command`는 모두 `command hook <번호>`였다(커밋하지 않은 스크래치 스크립트로 손으로 봤다). 언제부터 그 꼴로 남는지는 보지 않았다. 일지 2026-12-01-1218의 같은 실행은 "뺄 후보"가 넷이었다.
