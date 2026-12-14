# test-helper-getby-after-heading-race: **페이지 시험의 도우미가 제목이 뜨기를 기다린 뒤 서버 응답으로 뜨는 표를 `getByRole`로 바로 찾아, 로컬 전체 검사는 초록이고 느린 CI에서만 시험 둘이 빨갰다**(PR 659의 첫 푸시, `AccountsPage.test.tsx`의 `open()`. 제목은 목록을 읽기 전에도 뜨므로 표가 아직 없었다. 같은 도우미를 지나는 시험이 모두 같은 자리에서 죽을 수 있었고 이 PR에서는 둘이 빨갰다)

**상태:** 만료 2026-12-15 (ADR 0036)
**어디로:** `CODING_STANDARDS.md`(다섯 번째 반복에서 retro가 더할 때): 화면이 떴다는 표지(제목)를 기다린 뒤에, 서버 응답이 와야 뜨는 요소(표, 목록 행)를 `getBy`로 바로 찾지 않고 `findBy`로 기다린다. 자동 검사로 옮기려면 `web/eslint.config.mjs`에 도우미 안의 `await findBy…` 바로 뒤 `getBy…` 반환을 잡는 규칙을 더하는 길이 있으나, 거짓 양성(이미 뜬 요소를 찾는 정당한 `getBy`)이 많아 이 항목의 회차가 쌓일 때 다시 본다
**승인:** 자체 승인 2026-11-28, 자체 승인 2026-11-30, 2회차, 일지 2026-11-27-2335-admin-login-ticket-12.md·2026-11-30-1007-conversation-write-test-await-plugins.md. ADR 불필요

손상은 없다(PR 브랜치의 검사가 빨갰고 한 줄로 고쳤다). 같은 꼴을 찾은 대기열 검색(`findByRole`, `getByRole.*table`, 부하)에서 이 사건과 같은 항목은 없었고, 부하에서 흔들리는 시간 시험을 다룬 닫힌 항목(0306, 0332)은 pre-commit 안의 파이썬 시험이 대상이라 잇지 않았다.
