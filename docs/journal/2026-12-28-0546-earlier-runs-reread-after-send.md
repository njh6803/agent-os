# 2026-12-28 관리 화면이 보내기 뒤에 앞 실행을 다시 읽는 버그

## 사용자의 결정

PR #797(`chore/cloud-session-runs-precommit`)의 CI가 이 버그로 두 번 연속 빨개져 선택 화면으로 물었다. 고른 라벨과 설명을 글자 그대로 옮긴다.

> **따로 고쳐 먼저 병합 (권장)**: dev에서 새 브랜치를 따 '버그 수정' PR을 열어 병합한 뒤, #797에 dev를 합쳐 병합합니다. 새 브랜치 푸시를 허락하시는 뜻이 됩니다. PR이 하나 더 생깁니다.

선택 화면의 질문은 "PR #797(클라우드 세션 검사 고침)의 CI가 두 번 연속 빨갛습니다. 원인은 이 PR과 무관한 관리 화면의 버그입니다. 대화에서 메시지를 보낸 뒤 화면이 이미 읽은 이전 기록을 서버에서 다시 읽습니다(최대 100개). 고침은 설정 한 줄과 시험 보강으로 예상하지만 아직 고쳐 시험해 보지 않았습니다. 어떻게 할까요?"였다.

## 원인

- 화면은 보내기가 끝나면 이미 읽은 앞 실행을 새 열쇠에 `mutate(..., { revalidate: false })` 로 채운다. SWR 2.5.1 은 값이 있어도 새 열쇠에 붙을 때 한 번 더 읽는다(`revalidateIfStale` 의 기본값 true, 설치본 `use-swr` 코드를 읽었다). 그래서 앞 실행을 전부(최대 100개) 다시 읽었다.
- 지키던 시험은 그 읽기가 닿기 전에 세면 지났다. 부하가 걸려 늦게 세면 빨갰다.

## 고친 것

- `hooks/queries/conversation` 의 `useEarlierRuns` 에 `revalidateIfStale: false` 와 `revalidateOnMount: true`. 앞의 것은 보내기 뒤 채운 값을 그대로 쓰게 하고, 뒤의 것은 대화를 새로 열 때 읽게 한다(SWR 2.5.1 은 이 훅에 처음 열쇠가 설 때 `revalidateOnMount` 를 보고, 그 뒤에 열쇠가 바뀌면 `revalidateIfStale` 을 본다. 설치본 코드를 읽었다. 새 대화의 첫 보내기는 앞의 것에 들지만 앞 실행이 없어 요청이 없다).
- 시험: 보내기 뒤의 시험은 0.5초 기다린 뒤에 센다. "열어 본 대화를 다시 열면 앞 실행도 새로 읽는다"를 더했다.

## 셀프 리뷰 (`/code-review origin/dev`, 표준 축과 명세 축)

- **두 축 모두(고침).** 첫 고침은 `revalidateIfStale: false` 만 두어, 새로 고침이 실패한 뒤 다른 대화에 갔다 돌아오면 다시 읽지 않고 실패 화면이 남았다. 끊긴 고리(`broken`)도 남았다. 검토자가 임시 시험으로 재현했다. `revalidateOnMount: true` 를 더하고 다시 열기 시험을 더했다(그 옵션이 없는 코드에서 빨강을 손으로 봤다).
- **표준 Major(고침).** 제품 코드의 고침인데 harness 티켓과 `chore/` 브랜치였다(`docs/agents/issue-tracker.md`). admin-login 의 15번 티켓과 `feature/15-…` 브랜치로 옮겼다.
- **Minor·Nit(고침).** 대기열 새 항목의 "CI에서만" 은 틀렸다. 시험 주석의 "지난다"와 "새 끝 실행의 구역"이 정확하지 않았다. 측정에 명령이 없었다.

## 확인

- 고치기 전: 틈을 주게 고친 보내기 시험이 빨갛다(`expected 2 to be 1`). 다시 열기 시험은 `revalidateOnMount` 를 더하기 전 코드에서 빨갛다(`expected [ 'r1' ] to have a length of 2 but got 1`).
- 고친 뒤: `pnpm -C web exec vitest run Conversation turns` 가 파일 10개, 시험 223개 통과.
- 부하 반복(손으로 봤다, 4코어 클라우드 컨테이너): `timeout 900 sh -c 'while :; do :; done'` 8개를 띄우고 `pnpm -C web exec vitest run ConversationPage.write -t "끝난 대화는 끝 실행에서"` 를 12번 돌렸다. 고치기 전(틈 없는 옛 시험) 2번 빨강, 고친 뒤(틈을 준 시험) 0번.
- `pnpm -C web lint`·`format`·`typecheck` 통과, `pnpm -C web visual:admin` 248개 통과(사진 비교는 `revalidateOnMount` 를 더하기 전에 돌았다. 더한 것은 읽는 때의 옵션이라 그림은 그대로라고 본다).
- `pnpm -C web verify` 전체는 손으로 치지 않고 커밋의 pre-commit 이 돌린다.
- 디자인 시스템의 웹 편집 확인(`sync-design-system 확인`): `clean`.
- 첫 커밋 시도는 두 검사가 빨갰다.
  - `pytest` 3개: 세션이 root 라 권한 시험 셋이 실패했다. PR #797 이 고치는 것이고 이 브랜치의 기준인 dev 에는 아직 없다. `SKIP` 은 쓰지 않고, 커밋 전체를 `unshare --user --map-user=1000 --map-group=1000` 안에서 root 가 아닌 계정으로 돌렸다(그 셋이 든 파일 묶음 126개 통과를 먼저 손으로 봤다).
  - `web-verify` 1개: `apps/widget` 의 `WidgetFailures.test.tsx` "띠의 숫자는 매초 줄고 …"가 `'1초'` 를 한 번 더 읽었다. 이 브랜치가 건드리지 않은 앱의 초 세기 시험이고, 전체 시험이 함께 도는 부하에서 났다. 다시 돌려 지나면 여기에만 적는다(받아들여 닫은 종류, 대기열 306). 같은 시험이 또 실패하면 `diagnosing-bugs` 로 가른다.

## PR 직전 리뷰

CodeRabbit CLI 가 이 클라우드 컨테이너에 없어 대체 둘을 돌렸다(`docs/constitution/operations.md` 리뷰 파이프라인).

- `/security-review`(보안): 보고할 HIGH·MEDIUM 없음. 로그아웃·로그인·세션 만료의 이동이 `location.assign` 이라 메모리의 SWR 캐시가 버려지는 것까지 검토자가 코드로 읽었다.

- `bug-perf-review`(버그·성능): Minor 1(유효, 고침). 훅 주석과 위 "고친 것"의 "처음 붙을 때"는 "처음 열쇠가 설 때"가 맞았다. 검토자가 설치본 SWR 로 갈래를 손으로 돌려 봤다.

## 회고

후보 2개: 승인 1, 기각 1.

- 승인: "일어나지 않아야 할 요청을 세는 시험은 틈을 준 뒤에 센다". 더하는 것이고 1회차라 대기열 `negative-count-assertion-without-wait` 에 회차만 둔다.
- 기각: "`mutate` 로 채워도 SWR 이 다시 읽는다"를 앱 규칙에 적기. 고친 훅의 주석이 그 자리에서 말하고, 시험이 지킨다.

## 다음

이 브랜치의 PR 을 dev 에 병합한 뒤, `chore/cloud-session-runs-precommit`(PR #797)에 dev 를 합쳐 CI 를 다시 돌리고 병합한다.
