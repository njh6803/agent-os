# 2026-12-10 (11:35) Agent OS 쪽 복원 명령의 같은 틈 티켓 (ops-backup-upgrade 16)

브랜치 `docs/agent-os-restore-same-gaps`, 워크트리 `.claude/worktrees/05-widget-restore-command-45c2a5`(이전 브랜치가 병합돼 같은 워크트리에서 `origin/dev`로 새 브랜치를 땄다). 모델 Sonnet 5.5. 티켓을 쓰는 PR이라 면제 PR이고 코드를 고치지 않는다.

## 사용자 프롬프트

> 사용자: Agent OS 쪽 같은 틈 티켓 만들어줘

앞 대화에서 이 세션이 위젯 쪽 복원 명령(05, PR #703)을 병합하며 최종 보고의 "남긴 일"에 적은 것이 바탕이다. 사용자가 그 일을 티켓으로 만들라고 했다.

## 만든 것

`.scratch/ops-backup-upgrade/issues/16-agent-os-restore-same-gaps.md`를 `ready-for-agent`로 썼다. 번호 16은 `origin/dev`의 티켓 목록과 `tools/sibling_overlap.py`(번호 겹침 없음)로 비어 있음을 봤다. 막는 티켓은 04와 05이고 둘 다 병합됐다. 전체 계획 표(`tools/plan_table.py`)는 돌렸고 바뀐 것이 없었다. 기능 계획의 끝 줄은 건드리지 않는다. 기능이 아직 done이 아니다.

## 티켓이 든 것

위젯 쪽에서 고친 틈 여섯과 시험 정리 하나가 Agent OS 쪽에도 있는지 `src/agent_os/adapters/backups.py`, `src/agent_os/http/backups.py`, `tests/test_backup_restore_command.py`를 읽어 봤다. 근거의 종류는 **코드를 읽은 것**이다. Agent OS 쪽에서 재현하지는 않았다. 그래서 티켓이 구현 세션에게 고치기 전에 실패하는 시험부터 쓰라고 시킨다.

- 틈 1 `_tail`이 자른 뒤 데이터 줄을 거른다(`adapters/backups.py:678`, `http/backups.py:661·676`)
- 틈 2 제품 판 숫자의 길이 상한이 없다(`http/backups.py:807·818`)
- 틈 3 `verify_dump`·`restore_database`가 `_MissingMember`를 잡지 않는다. 같은 파일의 `verify_bundle`과 `restore_folder`는 잡는다(`adapters/backups.py:393·454`와 `407·469`)
- 틈 4 `_tool_environment`가 `AGENT_OS_DATABASE_URL`만 뺀다(`adapters/backups.py:636`)
- 틈 5 `inspect`의 `path.is_file()`이 감싸여 있지 않다(`adapters/backups.py:375`)
- 틈 6 `_tail_of(restore_errors) + _tail_of(psql_errors)`가 줄바꿈 없이 이어진다(`adapters/backups.py:511`)
- 시험 정리: `kill -9` 시험의 `finally`가 이미 `SIGKILL`로 죽인 sleeper에 `SIGTERM`을 다시 보낸다(`tests/test_backup_restore_command.py:767·773`)

## 봇 리뷰 첫 회차

CodeRabbit이 Minor 하나를 냈고 코드와 대 보니 맞아서 고쳤다. 티켓의 틈 2가 위젯 쪽의 "숫자를 9자리까지만 받는다"를 그대로 처방했는데, 판 내기 도구의 판 꼴(`tools/release.py:90`의 `_VERSION`)은 숫자 길이에 상한이 없다(코드를 읽었다). 이 빌드의 판이 상한을 넘으면 `compare_product`가 `NOT_NEWER`를 돌려 더 새 백업의 복원 거절이 풀린다. 그래서 티켓을 두 곳 고쳤다. 처방을 "상한을 두지 않는다(숫자를 글자로 견준다)이거나, 상한을 두면 판 내기 도구의 판을 막지 않는 까닭을 적는다"로 바꿨고, 05가 위젯 쪽에 둔 9자리 상한(`{1,9}`)도 이 티켓이 같이 고치게 했다. 위젯 쪽 상한은 05에서 이 세션이 고른 것이라, 그 결함은 병합된 05의 것이다. `claude-review`는 지적이 없었다.

## 이 세션이 고른 것

- 틈 1은 거르는 규칙의 자리를 티켓이 정하지 않고 구현 세션에 맡겼다. 어댑터가 `agent_os.http`를 import하지 못해(원칙 IV) 위젯 쪽의 "`_tail` 안에서 거른다"를 그대로 옮길 수 없고, 사본이 생기는 길을 막는 것만 제약으로 적었다.
- `_spawn`의 문자열 비교와 `_skim`의 출력 인자는 두 사본을 함께 바꿔야 해서 범위 밖으로 뺐다(PR #703 둘째 회차에서 보류한 것과 같은 이유).
- 배포 이미지의 `\restrict` 확인도 범위 밖이다. 이미지를 띄워야 알 수 있다.
- 검증 줄에 `-m llm`과 로컬 모델 시험을 넣었다. 고칠 자리가 `src/agent_os/adapters/`라 병합 조건 범위에 든다(티켓 04와 같다).

## 회고

후보를 새로 올리지 않는다. 한 가지만 적어 둔다. 같은 사본이 둘인 코드에서 한쪽만 고치면 다른 쪽의 같은 틈이 티켓으로 남아야 한다. 이번에는 병합 직후 사용자가 요청해 티켓을 썼지만, 05의 PR을 열 때 "남긴 위험"에만 적고 티켓을 함께 쓰지는 않았다.

## 다음

티켓 16을 하는 세션은 `feature/16-agent-os-restore-same-gaps` 브랜치를 따고 첫 편집에서 상태를 `in-progress`로 바꾼다.
