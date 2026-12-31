# merge-reverify-loops-while-dev-moves: 기준 브랜치를 합칠 때마다 푸시 전에 전체 검사를 다시 돌리는 동안 `dev`가 두 번 더 앞서가, 마지막 병합 뒤에는 린트와 관련 시험만 돌리고 푸시했다

**상태:** 열림
**어디로:** `tools/hook_push_behind_main.py`의 안내 문장(충돌 없이 합쳤으면 빠른 검사와 CI로 갈음하는지). 게이트를 느슨하게 하는 것이라 다섯 번째에 사용자에게 다시 묻는다
**승인:** 사용자 승인 2026-12-31, 1회차, 일지 2026-12-31-0835-cloud-session-sets-origin-head.md. 규칙은 그대로 두고 횟수만 센다. ADR 불필요 자체 승인 2026-12-31, 2회차, 일지 2026-12-31-0925-conversation-survives-login-in-the-widget.md(합친 뒤 전체 검사 17분 사이에 `dev`가 1커밋 앞서가 `PUSH_BEHIND_OK=1`로 밀었다). 3회차 2026-12-31, 일지 2026-12-31-0122-evals-menu-and-home-screen.md(한 세션이 `dev`를 세 번 합쳤고 마지막은 타입체크만 돌리고 밀었다). 4회차 2026-12-31, 일지 2026-12-31-0334-compare-two-evaluations-review-and-pr.md. 5회차 2026-12-31, 일지 2026-12-31-0205-answer-streaming-spec.md(dev를 합치고 검사하는 사이에 1커밋 더 앞서가, 충돌이 없는 것만 보고 `PUSH_BEHIND_OK=1`로 밀었다). 다섯 번째라 사용자에게 물었고, 사용자 승인 2026-12-31: 충돌 없이 합쳤으면 빠른 검사만 하고 CI에 맡긴다고 안내를 바꾼다(그 일지의 라운드 4). 6회차 2026-12-31, 일지 2026-12-31-1407-setup-env-and-certificates.md.
