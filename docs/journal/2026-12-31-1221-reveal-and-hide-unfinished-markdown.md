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
- 시험에서 제가 처음 잘못 쓴 기대 하나를 고쳤다. 글자 바로 뒤의 별표 하나를 기다리지 않는다고 적은 시험의 입력이 `가*`였는데, 맨 끝의 별표는 둘이 될 수 있어 다음 글자까지 기다리는 것이 잰 후보의 동작이다. 입력을 `가*나`로 바꾸고 기다림을 따로 시험으로 적었다.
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

- 명세의 `05가 합쳐진 부품으로 다시 재 같은 값이었다` 문장(근거는 `markdown_prefixes/held.mjs`)
- "링크 제목의 닫는 글자는 후보가 링크마다 글 끝까지 찾아, 닫는 괄호가 끝에만 있는 글에서 8배로 늘릴 때 41배가 걸렸고(셀프 리뷰 서브에이전트가 손으로 봤다), 제품은 한 번 모아 두고 찾는다."
- "제품의 감추는 함수는 재기 전용 상한(`patience`)을 뺐다."
- "뒤에 공백이나 줄 바꿈, 또는 `<br>` 같은 닫힌 태그가 오기 전에는 누를 수 없습니다."

## 검사

- 첫 커밋의 pre-commit은 web-verify에서 빨갰다(2건, 다른 검사와 함께 돌 때만 났다). 시간 시험에서 비례하는 글이 31배로 재졌고(1.55ms → 48.73ms), 긴 답의 앞부분 시험이 60초 제한을 넘겼다(pre-commit의 출력). 시간 시험의 바닥을 20ms에서 200ms로 올리고(변이 2·13은 여전히 빨갛다, 변이 도구의 출력), 앞부분 시험은 감춘 뒤의 글이 같으면 다시 그리지 않고 시험마다의 시간 제한을 180초로 두었다.

- 사진 비교 넷: 위젯 120장, 관리 화면 284장, 위젯 관리 화면 148장은 그대로였다. 디자인 시스템은 아이콘 목록 스토리 둘(정답 6장, 아이콘 30개)과 새 스토리 셋(정답 10장)의 정답을 다시 만들었다.
- 커밋 `64733175`의 pre-commit과 `origin/dev`를 합친 `95837193`의 pre-commit이 모두 통과했다(pre-commit의 출력).
- 카나리아: 새 명세 `answer-streaming/probes/canary/web_design_revealing.toml`이 4/4 통과했다(카나리아 도구의 출력). `web-design.md`를 원천으로 든 기존 8개 가운데 5개가 4/4 통과했고, 3개(`web_design_artifact`, `web_design_colors`, `web_design_props_icon_card`)는 명세가 찾는 문장이 원천에 없어 돌지 않았다. 그 세 문장은 `origin/dev`의 판에도 없다(`git show`와 `grep -c`로 손으로 봤다). 이 브랜치 전부터 낡은 명세라 대기열에 올린다.

## PR 직전 리뷰

CodeRabbit CLI는 이 컨테이너에 없다(`command -v coderabbit cr`이 아무것도 내지 않았다). 버그·성능 축은 `bug-perf-review` 서브에이전트가 봤고, 기준은 `origin/dev` `9bb63557`이다. Critical과 Major는 0, Minor 4건이며 모두 유효라 모두 고쳤다.

