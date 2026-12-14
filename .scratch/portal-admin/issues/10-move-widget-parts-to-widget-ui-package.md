# 10: 위젯의 화면 부품을 공유 패키지 `@agent-os/widget-ui`로 옮긴다

**What to build:** 위젯 앱의 화면 부품을 `web/packages/widget-ui`(`@agent-os/widget-ui`)로 옮겨, 위젯 앱과 위젯 관리 화면의 미리보기가 같은 부품을 쓰게 한다. 옮기기만 하고 부품의 모양과 동작을 바꾸지 않는다. 그래서 위젯의 사진 비교가 기준 그림을 한 장도 고치지 않고 통과하는 것이 이 티켓의 판정이다. 기준 그림을 고쳐야 통과하면 옮기는 일이 위젯의 모양을 바꾼 것이다.

옮기기와 고치기를 한 변경에 섞지 않는다. 예시 질문의 모양을 답에서 읽는 일과 위젯의 주소 검사를 좁히는 일은 12가 이 티켓 뒤에 한다.

근거는 명세 `.scratch/portal-admin/spec.md`의 "미리보기를 그리는 부품"(검토 때의 범위, 패키지, 옮기기만 한다, 판정, 스토리와 사진의 자리, 스타일, 값만으로 그린다, 경계, 옮기는 티켓이 함께 고치는 자리)과 "티켓이 코드와 같은 티켓에서 고치는 문서"의 첫 항목이다. 결정은 ADR 0065 결정 "미리보기"와 ADR 0026이다. 실험은 `.scratch/portal-admin/probes/shared_widget_parts/`가 기준 커밋(`02dcfe97d`)에서 했다.

**Blocked by:** None (can start immediately)

**Status:** done

### 먼저 잰다

- [x] `.scratch/portal-admin/probes/shared_widget_parts`를 이 티켓의 기준 커밋에서 다시 돌려, 옮길 파일 수와 위젯의 정답 사진 수를 일지에 적는다. 검토 때는 위젯의 화면(`WidgetScreen`)에서 닿는 파일이 44개, 대화를 돌리는 쪽(`useConversation`, `api/runs`)을 빼면 36개였고 정답 사진은 204장이었다. 프로브의 패치가 그사이 코드가 움직여 그대로 들어가지 않아 같은 길로 손으로 옮긴 뒤 셌다. 옮긴 파일은 49개(원본 36, 스토리 6, 시험 7)이고 정답 사진은 204장이다
- [x] 쪼개지 않고는 옮길 수 없는 모듈이 나오면 이 티켓에서 쪼개지 않고 멈춰 보고한다

### 옮기기

- [x] 위젯의 화면 부품과, 부품이 읽는 값의 모양과 글자를 내는 모듈을 패키지로 옮긴다. 폴더의 모양(`components/` 아래의 층과 `lib/`)을 그대로 두어 옮긴 파일끼리의 import가 바뀌지 않게 한다. 값의 모양을 든 모듈에 함께 든 규칙(대화의 상태를 잇는 함수, 재접속 간격, 상한의 계산)도 쪼개지 않고 함께 옮긴다
- [x] 스토리는 부품과 함께 패키지로 가고, 위젯 앱의 Storybook이 패키지의 스토리를 싣는다. 스토리의 `title`은 바꾸지 않는다. 정답 사진의 이름이 스토리 id에서 나오기 때문이다. 스토리 시험과 사진 비교와 정답 사진의 폴더는 위젯 앱의 것을 그대로 쓰고, 위젯 앱의 페이지 시험은 앱에 남는다
- [x] 패키지는 Tailwind가 패키지의 소스를 훑게 하는 CSS 파일 하나를 내보내고, 위젯 앱의 전역 CSS가 그것을 들인다. 그 줄이 빠지면 빌드는 통과하고 부품은 규칙 없는 클래스로 그려진다
- [x] 새 패키지의 타입 검사 설정에 디자인 시스템 패키지의 소스를 따라가는 데 필요한 옵션을 더한다(프로브의 `README.md` "부딪힌 문제와 푼 방법")

