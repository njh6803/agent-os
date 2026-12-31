# standalone-guide-image-id-compare-differs-across-stores: 두 단독 배포 안내의 반입 절이 올린 이미지의 ID를 받는 쪽과 견주게 하는데, Docker의 이미지 저장 방식(containerd, overlay2)이 다르면 같은 이미지도 ID가 달라 정상인 반입이 "다르다"로 나온다

**상태:** 열림
**어디로:** `deploy/standalone/README.md` 9절(제품 경로라 별도 PR이고 단독 배포 e2e를 친다). 문서 검색 서버 안내 12절은 그 저장소의 몫이다
**승인:** 자체 승인 2026-12-31, 1회차(고침), 일지 2026-12-31-0512-offline-transfer-for-closed-networks.md. ADR 불필요

containerd 데몬에서 `docker save`한 이미지를 overlay2 데몬에 `docker load`하면 층(`RootFS.Layers`)은 같고 `.Id`가 다르다. 근거는 프로브 `.scratch/deploy-package/probes/offline_real/`(이름 15개의 ID가 모두 달랐다).