- 목록이나 인용 줄의 첫 글자부터 감추면 빈 글머리표나 빈 인용이 그려졌다. 시험을 먼저 더해 빨강을 보고, 표시만 남은 줄까지 감추게 고쳤다.
- 닫는 괄호 뒤에 빈칸이 긴 링크 제목에서 `settled`가 제곱으로 느려졌다. 시간 시험에 그 꼴을 넣어 빨강(86ms → 5,420ms)을 보고, 닫는 글자마다 빈칸을 지난 자리를 한 번만 구하게 고쳤다.
- 프로브 README가 "마지막 변이"로 다른 변이를 가리켰다. 변이의 이름으로 바꿨다.
- `reveal` 속성의 설명이 지난 대화에 `immediate`를 쓰라고 해 `RevealingMarkdown.md`와 어긋났다. "지난 대화"를 뺐다.
- 변이 2개를 더해 15개가 모두 기대대로다(변이 도구의 출력). `markdown_prefixes/held.mjs`를 다시 돌려 측정 427, 측정 아님 0이었고, 걸린 시간을 뺀 출력은 고치기 전과 같았다(`diff`로 봤다).
- 보안 축(`/security-review`)은 `origin/dev`를 합친 커밋 뒤에 돌렸다. High와 Medium은 0이다. 링크와 HTML을 막는 기존 장치는 그대로이고, 새 코드는 원문의 뒤를 자르거나 링크를 글자로 바꾸기만 한다.
- 같은 리뷰가 취약점 기준에 못 미친다며 낸 기능 결함 하나를 고쳤다. 참조 링크 정의의 주소가 다음 줄에 오거나 이름에 `\]`가 들면 덜 온 주소가 눌렸다. 시험을 먼저 더해 빨강을 보고 고쳤다. 변이 1개를 더해 16개다.

## 회고

후보 가운데 승인 7, 넘김 0이고, 나머지는 기각하거나 일지에만 남겼다. 승인한 것은 모두 `.scratch/retro-queue/`에 적었고, 이 브랜치에서 반영한 것은 없다.

| 사건 | 간 자리 (더한 뒤의 회차) | 승인한 조건 |
|---|---|---|
| `web-design.md`를 원천으로 든 낡은 카나리아 명세 셋이 사전 확인에서 막혔다 | `stale-web-design-canaries` (11) | 열린 항목이 이미 처방한 사건 |
| `read_file`이 거절해 `read_shared_artifact`로 읽었고, `limit: 1`인데도 파일 이름 854개가 실렸다 | `sync-skill-lacks-cloud-artifact-tools` (15) | 열린 항목이 이미 처방한 사건 |
| 더 넘길 수 없는 깊이의 세션에 커밋마다 인계 계기가 왔다 | `handoff-trigger-repeats-at-depth-limit` (16) | 열린 항목이 이미 처방한 사건 |
| 첫 커밋의 pre-commit에서 커널이 메모리 부족으로 프로세스를 껐다(CPU 4개, 어느 프로세스인지는 가르지 않았다) | `vitest-worker-cap-ignores-small-machine` (2) | 열린 항목이 이미 처방한 사건 |
| vitest가 단언 메시지를 `…`로 줄여, 고른 변이 표지가 출력에 없었다 | `pytest-truncated-diff-drops-mutation-marker` (5) | 열린 항목이 이미 처방한 사건. 5회차라 chore를 고를 조건에 든다 |
| 변이 표의 첫 판이 표지를 `AssertionError`로만 골랐다 | 새 항목 `mutation-marker-exception-name-only` (0313의 2) | `probes.md` 첫 항목을 어겨 리뷰가 잡았다 |
| 프로브를 고친 뒤 명세와 프로브 README에 옛 근거 문장이 남았다 | `0420` (38) | `issue-tracker.md`의 근거 규칙을 어겨 리뷰가 잡았다 |

일지에만 남기는 것은 아래와 같다.

