# type-style-defaults-in-two-files: 글자 스타일이 줄 높이나 굵기를 적지 않았을 때의 기본값(`1.4`, `400`)이 디자인 시스템 올리기 도구의 두 파일에 따로 적혀 있고, 한쪽의 두 값은 지키는 시험이 없다

**상태:** 열림
**어디로:** `web/tools/sync-design-system/tokens-json.ts`: 두 기본값을 상수로 내보내고 `web/tools/sync-design-system/token-copies.ts`가 그것을 들인다. 그러면 사본의 시험이 둘을 함께 지킨다. 고침이라 사건 하나로 반영한다
**승인:** 자체 승인 2026-12-29, 1회차(고침), 일지 2026-12-29-1237-upload-sends-token-copies.md. ADR 불필요
