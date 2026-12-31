# focus-asserted-before-effect-runs: 화면 시험이 렌더링 뒤 `useEffect`가 옮기는 초점을 기다리지 않고 바로 단언해, 부하에서 빨갰다

**상태:** 열림
**어디로:** `web/apps/widget-admin-ui/components/pages/NewLoginServerPage.test.tsx`의 "접힌 유지 시간 칸이 거절되면 펼쳐지고 칸 아래에 까닭이 서며 그 칸에 초점이 간다": 초점 단언을 `waitFor`로 감싼다. 같은 꼴(`findByRole` 바로 뒤의 `document.activeElement` 단언)이 다른 시험에도 있는지 함께 본다. 고침이라 사건 하나로 반영한다
**승인:** 자체 승인 2026-12-31, 1회차(고침), 일지 2026-12-31-1407-setup-env-and-certificates.md. ADR 불필요 2회차 2026-12-31, 일지 2026-12-31-1135-fake-model-writes-in-pieces.md(같은 시험이 커밋의 `web-verify`를 한 번 빨갛게 했다). 3회차 2026-12-31, 일지 2026-12-31-1138-setup-portal-key-and-site-files.md(`web/`을 바꾸지 않은 브랜치의 첫 커밋 시도에서 같은 파일의 초점 시험이 빨갰다).

`dev`를 합친 커밋의 pre-commit(web-verify)에서 초점이 칸이 아니라 "등록" 단추에 있었다. 그 파일만 돌리면 27 통과했다. 원인이 효과 실행 전의 단언이라는 것은 코드(`LoginServerEditor.tsx`가 `useEffect`로 초점을 옮긴다)를 읽고 가늠한 것이며 재현하지 않았다.

같은 결함이 다른 시험 파일에서 난 항목은 `focus-assert-races-effect-in-site-page-test`다.
