# ci-visual-job-timeout-margin: **CI `visual` 잡의 시간 제한(20분)이 잡이 걸리는 시간에 가까워, 사진이 모두 맞아도 잡이 취소되고 `verify`가 빨갰다**

**상태:** 닫힘 (.scratch/harness/issues/ci-visual-job-timeout-30.md, 2027-01-01, 시간 제한을 30분으로 올렸다)
**어디로:** `.github/workflows/ci.yml`의 `visual` 잡: 시간 제한을 올리거나, 사진 비교 넷을 두 잡으로 나눈다. 값은 성공한 실행의 소요 시간을 모아 고른다
**승인:** 자체 승인 2027-01-01, 1회차, 일지 2027-01-01-1617-mark-visible-text-and-hold-it.md. ADR 불필요

PR 910의 실행 53123915725 첫 시도는 20분에 취소됐고 잘린 단계는 마지막인 위젯 관리 화면의 사진 비교였다. 그 앞의 관리 화면 사진 비교만 8분 14초였다(GitHub의 단계 기록). #909 병합의 실행 53118644063도 같은 잡이 20분에 취소됐다. 같은 날 본 성공한 실행들은 15.4분에서 17분이었다. `python` 잡의 같은 꼴은 닫힌 `ci-python-job-timeout-margin`과 `ci-python-job-timeout-again`이다.
