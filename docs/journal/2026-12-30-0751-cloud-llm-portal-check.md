# 일지: 클라우드 세션에서 실제 모델 시험(`-m llm_portal`)이 도는지 확인

이 세션의 첫 메시지는 `open-session`이 보내는 꼴이 아니라 지시문의 `다음 작업:` 줄로 시작했고, 사용자의 말이 아닌 자동 알림으로 도착했다. `get_session`에는 앞 세션이 `parent_session_id`로 남아 있다. 앞 세션이 `open-session` 꼴을 쓰지 않은 까닭은 모른다(대기열 72).

## 사용자가 고른 것 (앞 세션이 전한 것)

이 세션이 사용자에게 직접 받은 말은 이 줄을 적는 때까지 없다. 아래는 첫 지시문에서 옮겼다. 앞 세션이 선택 화면으로 물은 질문과 사용자가 고른 선택지다.

> 새 세션을 열어 실제 모델 시험이 도는지 확인하고, 결과를 기록 PR에 담을까요?

> 새 세션에서 확인하기

키는 사용자가 클라우드 환경(Default)의 환경 변수 `AGENT_OS_ANTHROPIC_KEY`에 넣었다고 지시문이 전했다. 이 세션은 그 변수가 있는 것만 이름으로 확인했고 값은 출력하지 않았다.

## 결과

클라우드 컨테이너에서 `-m llm_portal`이 통과했다. 아래 넷은 명령을 돌려 출력에서 본 것이다.

- **시험한 커밋.** `0e57a79`. 그때의 `origin/dev`(`7c370a9`) 위에 문서 커밋 하나를 얹은 것이다.
- **통과 수.** 1 passed, 11437 deselected, 73.75초. pytest 종료 코드 0이고 건너뛴 시험은 없다.
- **토큰.** `LLM 토큰 합계 6,997(입력 6,925, 출력 72). 트레이스 1개, 모델 호출 2건.`
- **키.** pytest 출력 로그를 `grep -cF`로 뒤져 키 문자열 0건을 봤다. 시험이 남긴 다른 파일(`web/apps/portal/test-results/`)은 뒤지지 않았다.

쓴 명령은 이 차례다. `mcp-server-everything`은 이 컨테이너에 없어(`which`로 봤다) 문서(`docs/constitution/operations.md` LLM 테스트)가 적은 판을 깔았다.

```
npm install --global @modelcontextprotocol/server-everything@2.3.0
uv sync
pnpm -C web install --frozen-lockfile
docker compose -f compose.test.yaml up -d --wait
ANTHROPIC_API_KEY="$AGENT_OS_ANTHROPIC_KEY" uv run pytest -m llm_portal -rs
```

`-m llm`과 `-m llm_widget`은 돌리지 않았다. 같은 방식으로 돌 것이라는 것은 어림이다.

## 갈린 곳

- 지시문의 `git switch -c docs/cloud-llm-portal-check origin/dev`는 치지 않았다. 세션이 이미 그 브랜치에서 시작했고 HEAD가 `origin/dev`와 같았다. `git cherry-pick 5dcbd81c`는 성공했다.
- 머리 줄만 든 일지를 `/code-review` 없이 먼저 커밋해 푸시했다(`c5e764e`). 시험이 도는 동안 클라우드의 Stop 훅이 추적되지 않은 파일을 커밋하라고 했다.

## 이 세션에서 사용자에게 물은 것과 답 (2026-12-30)

PR을 열지와 운영 문서에 적을지를 선택 화면으로 물었다.

> 선택한 답: "PR 열기 (Recommended)"
> 그 설명: "커밋 전 자체 리뷰와 PR 직전 리뷰를 거친 뒤 dev로 가는 PR을 엽니다. 병합하지는 않습니다."

> 선택한 답: "이번에 바로 적기"
> 그 설명: "이번 PR에 문서 수정, 결정 기록의 이력, 헌법 판 번호 올리기, 작은 작업 티켓을 함께 담습니다. 리뷰할 양이 늘어납니다."

둘째 질문은 "다음 클라우드 세션이 이 시험을 돌리려면 API 키를 다른 이름의 환경 변수에서 옮겨 담아야 합니다"로 시작해, `docs/constitution/operations.md`의 'LLM 테스트' 절에도 적을지 물은 것이다.

