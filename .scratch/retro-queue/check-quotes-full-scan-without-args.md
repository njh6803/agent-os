# check-quotes-full-scan-without-args: `tools/check_quotes.py`를 인자 없이 치면 추적되는 마크다운 전부를 대조해 2분을 넘겨, 세션이 멈춘 것으로 보았다

**상태:** 열림
**어디로:** `tools/check_quotes.py`: 인자가 없을 때 대조할 파일 수를 먼저 찍거나, 바뀐 파일만 보게 한다. 다섯 번째에 반영한다
**승인:** 자체 승인 2026-12-30, 1회차, 일지 2026-12-30-0918-pilot-release-tickets.md. ADR 불필요

pre-commit은 바뀐 파일을 넘겨 걸리지 않는다. 인자 없이 치는 길은 도구 독스트링이 적은 동작이고, 바뀐 것이 없는 파일은 전체 줄을 본다.
