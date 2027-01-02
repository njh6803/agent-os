# 2027-01-01 answer-streaming 06: 위젯에서 답이 쓰는 대로 보인다

티켓 [06](../../.scratch/answer-streaming/issues/06-widget-shows-answer-as-written.md)의 구현 세션이다(클라우드 컨테이너). 브랜치 `feature/06-widget-shows-answer-as-written`는 origin/dev `07410d6d`에서 땄다. 나란히 도는 티켓은 07이다.

## 사용자 프롬프트 (원문)

세션은 next-session 지시문으로 열렸고, 그 밖에 사용자가 직접 쓴 메시지는 아직 없다.

```
먼저 아래 '어디서' 줄의 git 명령을 치고(이 세션은 다른 브랜치에서 떴을 수 있다), 그 뒤 저장소 뿌리의 `.claude/skills/implement/SKILL.md` 를 읽어 그대로 따른다. 스킬의 인자는 `.scratch/answer-streaming/issues/06-widget-shows-answer-as-written.md` 이다.

다음 작업: .scratch/answer-streaming/issues/06-widget-shows-answer-as-written.md. 위젯에서 답이 쓰는 대로 보인다
다음 단계: 구현
어디서: 새 세션. 나란히 여는 2 중 1. 파일을 읽거나 고치기 전에 git fetch origin dev, git switch -c feature/06-widget-shows-answer-as-written origin/dev를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
시작 프롬프트: /implement .scratch/answer-streaming/issues/06-widget-shows-answer-as-written.md
브랜치: feature/06-widget-shows-answer-as-written
모델: Sonnet 5.6 / high
읽을 것: docs/journal/2027-01-01-2105-send-visible-text-pieces.md 의 "다음", .scratch/answer-streaming/issues/07-operator-channel-pieces-and-resubscribe.md(나란히 도는 티켓)
이어받을 상태: 병합은 사용자에게 먼저 묻는다. 앱이 `claude/` 브랜치에만 푸시하라고 지정했으면 커밋 검사가 그 이름을 막으니, 위 브랜치 이름으로 푸시해도 되는지 사용자에게 먼저 확인받는다. 이 작업을 사용자의 PC에서 잇는 세션은 git commit(문서만 커밋과 병합 충돌 커밋 포함), run_checks.py, 전체나 -n pytest, -m llm, GPU, e2e, web 전체 시험·verify·빌드, Docker 이미지 빌드를 한 번에 한 세션만 한다(중재 세션 local_58cfb1f7-77b8-4448-bbfb-2105441c045d 에게 차례를 청해 "시작하세요"를 받고 끝나면 "끝"을 알린다. GPU는 빌리기 직전에 알리고 답을 받고, 병합하면 알린다. 차례 때문에 --no-verify나 SKIP을 쓰지 않는다). 클라우드 컨테이너에서는 이 차례 규칙이 없다
확인할 선행 조건: 클라우드 컨테이너에 실제 모델 시험(-m llm_widget, -m llm_portal)의 키와 Docker(시험 DB, 사진 비교)가 있는지 확인하지 못했다. 없으면 돌리지 못한 것으로 적고 사용자에게 알린다. 티켓 본문이 끝나면 움직이는 화면을 사용자에게 보여 확인받으라고 적으므로 그 확인도 병합 전에 받는다
이번 요청 범위: PR과 병합까지
```

## 만든 것

- 위젯의 교환이 단계 목록(굳은 글, 도구 줄, 승인 묻기)과 쓰고 있는 글 하나를 든다. 저장의 판은 2에서 3으로 올렸다. 옛 판의 저장은 지금 규칙대로 지운다.
- 쓰고 있는 글은 `RevealingMarkdown`이, 지난 교환과 굳은 글은 `Markdown`이 그린다. 글이 있는 동안 아래에 도는 아이콘이 있고, 맨 아래를 보고 있으면 따라 내려간다.
- 끊겨 다시 잇는 동안 받은 것을 그대로 두고 `so_far`나 결말이 오면 맞춘다.
- 승인 카드 앞에 굳은 글이 있으면 카드 제목 아래에 안내 한 줄이 선다.
- 브라우저 시험에 조금씩 보내는 가짜 모델 서버(`tests/adapters/fake_model_server.py`의 문, `web/packages/e2e-stack/src/fake-model.ts`)와 그것을 부르는 `writer` 에이전트를 더했다.
- 실제 모델 시험 셋은 '보내기'가 다시 눌리게 된 것으로 결말을 기다리고, 움직임 줄이기로 띄운다.

## 리뷰: 커밋 전 셀프 리뷰 (`/code-review`, 기준 `07410d6d`, 미커밋 포함)

### 표준 축 (원문)

#### 표준 축 리뷰 (기준 07410d6d, 미커밋 포함)

Critical 없음, Major 1.

**버그**
1. **Major** `Conversation.tsx` `Answer`: `revealOutput`이 지워지지 않고 `latest`로만 가립니다. 답 A가 끝나고 B를 보냈는데 429·422나 사이트 거절로 `withdraw`되면 A가 다시 마지막이 됩니다. `RevealingMarkdown`이 새로 서서(`shown: 0`) A가 사라졌다 처음부터 다시 풀립니다. "앞의 답은 바로 보인다"는 주석과 어긋납니다. 코드로 확인했고 실행은 안 했습니다. `sent`에서 앞 교환의 표시를 지우면 됩니다.

