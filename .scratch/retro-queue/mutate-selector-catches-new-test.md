# mutate-selector-catches-new-test: 새 시험의 이름이 다른 변이 표가 `-k`로 고르는 말을 품어, 그 표의 변이 둘이 겨냥한 시험이 아니라 새 시험에서 먼저 빨개졌고 표를 돌린 뒤에야 알았다

**상태:** 열림
**어디로:** `tools/mutate.py`의 `--check`: 사례를 고르는 인자(pytest `-k`, vitest `-t`)의 말이 `tests` 파일에서 시험 함수 둘 이상에 맞으면 알린다(막지 않는다. 일부러 여럿을 고르는 표가 있다). 더하는 검사라 다섯 번째에 반영한다
**승인:** 자체 승인 2026-12-24, 1회차, 일지 2026-12-24-0729-split-esc-only-when-menu-opened.md. ADR 불필요

`tests/tools/test_open_session.py`에 `split` 시험을 더하자, `open_session_unread_mutations.toml`의 `-k 닫힌_것을_확인하지`가 새 시험까지 골랐다. `mutate.py`는 첫 실패에서 멈추므로 1번과 9번이 새 시험의 단언에서 끝났고, 표지가 없다고 알려 드러났다. 네 변이의 고르는 말을 좁혀 다시 돌렸다. 만료된 `0491`은 고르는 말에 맞는 사례가 사라진 반대쪽 일이고, 고칠 자리가 같다.
