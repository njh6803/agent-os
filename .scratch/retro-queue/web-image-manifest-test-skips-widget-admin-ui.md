# web-image-manifest-test-skips-widget-admin-ui: web 이미지의 Dockerfile이 작업공간의 패키지를 빠뜨렸는지 보는 시험이 넷째 이미지(위젯 관리 화면)를 보지 않는다

**상태:** 열림
**어디로:** `tests/tools/test_web_images_manifests.py`의 `WEB_IMAGES`에 `widget-admin-ui`를 더하고, 이미지를 셋이라 적은 독스트링을 고친다. 고침이라 사건 하나로 반영한다. deploy-package의 티켓 13도 같은 고침을 수용 기준으로 들었으므로, 먼저 하는 쪽이 하고 다른 쪽은 되어 있는지만 본다
**승인:** 자체 승인 2026-12-28, 1회차(고침), 일지 2026-12-28-1515-deploy-package-tickets.md. ADR 불필요

티켓 13이 그 시험이 빠뜨린 줄을 잡는다고 적었다가 셀프 리뷰 두 축이 틀렸다고 잡았다. 그 Dockerfile은 #728이 더했다. PR 직전 `bug-perf-review`가 그 시험의 함수를 `widget-admin-ui.Dockerfile`로 불러 보니 지금의 단언이 그대로 성립했다.
