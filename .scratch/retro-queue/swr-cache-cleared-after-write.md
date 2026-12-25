# swr-cache-cleared-after-write: **쓰기가 성공한 뒤 읽어 둔 목록의 SWR 캐시를 비워, 다음 화면으로 옮겨 가기 전에 보이던 것이 "불러오는 중"으로 바뀌었다**

**상태:** 열림
**어디로:** `web/eslint.config.mjs`: SWR `mutate`에 캐시를 비우는 인자를 주는 꼴을 막을 수 있는지 본다(정당하게 비우는 자리가 있는지도 그때 본다). 판단 기준은 이미 `.claude/rules/web-workspace.md`에 있다. 새 검사라 다섯 번째 반복에서 더한다
**승인:** 자체 승인 2026-12-25, 1회차, 일지 2026-12-25-1010-register-login-server-screen.md. ADR 불필요

(portal-login-admin 티켓 07. 로그인 서버를 등록하는 화면이 성공 뒤 목록 캐시를 비웠고 셀프 리뷰가 잡아 키만 주는 `mutate`로 고쳤다. 이 규칙은 구현 때 실리는데 어겨졌다.)
