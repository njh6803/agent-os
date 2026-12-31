# probe-measured-mark-hook: 저장소 프로브가 조건 없이 measured 표지를 적으면 훅이 짚는다

**What to build:** `tools/hook_scratch_probe_rule.py`는 저장소의 파이썬 프로브(`.scratch/**/probes/*.py`)를 Write·Edit한 뒤 `Rounds`를 쓴 흔적이 없으면 짚는다(대기열 430). 그런데 `Rounds`를 쓰면서도 `current.mark(measured=True, …)`를 아무 조건 없이 부르면, 재려는 상황이 나지 않은 회차도 "측정"으로 세어진다. release-image의 netns 프로브가 그랬다. 배치를 띄우는 `up`이 실패해 배치가 서지 않은 회차도 측정으로 셀 수 있었고, 셀프 리뷰 두 축이 놓친 것을 PR 직전 CodeRabbit CLI가 잡았다. 이 티켓은 같은 훅이 그런 자리를 줄 번호와 함께 짚게 한다. 막지 않는다.

**대기열:** probe-round-marked-measured-unconditionally

**Status:** done

## 판정의 꼴

파일 글을 파이썬 `ast`로 풀어 본다. 글자만 보면 표지를 본 갈래 안에서 부른 것과 가르지 못한다.

- **회차 블록**은 `with … as X:`의 몸통이다. `X.mark(measured=True, …)`가 문장 하나로 선 자리만 본다. `with`가 붙인 이름을 보므로 `rounds.round`를 감싼 도우미(`with case(…) as current:`)도 본다. netns 프로브가 그 꼴이다.
- **조건을 거친 것**으로 보아 넘기는 것: `if`·`match`·`except`의 갈래와 `try`의 `else` 안, `break`·`return`이 몸통에 든 루프의 `else` 안, 조건식(`… if 표지 else …`), 앞선 문장 안에 `return`·`continue`·`break`로 빠지는 갈래가 있는 것.
- **단언을 거친 것**으로 보아 넘기는 것: 블록 어디에든 `assert`나 `raise`가 있는 것. `Rounds`는 예외로 끝난 회차를 `mark`를 부른 뒤라도 측정 아님으로 센다(`tools/probe_kit.py`의 `Rounds.round`를 읽었다).
- **표지**는 세션·에이전트·파일마다 한 번이다. 세션마다 한 번이면, 거짓 양성인 파일의 알림이 다음 파일의 진짜 자리를 삼킨다.
- `Rounds` 흔적이 없는 프로브는 앞의 `Rounds` 알림만 낸다. 그 알림이 같은 첫 항목을 짚는다. 그 알림은 세션·에이전트마다 한 번이라, 이미 낸 세션에서는 이 자리를 짚지 않는다(지금 저장소에 `probe_kit` 낱말 없이 `.mark(`를 쓰는 프로브는 없다).

## 지금 저장소의 프로브

2026-12-29에 `unguarded_mark_lines`를 저장소의 파이썬 프로브 403개 가운데 `Rounds` 흔적이 있는 80개에 손으로 돌려 봤다. 5개 파일 14곳에 알림이 났다(`admin-login/probes/port_shape_async/run.py` 6곳, `deploy-package/probes/join_shape/probe.py` 4곳, `proxy_cookie_log/probe.py` 2곳, `model-plugin/probes/manifest_fields.py` 1곳, `ops-backup-upgrade/probes/cron_library/probe.py` 1곳). 14곳은 표지를 감싼 갈래도 블록의 `assert`·`raise`도 없다고 함수가 판정한 줄이고, 줄마다 앞 세 줄을 손으로 열어 봤다. 앞선 도우미 호출이 끝나야 닿는 자리와, 값을 블록 밖에서 구해 블록 안에 앞선 호출이 없는 자리(`port_shape_async/run.py`의 1058·1171행)가 섞여 있고, 도우미가 실패할 때 예외를 던지는지는 확인하지 않았다. 지난 프로브는 기록이고 이 알림은 막지 않아 고치지 않는다.

```
uv run python -c "import pathlib; from tools.hook_scratch_probe_rule import unguarded_mark_lines, uses_rounds; files=[p for p in pathlib.Path('.scratch').rglob('*.py') if 'probes' in p.parts]; hits={p.as_posix(): unguarded_mark_lines(p.read_text(encoding='utf-8')) for p in files if uses_rounds(p.read_text(encoding='utf-8'))}; print(len(files), len(hits), {k: v for k, v in hits.items() if v})"
```

## 수용 기준

- [x] 저장소 프로브의 조건 없는 `mark(measured=True`를 Write·Edit 뒤에 줄 번호와 함께 짚고, `.claude/rules/probes.md` 첫 항목(표지를 `measured`에 건다)을 가리킨다. 막지 않는다
- [x] 위 "판정의 꼴"의 넘기는 것마다 시험이 하나씩 있고, netns 프로브의 꼴(`case(…)` 도우미 안)을 짚는 시험이 있다
- [x] 독스트링의 못 보는 것마다 시험이 있다
- [x] `tools/hook_payloads.toml`에 발동 하나와 침묵 하나를 더하고 `tools/run_hooks.py`가 초록이다
- [x] 변이 표(`.scratch/harness/probes/scratch_probe_rule_hook_mutations.toml`)에 새 판정을 깨는 변이를 더하고 `tools/mutate.py`가 기대대로다
- [x] `.claude/rules/probes.md`와 `.claude/rules/tools.md`의 이 훅 설명을 맞추고, 대기열 항목을 닫는다