**문서화된 표준 위반**

2. **Minor** `web-design.md`("스토리를 더하면 정답을 다시 만든다"): `Writing`·`WritingDark`·`NotedApproval`·`NotedApprovalDark`의 사진 정답이 없습니다. 돌고 있는 Docker 작업이 만들 것이면 무시하세요.
3. **Minor** `probes.md` 첫 항목: `widget_mutations.toml` 9번의 표지 `getByText('먼저 보이는…')`는 새로 고침 전·후 단언 모두에서 납니다. 줄:칸까지 보세요.
4. **Minor** `CODING_STANDARDS.md` 불리언 플래그: `drafted(text, { instant: false })`는 금지한 "옵션 객체로 옮긴 플래그"입니다. `Draft.instant`는 `Answer`에서 `"immediate" | "gradual"`로 다시 바꾸므로 처음부터 유니온이 맞습니다. `complete`, `noted`, `latest`는 판단 사항입니다.

**주장 검증**

5. **Minor** `Conversation.tsx` 머리: "다시 잇는 동안 목록에는 받은 도구 줄만 남고"는 이제 거짓입니다. 굳은 글과 쓰던 글도 남습니다.
6. **Minor** 프로브 README: 9번만 chromium이 필요한 것처럼 적었지만 8번(`widget-storybook`)도 chromium에서 돕니다.
7. **Nit** 낡았거나 빠진 말:
   - `conversation.ts`의 `resend` 주석에 "굳은 글"이 없습니다.
   - `RevealingMarkdown.tsx`·`.md`는 06을 아직 미래형("그릴 자리", "쓸 부품")으로 적습니다.
   - `calc-window.llm.ts`에서 `ANSWER_MS` 주석이 지워졌습니다.

**냄새 (판단 사항)**

8. **Minor** Duplicated Code:
   - "대화 안의 글" 도우미(`drawn`·`shown`)가 시험 파일 여러 곳에 되풀이됩니다. `testing/widget.tsx`로 옮길 만합니다.
   - `waitForOutcome`이 portal `calc.llm.ts`와 widget `llm-ask.ts`에 똑같이 있습니다.
   - `received.count + received.writes`가 두 번 나옵니다.
9. **Minor** `fake_model_server.py`:
   - `[str(piece) …]`는 글이 아닌 값을 조용히 받아, 엄격한 거절 방침과 어긋납니다.
   - `pieces` 이름을 두 타입에 씁니다.
   - 새 시험의 `read1` 루프는 서버가 일찍 닫으면 끝나지 않습니다.
10. **Nit** `WidgetStreaming.test.tsx`의 `.animate-spin` 세기는 클래스 이름에 묶입니다.

**확인한 것:** 바꾼 변이 표와 새 표는 `mutate.py --check`에서 원문이 모두 맞았습니다. 변이와 시험은 돌리지 않았습니다.

### 명세 축 (원문)

#### Spec 축 결과 (티켓 06)

시험은 돌리지 않았고 코드를 따라 확인했다.

#### (c) 잘못 구현됨
**1. Major. 다음 질문이 429·422로 거절되면 앞의 답이 처음부터 다시 타이핑된다.**
- 명세: "바로 보이는 때는 … 이미 끝난 대화를 다시 그린다. … 다음 질문을 보냈다."
- 장면: 답 A가 끝난 뒤 B를 보내면 A는 `latest=false`가 되어 `Markdown`으로 바뀐다. B가 429면 `withdraw`가 B를 빼고, A는 다시 `latest`이며 `revealOutput`도 남아 있다.
- `Answer`(`/home/user/agent-os/web/packages/widget-ui/src/components/organisms/Conversation.tsx`)가 `RevealingMarkdown`을 새로 세워 `shown=0`부터 풀므로, A가 비었다가 다시 나온다.

#### (a) 빠지거나 부분적
**2. Minor. 요구한 화면 시험이 없다.**
- 티켓: "승인을 기다리며 멈추면 … 새로 고쳐도 같다". 새로고침 사례는 끝난 실행뿐이다.
- 명세 31: "바로 보이는 때들은 화면으로 본다. 움직임 줄이기도 본다." 움직임 줄이기와 '다음 질문' 사례가 없다.
- 티켓: "입력 칸과 '보내기'는 글이 다 풀리기를 기다리지 않고 열린다". 단언이 없다.
- 명세 36: "한 질문의 둘째 카드도 … 안내를 보인다". 없다.
- 명세: "승인 묻기보다 먼저 읽으므로". 시험이 `arrayContaining`이라 순서를 보지 않는다.
- 명세 29: "위로 올렸으면 움직이지 않는다". 글이 자라는 동안의 사례가 없다(기존 `Scroll`은 새 교환만 본다).

#### (b) 요청 밖 동작
**3. Minor. 도구 요약을 펼치면 화면이 끌려 내려갈 수 있다.**
- 명세: "글이 풀려 나오는 동안에도 맨 아래를 보고 있으면 화면이 따라 내려가고"
- 새 `ResizeObserver`는 사용자가 "도구 N개를 불렀습니다"를 펼쳐 커진 것도 따라간다. 맨 아래에서 펼치면 누른 자리가 위로 밀린다. 전에는 움직이지 않았다.

