# probe-browser-reads-shell-proxy: 클라우드 컨테이너에서 로컬 서버를 여는 브라우저 프로브가 셸의 프록시 변수를 읽어 `ERR_CONNECTION_RESET`으로 실패했다

**상태:** 열림
**어디로:** `.claude/rules/probes.md`(다섯 번째 반복에서 retro가 더할 때): 로컬 서버를 여는 브라우저 프로브는 프록시 환경 변수를 뺀 환경으로 띄운다
**승인:** 자체 승인 2026-12-31, 1회차, 일지 2026-12-31-1138-setup-portal-key-and-site-files.md. ADR 불필요

`--no-proxy-server` 인자로는 풀리지 않았고, 프록시 변수를 빼고 띄우니 지나갔다.
