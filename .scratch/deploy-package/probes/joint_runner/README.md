# joint_runner: 두 묶음이 GitHub의 검사 기계 한 대에 함께 오르는가

티켓 01(`.scratch/deploy-package/issues/01-measure-both-bundles-on-ci-runner.md`)의 측정이다. 무엇을 "오른다"로 보는지, 무엇을 하는지, 무엇을 못 보는지, 다시 돌리는 법은 `probe.py`의 머리 설명이 원천이다.

GitHub의 검사 기계에서는 티켓 01의 PR에 둔 임시 워크플로(`.github/workflows/measure-joint-runner.yml`)가 돌린다. 그 워크플로는 병합 전에 지운다.

## 결과

첫 측정(커밋 `2a355236`)은 문서 넣기가 1800초 안에 끝나지 않아 검색까지 가지 못했다. 결론은 아직 없다.
