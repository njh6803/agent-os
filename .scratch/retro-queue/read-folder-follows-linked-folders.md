# read-folder-follows-linked-folders: `web/tools/sync-design-system/io.ts`의 `readFolder`는 주석에 링크를 따라가지 않고 건너뛴다고 적었는데, 링크된 폴더 안의 파일은 읽는다

**상태:** 열림
**어디로:** `web/tools/sync-design-system/io.ts`의 `readFolder`: 링크된 폴더도 건너뛰게 고치고 시험을 먼저 쓴다(주석이 말하는 동작이다). 고침이라 사건 하나로 반영한다
**승인:** 자체 승인 2026-12-29, 1회차(고침), 일지 2026-12-29-1237-upload-sends-token-copies.md. ADR 불필요

`readdirSync`에 `recursive`와 `withFileTypes`를 함께 주면 링크된 파일은 `isFile()`이 거짓이라 빠지지만, 링크된 폴더는 안까지 들어간다(Node 24.24.0, 임시 폴더로 손으로 봤다). 지금 이 도구가 읽는 폴더(짓기의 산출, 아티팩트에서 받은 파일)에는 링크가 없어 해는 없었다.
