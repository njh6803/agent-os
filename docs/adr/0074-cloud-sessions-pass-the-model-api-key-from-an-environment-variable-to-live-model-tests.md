---
status: accepted
date: 2026-12-30
---

# 클라우드 세션은 모델 API 키를 환경 변수에 두고, 실제 모델 시험 명령 앞에서 옮겨 담는다

클라우드 세션에는 `.env`가 없어 실제 모델 시험(`-m llm_portal` 등)을 돌리지 못했다. answer-eval 티켓 11과 12는 `-m llm`을 돌리지 못한 칸을 비운 채 `done`이 됐고(두 티켓의 "메모(비워 둔 칸)"), portal-login 티켓 06은 `-m llm_portal`을 돌리려고 사용자의 PC에 세션을 붙였다(일지 2026-12-29-2131-login-mode-sites-show-the-widget.md). 사용자가 "클라우드에 키 저장"을 골랐다(같은 일지).

## 결정

Anthropic API 키는 클라우드 환경의 환경 변수 `AGENT_OS_ANTHROPIC_KEY`에 둔다. 키는 사용자가 환경 설정 화면에서 직접 넣는다. 실제 모델 시험을 돌리는 세션은 그 값을 명령 하나의 `ANTHROPIC_API_KEY`로만 옮겨 담고, 화면, 로그, 파일에 남기지 않는다. 명령은 `docs/constitution/operations.md`의 LLM 테스트 절이 원천이다. 그 절에 문단을 더한 개정이 헌법 3.4.9다.

이름을 `ANTHROPIC_API_KEY`가 아니라 `AGENT_OS_ANTHROPIC_KEY`로 둔 것은 사용자가 넣은 대로다. 그 까닭은 이 기록을 쓴 세션이 듣지 못했다.

## 치르는 값

그 환경을 쓰는 사람과 그 세션의 모든 명령이 키를 읽을 수 있다. 네트워크 비밀값(프록시가 요청에 키를 끼워 넣어 세션이 값을 못 보는 방식)은 Anthropic의 주소에 저장할 수 없다(클라우드 설정 문서 `environment.secrets`를 2026-12-30에 읽었다). 같은 문서는 네트워크가 제한된 세션에서는 Claude API가 이 키를 거절할 수 있다고 적는다. 그런 세션에서는 돌려 보지 않았고, 거절되면 사용자의 PC에서 돌린다.

## 거부한 안

- **네트워크 비밀값으로 저장한다.** 위와 같이 되지 않는다.
- **실제 모델 시험은 사용자의 PC에서만 돌린다.** 대기열 `cloud-sessions-cannot-run-live-model-tests`가 견준 다른 안이다. 사용자는 클라우드에 키를 두는 쪽을 골랐다.

## 확인한 것

2026-12-30에 클라우드 컨테이너에서 이 방식으로 `-m llm_portal`을 돌려 1건이 통과했다(일지 2026-12-30-0751-cloud-llm-portal-check.md). `-m llm`과 `-m llm_widget`은 클라우드에서 돌려 보지 않았다.