#### 주장 검증
**4. Minor. 저장 판을 올려 거짓이 된 프로브 기대값 셋.**
- 명세: "저장의 판 번호를 하나 올린다."
- `/home/user/agent-os/.scratch/step-up-login/probes/widget_owner_mutations.toml`의 10·11번과 `widget_resend_mutations.toml`의 16번 `expect_output`이 아직 `{"version":2`다. `widget_takeover_mutations.toml`만 고쳤다.

**5. Nit. 낡거나 틀린 주석.**
- `Conversation.tsx:28` "다시 잇는 동안 목록에는 받은 도구 줄만 남고". 명세는 "그동안 쓰던 글을 그대로 둔다"이고 굳은 글도 남는다. `WidgetReconnect.test.tsx:85`도 같은 말이다.
- `/home/user/agent-os/.scratch/answer-streaming/probes/widget_mutations.toml` 머리는 겨누는 파일을 `conversation.ts`, `drivers.ts`, `storage.ts`로 닫는다. 8번은 `Conversation.tsx`를 겨눈다.

#### 참고
새 스토리의 사진 정답(png)은 아직 diff에 없다. 남은 `visual:widget` 단계에서 만들어야 한다.

지나간 답을 다시 그리지 않는 요구는 `Markdown`의 `memo`와 `Markdown.memo.test.tsx`가 이미 받친다.

### 반영

- **고친 것.**
  - Major(두 축 공통, 다음 질문이 거절되면 앞의 답이 다시 풀림): 리듀서의 `sent`가 앞 교환의 `revealOutput`을 지우고, `latest` 전달을 없앴다. 거절을 끼운 시험은 지우기를 빼면 빨갛고 넣으면 초록이었다.
  - `Draft.instant` 불리언을 `reveal: "immediate" | "gradual"`로 바꿨다.
  - 도구 요약을 펼치면 화면이 끌려 내려가던 것: 대화 목록 전체가 아니라 답 부품의 크기만 지켜본다. 판정 스토리 `OpenToolsAtBottom`이 고치기 전에 빨갰다.
  - 빠진 시험: 승인에서 멈춘 대화를 새로 고침, 움직임 줄이기, 다음 질문, 입력 칸과 보내기가 먼저 열림, 둘째 승인 카드의 안내, 읽는 순서, 쓰는 동안 위로 올린 화면(판정 스토리 `ScrollUpWhileWriting`). 변이 10~15번이 이 가운데 여섯을 빨갛게 한다.
  - 프로브: 저장 판을 올려 거짓이 된 `{"version":2` 표지 셋을 3으로 고치고 10, 11, 16번 변이를 다시 돌렸다. 새 표(`widget_mutations.toml`) 머리와 README의 chromium 설명을 고치고, 9번 표지를 줄:칸(`widget.e2e.ts:667:54`)으로 좁혔다.
  - 주석: `Conversation.tsx` 머리와 `WidgetReconnect.test.tsx`의 끊김 설명, `resendPending`의 설명, `RevealingMarkdown.tsx`와 `.md`의 미래형, `calc-window.llm.ts`의 `ANSWER_MS` 주석, 리듀서 `sent`의 주석.
  - 가짜 모델 서버: 글이 아닌 조각을 거절하고(시험 하나 더함), 문 시험의 읽기 루프가 서버가 일찍 닫아도 끝난다.
  - `received.count + received.writes` 두 곳을 `progress`로 모았다.
  - 승인 안내 스토리는 사진에 안내 문장이 담기게 높이를 680px로 했다.
- **남긴 것과 이유.**
  - `complete`, `noted` 불리언: 표준 축이 판단 사항이라 적었다. 둘 다 값 하나를 그리는 데만 쓴다.
  - 시험의 "대화 안의 글" 도우미 되풀이: 파일마다 보는 범위가 조금씩 다르다.
  - `waitForOutcome`의 portal·widget 중복: 두 앱이 함께 쓰는 Playwright 패키지가 없다.
  - `.animate-spin` 세기: 도는 표시를 고를 다른 이름이 없다.
- **다시 돌린 명령.** 아래 검사 절. 손으로 치는 다섯 가운데 pytest 전체는 커밋의 pre-commit에 맡긴다.

### PR 직전 리뷰에 밀 사실 문장

리뷰를 반영하며 새로 쓴 문장이다.

- 다음 질문을 보내면 앞의 답은 남은 글까지 바로 보인다(명세 '글을 풀어 보이는 빠르기'의 바로 보이는 때). (`conversation.ts`의 `sent`)
- 연결이 끊겨 다시 잇는 동안 목록에는 받은 것(굳은 글, 도구 줄, 쓰던 글)이 남고 진행 표시는 입력창 위 띠가 맡는다(화면 디자인 mk-reconnect). (`Conversation.tsx` 머리)
- "걸린 질문을 다시 보낸다. 교환을 새로 시작해 앞서 굳은 글과 도구 줄도 지운다." (`resendPending`)
- "위젯의 '대화'가 쓰고 있는 글과 답을 이것으로 그리고, 관리 화면의 '대화'도 이것으로 그릴 자리다(answer-streaming 06, 08)." (`RevealingMarkdown.tsx` 머리)
- "8, 14, 15번(위젯의 스토리 시험)은 chromium 이, 9번(브라우저 시험)은 chromium 과 시험 데이터베이스가 있어야 한다." (프로브 README)

## 검사

