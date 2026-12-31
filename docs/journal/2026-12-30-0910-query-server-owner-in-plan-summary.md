# 일지: 데이터베이스 조회 기능 둘의 요약에 서버는 rag-engine이 맡는다고 적기

티켓을 쓰지 않는 기록만의 변경이다. 클라우드 세션이라 브랜치 이름은 앱이 준 `claude/brave-ritchie-8rab0x`이고, 면제 PR의 규약 이름인 `docs/<slug>`가 아니다(이 세션은 허락 없이 다른 브랜치에 푸시할 수 없다).

## 사용자 프롬프트 원문

> 티켓 얼마나 남았고 시간 얼마나 걸릴것 같아?

> answer-streaming 설계 인터뷰 새 세션에서 시작하자. Opus 5.6 max로

> 또 설계할 것 있나?

> 다른 명세나 티켓 나누는 작업 남은건 있어?

> 미리 적어 둔 데이터 조회(named-query), 사내 시스템 조회(system-lookup), 모델이 직접 쓰는 데이터 조회(text-to-sql) 이건 rag-engine 에서 하는거 아니야?

> 요약 문장 고치기

> PR 열기

"요약 문장 고치기"는 named-query와 text-to-sql의 요약 문장에 서버는 rag-engine이 만든다는 내용을 넣을지 이 세션이 물은 것의 답이다.

## 한 것

- 이 세션이 agent-os의 남은 일을 나열하며 named-query, system-lookup, text-to-sql을 이 저장소가 모두 만드는 일처럼 적었고, 사용자가 바로잡았다. ADR 0055 이력 2026-12-24가 서버 쪽을 rag-engine 저장소에 두기로 정해 두었다. 계획표의 한 줄 요약에 그 말이 없던 것이 까닭으로 보인다.
- `.scratch/named-query/plan.md`와 `.scratch/text-to-sql/plan.md`의 첫 줄을 이 저장소가 내는 것과 rag-engine이 맡는 서버로 나눠 적고, `tools/plan_table.py`로 `.scratch/plan.md`를 다시 만들었다. 결정, 차례, 막는 관계는 바뀌지 않았다.
- "만든다" 대신 "맡는다"로 적었다. 같은 이력이 서버를 새로 지을지 있는 것을 가져다 쓸지를 그 저장소의 설계에 맡긴다.
- answer-streaming의 설계 인터뷰는 새 클라우드 세션(`docs/answer-streaming-design`)을 열어 맡겼다.

## 커밋 전 셀프 리뷰 (`/code-review`)

범위는 base `885f2de`, 파일 셋, 커밋 0, 미추적 0이다. 두 축 모두 Critical과 Major는 없었다.

- **고친 것.** 초안에서 "데이터베이스"가 빠져 무슨 조회문인지 알기 어려웠다(두 축). 사람마다 보이는 데이터를 가르는 일이 이 저장소의 산출물 몫처럼 읽혔다(두 축). "스킬과 규칙의 본보기"가 두 가지로 읽혔다(명세 축). 지금의 문장이 셋을 고친 것이다.
- **남긴 것.** named-query의 요약에는 평가가 없고 text-to-sql에는 있다. ADR 0055 이력의 "이 저장소에 남는 것"과 named-query 본문의 내는 것에 평가가 없어 그대로 두었다. 같은 서버 문장이 두 요약에 되풀이되는 것도 두었다. 표의 행은 하나씩 읽힌다. system-lookup의 요약에도 서버를 rag-engine이 맡는다는 말이 없으나, 사용자에게 물은 것은 둘이라 고치지 않았다.
- **다시 돌린 것.** 커밋 `d2da99f`의 pre-commit으로 갈음했고 통과했다. 문서만의 커밋이라 문서 시험만 돌았다.

## PR 직전 리뷰

이 컨테이너에는 CodeRabbit CLI가 없어 대체 둘을 돌렸다.

- `bug-perf-review`: 지적 0건. 요약을 읽는 `tools/plan_table.py`가 두 문장, 쉼표, 괄호를 틀리게 읽지 않는 것과 새 문장이 ADR 0055와 맞는 것을 코드와 원문을 읽어 봤다.
- `/security-review`: 지적 0건. 바뀐 것이 실행되지 않는 문서뿐이라 서브태스크를 띄우지 않고 본 세션이 diff를 읽어 판정했다. 처음에는 이 클론에 `origin/HEAD`가 없어 시작하지 못했고, `git remote set-head origin dev`를 친 뒤 돌았다.

## 병합과 system-lookup (PR #847 뒤)

PR #847은 `ed74b58`로 dev에 병합했다. claude-review는 지적이 없었고, CodeRabbit은 한도에 걸려 리뷰가 없어 PR 직전에 돌린 대체 둘의 결과로 갈음했다. 그 뒤 사용자에게 system-lookup의 요약에도 같은 말을 넣을지 물었다.

> 병합까지 맡기기

> system-lookup도 고치기

> PR 열고 병합까지

- **한 것.** `.scratch/system-lookup/plan.md`의 첫 줄에 본보기 서버와 그것을 본떠 만드는 안내를 rag-engine이 맡는다고 적고, `.scratch/plan.md`를 도구로 다시 만들었다.
- **셀프 리뷰.** 범위는 base `ed74b58`, 파일 둘, 커밋 0, 미추적 0이다. 명세 축은 지적이 없었다. 표준 축은 Minor 하나를 냈다. "안내"가 두 번 나와 앞의 것이 무슨 안내인지 읽히지 않는다는 것이고, "붙이는 방법의 안내"로 고쳤다. 남긴 것은 없다.
- **다시 돌린 것.** 커밋 `a7aa860`의 pre-commit으로 갈음했고 통과했다.
- **PR 직전 리뷰.** CodeRabbit CLI가 없어 대체 둘을 돌렸다. `bug-perf-review` 0건, `/security-review` 0건이다. 보안은 바뀐 것이 문서뿐이라 본 세션이 diff를 읽어 판정했다.

## 회고

후보 셋을 냈다. 승인 하나, 기각 둘, 넘김 없음이다. 만료할 대기열 항목은 없었다(`tools/queue_open_rows.py`의 출력). 새로 쓰는 지침이 없어 `writing-for-agents`는 부르지 않았다. 이 저장소의 일이 아닌 서버를 남은 일로 나열한 실수는 이 PR이 고치는 일 자체라 후보로 세지 않았다.

- **승인(회차).** 클론에 `origin/HEAD`가 없어 `/security-review`가 한 번 실패했다. 열린 대기열 항목 `cloud-session-clone-has-no-origin-head`가 처방한 사건이라 회차를 더해 20회차가 됐다. 이 PR에서 반영하지 않는다.
- **기각.** 커밋 제목이 72자를 넘은 것과 heredoc이 40줄을 넘은 것은 이미 있는 훅이 그 자리에서 막았다.
- **기각.** 백그라운드 커밋의 pre-commit이 도는 동안 Stop 훅이 커밋하지 않은 변경이 있다고 알려 턴이 한 번 더 돌았다. 그 문구가 저장소의 `tools/`와 `.claude/`에 없어(grep으로 봤다) 이 저장소의 PR로 고칠 수 있는 훅이 아니다.

## 다음

- answer-streaming의 설계는 위 새 세션이 잇는다.
