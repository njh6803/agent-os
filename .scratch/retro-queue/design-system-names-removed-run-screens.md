# design-system-names-removed-run-screens: 디자인 시스템의 설명 글과 보여 주기용 스토리가 관리 화면에서 없어진 실행 목록과 실행 하나 화면을 아직 말한다

**상태:** 열림
**어디로:** 고침: `web/packages/ui/src/styles/theme.css`의 기준 폭 `split`·`content` 설명, `web/packages/ui/src/components/atoms/StatusBadge.stories.tsx`의 "쓰임: 실행 목록의 배지 넷", `web/packages/ui/src/components/atoms/StatusBadge.md`의 첫 문장, `web/packages/ui/src/components/molecules/Alert.stories.tsx`의 "쓰임: 경고와 정보 알림"이 든 "실행 목록에서 일시정지한 실행을 열어 …", `web/tools/sync-design-system/artifact-source/README.md`의 컴포넌트 카드 줄이 든 자리의 예. 지금 있는 화면(대화 목록, 계정, 백업)의 말로 바꾸고 바뀐 스토리의 정답 사진을 다시 만든다
**승인:** 자체 승인 2026-12-29, 1회차, 일지 2026-12-29-0344-design-system-text-drops-token-fields.md. ADR 불필요

사건: admin-login 티켓 11이 실행 화면을 걷으며 `.claude/rules/web-design.md`가 예로 든 "실행 목록의 배지"만 "대화 목록의 배지"로 고쳤다. 나머지는 그 일지(2026-11-28-0706-admin-login-ticket-11.md)에 "디자인 시스템 올리기 때 함께 할 것"으로 적었을 뿐 받는 티켓이 없어 그대로 남았고, 디자인 토큰의 설명은 그 목록에도 없었다. 한 달 뒤 토큰 칸의 글을 고치던 세션이 범위 밖에서 봤다(`git grep`으로 찾았다). 그 목록이 함께 든 `web/apps/admin/components/atoms/TextLink.stories.tsx`는 앱의 스토리라 아티팩트에 오르지 않는다.

카드의 문구를 화면에 묶는 검사는 `showcase-text-not-tied-to-screen`이 든다.
