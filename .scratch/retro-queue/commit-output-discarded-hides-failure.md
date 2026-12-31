# commit-output-discarded-hides-failure: 커밋 메시지 파일을 만들기 전에 `git commit -F … 2>/dev/null`을 쳐, 약 17분 뒤 커밋이 없는 것을 보고도 까닭을 알 수 없어 검사를 한 번 더 돌았다

**상태:** 열림
**어디로:** 다섯 번째에 `tools/hook_bash_gate_pipe.py`의 `_GATE`에 `git commit`을 더하고 출력을 버리는 리다이렉트도 알리며, 그 시험과 `tools/hook_payloads.toml`의 발동·비발동 입력을 더한다
**승인:** 자체 승인 2026-12-28, 0487의 2회차(0487은 만료했다), 일지 2026-12-28-0343-cloud-session-runs-precommit.md. ADR 불필요
