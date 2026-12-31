# 글을 차례로 풀어 보이고 덜 온 모양을 감추는 화면 부품 (answer-streaming 05) · 2026-12-31

클라우드 세션의 새 클론 `/home/user/agent-os`에서 했다. 브랜치 `feature/05-reveal-and-hide-unfinished-markdown`, 기준 `origin/dev` `c6dd2c07`(#888). 워크트리는 만들지 않았다. 파일 이름의 시각은 컨테이너의 시각(UTC)이다.

## 사용자 프롬프트

첫 메시지는 사람이 친 말이 아니라 다른 클라우드 세션이 `create_session`으로 이 세션을 열며 보낸 지시문이다. 모델을 적은 한 줄은 옮기지 않았다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-streaming/issues/05-reveal-and-hide-unfinished-markdown.md
>
> 다음 작업: .scratch/answer-streaming/issues/05-reveal-and-hide-unfinished-markdown.md. 글을 차례로 풀어 보이고 아직 덜 온 모양을 감추는 화면 부품을 디자인 시스템에 더한다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 2.
> 시작 프롬프트: /implement .scratch/answer-streaming/issues/05-reveal-and-hide-unfinished-markdown.md
> 브랜치: feature/05-reveal-and-hide-unfinished-markdown
> 읽을 것: docs/journal/2026-12-31-0909-answer-streaming-tickets.md의 "다음". 나란히 도는 티켓은 .scratch/answer-streaming/issues/01-fake-model-writes-in-pieces.md
> 이어받을 상태: 없음
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지

## 먼저 한 확인

- 프로브 `markdown_prefixes/held.mjs`를 고쳐진 부품으로 돌렸다. 표지를 바꾸기 전 판은 측정 422, 측정 아님 5(결함 넷과 닫는 괄호 갈래), 종료 코드 1이었다(손으로 봤다). 티켓이 적은 그대로다. 표지와 한계 목록을 고친 뒤에는 427회차가 모두 측정이었고 남은 기호 14,578 → 304, 틀린 링크 3,799 → 0이었다(쟀다, `.scratch/answer-streaming/probes/markdown_prefixes/held.mjs`).
- 디자인 시스템의 웹 편집 확인(`/sync-design-system 확인`)은 `clean`, `continue`였다. `read_file`이 거절해(다른 조직 소유) `read_shared_artifact`로 읽었고, 읽는 일은 서브에이전트에 맡겼다.

## 구현

- `Markdown`에 `stage="arriving"`(덜 온 글)을 더했다. 원문의 뒤를 자르는 `markdown/settled.ts`(프로브의 후보를 옮기되 재기 전용 `patience`를 뺐다)와, 맨 끝의 주소를 글자로 두는 `markdown/trailing-address.ts`다. `Markdown`은 `memo`로 감쌌다.
- 새 부품 `RevealingMarkdown`(`text`, `stage`, `reveal`)과 순수 함수 `reveal/reveal.ts`, 아이콘 `square`, 스토리와 문서, `web-design.md` 두 줄을 더했다.
- 시험에서 제가 처음 잘못 쓴 기대 하나를 고쳤다. "글자나 숫자 바로 뒤의 별표 하나는 온 대로 보인다"의 입력이 `가*`였는데, 맨 끝의 별표는 둘이 될 수 있어 다음 글자까지 기다리는 것이 잰 후보의 동작이다. 입력을 `가*나`로 바꾸고 기다림을 따로 시험으로 적었다.
- 주소를 벗기는 변환을 프로브의 후보와 달리 부품의 변환(`remarkAnswer`) 뒤에 둔다. 앞에 두면 `…co.kr[1]입`처럼 주소 뒤의 번호가 대괄호로 보였다(답의 모음 시험에서 봤다). 뒤에 두면 대신 `v13-strong-inside`(괄호 안 주소 바로 뒤의 `**`)가 쓰는 동안 별표를 보인다. `v31-strong`과 같은, 경로 뒤 별표가 주소에 남는 지금 부품의 한계라 이름으로 적어 뺐다.
- 새 의존성 없이 만들었다. 덜 온 주소 판정에서 문자 참조를 풀지 않고, 끝 토막에 `&`나 역슬래시가 있으면 벗긴다.

## 셀프 리뷰 (`/code-review`)

base `c6dd2c07`, 고친 파일 19개와 미추적 24개(정답 사진 10 포함), 커밋 0. 두 축 모두 Critical 0이다.

### Standards

- Major 1. `settled.ts` 머리의 "글 길이에 비례"가 거짓이다. `[a](b (`가 되풀이되는 글에서 제곱이다.
- Major 2. 명세의 "부품의 단위 시험이 쓰는 사례 모두"가 거짓이다. 프로브는 `cases/as-written.ts`를 읽지 않는다.
- Minor. 물결표 하나도 맨 끝이면 기다리는데 문서가 반대로 적었다. 프로브 README "제품과 다른 점"이 덜 적었다. `immediate` 불리언 prop은 `CODING_STANDARDS.md` 첫 규칙에 어긋난다. 프로브 근거 문장 넷이 `issue-tracker.md` 규칙에 어긋난다. 변이 표지가 `AssertionError`뿐이라 갈리지 않는다.
- Nit. `<br>` 뒤에서는 공백 없이도 눌린다. "씁니다"는 아직 아니다. `WritingDark`가 "감춘다"를 단언하지 않는다. 변이 표 머리의 "셋".

### Spec

- Major 1. 닫는 괄호가 끝에만 있는 링크 제목에서 `settled`가 제곱이다(32,006자에서 41배). 표준 축의 Major 1과 같다.
- Major 2. 표준 축의 Major 2와 같다.
- Minor. 새 한계 둘(`v31`, `v13`)을 사용자에게 알릴 것. README "제품과 다른 점". 06 메모에 멈춘 지난 답의 `stage`가 없다.
- Nit. 답의 모음 시험 머리의 "코드 블록 안의 글". 변이 표 머리의 "셋".
- 빠진 수용 기준과 범위 넘침은 없다고 했다.

### 반영

- Major 1: 시험에 그 꼴을 먼저 넣어 빨강(4.4ms → 118ms)을 보고, 닫는 글자의 자리를 한 번 모아 두고 찾게 고쳤다. 시간 시험의 기준 글을 4,000자에서 20,000자로 키웠다. 4,000자에서는 제곱 변이가 초록인 회차가 있었다.
- Major 2와 나머지 Minor·Nit: 모두 고쳤다. `immediate`는 `reveal="gradual" | "immediate"`로 바꿨다. 변이 표지는 단언마다 다른 문구로 바꿨다.
- 남긴 것: `v31`, `v13`의 한계는 고치지 않는다(아래 보고에 적는다).
- 변이 13개(`probes/reveal_mutations.toml`)가 모두 기대대로다(변이 도구의 출력).

반영으로 새로 쓴 사실 문장이다. PR 직전 리뷰에 밀 주장이다.

- "05가 합쳐진 부품으로 다시 재 같은 값이었다(쟀다, `markdown_prefixes/held.mjs`의 \"모두\")."
- "링크 제목의 닫는 글자는 후보가 링크마다 글 끝까지 찾아, 닫는 괄호가 끝에만 있는 글에서 8배로 늘릴 때 41배가 걸렸고(셀프 리뷰 서브에이전트가 손으로 봤다), 제품은 한 번 모아 두고 찾는다."
- "제품의 감추는 함수는 재기 전용 상한(`patience`)을 뺐다."
- "뒤에 공백이나 줄 바꿈, 또는 `<br>` 같은 닫힌 태그가 오기 전에는 누를 수 없습니다."

## 검사

- 첫 커밋의 pre-commit은 web-verify에서 빨갰다(2건, 다른 검사와 함께 돌 때만 났다). 시간 시험에서 비례하는 글이 31배로 재졌고(1.55ms → 48.73ms), 긴 답의 앞부분 시험이 60초 제한을 넘겼다(pre-commit의 출력). 시간 시험의 바닥을 20ms에서 200ms로 올리고(변이 2·13은 여전히 빨갛다, 변이 도구의 출력), 앞부분 시험은 감춘 뒤의 글이 같으면 다시 그리지 않고 시험마다의 시간 제한을 180초로 두었다.

- 사진 비교 넷: 위젯 120장, 관리 화면 284장, 위젯 관리 화면 148장은 그대로였다. 디자인 시스템은 아이콘 목록 스토리 둘(정답 6장, 아이콘 30개)과 새 스토리 셋(정답 10장)의 정답을 다시 만들었다.
