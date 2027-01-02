# pause-index-mutation-table: 일시정지 자리 변이 표의 썩은 원문을 지금 코드에 맞춘다

**What to build:** `.scratch/web-admin/probes/pause_index_mutations.toml`의 변이 11개 가운데 8개의 원문(`old`)이 지금 코드에 없어 `tools/mutate.py`가 적용하지 못한다. 변이마다 원문을 지금 코드에 맞추고, 겨눌 자리가 없어진 변이는 까닭을 머리 주석에 적고 뺀다. 고친 표를 돌려 모두 기대대로인지 확인한다. 선례는 대기열 항목 437이다.

겨눌 자리가 없어진 변이는 없었다. 코드가 옮겨 갔을 뿐이라 여덟 모두 같은 뜻으로 옮겼다. core의 다섯은 `_read_paused`와 `resume()`으로, 채널의 셋은 `channel/http/bodies.py`로 갔다. pre-commit의 `check-mutations`(`tools/mutate.py --staged`)가 새로 고친 변이에 표지(`expect_output`)를 요구해, 변이를 넣어 본 실패 출력에서 골라 여덟에 더했다.

**대기열:** 437

**Status:** done

## 수용 기준

- [x] `uv run python tools/mutate.py --check .scratch/web-admin/probes/pause_index_mutations.toml`이 원문을 모두 찾는다
- [x] 뺀 변이가 있으면 머리 주석이 까닭을 적는다(뺀 변이가 없다)
- [x] `uv run python tools/mutate.py .scratch/web-admin/probes/pause_index_mutations.toml`이 모든 변이를 기대대로라고 낸다
- [x] 검증 명령이 모두 초록이다(커밋 직전의 pre-commit이 갈음하는 것은 그 결과로 갈음한다)
