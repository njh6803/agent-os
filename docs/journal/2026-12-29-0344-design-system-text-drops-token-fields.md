# 디자인 시스템의 글과 예시에서 없어진 토큰 넣기를 뺀다 (design-system-text-drops-token-fields)

브랜치 `chore/design-system-text-drops-token-fields`, 클라우드 세션(워크트리 없음), 기준 `origin/dev` `b496edf6`. 이 일지의 시각은 한국 시각이다(컨테이너의 시계는 UTC라 `TZ=Asia/Seoul date`로 읽었다).

## 사용자 프롬프트

> 사용자: `web/packages/ui`(디자인 시스템)의 설명 글과 예시 스토리가 관리 화면에서 없어진 "토큰 넣기"를 아직 말한다. 지금의 사실에 맞게 고친다.
>
> ## 틀린 자리
> 줄 번호는 dev의 `b496edf6` 기준이다.
>
> - `web/packages/ui/src/styles/theme.css`
>   - 41줄 `--text-title`의 주석: "관리 화면의 관리 토큰 넣기 머리가 쓰고"
>   - 57줄 `--spacing-8`의 주석: "관리 화면의 관리 토큰 넣기 틀의 위아래 여백"
>   - 92줄 기준 폭의 주석: "`form` 은 관리 토큰 화면의 최대 폭이고"
> - `web/packages/ui/src/components/molecules/TextField.tsx` 43줄: "`"password"` 면 넣은 글을 가린다(관리 토큰, 채널 토큰)."
> - `web/packages/ui/src/components/molecules/TextField.stories.tsx`
>   - 84줄 근처 `Password` 스토리의 라벨 "관리 토큰"
>   - 435줄 근처 보여 주기용 스토리 `ShowcaseDecisionAndToken`("쓰임: 거부 사유와 채널 토큰"). "채널 토큰" 칸과 도움말 "이 탭에만 남고 서버의 구성은 바꾸지 않습니다"를 보인다
> - 예시 글로만 쓰인 자리: `web/packages/ui/src/styles/DesignTokens.stories.tsx` 322줄, `web/packages/ui/src/components/molecules/TextField.test-d.ts` 12줄
>
> ## 지금의 사실
> - ADR 0062(`docs/adr/0062-*.md`)와 admin-login 티켓 09·13이 관리 토큰과 채널 토큰을 없앴다. 관리 화면은 계정 이름과 비밀번호로 로그인하고(`web/apps/admin/components/organisms/LoginForm.tsx`), 토큰을 넣는 칸이 없다(`web/apps/admin/components/organisms/Settings.tsx`의 머리 주석).
> - `text-title`은 지금 `ScreenHeader.tsx`, `Dialog.tsx`, `LoginForm.tsx`, `FirstAccountGuide.tsx`가 쓰고, 로그인 화면의 틀 `web/apps/admin/components/templates/EntryFrame.tsx`가 `py-8`과 `max-w-form`을 쓴다. 고치기 전에 쓰는 자리를 다시 grep해 본다.
> - `.claude/rules/web-design.md`는 보여 주기용 스토리의 자리와 문구를 관리 화면과 위젯에 실제로 있는 동작에서 고르라고 한다. 디자인 에이전트가 그 카드를 보고 기능을 그리기 때문이다.
>
> ## 할 일
> - 위의 글을 지금 있는 화면(로그인, 비밀번호 정하기)의 말로 고친다. 컴포넌트의 동작과 디자인 토큰의 값은 바꾸지 않는다.
> - 스토리의 글을 바꾸면 사진 비교의 정답(`web/packages/ui/visual/snapshots/`)이 바뀐다. `.claude/rules/web-design.md`대로 `pnpm -C web visual:update`로 다시 만들고 바뀐 사진을 눈으로 본다(Docker가 있어야 한다). 디자인 시스템 아티팩트에도 올려야 하는지는 `/sync-design-system` 스킬의 규칙으로 정한다.
> - 옛 판의 저장소 키를 지우는 코드(`web/apps/admin/hooks/useForgetOldTokens.ts`)와 토큰 칸이 없는지 보는 시험(`web/apps/admin/components/pages/SettingsPage.test.tsx`)은 맞는 글이라 그대로 둔다. ADR과 일지는 기록이라 고치지 않는다.
> - 티켓은 `docs/agents/issue-tracker.md`를 따라 harness 티켓(`.scratch/harness/issues/<slug>.md`)과 `chore/<slug>` 브랜치로 하고, `CLAUDE.md` 작업 규약대로 셀프 리뷰(`/code-review`)를 거쳐 dev로 PR을 연다.
>
> ## 끝난 모습
> `web/packages/ui`에서 "관리 토큰", "채널 토큰"을 grep하면 지금도 그런 칸이 있다고 읽히는 글이 없고, `pnpm -C web verify`와 `pnpm -C web visual`이 지난다.
>
> 이 일은 `src/agent_os/channel/http/router.py`의 독스트링에서 공유 토큰을 지우던 세션이 범위 밖에서 본 것이다.