- `pnpm -C web verify`: 338개 파일, 6453개 시험 통과.
- `uv run ruff check .`, `ruff format --check .`, `uv run pyright`(0 errors): 통과.
- `uv run pytest tests/adapters/test_fake_model_server.py`: 33 passed.
- e2e: 위젯 59(리뷰 반영 뒤 다시 돌림), 위젯 테스트 페이지 82, 위젯 관리 화면 13, 단독 배포 42 통과. 뒤의 셋은 리뷰 반영 전에 돌렸다. 반영이 닿은 것은 `widget-ui`의 대화 부품과 규칙, 위젯의 시험, 가짜 모델 서버라 위젯 e2e만 다시 돌렸다.
- 단독 배포 e2e는 이 컨테이너의 프록시 CA가 없어 이미지 빌드가 TLS 오류(`UnknownIssuer`)로 한 번 실패했다. 빌드 단계에 CA를 넣는 `docker` 래퍼를 스크래치패드에 두고 다시 돌렸다. 저장소의 Dockerfile은 고치지 않았다.
- 사진 비교 넷: `visual` 147, `visual:widget` 새 사진 6장(아래) 밖 전부, `visual:admin` 358, `visual:widget-admin` 148 통과. 새 사진은 `organisms-conversation--writing`, `writing-dark`, `noted-approval`, `noted-approval-dark`의 여섯 장이고 이 세션이 눈으로 봤다.
- `-m llm_widget`: 2 passed, 12344 deselected. LLM 토큰 합계 24,044(입력 23,710, 출력 334). 트레이스 3개, 모델 호출 6건. 첫 실행은 컨테이너에 `mcp-server-everything`이 없어 calc 두 사례가 `run_failed`였고, CI와 같은 판(2.3.0)을 깔고 다시 돌렸다.
- `-m llm_portal`: 1 passed. LLM 토큰 합계 28,442(입력 28,132, 출력 310). 트레이스 5개, 모델 호출 8건.
- `-m llm`과 `-m llm_local`: 병합 조건의 범위(`docs/constitution/operations.md` LLM 테스트)의 경로를 고치지 않아 돌리지 않았다.
- 카나리아: `.claude/rules/http.md`를 고쳐 새 명세(`.scratch/answer-streaming/probes/canary/http_rule_fake_model_e2e.toml`)를 새 `claude -p` 세션에서 돌렸다. 통과 4(실험군 3, paths 밖 대조군 1), claude 2.1.358.
- 첫 커밋 시도는 pre-commit의 변이 표 원문 검사가 막았다. 리뷰를 반영하며 `sent`의 코드 모양이 바뀌어 `widget_resend_mutations.toml` 2번의 원문이 사라졌다. 원문을 고치고 그 변이를 다시 돌려 빨강을 봤다.
- 둘째 커밋 시도는 검사가 모두 통과했는데(`checks`의 pytest 1396초, web-verify 555초) 실패로 끝났다. git 훅이 `pre-commit.legacy`를 함께 둔 상태라 pre-commit이 자기를 다시 부르고 `installed in migration mode`로 끝났다. 훅 파일의 시각이 카나리아를 돌린 때라, 동시에 뜬 `claude -p` 세션의 SessionStart 훅이 각자 `pre-commit install`을 한 것이 원인일 것으로 추정한다(재현하지 않았다). `pre-commit install -f`로 다시 깔고 커밋했다.
- 셋째 커밋 시도는 pytest가 12312 passed, 1 error였다. `tests/test_evaluation_judging_http.py`의 한 시험이 준비 단계에서 `60.0초 안에 포트가 열리지 않았다`로 끝났다. 둘째 시도에서는 통과했고 그 파일만 홀로 돌려도 통과했다. 이 브랜치는 그 시험과 그것이 띄우는 서버를 고치지 않았다. 러너의 부하 때문으로 추정한다.
- 넷째 커밋 시도는 pytest가 통과하고 web-verify가 6452 passed, 1 failed였다. `packages/ui/src/markdown/settled.test.ts`의 걸린 시간 비율 시험(`8배로 늘려도 걸린 시간이 스무 배를 넘지 않는다`)이 `11.15ms → 263.21ms`로 넘었다. 홀로 돌리면 통과했고 이 브랜치는 그 시험과 겨누는 코드를 고치지 않았다. CPU 4개에서 pytest와 함께 도는 부하 때문으로 추정한다.
- 다섯째 커밋 시도는 web-verify가 6452 passed, 1 failed였다(`apps/admin/components/pages/EvaluationJudgePage.test.tsx`의 `이전, 건너뛰기, 목록으로 다른 답에 가지 않는다`, 제목을 찾지 못했다). 홀로 돌리면 그 파일의 56개가 통과했고 이 브랜치는 관리 화면의 그 코드를 고치지 않았다. 여섯째 시도는 `VITEST_MAX_WORKERS=2`로 웹 시험의 동시 파일 수만 8에서 2로 낮춰 돌렸다. 검사와 시험의 수는 같다.
- 실제 모델 시험의 키는 ADR 0074대로 명령 하나의 `ANTHROPIC_API_KEY`로만 옮겨 담았다.

## 인계 (2027-01-01, 커밋 뒤)

- 커밋 `df65f06`이 pre-commit을 통과했다(`VITEST_MAX_WORKERS=2`). 남은 커밋하지 않은 변경은 이 일지뿐이다.
- 세션 컨텍스트가 문턱을 넘었다는 훅 계기가 커밋마다 와서, 커밋이 성공한 지금 `next-session` `handoff.md`를 따라 넘긴다.
- 이 세션의 지금 제목은 `feature/06-widget-shows-answer-as-written`이다.
- 앱이 지정한 `claude/festive-lamport-looi7y`에는 아무것도 푸시하지 않았다(원격에 그 이름이 없다). 이 세션이 "feature/06 브랜치를 원격에 push해도 될까요?"라고 물었고 답은 아래와 같다.

