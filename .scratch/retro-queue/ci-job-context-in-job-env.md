# ci-job-context-in-job-env: **`.github/workflows/ci.yml`의 잡 수준 `env`에 `job` 컨텍스트(`${{ job.services.postgres.id }}`)를 쓴 것을 검사가 아니라 리뷰어의 기억이 잡았다.** 워크플로의 식 컨텍스트를 맞춰 보는 검사가 저장소에 없다.

**상태:** 만료 2026-12-22 (ADR 0036)
**어디로:** 다섯 번째에 `.github/workflows/`의 컨텍스트 검사. 처방 후보는 actionlint(워크플로 식의 컨텍스트 사용처를 정적으로 검사한다)를 pre-commit이나 CI의 `zizmor` 곁에 더하는 것이다. 개발 의존성이나 새 도구를 들이므로 ADR 필요 여부를 그때 가른다. 이미 있는 `zizmor`(ADR 0027)가 이 종류를 잡는지는 아직 재 보지 않았다. 반영 전에 같은 꼴의 잘못된 워크플로를 임시 파일로 만들어 `zizmor`와 `actionlint`가 각각 잡는지 손으로 확인한다
**승인:** 자체 승인 2026-12-07, 1회차(PR이 열리기 전 셀프 리뷰가 잡았고 손상은 없었다), 일지 2026-12-05-0551-agent-os-backup-create-and-list.md. ADR 필요 여부는 처방에 따른다

백업 만들기 티켓(ops-backup-upgrade 01)이 테스트에 데이터베이스 컨테이너 이름을 알리려고 잡 수준 `env`에 `AGENT_OS_TEST_POSTGRES_CONTAINER: ${{ job.services.postgres.id }}`를 적었다. `job` 컨텍스트는 단계 수준 `env`에서만 쓸 수 있고 잡 수준 `env`에서는 쓸 수 없다. 이 판단은 두 서브에이전트의 기억에서 나왔고 공식 문서와 대조하지 않았다. 그러니 CI가 처음 도는 PR의 `python` 잡이 이 이음매의 첫 확인이다. 단계 수준 `env`로 옮겨 고쳤고 어떤 검사도 이것을 막지 않았다.