## 한 일

- 디자인 시스템 아티팩트의 웹 편집을 먼저 확인했다(`/sync-design-system 확인`). 도구가 `result: "clean"`, `act: "continue"`를 냈다. 사람이 웹에서 고친 것이 없다. 아티팩트에는 아무것도 쓰지 않았다.
- 티켓 `.scratch/harness/issues/design-system-text-drops-token-fields.md`를 쓰고, 사용자가 든 자리의 글을 지금 있는 화면의 말로 고쳤다.
- 디자인 토큰의 설명은 쓰는 자리를 코드에서 다시 찾아 적었다. 사용자가 든 파일 말고도 `--text-title`은 위젯 관리 화면의 제목과 창, 위젯 창을 덮는 안내, 위젯 테스트 페이지에 들어오기 전 화면이 쓴다. 32px 간격은 두 관리 화면과 위젯 테스트 페이지의 본문 여백, 관리 화면의 큰 묶음 사이와 창의 위, 위젯 관리 화면의 빈 목록 안내와 저장 띠의 위 등도 쓴다.
- 사용자의 목록에 없던 자리 둘도 고쳤다. 버튼의 보여 주기용 스토리 "쓰임: 새로 고침과 토큰 지우기"와, 글 입력의 쓰는 법 문서(`TextField.md`)의 "토큰처럼 화면에 보이면 안 되는 글"이다. 둘 다 디자인 에이전트가 보는 아티팩트에 오르는 글이다. 버튼은 백업을 지우는 확인 창의 "백업 삭제"로 바꿨다(`web/apps/admin/components/organisms/DeleteBackupDialog.tsx`의 위험 버튼).
- 보여 주기용 스토리 `ShowcaseDecisionAndToken`은 `ShowcaseDecisionAndPassword`("쓰임: 거부 사유와 비밀번호 정하기")가 됐다. "채널 토큰" 칸 자리에 비밀번호 정하기 화면의 "새 비밀번호"와 "새 비밀번호 다시"가 서고, 둘째 칸은 두 칸이 다를 때 그 화면이 보이는 오류 "위 칸과 같지 않다"를 보인다. "거부 사유" 칸은 어느 화면에도 없던 오류와 칸 안의 예시 글을 빼고 관리 화면이 보이는 도움말을 단다. 문구는 `web/apps/admin/components/organisms/`의 `SetPasswordForm.tsx`와 `ApprovalAsk.tsx`에서 옮겼다. 처음에는 로그인 화면의 두 칸("계정 이름", "비밀번호")으로 바꿨다가 셀프 리뷰의 지적을 받고 다시 고쳤다.

## 바뀐 사진

고친 뒤 정답을 다시 만들기 전에 `pnpm -C web visual`을 먼저 돌렸다. 시험 144개 가운데 141개가 그대로 통과했고, 다르게 나온 것은 고친 스토리 셋뿐이었다. 그 셋만 `visual:update`로 다시 만들었고, 셀프 리뷰를 반영해 보여 주기용 스토리를 다시 고친 뒤에는 그 스토리만 한 번 더 만들었다. 셋 모두 네 벌(라이트·다크 × 촘촘·보통)을 바뀌기 전 사진과 나란히 놓고 눈으로 봤다.

- `atoms-button--showcase-admin-actions` 넷: 위험 버튼의 글이 "토큰 지우기"에서 "백업 삭제"로 바뀌었다. 글이 짧아진 만큼 버튼의 폭이 줄었다.
- `molecules-textfield--password` 넷: 라벨이 "관리 토큰"에서 "비밀번호"로 바뀌었다. 가린 점의 수는 11개로 같다.
- `molecules-textfield--showcase-decision-and-password` 넷(새것): 거부 사유 칸에서 오류와 칸 안의 예시 글이 없어지고 도움말이 섰다. 그 아래 "채널 토큰" 칸과 도움말 자리에는 가린 "새 비밀번호"와 "새 비밀번호 다시"가 서고, 둘째 칸은 오류를 보인다. 칸이 하나 늘어 보통 밀도의 사진은 세로가 320px에서 340px로 길어졌다. 이름을 바꾸기 전 스토리의 사진 넷(`…-decision-and-token-…`)은 지웠다. `visual:update`는 가리키는 스토리가 없어진 사진을 지우지 않았다.