> 사용자: 병합까지 진행해줘

- 병합은 사용자에게 먼저 묻는다.
- 인계 못함 커밋 뒤: 푸시 훅이 `origin/dev`보다 3커밋 뒤처진 푸시를 막았다. 새 세션을 열지 않고 이 세션에서 `origin/dev`를 합쳐 잇는다. 위의 스크립트와 계획은 이 세션이 그대로 쓴다.
- 사용자에게 아직 묻지 못한 것: 움직이는 화면의 확인(글이 나타나는 빠르기와 표시의 모양). 티켓이 병합 전에 받으라고 적었다.
- `origin/dev`가 `9bd339d`(deploy-package 13)와 `5528c0a`(answer-streaming 09)만큼 앞섰다. 아직 합치지 않았다. `.scratch/answer-streaming/probes/README.md`가 함께 고친 파일이라 충돌할 수 있다.
- 실제 모델 시험을 다시 돌리려면 컨테이너에 `npm install --global @modelcontextprotocol/server-everything@2.3.0`이 먼저 있어야 했다.

### 영상 녹화에 쓰려던 스크립트

이 컨테이너의 스크래치패드에만 있어 옮겨 적는다. 저장소에는 넣지 않는다. 아직 한 번도 돌려 보지 않았다. 쓰는 법(계획):

1. `web/apps/widget/e2e/stack.ts`가 가짜 모델 서버 대신 아래 `demo_server.py`를 띄우게 잠시 고친다.
2. 같은 파일에 에이전트 넷(모델 `slow-fake`)을 더한다. `demo-short`, `demo-tools`(`interim:`을 사용자에게 보이는 글로 부른 뒤 `add` 도구, 1.5초쯤 쉬고 `final:`), `demo-long`, `demo-approval`(`add`가 승인 필요, `above:` 뒤 도구). `rules.toml`에 네 에이전트의 `allow = ["fixture:*"]`를 더한다.
3. 아래 시험을 `web/apps/widget/e2e/zz-demo.e2e.ts`로 두고 `--grep`으로 돌려 영상을 얻는다(`ffmpeg`는 `/usr/local/bin/ffmpeg`).
4. 고친 파일을 `git checkout`으로 되돌리고 시험 파일을 지운 뒤 영상을 사용자에게 보낸다.

`demo_server.py`:

```python
"""사용자에게 움직이는 화면을 보이려고 조각을 조금씩 보내는 가짜 모델 서버(저장소에 넣지 않는다)."""

import json
import sys
import time

sys.path.insert(0, "/home/user/agent-os")

from tests.adapters.fake_model_server import (  # noqa: E402
    FakeModelServer,
    Pause,
    Received,
    Reply,
    Step,
    completion,
    completion_chunks,
)

SHORT = "배송은 **내일 오후**에 도착할 예정입니다. 조회 번호는 `A-1024` 입니다."
INTERIM = "배송 상태를 먼저 확인해 볼게요."
FINAL = (
    "확인했습니다. 지금 상품은 대전 물류센터를 지났고, **내일 오후 2시에서 5시 사이**에 도착할 예정입니다.\n\n"
    "- 조회 번호: `A-1024`\n- 받는 곳: 현관 앞"
)
LONG = "\n\n".join(
    [
        "## 반품 안내",
        "받은 날부터 **7일 안**에 반품을 신청할 수 있습니다. 상품을 쓰지 않았고 포장이 그대로여야 합니다.",
        "| 단계 | 걸리는 날 |\n| --- | --- |\n| 수거 | 1~2일 |\n| 검수 | 1일 |\n| 환불 | 3~5일 |",
        "수거 기사가 방문하기 전에 상자를 다시 포장해 주세요. 사은품이 있었다면 함께 넣어야 합니다. "
        "환불은 결제한 수단으로 돌아가고, 카드 결제는 카드사에 따라 하루에서 이틀이 더 걸릴 수 있습니다.",
        "더 궁금한 점이 있으면 이어서 물어보세요.",
    ]
)
ABOVE = "주문을 취소하려면 확인이 필요합니다. 아래에서 **승인**을 누르면 취소를 진행합니다."
DONE = "취소를 마쳤습니다. 환불은 3~5일 안에 들어옵니다."


def slow(pieces: list[str], each: float) -> Reply:
    events = completion_chunks(content=pieces)
    steps: list[Step] = []
    for event in events:
        steps.append(event)
        steps.append(Pause(each))
    return Reply.sse(*steps)


def split(text: str, size: int) -> list[str]:
    return [text[at : at + size] for at in range(0, len(text), size)]


def respond(received: Received) -> Reply:
    body = json.loads(received.body)
    content = body["messages"][-1]["content"]
    text = content if isinstance(content, str) else content[0]["text"]
    kind = text.split(":", 1)[0]
    if not body.get("stream"):
        return completion(content=DONE)
    if kind == "short":
        time.sleep(0.6)
        return slow(split(SHORT, 3), 0.12)
    if kind == "interim":
        return slow(split(INTERIM, 3), 0.15)
    if kind == "final":
        return slow(split(FINAL, 4), 0.1)
    if kind == "long":
        time.sleep(0.6)
        return slow([LONG], 0.0)
    if kind == "above":
        return slow(split(ABOVE, 3), 0.12)
    return slow(split(DONE, 3), 0.12)


with FakeModelServer(respond) as server:
    print(f"listening {server.port}", flush=True)
    while True:
        time.sleep(3600)
```

