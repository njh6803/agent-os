# test-spy-without-positive-control: 요청을 지켜보는 시험의 감시가 요청을 하나도 보지 못한 채 통과했다

**상태:** 열림
**어디로:** `CODING_STANDARDS.md`(다섯 번째 반복에서 retro가 더할 때). 한 줄 후보: 호출이 없었음을 단언하는 시험은 같은 감시가 호출 하나를 실제로 잡는 것을 먼저 단언한다(양성 대조). 린터는 감시와 단언의 짝을 보지 못해 판단 기준으로 둔다
**승인:** 자체 승인 2026-12-17, 1회차, 일지 2026-12-17-1919-preview-beside-the-form.md. 자체 승인 2026-12-25, 2회차, 일지 2026-12-25-1314-edit-login-server-screen.md. ADR 불필요

사건: `web/apps/widget-admin-ui/components/pages/SitePage.preview.test.tsx`의 "서버에 아무것도 묻지 않는다" 시험이 `vi.spyOn(globalThis, "fetch")`로 요청을 지켜봤다. 요청 클라이언트(`openapi-fetch`)는 클라이언트를 만들 때 전역 `fetch`를 쥐어, 나중에 건 스파이는 어느 요청도 보지 못했다(`web/packages/widget-admin-client/src/clients.test.ts` 머리 주석이 적고 있다). 시험은 아무 일이 없어도 통과했고, 셀프 리뷰의 두 축은 그것을 보지 못했다. PR 직전 리뷰가 낸 다른 지적을 고치려 스파이에 "사이트 읽기가 잡힌다"를 단언하자 0건으로 빨개서 드러났다. 감시를 MSW의 `network.events.on("request:start")`로 옮기고 그 양성 대조를 붙였다.

닫힌 0075·0431의 "검사 도구가 내가 생각하는 것을 실제로 봤는지"는 pyright·ruff 같은 검사 도구를 말하고 시험 안의 감시는 말하지 않아 같은 일로 세지 않았다.
