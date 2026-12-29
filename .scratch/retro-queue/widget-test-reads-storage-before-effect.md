# widget-test-reads-storage-before-effect: 위젯 페이지 시험이 화면에서 대화가 사라지자마자 `sessionStorage` 를 읽어, 저장 효과(`useEffect`)가 돌기 전이면 빨갰다(0472의 2회차)

**상태:** 열림
**어디로:** 다섯 번째에 `web/eslint.config.mjs`: 위젯 페이지 시험(`apps/widget/components/pages/*.test.tsx`)에서 `sessionStorage.getItem` 을 바로 부르지 못하게 하고 `testing/widget.tsx` 의 `untilSaved` 를 쓰게 한다(`web/eslint.config.test.ts` 의 위반·통과 사례와 함께)
**승인:** 자체 승인 2026-12-30, 0472의 2회차, 일지 2026-12-30-0300-widget-knows-whose-saved-conversation.md. ADR 불필요
