# cloud-docker-build-lacks-proxy-cert: 클라우드 세션에서 단독 배포 e2e가 이미지 안의 `uv sync`에서 `invalid peer certificate: UnknownIssuer`로 실패해, 세션이 `docker` 대신 스크립트를 손으로 만들어 돌렸다

**상태:** 열림
**어디로:** `.scratch/harness/cloud-setup.sh`나 `web/packages/e2e-standalone`의 준비 단계: 클라우드 컨테이너에서 이미지를 지을 때 프록시 인증서를 함께 넣는 길을 하나 둔다(저장소의 Dockerfile은 고치지 않는다. 방법은 `/root/.ccr/README.md`의 docker build 절)
**승인:** 자체 승인 2026-12-29, 1회차(더하기), 일지 2026-12-29-2234-fifty-expected-answers.md. ADR 불필요 2회차 2026-12-30, 일지 2026-12-30-1042-ai-notice-prefilled-for-new-site.md.

같은 일이다. 회차는 `standalone-e2e-cloud-build-needs-proxy-ca`에서 센다.
