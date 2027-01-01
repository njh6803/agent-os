# precommit-mutation-check-first: pre-commit이 값싼 막는 검사를 약 11분짜리 병렬 검사보다 먼저 돌리고, 빨개지면 거기서 멈춘다

**What to build:** 지금 pre-commit은 `parallel-checks`(pytest·web-verify 등을 함께 띄우는 러너)를 먼저 돌고 그 뒤에 변이 표 검사(`check-mutations`)를 돈다. 낡은 변이 표 원문 때문에 빨개질 커밋도 약 11분을 쓴 뒤에야 멈춘다. 파일을 고치지 않는 값싼 막는 검사(변이 표, 셸 문법, 마크다운 표, 줄 구분 문자, 카나리아 명세 모양, 헌법 판)를 ruff 둘 뒤, `parallel-checks` 앞으로 옮긴다. 순서만 옮기면 pre-commit은 실패해도 다음 훅을 이어 돌므로, 옮긴 검사마다 `fail_fast: true`를 함께 단다. 경고만 내는 검사(인용 대조, 프로브 인용)와 commit-msg 훅은 그 자리에 둔다.

**대기열:** precommit-cheap-checks-after-slow

**Status:** in-progress

## 수용 기준

- [x] `check-mutations`를 비롯한 값싼 막는 검사가 `parallel-checks` 앞에 있고 저마다 `fail_fast: true`를 단다
- [x] 이 저장소의 설정으로 pre-commit을 돌릴 때 `check-mutations`가 빨가면 병렬 검사가 시작되지 않는 것을 시험이 고정한다(`tests/tools/test_precommit_order.py`)
- [x] 순서나 `fail_fast`가 빠진 설정을 시험이 빨갛게 잡는다(같은 파일)
- [x] 워크트리에서 일부러 낡게 만든 변이 표로 `pre-commit run`을 돌려 병렬 검사 앞에서 멈추는 것을 본다
- [x] 대기열이 함께 보라고 한 web 서식 검사(`prettier --check`)의 앞당기기를 걸리는 시간과 함께 판정해 이 티켓에 적는다
- [x] 대기열 항목의 상태 줄이 닫힘이다
- [ ] 검증 명령이 모두 초록이다(손으로 치는 다섯은 커밋의 pre-commit)

## 판정과 확인(2027-01-01, 이 PC에서 손으로 봤다)

- **낡은 변이 표.** `sibling_overlap_mutations.toml`의 원문 하나를 임시로 바꿔 스테이지하고 `uv run pre-commit run`을 돌렸다. `check-mutations`가 `Failed`로 9초 만에 끝났고 그 뒤의 검사는 하나도 시작하지 않았다. 되돌린 뒤에는 모든 검사가 지났고 `parallel-checks`는 1393초였다(다른 세션이 함께 돌았다).
- **web 서식.** `pnpm -C web run format`(web 전체)은 39초와 31초였고, 파일 몇 개만 본 Prettier는 약 2초였다. 그래서 스테이지한 web 파일만 보는 `web-format` 훅을 `parallel-checks` 앞에 더했다. 어긋난 서식의 파일을 스테이지하면 1, 맞는 파일이면 0으로 끝났다. 저장소 루트에서 `web/.prettierignore`의 무시가 적용되는 것은 `--file-info`로 봤다.
- **ruff 둘에는 `fail_fast`를 달지 않았다.** ruff가 파일을 고친 커밋도 병렬 검사를 다 돈 뒤에 실패하지만, 그 시도에서 시험 실패를 함께 본다. 고칠 수 없는 ruff 오류만 난 커밋도 같다. 이 티켓의 범위 밖이다.
- **ADR.** 새 ADR은 없다. 차례와 멈춤을 바꿨고 검사의 판정은 그대로다. `web-format`은 `web-verify` 안의 Prettier를 스테이지한 web 파일에 한 번 더 돌리는 훅이라 web을 고친 커밋은 약 2초가 더 든다. 서식 한 줄 때문에 병렬 검사를 다시 도는 값보다 작아 일부러 겹쳤다. ADR 0005 이력 2026-10-07의 겹침 시험은 `CHECKS`의 명령과 id를 보므로 이 훅을 막지 않는다. ADR 0005의 "빠른 검사(마크다운 표, 줄 구분 문자, 변이 표, 인용 대조)도 따로 둔다"와 ADR 0035는 그대로 참이다.