## 운영 문서에 적은 것

"이번에 바로 적기"에 따라 넷을 고쳤다.

- `docs/constitution/operations.md`의 LLM 테스트 절에 클라우드 세션 문단을 더했다.
- 헌법 판을 3.4.8에서 3.4.9로 올렸다(문구 추가라 patch).
- ADR 0074를 새로 썼다. 상태는 `proposed`이고 사용자가 본문을 승인하기 전이다. `domain-modeling`의 기준으로는 되돌리기 어려움이 약하지만, 헌법 거버넌스가 개정에 ADR을 남기라고 해 남겼다. 선택지 설명은 "결정 기록의 이력"이었는데 이 결정을 담은 기존 ADR을 찾지 못해 새 ADR이 됐다(`docs/adr/`를 `-m llm`과 `ANTHROPIC_API_KEY`로 찾고 색인을 읽었다).
- harness 티켓 `.scratch/harness/issues/cloud-live-model-test-command.md`를 썼다.

ADR 본문에서 네트워크 비밀값을 Anthropic의 주소에 저장할 수 없다고 한 문장은 `read_documentation`의 `environment.secrets`를 읽고 쓴 것이다.

## 검사

`-m llm_portal`은 1 passed이고 `LLM 토큰 합계 6,997(입력 6,925, 출력 72)`이다(위 "결과").

커밋 전 `/code-review`를 두 축으로 돌렸다(범위 `7c370a9`부터 스테이지까지). 두 축 모두 Critical 0, Major 1이었다.

- **고친 것.** Major: ADR 0074가 "빈 채 병합됐다"의 근거로 portal-login 06의 일지를 들었는데 그 티켓은 시험을 통과시킨 뒤 병합됐다. 근거를 answer-eval 11·12의 "메모(비워 둔 칸)"로 바꿨다. Minor·Nit: 대기열의 닫힘 줄을 티켓 경로로 바꾸고 본문에 더한 명령 블록을 걷었다(원천은 운영 문서). 운영 문서에 변수가 없을 때와 키가 거절될 때의 길을 더했다. ADR에 헌법 판을 적었다. "`0072`"를 "대기열 72"로 바꿨다. 일지의 글자가 다른 인용을 풀어 썼고 "다음"을 고쳤다.
- **남긴 것.** 명령에 `${AGENT_OS_ANTHROPIC_KEY:?}`를 넣자는 제안. 돌려 본 명령을 그대로 두고 먼저 확인하라는 문장으로 갈음했다.

PR 직전 리뷰는 CodeRabbit CLI가 이 컨테이너에 없어(`command -v coderabbit`) 대체 둘로 돌렸다(2026-12-30, 인계받은 세션). 내장 `/security-review`(범위 `7c370a9..4a1edb9`)는 HIGH·MEDIUM 지적 0건이고 고치거나 남긴 것이 없다. 그 범위를 맞추려고 이 클론에서 `git remote set-head origin dev`를 쳤다(`origin/HEAD`가 없었다).

`bug-perf-review`는 Minor 1건(유효 1)이었다. 키 변수를 확인하는 명령이 문장에 없어, 확인하다 값이 출력에 남거나 빈 값으로 시험이 시작될 수 있다는 지적이다. **고쳤다:** 운영 문서에 `있음`/`없음`을 찍는 확인 명령을 적었다. 이 컨테이너에서 그 명령이 키 변수에는 `있음`, 없는 변수 이름에는 `없음`을 찍는 것을 봤다(Bash로 실행). `test -n`만 치면 실패해도 Bash 도구에 아무 표시가 없어(실행해 봤다) 낱말을 찍는 모양으로 했다. 남긴 것은 없다.

## 회고

후보 다섯을 냈다. 승인 1, 기각 3, 넘김 1이다.