`zz-demo.e2e.ts`:

```ts
// 사용자에게 보일 움직이는 화면을 녹화한다(저장소에 넣지 않는다).
import { type Page, test } from "@playwright/test";
import { stack } from "./env";
import { send } from "./helpers";

test.use({ video: { mode: "on", size: { width: 900, height: 700 } }, viewport: { width: 900, height: 700 } });

async function open(page: Page, agent: string, sub: string) {
  await page.goto(`${stack().siteOrigin}/?agent=${agent}&sub=${sub}`);
  return page.frameLocator('iframe[title="위젯"]');
}

async function slowDown(page: Page): Promise<void> {
  const client = await page.context().newCDPSession(page);
  await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });
}

test("1 짧은 답", async ({ page }) => {
  const frame = await open(page, "demo-short", "d1");
  await send(frame, "배송 언제 와요?");
  await page.waitForTimeout(8000);
});

test("2 중간 글과 도구", async ({ page }) => {
  const frame = await open(page, "demo-tools", "d2");
  await send(frame, "제 택배 어디쯤이에요?");
  await page.waitForTimeout(14000);
});

test("3 한꺼번에 온 긴 답", async ({ page }) => {
  const frame = await open(page, "demo-long", "d3");
  await send(frame, "반품은 어떻게 해요?");
  await page.waitForTimeout(14000);
});

test("4 승인 카드 위의 글", async ({ page }) => {
  const frame = await open(page, "demo-approval", "d4");
  await send(frame, "주문 취소해 주세요");
  await page.waitForTimeout(8000);
  await frame.getByRole("button", { name: "승인" }).click();
  await page.waitForTimeout(8000);
});

test("5 네 배 느린 CPU 에서 중간 글과 도구", async ({ page }) => {
  const frame = await open(page, "demo-tools", "d5");
  await slowDown(page);
  await send(frame, "제 택배 어디쯤이에요?");
  await page.waitForTimeout(18000);
});
```

## PR 직전 리뷰

- `coderabbit-review`: CLI가 이 컨테이너에 없다(`coderabbit: command not found`, 종료 코드 127). findings가 없는 것이 아니라 돌지 못한 것이다. 대체 둘(`/security-review`, `bug-perf-review`)을 돌렸다.

### /security-review (2027-01-01, `origin/dev...HEAD`)

식별 단계를 맡은 서브에이전트의 보고 요지다. **보고할 High·Medium 취약점은 없다.** 80% 넘게 확신하는 악용 경로를 찾지 못했다. 코드를 읽어 판단했고 시험과 브라우저는 돌리지 않았다. High·Medium이 없어 오탐 거르기 단계는 돌릴 항목이 없었다.

- 모델이 쓴 글의 XSS: 새로 보이는 글은 모두 기존 `Markdown`·`RevealingMarkdown`을 지난다. 원시 HTML은 글자로 보이고 링크는 `linkHref`가 사용자 정보 없는 http·https만 지나보낸다. 새 `dangerouslySetInnerHTML`·eval·`postMessage`·로그 출력이 없다.
- 승인 카드 속이기: 결정을 기다리는 카드 아래에는 모델의 글이 설 수 없고, 카드 위에 글이 남으면 안내 한 줄이 붙는다. 저장에서 되돌린 대화에는 누를 수 있는 카드가 없다.
- 다른 사람·대화의 글 섞임: 조각도 `session.dispatch`를 거치고 마지막의 도는 교환에만 붙는다. 사람이 바뀌면 대화를 비운다.
- 브라우저 저장(판 3): 읽을 때 종류와 값을 검사해 새 객체를 짓고 다른 판은 지운다.
- 스트림: `interim_text`는 서버가 `audience == "user"`일 때만 싣고 이 PR은 서버 코드를 고치지 않았다.
- 보고 기준에 못 미친 남는 위험(확신 3/10): 프롬프트 주입된 모델이 카드 위의 글에 카드처럼 생긴 제목이나 "안전하니 승인하세요" 같은 말을 쓸 수 있다. 진짜 버튼·도구 이름·인자는 흉내 내지 못하고 안내가 붙는다. 명세가 정한 설계다.
- 읽지 않은 것: `lib/owner.ts`, `lib/payload.ts`, `markdown/settled.ts`(이 PR이 고치지 않았다).

### bug-perf-review

기준 커밋 `09f8cbd`, 57개 파일. **Critical·Major 0, Minor 2.** 브리프에 실은 주장 다섯은 코드와 맞다고 판정했다(코드를 읽었다). 시험은 돌리지 않았고 화면 동작 시험·스토리·사진 정답은 읽지 않았다.

