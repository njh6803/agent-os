# standalone-e2e-cloud-build-needs-proxy-ca: 클라우드 컨테이너의 도커 빌드는 프록시의 인증서를 믿지 않아, 단독 배포 e2e를 돌리려면 세션이 인증서를 더한 base 이미지를 저장소 밖에 손으로 짓는다

**상태:** 열림
**어디로:** `web/packages/e2e-standalone`의 안내나 클라우드 설정 스크립트: 클라우드에서 여섯 이미지를 짓는 길을 적거나 스크립트로 둔다
**승인:** 자체 승인 2026-12-29, 5회차(`cloud-docker-build-lacks-proxy-cert`가 센 두 번과 세지 않았던 한 번을 합쳤다. #856의 한 번은 일지 2026-12-30-1042-ai-notice-prefilled-for-new-site.md), 일지 2026-12-30-1958-license-file-in-repo-and-standalone-bundle.md. ADR 불필요 6회차 2026-12-30, 일지 2026-12-30-0901-logout-at-the-login-server-too.md. 7회차 2026-12-30, 일지 2026-12-30-2338-live-model-check-and-deploy-guide.md. 8회차 2026-12-31, 일지 2026-12-30-2355-images-carry-license-texts.md. 9회차 2026-12-31, 일지 2026-12-31-0130-build-reference-bundle.md. 10회차 2026-12-31, 일지 2026-12-31-0143-start-both-bundles-joined.md.

같은 일을 `cloud-docker-build-lacks-proxy-cert`도 적었다. 회차는 이 항목에서 센다.
