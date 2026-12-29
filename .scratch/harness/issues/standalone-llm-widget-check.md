# standalone-llm-widget-check: 단독 배포 실제 모델 시험의 낡은 위젯 속성 확인을 지금 화면에 맞게 고친다

**What to build:** 단독 배포의 실제 모델 시험(`web/packages/e2e-standalone/e2e/calc.llm.ts`)은 마지막에 위젯 테스트 페이지를 열어 위젯 요소의 `agent` 속성이 계산 에이전트인지 본다. 2026-12-07의 `8f0729fb`(widget-login-state 12)부터 그 페이지는 위젯 요소에 `site` 속성만 달고, 어느 에이전트에 묻는지는 위젯이 그 사이트의 위젯 설정(`/widget-settings/<사이트>`)에서 받는다. 그래서 실제 모델 실행이 성공해도 시험은 이 줄에서 실패한다(portal-login 티켓 03의 일지 `docs/journal/2026-12-27-2246-proxy-log-drops-login-query.md`). 확인하려던 것은 "계산 사이트에 열린 위젯이 계산 에이전트를 가리킨다"이므로, 지금 화면에서 그것을 보여 주는 값으로 바꾼다. 위젯이 받은 위젯 설정의 `agent`, 위젯 요소의 `site` 속성, 위젯이 그린 제목이다. 요소에 `agent` 속성이 붙으면 위젯은 설정의 `agent`를 쓰지 않으므로 그 속성이 없는 것도 본다. 제품 코드는 바꾸지 않는다.

**대기열:** 없음

**Status:** done

## 수용 기준

- [x] `calc.llm.ts`가 위젯이 받은 계산 사이트의 위젯 설정 `agent`, 위젯 요소의 `site` 속성, 위젯이 그린 제목을 확인하고, 옛 `agent` 속성 확인 대신 그 속성이 없음을 확인한다
- [x] `AGENT_OS_STANDALONE_LLM=1`로 띄운 단독 배포에서 `llm` 프로젝트의 시험이 통과한다
- [x] 검증 명령이 모두 초록이다