## 셀프 리뷰 (`/code-review`, 기점 `b496edf6`)

본 범위는 커밋 0개, 고친 파일 일곱과 정답 사진 여덟, 지운 사진 넷, 미추적 여섯(티켓, 이 일지, 새 사진 넷)이다.

**표준 축**(서브에이전트의 보고). Critical 0, Major 0, Minor 2, Nit 2.

- Minor: 보여 주기용 스토리의 "거부 사유" 칸이 보이는 오류 "거부 사유를 적어야 거부할 수 있습니다"는 관리 화면에도 위젯에도 없다. 실제 화면은 사유가 비면 "거부" 버튼을 막고 도움말만 보인다.
- Minor: 기준 폭 `form`의 설명에 대화의 질문 말풍선, 대화 목록의 줄인 첫 요청, 위젯 관리 화면의 계정 메뉴가 빠졌다.
- Nit: `--spacing-8`의 설명에 위젯 관리 화면의 "로그인이 필요하다" 화면과 빈 목록 안내가 빠졌다.
- Nit: 티켓의 `Status:`를 PR 전에 `done`으로 바꿔야 한다.

**명세 축**(서브에이전트의 보고). Critical 0, Major 0, Minor 2, Nit 2. 빠진 요구와 범위 넘침은 없다고 했다.

- Minor: 보여 주기용 스토리의 "거부 사유" 칸이 지금 화면과 다르다. 표준 축의 첫 지적과 같고, 칸 안의 예시 글도 실제 화면에 없다고 더했다.
- Minor: 기준 폭 `form`의 설명에서 "확인 창"은 좁다. "계정 만들기"와 "백업 예약 생성"과 비밀번호 링크 창도 같은 폭이다. 에이전트를 고르는 칸도 빠졌다.
- Nit: 이 일지의 "모두 글자만 달라졌고"는 틀리다. 보여 주기용 스토리는 칸이 늘고 도움말이 없어졌고, 버튼은 폭이 줄었다.
- Nit: 이 일지가 "본문의 큰 묶음 사이"를 세 앱이 다 쓰는 것처럼 적었다. `gap-8`은 관리 화면에만 있다.

**고친 것.** 두 축의 지적을 코드와 대 보니 모두 맞아서 다 고쳤다(코드를 읽었다).

- 보여 주기용 스토리의 문구를 실제 화면의 것으로 바꾸고 이름도 바꿨다(위 "한 일"의 마지막 항목).
- `form`의 설명은 빠진 자리를 더 늘어놓지 않고 무엇의 폭인지("화면의 폭을 다 쓰지 않는 좁은 묶음")를 먼저 말한다. 쓰는 자리는 예로만 든다.
- `--spacing-8`의 설명에 위젯 관리 화면의 빈 목록 안내를 더하고, 로그인하기 전 화면은 "등"으로 열고, 큰 묶음 사이는 관리 화면의 것이라고 적었다.
- 이 일지의 틀린 두 문장을 고쳤다.
- 티켓의 `Status:`는 사진 비교까지 끝난 뒤 커밋에 싣기 직전에 `done`으로 바꿨다.

반영하며 새로 쓴 사실 문장은 넷이고, PR 직전 리뷰에 밀 주장으로 넘긴다. (1) 비밀번호 정하기 화면은 두 칸이 다른 채 보내면 둘째 칸이 오류를 보인다. (2) `form`은 화면의 폭을 다 쓰지 않는 좁은 묶음의 최대 폭이다. (3) `--spacing-8`을 쓰는 자리. (4) 스토리의 문구 넷(도움말, 라벨 둘, 오류)은 `ApprovalAsk.tsx`와 `SetPasswordForm.tsx`의 글과 같다.

**남긴 것과 이유.** `theme.css`의 `split`·`content` 설명이 말하는 "실행 목록의 표"와 "실행 하나의 결정 자리 옆 칸", 상태 배지와 알림의 보여 주기용 스토리와 아티팩트의 README에 든 "실행 목록"은 그대로 뒀다. 관리 화면에서 없어진 실행 화면의 이름이지만(admin-login 티켓 11) 토큰 넣기와는 다른 일이다. 대기열 `design-system-names-removed-run-screens`에 넘기고 사용자에게 알린다.

