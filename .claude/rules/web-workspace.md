---
paths:
  - "web/**"
---

# web 워크스페이스 규칙

원칙 III의 금지 목록, 층 경계, 금지 구문, 전역 `fetch`, 아이콘 import는 판정자 `web/eslint.config.mjs`가 판정하고, tsconfig의 strict 계열은 `web/tools/check-tsconfig.ts`가 본다. 여기 다시 적지 않는다. 아래는 그것들이 판정하지 못하는 판단 기준이다(ADR 0020·0021). 관리 화면 앱에만 걸리는 것은 앱의 규칙에 둔다.

- templates는 슬롯만 받고 데이터는 props로도 받지 않는다. organisms는 서버 요청을 props로 받은 처리기로만 일으킨다. 요청 함수는 `api/failure` 밖의 `api/` 도메인에, 그것을 부르는 훅은 `hooks/queries`에 둔다. 판정자는 import한 파일이 놓인 자리만 보아, 요청 함수가 실패 해석만 내는 `api/failure`나 `hooks/queries` 밖의 훅·`lib/`의 함수를 거쳐 organisms에 닿으면 지나보낸다(ADR 0021의 2026-10-27 이력).
- 위젯의 화면 부품은 공유 패키지 `web/packages/widget-ui`에 있고, 판정자는 이 패키지 전체에 둘을 건다. 생성 클라이언트(`@agent-os/api-client`, `@agent-os/widget-admin-client`)와 swr는 값으로 import하지 않고 타입으로만 들인다(층과 무관하다). `apps/` 아래 파일은 상대 경로로도 import하지 않는다. 패키지 안의 층 경계(아래층이 위층을 import하지 않는다)는 앱과 같다. 서버에 묻는 일은 앱이 하고 패키지에는 props와 처리기로 넘긴다. 패키지에서 서버를 직접 부르는 파일은 사이트의 로그아웃 주소를 전역 `fetch`로 부르는 `lib/logout.ts` 하나이고, 판정자가 그 파일만 `fetch`를 푼다. 이 판정에 관한 시험 사례는 `web/eslint.config.test.ts`의 `packages/widget-ui` 자리다.
- 서버 데이터를 스토어(Zustand)에 복사하지 않는다. 서버 데이터는 SWR이 들고, 스토어는 클라이언트 상태만 든다.
- `isLoading`(처음 가져오는 중, 스켈레톤)과 `isValidating`(이미 보인 값을 다시 확인하는 중, 작은 표시)을 가른다. 다시 확인하는 동안 보인 것을 지우지 않는다.
- TS 테스트의 이름은 행동을 말하는 한국어 문장이다.
- ESLint 규칙을 더하거나 넓히면 경로와 무관하게 쓴다. 앱이 `app/`을 쓰든 `src/app/`을 쓰든 걸려야 한다. 그리고 `web/eslint.config.test.ts`에 위반을 만들어 넣는 사례와 지나보내야 할 사례를 붙인다. 사례는 "빨갛다"가 아니라 기대한 규칙 ID를 본다. 어느 tsconfig에도 들지 않는 파일은 규칙이 아니라 파싱 오류로 빨개진다.
- 판정자의 범위에서 빼는 목록(`ignores`, 글롭의 제외)을 두지 않는다. 커밋하는 생성물도 판정한다. 빠지는 것은 저장소 `.gitignore`가 무시하는 빌드 산출물뿐이고, 판정자와 Prettier가 그 파일을 그대로 읽는다(ADR 0020의 2026-09-30 이력). 경로마다 규칙을 다르게 둘 정당한 예외는 설정 파일에 경로와 이유를 함께 적어 리뷰에 diff로 보이게 한다.
- 새 tsconfig는 `web/tsconfig.base.json`을 extends 한다. 앱의 tsconfig에 extends도 strict도 없으면 Next가 `"strict": false`를 써 넣는다.
