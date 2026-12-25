# long-server-name-missing-from-story: 서버에서 온 긴 이름을 그리는 화면의 스토리에 긴 값이 없어 좁은 폭에서 화면 밖으로 넘친 것을 판정이 못 봤다

**상태:** 열림
**어디로:** `CODING_STANDARDS.md`(다섯 번째 반복에서 retro가 더할 때). 한 줄 후보: 서버에서 온 이름이나 계정을 그리는 화면의 스토리에는 띄어 쓴 데 없는 최대 길이의 값을 하나 둔다. 린터는 어느 값이 서버에서 오는지 가르지 못해 판단 기준으로 둔다
**승인:** 자체 승인 2026-12-25, 1회차, 일지 2026-12-25-1314-edit-login-server-screen.md. ADR 불필요

사건: `web/apps/widget-admin-ui/components/organisms/LoginServerHeader.tsx`의 "쓰는 사이트" 줄이 63자 사이트 이름에서 320px 문서를 545px로 밀었다. 미리보기의 가로 스크롤 판정은 스토리에 그런 값이 없어 보지 못했고, PR 785의 CodeRabbit이 잡았다.