**다시 돌린 명령과 결과.** 반영한 뒤에 돌렸다. 손으로 쳤고 도구의 출력을 읽었다.

- `pnpm -C web visual`: 144개가 모두 통과했다. 아래 PR 직전 리뷰의 지적으로 `--spacing-8`의 설명을 한 번 더 고친 뒤에도 다시 돌려 144개가 통과했다.
- 앱 셋의 사진 비교: `visual:admin` 248개, `visual:widget` 112개, `visual:widget-admin` 148개가 모두 통과했다.
- `pnpm -C web lint`, `format`, `typecheck`와 `uv run pyright`, `uv run lint-imports`, `uv run ruff check .`, `uv run ruff format --check .`: 모두 종료 코드 0이다.
- 디자인 시스템 패키지의 스토리 시험 135개와 `web/tools/sync-design-system`의 시험 507개가 통과했다.
- 고치기 전과 뒤에 지은 `tokens.json`을 칸마다 맞댔다(일회용 스크립트). 1,017칸 가운데 `spacing-8`과 `text-title`의 설명 두 칸만 다르고 값은 모두 같다.
- 전체 시험과 `pnpm -C web verify`는 커밋의 pre-commit에 맡겼고 둘 다 통과했다(커밋 `9e258d6a`, 14분 남짓).

## 회고

후보 여섯을 냈다. 승인 셋(있던 항목의 회차 하나, 새 항목 둘), 기각 셋이고 넘긴 것은 없다. 조건은 retro 스킬 4단계의 것이다.

1. **승인, 회차로 센다.** 걷어 내는 일이 남긴 자리를 받을 곳 없이 일지에만 적었다. admin-login 티켓 13의 일지(2026-11-28-1131, 32행)는 `web/packages/ui`에 남은 옛 이름을 "디자인 시스템 동기화의 범위"라며 허용한 예외로 적었다. 그 티켓의 수용 기준이 든 예외 둘에는 없는 셋째였고, "다음"에도 다른 티켓에도 넘기지 않았다. 그 동기화는 코드와 아티팩트를 서로 맞추는 일이라, 코드의 낡은 글은 낡은 채로 올린다. 한 달 뒤 다른 세션이 범위 밖에서 봤다. 열린 항목 `handoff-order-assumed-between-features`가 이미 처방한 사건이라 11회차로 더했다. admin-login 티켓 11의 일지(2026-11-28-0706, 123행)도 없어진 실행 화면의 글을 "디자인 시스템 올리기 때 함께 할 것"으로만 적어 같은 꼴로 남겼다. 이 세션이 함께 본 일이라 회차는 하나로 센다.
2. **승인, 새 항목(1회차).** 보여 주기용 스토리의 문구가 지금 화면에 있는지 보는 검사가 없다. 구현 때 실리는 규칙(`web-design.md`)을 어긴 카드를 이 세션도 처음에는 놓쳤고 셀프 리뷰가 잡았다. 문구를 옮긴 앱 파일을 스토리가 경로로 적고 시험이 그 글을 찾게 하면, 화면에서 글이 없어진 PR에서 바로 빨개진다. 검사를 더하는 일이라 다섯 번째 반복까지 `showcase-text-not-tied-to-screen`에서 회차를 센다.
3. **승인, 새 항목(고침).** 디자인 시스템이 없어진 실행 화면을 아직 말한다. 사용자가 준 범위는 토큰 넣기이고 스토리 둘의 사진이 더 바뀌는 일이라 여기서 고치지 않고 `design-system-names-removed-run-screens`에 `git grep`으로 찾은 자리 다섯을 적었다. 1과 같은 일을 되풀이하지 않으려고 받을 곳을 만들었다.
4. **기각.** `form`과 `--spacing-8`의 설명에서 쓰는 자리 몇이 빠졌다. 리뷰가 잡도록 둔 기준이고 셀프 리뷰가 제 몫을 했다.
5. **기각.** 이 일지의 "모두 글자만 달라졌고"가 사실과 달랐다. 4와 같은 까닭이다.
6. **기각.** 이름이 바뀐 스토리의 옛 사진을 `visual:update`가 지우지 않아 손으로 지웠다. 네 앱의 정답 사진 1,520장 가운데 스토리가 없는 사진은 0장이라(일회용 스크립트로 셌다) 남긴 사건이 없다.

