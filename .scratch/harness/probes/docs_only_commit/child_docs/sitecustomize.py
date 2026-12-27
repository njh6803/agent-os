"""파이썬이 뜰 때 스스로 가져오는 모듈. `child_docs_reads.py` 가 임시 폴더에 베껴
`PYTHONPATH` 로 물린다.

시험이 띄운 자식 파이썬에도 감사 훅을 달아, 연 문서를 `CHILD_DOCS_OUT` 폴더의 파일(프로세스마다
하나)에 적는다. 어느 시험이 띄웠는지는 pytest 가 넣고 자식이 물려받는 `PYTEST_CURRENT_TEST` 로 안다.

있는지만 물은 것에는 감사 이벤트가 없다. 그래서 `os.stat`(`Path.exists`·`is_file` 이 부른다)과
`os.path` 의 물음 셋을 감싸 따로 적는다.
"""

import importlib.util
import json
import os
import sys
from collections.abc import Callable
from pathlib import Path

_ROOT = Path(os.environ.get("CHILD_DOCS_ROOT", "."))
_OUT = os.environ.get("CHILD_DOCS_OUT")
_CHILD = "PYTEST_CURRENT_TEST" in os.environ


def _install(folder: str) -> None:
    spec = importlib.util.spec_from_file_location(
        "_repo_docs_probe", _ROOT / "tools" / "repo_docs.py"
    )
    if spec is None or spec.loader is None:
        return
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    out = os.path.join(folder, f"{os.getpid()}.jsonl")
    seen: set[tuple[str, str]] = set()

    def note(kind: str, found: str | None) -> None:
        test = os.environ.get("PYTEST_CURRENT_TEST", "").rpartition(" (")[0]
        if found is None or not test or (test, kind + found) in seen:
            return
        seen.add((test, kind + found))
        script = " ".join(sys.argv[:2]) if hasattr(sys, "argv") else ""
        row = {"test": test, "kind": kind, "path": found, "child": _CHILD, "argv": script[:160]}
        with open(out, "a", encoding="utf-8") as file:
            file.write(json.dumps(row, ensure_ascii=False) + "\n")

    def hook(event: str, args: tuple[object, ...]) -> None:
        note("open", module.document_read(_ROOT, event, args))

    def asking(ask: Callable[..., object]) -> Callable[..., object]:
        def wrapped(path: object, *args: object, **options: object) -> object:
            found = module.document_read(_ROOT, "open", (path,))
            if found is None:  # 폴더가 있는지 물은 것
                folder = module.document_read(_ROOT, "os.scandir", (path,))
                found = folder if folder and "." not in folder.rpartition("/")[2][1:] else None
            note("ask", found)
            return ask(path, *args, **options)

        return wrapped

    sys.addaudithook(hook)
    os.stat = asking(os.stat)
    for name in ("exists", "isfile", "isdir"):
        setattr(os.path, name, asking(getattr(os.path, name)))


if _OUT:
    _install(_OUT)