- 첫 커밋에서 부하 아래의 시간 시험 둘(시간 비율 시험, 60초를 넘긴 긴 답 시험)이 빨갰다. 받아들여 닫은 종류(대기열 306)라 회차를 더하지 않는다. `tests.md`의 시간 단언 항목은 `tests/**`에만 실려 `web/`의 시험을 쓸 때는 보이지 않았다.
- 병합 커밋의 첫 시도는 pytest 11,873개 가운데 1개(`test_dev의_유무를_조회하다_시간을_넘기면_재지_않는다`)가 빨개 막혔다. 이 브랜치가 건드리지 않은 훅의 시간 제한 시험이고, 그 파일만 따로 돌리면 80개가 모두 지나갔다. 같은 종류(대기열 306)라 회차를 더하지 않는다.
- 기각: 셀프 리뷰가 리뷰 기준으로 잡은 것(제곱 시간, "사례 모두"라는 틀린 주장, 불리언 prop, 문서의 사실 오류)은 리뷰가 제 몫을 했다. 변이가 초록이라 시험의 약함을 알려 준 것, 훅이 막은 명령(폴더 이동, 긴 heredoc, 기준 브랜치에 뒤처진 푸시), 내가 처음 잘못 쓴 기대를 시험이 잡은 것도 이미 있는 장치가 잡았다.

만료할 항목은 없었다(`tools/queue_open_rows.py`의 출력).

## 병합 뒤: 봇 회차와 디자인 시스템 올리기

- PR #896의 CI 검사는 13개가 통과하고 2개는 건너뛰었다. claude-review의 지적은 Nit 1건(`settled.ts`를 두 파일로 가르기)이고 고치지 않는다는 이유를 PR 코멘트에 남겼다. CodeRabbit은 `Review rate limited`로 리뷰가 없었다. squash 병합 커밋은 `ba2f5b99`다.
- 올리기는 서브에이전트가 했다. 확인과 결정은 `clean`, `upload`였고 파일 12개를 보냈으며 지운 경로는 없다. 아티팩트 판은 `1798714815-3a67`에서 `1798733454-14b6`이 됐고, 보낸 뒤 확인은 `clean`이었다(서브에이전트의 보고. 판 번호는 본 세션도 `get_artifact`로 봤다).
- 절차와 다르게 한 것: 보내기 직전 확인은 파일을 다시 받지 않고 판 번호만 견줬고, 보낸 뒤 확인은 바뀌는 파일만 다시 받았다.
- `read_file`과 `list_files`가 이 아티팩트를 거절해 `read_shared_artifact`로 읽었고, 그 도구에 줄 제목은 슬러그만 준 호출에서만 나왔다(서브에이전트의 보고). 대기열 `sync-skill-lacks-cloud-artifact-tools`에 16회차를 더했다.
- 못 본 것: 카드가 그려지는 모양. 클라우드 세션에는 앱 안 브라우저가 없다.
- 서브에이전트가 코드를 읽고 짚었고 화면으로 확인하지 않은 것 둘: `RevealingMarkdown.md`의 `[Markdown.md](Markdown.md)` 링크는 아티팩트의 폴더 배치에서는 깨진다. `RevealingMarkdown`의 showcase 스토리에는 자체 `render`가 없어 카드가 320px 감싸개 없이 그려질 수 있다.
- 지난 산출 목록을 갱신하는 일은 harness 티켓 `ds-upload-revealing-card`로 따로 올린다.
- 그 PR의 셀프 리뷰(표준 축과 명세 축)는 Critical과 Major가 0이었다. 문서의 지적은 모두 고쳤고, 위의 링크와 `assemble.ts` 머리의 낡은 설명은 대기열 `revealing-card-link-and-render-comment`에 적었다.

## 다음

- answer-streaming 05는 PR #896으로 `dev`에 병합했다.
- 디자인 시스템 올리기는 병합 뒤에 마쳤다(위의 "병합 뒤" 절). 다음에 디자인 시스템을 올리는 세션은 `RevealingMarkdown` 카드와 `Icon` 카드를 화면에서 본다.
- 다음 티켓: `.scratch/answer-streaming/issues/02-receive-model-answer-in-pieces.md`. 01이 끝나 시작할 수 있다. 병합 조건인 로컬 모델 시험의 키는 사용자의 PC에만 있다고 티켓이 적는다. 06은 04를 기다린다.
- 클라우드 세션에서 화면 시험이 도는 커밋에는 `VITEST_MAX_WORKERS=2`를 붙인다(대기열 `vitest-worker-cap-ignores-small-machine`).