- Minor: `widget_mutations.toml`의 `[runner.e2e]` 주석이 "마지막 변이의 브라우저 시험"이라 하지만 브라우저 변이는 9번이다. 고쳤다.
- Minor: `Conversation.tsx`의 `ExchangeItems` props에 가리키는 칸이 없는 주석 `대화의 마지막 교환이다.`가 남았다. 지웠다.
- 오탐 5: 조각마다 도는 `follow`가 위로 올린 스크롤을 되돌린다(서브에이전트가 headless chromium 재현에서 남아 있는 것을 봤다. 휠만 봤다), 지난 답의 마크다운 재해석(`Markdown`이 `memo`다), 저장 effect의 `JSON.stringify`(저장소에 쓰지 않는다. 비용은 재지 않은 어림이다), `so_far`가 대화보다 먼저 와서 다시 풀린다(`settled("ready")`가 먼저다), 변이 표 원문 어긋남(편집 122개가 한 번씩 맞았다).



## 화면 녹화 (2027-01-01)

- 위에 옮겨 적은 스크립트에는 결함이 있었다. `FakeModelServer(respond)`는 함수를 요청 하나에 하나씩 써서, 서버의 첫 요청만 답하고 나머지는 404였다. `FakeModelServer(*([respond] * 100))`으로 고치고, 장면마다 마지막 글이 보이는지 `expect`를 더했다.
- 고친 스크립트로 다섯 장면이 통과했다(짧은 답, 중간 글과 도구, 한꺼번에 온 긴 답, 승인 카드, CPU 4배 느리게). `stack.ts`는 녹화 뒤 `git checkout`으로 되돌렸다.
- 영상 다섯을 사용자에게 보냈다. 장면을 뽑아 손으로 본 것은 2·3·4번이다(`ffmpeg`로 뽑은 타일 그림). 3번의 긴 답은 한꺼번에 와도 1초쯤에 걸쳐 풀렸다.
- 4번에서 본 것: 승인 카드가 뜨면 화면이 맨 아래로 따라 내려가, 카드 위의 글이 화면 밖으로 밀린다. 지금의 따라 내려가기 규칙대로라 고치지 않고 사용자에게 알렸다.

## PR 직전 리뷰

- `coderabbit-review`: CLI가 이 컨테이너에 없다(`coderabbit: command not found`, 종료 코드 127). findings가 없는 것이 아니라 돌지 못한 것이다. 대체 둘(`/security-review`, `bug-perf-review`)을 돌렸다.

### /security-review (2027-01-01, `origin/dev...HEAD`)

식별 단계를 맡은 서브에이전트의 보고 요지다. **보고할 High·Medium 취약점은 없다.** 80% 넘게 확신하는 악용 경로를 찾지 못했다. 코드를 읽어 판단했고 시험과 브라우저는 돌리지 않았다. High·Medium이 없어 오탐 거르기 단계는 돌릴 항목이 없었다.

- 모델이 쓴 글의 XSS: 새로 보이는 글은 모두 기존 `Markdown`·`RevealingMarkdown`을 지난다. 원시 HTML은 글자로 보이고 링크는 `linkHref`가 사용자 정보 없는 http·https만 지나보낸다. 새 `dangerouslySetInnerHTML`·eval·`postMessage`·로그 출력이 없다.
- 승인 카드 속이기: 결정을 기다리는 카드 아래에는 모델의 글이 설 수 없고, 카드 위에 글이 남으면 안내 한 줄이 붙는다. 저장에서 되돌린 대화에는 누를 수 있는 카드가 없다.
- 다른 사람·대화의 글 섞임: 조각도 `session.dispatch`를 거치고 마지막의 도는 교환에만 붙는다. 사람이 바뀌면 대화를 비운다.
- 브라우저 저장(판 3): 읽을 때 종류와 값을 검사해 새 객체를 짓고 다른 판은 지운다.
- 스트림: `interim_text`는 서버가 `audience == "user"`일 때만 싣고 이 PR은 서버 코드를 고치지 않았다.
- 보고 기준에 못 미친 남는 위험(확신 3/10): 프롬프트 주입된 모델이 카드 위의 글에 카드처럼 생긴 제목이나 "안전하니 승인하세요" 같은 말을 쓸 수 있다. 진짜 버튼·도구 이름·인자는 흉내 내지 못하고 안내가 붙는다. 명세가 정한 설계다.
- 읽지 않은 것: `lib/owner.ts`, `lib/payload.ts`, `markdown/settled.ts`(이 PR이 고치지 않았다).

### bug-perf-review

도는 중이다.

## 화면 녹화 (2027-01-01)

- 위에 옮겨 적은 스크립트에는 결함이 있었다. `FakeModelServer(respond)`는 함수를 요청 하나에 하나씩 써서, 서버의 첫 요청만 답하고 나머지는 404였다. `FakeModelServer(*([respond] * 100))`으로 고치고, 장면마다 마지막 글이 보이는지 `expect`를 더했다.
- 고친 스크립트로 다섯 장면이 통과했다(짧은 답, 중간 글과 도구, 한꺼번에 온 긴 답, 승인 카드, CPU 4배 느리게). `stack.ts`는 녹화 뒤 `git checkout`으로 되돌렸다.
- 영상 다섯을 사용자에게 보냈다. 장면을 뽑아 손으로 본 것은 2·3·4번이다(`ffmpeg`로 뽑은 타일 그림). 3번의 긴 답은 한꺼번에 와도 1초쯤에 걸쳐 풀렸다.
- 4번에서 본 것: 승인 카드가 뜨면 화면이 맨 아래로 따라 내려가, 카드 위의 글이 화면 밖으로 밀린다. 지금의 따라 내려가기 규칙대로라 고치지 않고 사용자에게 알렸다.

## 사용자 확인

