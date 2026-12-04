"""후보 라이브러리를 설치한 임시 가상환경의 파이썬이 돌리는 사례 실행기. `probe.py` 가 띄운다.

인자는 소비 지점 파일(`consumer_<이름>.py`)의 경로 하나다. 표준 입력으로 사례의 JSON 목록을 받고,
사례마다 그 파일의 `next_runs` 를 불러 결과를 JSON 한 줄로 표준 출력에 낸다. 시작 시각은 사례의
`zone` 으로 `zoneinfo.ZoneInfo` 를 붙이고, `zone` 이 `UTC` 면 `datetime.UTC` 를 붙인다.
시간대를 읽지 못하면 (tzdata 가 없는 윈도) 그 자리에서 예외로 끝나, `probe.py` 가 그 사례들을 측정
아님으로 센다.

줄마다 사례의 `id`, 받은 표현식, 붙인 시작 시각의 UTC 차이(분)를 되돌려 `probe.py` 가 그 사례가
실제로 그 입력으로 돌았는지를 본다. 결과는 `ok`(시각 목록), `bad`(소비 지점이 `BadSchedule` 로 가른
예외), `other`(그 밖의 예외. 소비 지점이 가르지 못한 것) 셋이다. 맨 앞 줄은 환경(파이썬과 설치된
배포판의 판)이다.
"""

from __future__ import annotations

import importlib.util
import io
import json
import sys
from datetime import UTC, datetime, timedelta, tzinfo
from importlib import metadata
from pathlib import Path
from types import ModuleType
from zoneinfo import ZoneInfo


def load(path: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location("consumer", path)
    if spec is None or spec.loader is None:
        raise SystemExit(f"소비 지점을 읽지 못했다: {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def zone_of(name: str) -> tzinfo:
    return UTC if name == "UTC" else ZoneInfo(name)


def minutes(delta: timedelta | None) -> int | None:
    return None if delta is None else int(delta.total_seconds() // 60)


def describe(moment: datetime) -> dict[str, object]:
    return {
        "iso": moment.isoformat(),
        "fold": moment.fold,
        "weekday": moment.isoweekday(),
        "zone": str(moment.tzinfo),
        "offset": minutes(moment.utcoffset()),
    }


def run(module: ModuleType, case: dict[str, object]) -> dict[str, object]:
    expression = str(case["expression"])
    start = datetime.fromisoformat(str(case["start"])).replace(tzinfo=zone_of(str(case["zone"])))
    echo: dict[str, object] = {
        "id": case["id"],
        "expression": expression,
        "start_offset": minutes(start.utcoffset()),
    }
    count = case["count"]
    if not isinstance(count, int):
        raise SystemExit(f"사례 {case['id']} 의 count 가 정수가 아니다")
    try:
        times = module.next_runs(expression, start, count)
    except module.BadSchedule as error:
        return echo | {"status": "bad", "kind": error.kind, "detail": error.detail}
    except Exception as error:  # 소비 지점이 가르지 못한 예외도 결과다
        kind = f"{type(error).__module__}.{type(error).__qualname__}"
        return echo | {"status": "other", "kind": kind, "detail": str(error)}
    return echo | {"status": "ok", "times": [describe(moment) for moment in times]}


def installed() -> dict[str, str]:
    return {dist.metadata["Name"].lower(): dist.version for dist in metadata.distributions()}


def main() -> int:
    # `-I` 로 띄워 `PYTHONUTF8` 이 먹지 않는다. 윈도의 표준 흐름은 cp949 라 UTF-8 로 맞춘다.
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")
    module = load(Path(sys.argv[1]))
    cases = json.loads(sys.stdin.buffer.read().decode("utf-8"))
    print(json.dumps({"env": {"python": sys.version.split()[0], "dists": installed()}}))
    for case in cases:
        print(json.dumps(run(module, case), ensure_ascii=False), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