- **넘김.** 클라우드에서 시험을 돌리는 명령이 원천 문서에 없다(헌법 문서라 ADR과 승인이 필요하다). 사용자가 "이번에 바로 적기"를 골라 이 PR에서 반영했다.
- **승인.** 시작 훅이 "사람이 손으로 연 것"이라고 단정한 것. 사건은 이 세션의 첫 턴이고 고침이다. 코드와 시험을 고쳐야 해 이 PR에 싣지 않고 대기열 `directive-hook-asserts-hand-opened`에 두었다(1회차).
- **기각.** 지시문의 `git switch -c`가 이미 있는 브랜치를 만들라고 한 것: 손으로 쓴 지시문 한 번이고 비용이 없었다.
- **기각.** 일지를 `/code-review` 없이 먼저 커밋한 것: 더할 자리를 찾지 못했고, PR 전의 리뷰가 그 커밋까지 본다.
- **기각.** ADR을 `Write`로 만든 뒤에야 `.claude/rules/adr.md`가 실린 것: 같은 턴에 실려 따랐고 비용이 없었다.

만료할 대기열 항목은 없었다(`tools/queue_open_rows.py`의 "만료할 항목"이 비었다).

## 인계받은 세션에서 물은 것과 답 (2026-12-30)

`982142b` 커밋 뒤에 인계 계기가 다시 왔지만, 이 세션의 지시문이 `인계: 커밋 뒤`로 시작해 넘기지 않았다(`handoff.md` 1).

선택 화면 하나로 둘을 물었다. 첫 질문은 ADR 0074와 운영 문서에 적은 내용(키는 `AGENT_OS_ANTHROPIC_KEY`에 두고 시험 명령 앞에서만 옮겨 담으며, 그 환경의 모든 명령이 키를 읽을 수 있다)을 확정할지였고, ADR 본문의 요약을 미리보기로 붙였다.

> 선택한 답: "확정하기 (Recommended)"
> 그 설명: "상태를 '제안(proposed)'에서 '승인(accepted)'으로 바꿔 PR에 담습니다. 오른쪽에 본문 요약이 있습니다."

> 선택한 답: "PR 열기 (Recommended)"
> 그 설명: "두 번의 리뷰에서 큰 지적(Critical·Major)은 남지 않았습니다. 문서만 바뀐 PR이라 CI는 줄인 검사를 돕니다."

승인에 따라 ADR 0074와 색인의 상태를 `accepted`로 바꿨다. 병합은 아직 묻지 않았다.

## 다음

PR #846(dev로 가는 PR)의 CI와 봇 리뷰를 반영한다(`merge.md` 2 봇 회차부터). 병합은 사용자에게 먼저 묻는다.

## 인계 (경계 `커밋 뒤`, 2026-12-30)

세션 컨텍스트가 인계 문턱을 넘었다는 훅이 `288c057` 커밋 뒤에 와서 `next-session` `handoff.md`대로 넘긴다. 이 세션의 제목은 `docs/cloud-llm-portal-check`였다.

- **새 세션이 모르는 것.** 커밋 메시지 검사가 제목 76자로 한 번 막아 줄였다. 회고(`retro`)는 이미 돌았다(위 "회고"). 넘길 스크래치패드 파일은 없다. 사용자의 PC에 붙지 않았다.
- **아직 안 한 것.** PR 직전 리뷰(`docs/constitution/operations.md` 리뷰 파이프라인 2), PR 열기, CI와 봇 리뷰 반영, ADR 0074 본문 승인 받기, 병합.
- **사용자에게 다시 물을 것.** PR 열기는 이 세션에서 "PR 열기"를 골랐지만(위 원문) 지시문은 승인이 아니라서 새 세션이 확인한다. ADR 0074 본문은 아직 보여 주지 않았다.
- 병합은 사용자에게 먼저 묻는다.

## 인계 (경계 `PR 연 뒤`, 2026-12-30)

PR #846을 연 직후에 인계 계기가 와서 `next-session` `handoff.md`대로 넘긴다. 이 세션의 제목은 `docs/cloud-llm-portal-check`였다.

- **끝난 것.** PR 직전 리뷰, ADR 0074 승인, PR 열기(위 "인계받은 세션에서 물은 것과 답").
- **아직 안 한 것.** 첫 `@coderabbitai review` 코멘트, CI와 봇 리뷰 반영, 병합. 이 세션은 `subscribe_pr_activity`를 부르지 않았고 CI 결과도 아직 보지 않았다.
- **새 세션이 모르는 것.** 사용자가 답하지 않은 질문은 없다. 이어 쓸 스크래치패드 파일은 없다(PR 본문은 PR에 있다). 사용자의 PC에 붙지 않았다.
- 병합은 사용자에게 먼저 묻는다.