### 판정자의 규칙

- [x] 패키지의 코드가 생성 클라이언트와 swr를 값으로 들이지 못하게 하는 규칙을 패키지 전체에 건다(타입으로만 들인다). 지금의 규칙은 organisms와 templates에만 걸려 있다(`web/eslint.config.mjs`). 판정자 시험에 사례를 붙인다
- [x] 패키지의 코드가 `apps/` 아래를 들이지 못하게 하는 규칙을 더하고 사례를 붙인다. 실험에서 패키지에서 앱으로 가는 상대 import는 심어도 잡히지 않았다
- [x] 패키지 안에서도 층의 규칙이 그대로 서는지 판정자 시험으로 본다
- [x] `.claude/rules/web-workspace.md`에 위 규칙을 적는다

### 함께 고치는 자리

- [x] 워크스페이스 패키지의 `package.json`을 하나씩 복사하는 배포 이미지 파일 셋에 새 패키지의 줄을 더하고 이미지를 지어 본다
- [x] 사진 비교의 컨테이너가 잇는 패키지의 목록을 견주는 시험(`web/tools/visual.test.ts`)에 새 패키지를 더한다
- [x] 옮기는 경로를 가리키는 변이 표 일곱(`.scratch/web-widget/probes/`)과 `.scratch/admin-style/probes/canary/web_workspace_organisms.toml`의 경로를 고친다. 옮긴 파일의 머리 주석이 가리키는 앱의 경로도 고친다. 옮긴 파일을 가리키는 표가 `.scratch/widget-login-state/probes/`에도 일곱 있어(`example_contact`, `expiry`, `logout`, `mode`, `notice`, `token_answer`, `url_window`) 함께 고쳤고, 그 표들까지 `uv run python tools/mutate.py --check`로 원문을 확인했다
- [x] `.claude/rules/web-design.md`의 "패턴과 화면(organisms 이상)은 앱이 짓는다(ADR 0026)"에 이 공유 패키지를 넣어 고치고, 그 문서의 `paths`에 새 패키지의 자리를 더한다. 규칙 파일을 고치기 전에 Skill 도구로 `writing-for-agents`를 부르고, 고친 뒤 `/sync-design-system 올리기`를 돈다. 올리기는 병합된 `origin/dev`에서 하는 스킬의 규칙이라(`upload.md` 1) 병합 뒤에 하고 그 결과를 일지에 적는다
- [x] `README.md`의 구조와 `docs/constitution/tech.md`에 새 패키지를 적는다

### 판정과 검증

- [x] `pnpm -C web visual:widget`이 기준 그림을 한 장도 고치지 않고 통과한다(Docker)
- [x] `pnpm -C web verify`가 옮기기 전과 같은 수로 통과한다. 옮긴 뒤에 지은 스토리 색인의 스토리가 모두 패키지에서 실렸는지 본다. 옮기기 전의 시험 수는 기준 커밋에서 다시 재지 않았다(Test Files 211, Tests 3993 passed와 1 skipped). 스토리 색인은 사진 비교가 정답 사진 204장을 한 장도 고치지 않고 112장을 통과해 본 것으로 갈음한다
- [x] `CLAUDE.md`의 검증 명령이 모두 초록이다. 위젯을 건드렸으므로 위젯 e2e와 `-m llm_widget`을, 이미지 파일을 고쳤으므로 단독 배포 e2e를 이 PC에서 친다
- [x] 이름 바꾸기 chore(대기열 항목 `widget-test-page-term-leftovers-before-portal-admin`)가 아직이면 자기가 고치는 파일에서만 새 이름 "위젯 테스트 페이지"를 쓴다(명세 Out of Scope "이름 바꾸기")
