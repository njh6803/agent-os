# 일지: 헌법의 위젯 테스트 페이지 실제 모델 시험 설명에 로그인 모드 사이트의 사례를 더한다 (harness constitution-lists-llm-portal-login-case)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 만든 것이고 앱은 "사용자 입력이 아니다"라고 표시했다.

> 대기열 constitution-llm-portal-login-case를 티켓 .scratch/harness/issues/constitution-lists-llm-portal-login-case.md로 쓰고 한다
>
> 다음 작업: 받는 세션이 쓸 .scratch/harness/issues/constitution-lists-llm-portal-login-case.md. 헌법의 위젯 테스트 페이지 실제 모델 시험 설명에 로그인 모드 사이트의 사례를 더한다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 2.
> 시작 프롬프트: 대기열 constitution-llm-portal-login-case를 티켓 .scratch/harness/issues/constitution-lists-llm-portal-login-case.md로 쓰고 한다
> 브랜치: chore/constitution-lists-llm-portal-login-case
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/agents/issue-tracker.md, docs/journal/2026-12-30-2338-live-model-check-and-deploy-guide.md의 "헌법의 설명"과 "다음". 나란히 여는 다른 티켓은 .scratch/harness/issues/cloud-session-sets-origin-head.md
> 이어받을 상태: 헌법 개정의 결정 기록(ADR) 이력과 판 올림은 초안을 보여 주고 승인을 받아야 한다. 그 승인은 아직 받지 않았다
> 확인할 선행 조건: 도는 세션의 대기열 항목은 견주지 못했다
> 이번 요청 범위: PR과 병합까지

## 한 일

- 티켓을 쓰고, `docs/constitution/operations.md`의 `llm_portal` 설명을 사례 둘로 고쳤다. ADR 0059에 이력 "2026-12-30 실제 모델 시험이 로그인 모드 사이트의 질문도 본다"를 더하고 헌법 판을 3.4.10에서 3.4.11로 올렸다. 대기열 항목을 닫았다.
- 설명의 문장은 `web/apps/portal/e2e/calc.llm.ts`와 `tests/test_portal_llm.py`를 읽고 썼다. 실제 모델 시험은 돌리지 않았다(제품 코드와 시험 코드를 바꾸지 않았다).

## 셀프 리뷰

`/code-review`, 고정점 `fb493a91`(`origin/dev`), 커밋 0, 파일 4, 미추적 1. 표준 축(sonnet·high) Major 1·Minor 1·Nit 1, 명세 축 Minor 2. 표준 축의 Major와 명세 축의 첫 Minor는 같은 자리다.

**고친 것**

- Major: ADR 이력이 바뀌기 전의 수락 문장을 옮겨 적었다. 그 문장은 이력 2026-12-17이 고쳐 읽게 했다. 지금의 수락 문장을 가리키게 고쳤다.
- Minor: 더한 것은 "시험 하나"가 아니라 시험 안의 "사례 하나"다.
- Minor(같은 사실의 중복): ADR 이력이 둘째 사례의 내용을 헌법과 거의 같은 문장으로 되풀이했다. 내용은 헌법이 원천이라고만 적었다.
- Nit: 헌법 문장의 "실행 주체는 `anon-` 접두"가 주체 전체의 접두로 읽혔다. `<사이트의 발급자>|<식별자>` 꼴의 식별자가 `anon-`으로 시작한다고 적었다.

**남긴 것:** 없음.

반영 뒤 `tools/check_adr_pointers.py`와 `tools/sibling_overlap.py`가 종료 0이었다(실행).

## 선택 화면의 답 (2026-12-30)

초안을 커밋해 푸시한 뒤(`18860cae`) 선택 화면으로 물었다. 질문과 고른 답의 라벨, 그 설명은 아래 그대로다.

> 질문: 저장소의 헌법(가장 위에 있는 규칙 문서)에서 '위젯 테스트 페이지를 실제 AI 모델로 시험하는 방법' 설명을 고쳤습니다. 로그인한 뒤 질문하는 사례가 빠져 있어 더했고, 판 번호를 3.4.10에서 3.4.11로 올리고 결정 기록(ADR 0059)에 이력 한 항목을 썼습니다. 제품 코드는 바뀌지 않습니다. 헌법 개정은 승인이 필요합니다. 이대로 PR을 열고 dev 브랜치에 병합할까요?
> 답: "승인하고 병합 (추천)" — PR을 열고 자동 검사(문서만 바꿔 문서 시험만 돕니다)와 리뷰 봇의 확인을 거친 뒤, 커밋 하나로 합쳐(squash) dev에 넣습니다.

선택지의 미리보기에는 헌법의 새 설명과 ADR 이력의 요약을 실었다. 이 답이 ADR 이력의 초안과 판 올림, PR과 병합의 승인이다.

첫 커밋은 제목이 99자라 commit-msg 검사(72자)가 막아 줄여 다시 커밋했다(실행). `커밋 뒤` 인계 계기가 왔고 `handoff.md`의 클라우드 조건(`lineage`의 `limit` 8에서 `depth` 8을 뺀 0이 2보다 작다)이라 넘기지 않고 잇는다.
