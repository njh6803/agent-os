# runpod-list-pods-shows-server-key: 빌린 GPU 회차 중에 서버 기록을 읽으려고 Runpod MCP의 `list-pods`를 부르면, 응답에 든 시작 명령의 서버 키가 세션 대화에 실린다

**상태:** 열림
**어디로:** `tools/llm_local.py`(파드를 만든 뒤 파드 id를 화면에 찍어, 서버 기록을 읽을 때 `list-pods`를 부르지 않게 한다)
**승인:** 자체 승인 2026-12-31, 1회차, 일지 2026-12-31-1152-gemma4-gpu-rounds.md. ADR 불필요

도구는 키를 화면과 회차 파일에 남기지 않지만 `tools/llm_local_server/main.tf`가 `--api-key=`로 시작 명령에 넣어, Runpod의 파드 목록이 그대로 돌려준다. 키는 회차마다 새로 만들고 파드를 지우면 쓸 데가 없다.
