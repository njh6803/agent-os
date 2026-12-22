# app-default-changed-without-reading: **실제 앱에서 확인하려고 `open_session.ps1 -Action defaults`를 돌리며 새 세션 화면의 지금 값을 모른 채 다른 값으로 덮었다**(지금 값이라고 여긴 `Sonnet 5.6 / high`를 골랐는데 실제로는 `Opus 5.6 / xhigh`였다. 출력의 원래 값을 보고 바로 되돌렸다)

**상태:** 열림
**어디로:** `tools/open_session.ps1`: `-Action defaults`를 `-Model` 없이 부르면 지금 값만 찍고 바꾸지 않는 길. 지금은 `-Model`과 `-Effort`가 필수다(다섯 번째 반복이거나 손상이 났을 때 더한다)
**승인:** 자체 승인 2026-12-22, 1회차, 일지 2026-12-22-1541-default-models-5-6.md. ADR 불필요

바뀐 것은 사용자의 앱 설정이고 곧바로 되돌려 손상은 없다. 확인 목적의 실행에도 값을 바꾸는 길밖에 없어 생긴 일이다.
