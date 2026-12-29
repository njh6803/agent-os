# focus-assert-races-effect-in-site-page-test: `SitePage.login-server.test.tsx`의 "이 칸 아래에 까닭이 서고 칸에 포커스가 가며 고른 값은 남는다"가 CI에서 한 번 빨개, 화면 코드를 바꾸지 않은 PR #789의 필수 검사 `verify`를 빨갛게 했다

**상태:** 열림
**어디로:** `web/apps/widget-admin-ui/components/pages/`의 화면 시험: 거절 뒤의 포커스 단언을 `waitFor`로 기다리게 고치고, 같은 모양(오류 글을 `findBy`로 기다린 바로 다음 줄에서 `document.activeElement`를 보는 단언)을 함께 찾는다
**승인:** 자체 승인 2026-12-26, 1회차(고침), 일지 2026-12-26-1714-login-server-e2e-and-deploy-guide.md. ADR 불필요. 자체 승인 2026-12-29, 2회차, 일지 2026-12-28-1541-evaluation-stop-resume-review.md.

관찰(실행 51932669277의 `web` 잡, 커밋 `92871103`): `document.activeElement`가 로그인 서버 칸(`select`)이어야 하는데 "저장" 단추였다. 나머지 시험 파일 293개는 통과했다. 손상은 없다(병합 전 대기). 제품은 거절 뒤의 포커스를 `useEffect`에서 옮기고(`SiteEditor.tsx`), 시험은 오류 글이 보이자마자 포커스를 읽는다. 효과가 돌기 전에 읽었을 것으로 본다 **[어림: 재현하지 않았다]**.