영상 다섯을 보낸 뒤 이 세션이 "영상의 글 빠르기와 표시 모양이 괜찮아서, `feature/06-widget-shows-answer-as-written`의 PR을 `dev`로 열고 CI가 통과하면 병합해도 될까요?"라고 물었다(2027-01-02 UTC). 답은 아래와 같다.

> 사용자: 응

고친 값은 없다. 명세의 "어림으로 둔 값"과 05의 부품은 그대로다. 이 답은 PR 열기와 병합의 승인이기도 하다.

## PR 앞에서 (2027-01-02)

- `origin/dev`의 `be5bb49`(answer-streaming 10, #917)를 합쳤다. 충돌은 `.scratch/answer-streaming/probes/README.md`의 표 한 곳이고 양쪽 줄을 남겼다. 티켓 완료 처리를 같은 병합 커밋에 실어 전체 검사를 한 번 돌렸다.
- 통합 배포 e2e(`web/packages/e2e-reference`)는 돌리지 않았다. 이 브랜치가 건드린 `e2e-stack`이 계기에 들지만, 준비가 다른 저장소(`rag-engine`)의 릴리스 묶음을 내려받아 이 세션의 저장소 범위 밖이다. 이 브랜치의 `e2e-stack` 변경은 모듈 하나와 export를 더한 것이고 그 시험이 쓰는 이름은 고치지 않았다(코드를 읽었다). base가 main인 PR의 CI가 돈다.

## 회고

후보 12개를 냈다. 승인 6, 기각 6, 넘김 0이다. 이 세션에서 반영한 것은 없다. 승인한 여섯은 모두 열린 대기열 항목이 이미 처방한 사건이거나 `probes.md`를 어긴 사건이라 회차만 더했다.

| 사건 | 판정 | 간 자리(더한 뒤 회차) |
|---|---|---|
| git 훅이 겹쳐 깔려 통과한 커밋이 `migration mode`로 실패 | 승인(열린 항목이 처방한 사건) | `concurrent-hook-install-leaves-legacy-hook`(9) |
| 단독 배포 e2e 이미지 빌드가 프록시 CA가 없어 실패 | 승인(같음) | `standalone-e2e-cloud-build-needs-proxy-ca`(12) |
| `mcp-server-everything`이 없어 유료 시험을 다시 돌림 | 승인(같음) | `cloud-session-lacks-mcp-server-everything`(3) |
| 값을 바꾼 변경이 기존 변이 표의 표지를 거짓으로 남김 | 승인(같음) | `mutation-semantics-stale-after-code-move`(5). 다섯 번째라 chore 반영 대상이다 |
| 새 변이 표의 표지가 두 단언을 가르지 못함 | 승인(`probes.md`를 어겨 리뷰가 잡은 사건) | `mutation-marker-exception-name-only`(4) |
| 디자인 시스템 확인에서 `read_file`이 거절 | 승인(열린 항목이 처방한 사건) | `sync-skill-lacks-cloud-artifact-tools`(20) |

기각 여섯과 그 조건이다.

- 리뷰를 반영하며 깨진 변이 표 원문: pre-commit의 원문 검사가 그 자리에서 막았다.
- `origin/dev`보다 뒤처진 푸시: 푸시 훅이 그 자리에서 막았다.
- `revealOutput`이 남아 앞의 답이 다시 풀리던 버그와 티켓이 요구한 화면 시험의 누락: 셀프 리뷰가 잡도록 둔 기준이고, 검사로 옮길 길도 새 판단 기준도 없다.
- 낡은 주석(셀프 리뷰와 `bug-perf-review`가 잡았다): 같은 조건이다.
- 녹화 스크립트가 서버의 첫 요청만 답하던 결함: 저장소 밖의 일회용 스크립트였다.
- CodeRabbit CLI가 컨테이너에 없음: 대체 리뷰 둘이 정해진 길이고 그대로 밟았다.

일지에만 남기는 것은 부하에서만 빨갰던 시험 셋(위 "검사"의 셋째에서 다섯째 시도)이다. 같은 종류의 닫힌 306이 값을 받아들이기로 정해 회차를 더하지 않는다.

## PR 봇 회차 (PR #918, 첫 회차)

- 헤드 `b8649ad`에서 검사가 모두 통과했다. claude-review는 지적이 없었고 CodeRabbit은 Minor 하나였다.
- CodeRabbit: `test_대본의_조각_답은_문이_열릴_때까지_첫_조각까지만_보낸다`가 문이 없어도 통과한다. 맞다. 나머지 읽기를 따로 띄워 문이 닫힌 동안 끝나지 않는지 보게 고쳤다. 가짜 서버에서 문을 잠시 빼자 `문을 열기 전에 나머지가 왔다`로 빨갰고, 되돌린 뒤 그 파일의 33개가 통과했다.
- 회고 뒤에 난 사건이라 `negative-count-assertion-without-wait`에 회차 파일을 더했다(2회차).

## 다음

answer-streaming의 남은 티켓은 07(운영자 채널의 조각과 다시 구독), 08, 11, 12다. 무엇이 열렸는지는 `.scratch/plan.md`가 원천이다. 이 티켓에서 넘긴 것은 하나다. 승인 카드가 뜨면 화면이 맨 아래로 따라 내려가 카드 위의 글이 화면 밖으로 밀리는 것을 사용자에게 알렸고, 사용자는 그대로 병합하라고 답했다. 고칠 일로 남기지 않았다.