`tools/queue_open_rows.py`가 낸 만료할 항목은 없다.

## PR 직전 리뷰

CodeRabbit CLI는 이 클라우드 컨테이너에 설치돼 있지 않다(`command -v coderabbit`이 1로 끝났다). 그래서 대체 둘을 돌렸다.

**버그·성능**(`bug-perf-review` 서브에이전트, 커밋 전의 작업 트리). 유효 2, 오탐 0, 보류 0이고 둘 다 Minor다. 넘긴 밀 주장 여섯 가운데 다섯은 코드와 맞았고, 하나(`--spacing-8`을 쓰는 자리)에 반례가 나왔다.

- Minor: 대기열 항목 `design-system-names-removed-run-screens`가 자리를 넷만 적었다. `web/tools/sync-design-system/artifact-source/README.md` 57행이 빠졌고, 이 일지의 "자리를 모두 적었다"도 틀렸다. 고친 것: 항목에 그 자리와 admin-login 티켓 11이 미뤄 둔 사정을 더하고, 티켓의 범위 밖 줄과 이 일지의 문장을 맞췄다.
- Minor: `--spacing-8`의 설명에 관리 화면 창의 위 여백, 위젯 관리 화면 저장 띠의 위 여백, 위젯 테스트 페이지에서 고르는 칸의 오른쪽 여백이 없다. 고친 것: 앞의 둘을 더하고 "등에 쓴다"로 열어, 적은 자리가 예라는 것이 글에 드러나게 했다.

**보안**(내장 `/security-review`, 커밋 `9e258d6a`). 이 클론에 `origin/HEAD`가 없어 `git remote set-head origin dev`를 먼저 쳤고, 범위가 이 브랜치의 커밋 하나와 파일 28개인 것을 봤다. 취약점을 찾는 하위 작업 하나를 띄웠고 지적은 없었다. 그 보고가 든 까닭이다.

- 새로 도는 코드가 없다. `TextField.tsx`는 주석 한 줄만 바뀌었고 넣은 글을 가리는 동작은 그대로다.
- 디자인 토큰의 설명은 저장소 밖(아티팩트)으로 나가는 글인데, 새 두 줄에 주석이나 태그를 끝낼 수 있는 글자가 없고 `tokens.json`에는 `JSON.stringify`로 적힌다(본 세션도 코드에서 봤다).
- 예시 비밀번호 셋(`my-password`, `new-password`, `new-pass`)은 서버의 비밀번호 규칙을 지나지 못하는 글이고, 서버와 배포 파일과 e2e 어디에서도 비밀번호로 쓰지 않는다.
- 새 사진과 바뀐 사진 12장에 가리지 않은 비밀번호나 실제 정보가 없다.

## PR 봇 회차

PR #808을 dev로 열었다(머리 `e43dd3fc`).

- claude-review: 막을 지적은 없고 Nit 하나다. `TextField.tsx`의 `type` 설명이 든 "로그인 서버의 비밀 값"이 처음 보는 사람에게 분명하지 않으니 실제 화면의 말로 적으라는 것이다. 절반이 맞다. "비밀 값 (Client Secret)"은 위젯 관리 화면의 로그인 서버 양식에 있는 칸의 이름이라 이미 화면의 말이지만, 설명만 보고는 어느 화면의 칸인지 알 수 없었다. 고친 것: 어느 화면의 어느 칸이 쓰는지를 적었다. 주석만 바뀌었다.
- CodeRabbit: 저장소의 무료 리뷰 한도에 걸려 리뷰가 없었다. 보안과 버그 축은 위 "PR 직전 리뷰"의 대체 둘이 봤다. 이 절을 담은 커밋을 푸시한 뒤 한 번 더 청한다.

## 다음

- PR #808의 검사가 모두 초록이고 리뷰의 지적이 정리되면 이 세션이 dev에 병합한다(`next-session`의 `merge.md` 5).
- 병합 뒤 `/sync-design-system 올리기`를 돌린다. 그때까지 디자인 시스템 아티팩트에는 옛 설명과 옛 카드가 남는다. 바뀌는 것은 디자인 토큰의 설명 둘(`text-title`, `spacing-8`), 글 입력의 쓰는 법 문서, 글 입력과 버튼의 카드다.
- 대기열 `design-system-names-removed-run-screens`를 고치면 올리기가 한 번 더 필요하다. 위 올리기 전에 함께 병합하면 한 번에 올릴 수 있다.
