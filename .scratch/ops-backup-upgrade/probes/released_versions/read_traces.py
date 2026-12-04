"""트레이스 파일이 든 폴더를 지금 저장소의 JSONL 어댑터로 읽는다. probe.sh 가 부르는 도우미다.

쓰는 법: uv run python .scratch/ops-backup-upgrade/probes/released_versions/read_traces.py <폴더>

폴더 안의 `<run_id>.jsonl` 마다 단건 읽기(`JsonlTrace.read`)와 목록(`JsonlTrace.list`)을 부르고
줄 하나씩 찍는다. 판정은 probe.sh 가 한다.

- `read <run_id> schema=<헤더의 형식> events=<종류,…> unknown=<모르는 이벤트 수>`
- `read-error <run_id> <예외 종류>`: 단건 읽기가 던졌다(문구는 싣지 않는다)
- `list <run_id> <행의 클래스 이름> <상태>`: 목록의 행. 읽지 못한 파일은 표지 클래스로 나온다
- `keys <run_id> <줄 번호> <이벤트 종류> <키,…>`: 파일의 줄마다 JSON 의 키(값은 싣지 않는다).
  같은 형식 번호 안에서 판마다 줄의 모양이 갈리는지 본다
"""

import json
import sys
from pathlib import Path

from agent_os.adapters.jsonl import JsonlTrace
from agent_os.core.ports import UnknownEvent
from agent_os.sdk import RunId


def print_keys(run_id: RunId, path: Path) -> None:
    """줄마다 JSON 의 키를 찍는다. 이 관찰이 실패해도 어댑터의 읽기(main)는 이어서 돈다."""
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeDecodeError) as error:
        print(f"keys {run_id} - unreadable {type(error).__name__}")
        return
    for number, line in enumerate(lines, start=1):
        try:
            fields = json.loads(line)
        except json.JSONDecodeError:
            print(f"keys {run_id} {number} unparsable -")
            continue
        if not isinstance(fields, dict):
            print(f"keys {run_id} {number} not-an-object -")
            continue
        kind = fields.get("type", "header")
        print(f"keys {run_id} {number} {kind} {','.join(sorted(fields))}")


def main() -> None:
    directory = Path(sys.argv[1])
    store = JsonlTrace(directory)
    for path in sorted(directory.glob("*.jsonl")):
        run_id = RunId(path.stem)
        print_keys(run_id, path)
        try:
            trace = store.read(run_id)
        except Exception as error:  # noqa: BLE001 - 무엇이 났는지만 찍는다
            print(f"read-error {run_id} {type(error).__name__}")
            continue
        if trace is None:
            print(f"read-error {run_id} None")
            continue
        kinds = ",".join(
            "unknown" if isinstance(event, UnknownEvent) else event.type for event in trace.events
        )
        unknown = sum(isinstance(event, UnknownEvent) for event in trace.events)
        print(f"read {run_id} schema={trace.schema_version} events={kinds} unknown={unknown}")
    for row in store.list(limit=200):
        status = getattr(row, "status", "-")
        print(f"list {row.run_id} {type(row).__name__} {status}")


main()
