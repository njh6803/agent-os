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
