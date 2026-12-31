# edit-script-drops-a-change-silently: 파일을 고치는 스크립트가 쓰기를 빠뜨려, 고침 하나가 파일에 없는 채 리뷰에 갔다

**상태:** 열림
**어디로:** `CLAUDE.md`(환경 함정. 다섯 번째 반복에서 retro가 더할 때): 스크립트로 파일을 고쳤으면 돌린 뒤 diff로 고치려던 곳이 모두 바뀌었는지 본다
**승인:** 자체 승인 2026-12-31, 1회차, 일지 2026-12-31-1138-setup-portal-key-and-site-files.md. ADR 불필요

가까운 항목은 `stale-scratch-script-ran-after-write-failed`다. 그쪽은 스크립트 파일 쓰기가 실패해 옛 스크립트가 돈 것이고, 이쪽은 스크립트가 고침 하나를 쓰지 않은 것이다.
