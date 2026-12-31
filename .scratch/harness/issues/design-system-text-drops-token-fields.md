# design-system-text-drops-token-fields: 디자인 시스템의 글과 예시에서 없어진 토큰 넣기를 뺀다

**What to build:** 관리 화면은 계정 이름과 비밀번호로 로그인하고, 토큰을 넣는 칸도 지우는 버튼도 없다(ADR 0062, `.scratch/admin-login/issues/09-admin-ui-login-and-refresh-rule.md`, `.scratch/admin-login/issues/13-remove-shared-tokens.md`). 그런데 디자인 시스템(`web/packages/ui`)의 설명 글과 예시 그림은 아직 "관리 토큰"과 "채널 토큰"을 넣는 칸, "토큰 지우기" 버튼을 보인다. 디자인 에이전트(화면을 그리는 Claude)가 이 글과 예시를 보고 화면을 그리므로, 그대로 두면 없는 칸을 그릴 수 있다. 글과 예시를 지금 있는 화면의 말로 바꾼다. 컴포넌트의 동작과 디자인 토큰의 값은 바꾸지 않는다.

고치는 자리다(모두 `web/packages/ui/src/` 아래).

1. `styles/theme.css` 의 설명 셋: 제목 글자 `--text-title`, 32px 간격 `--spacing-8`, 기준 폭 `form`. 지금 쓰는 자리를 코드에서 다시 찾아 적는다.
2. 글 입력(`components/molecules/TextField`): `type` 속성의 설명, 쓰는 법 문서(`TextField.md`), 타입 시험의 예시 글, `Password` 스토리, 보여 주기용 스토리 "쓰임: 거부 사유와 채널 토큰". 이 카드의 "거부 사유" 칸이 보이던 오류 문구와 칸 안의 예시 글도 어느 화면에도 없어 관리 화면의 도움말로 바꾼다(셀프 리뷰의 지적).
3. 버튼(`components/atoms/Button`)의 보여 주기용 스토리 "쓰임: 새로 고침과 토큰 지우기". 사용자가 준 목록에는 없었지만 같은 기능의 버튼이고, 디자인 에이전트가 보는 카드에 함께 오른다.
4. 판정 스토리 `Responsive`(`styles/DesignTokens.stories.tsx`)의 표본 글.

보여 주기용 스토리의 글이 바뀌므로 사진 비교의 정답(`web/packages/ui/visual/snapshots/`)을 컨테이너 안에서 다시 만들고, 바뀐 사진을 눈으로 본다.

범위 밖이다.

- 디자인 시스템 아티팩트에 올리는 일. `/sync-design-system` 의 올리기는 이 PR 이 dev 에 병합된 뒤 깨끗한 dev 에서 돈다.
- 디자인 시스템의 글과 예시에 남은 "실행 목록"·"실행 하나" 화면(`theme.css` 의 기준 폭 `split`·`content` 설명, 상태 배지와 알림의 보여 주기용 스토리, 아티팩트의 README). 토큰 넣기가 아니라 관리 화면에서 없어진 실행 화면의 이름이다. 대기열 design-system-names-removed-run-screens 가 받는다.
- 옛 저장소 키를 지우는 코드(`web/apps/admin/hooks/useForgetOldTokens.ts`)와 토큰 칸이 없는지 보는 시험(`web/apps/admin/components/pages/SettingsPage.test.tsx`)은 맞는 글이라 그대로 둔다. ADR 과 일지는 기록이라 고치지 않는다.

**대기열:** 없음

**Status:** done

## 수용 기준

- [x] `web/packages/ui` 에서 "관리 토큰", "채널 토큰", "토큰 지우기"를 찾으면 지금도 그런 칸이나 버튼이 있다고 읽히는 글이 없다
- [x] `--text-title`, `--spacing-8`, `form` 의 설명이 지금 쓰는 자리와 맞고, 디자인 토큰의 값은 바뀌지 않는다
- [x] 보여 주기용 스토리 둘의 문구가 관리 화면에 지금 있는 말이다
- [x] 바뀐 사진을 눈으로 보았고, 고친 스토리의 사진만 바뀌었다
- [x] `pnpm -C web verify` 와 `pnpm -C web visual` 이 지난다
- [x] 검증 명령이 모두 초록이다
