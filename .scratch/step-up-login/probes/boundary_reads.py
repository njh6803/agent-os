"""대화를 넘겨받은 첫 실행을 거슬러 읽기가 늘 읽는지, 읽지 않을 때 어느 기록 규칙이 견디는지.

ADR 0060 은 넘겨받은 주체를 "그렇게 이은 첫 실행"(아래에서는 경계)의 시작 이벤트에 적고, 거슬러 읽다
주체가 다른 실행을 만나도 경계가 그 주체를 적어 두었으면 손상이 아니라고 정했다. 그 판정은 읽는 쪽이
경계를 읽었어야 선다. 바로가기를 따라가는 읽기(`_follow`)는 다른 에이전트의 실행을 읽지 않으므로,
에이전트가 여럿인 대화에서 경계를 읽지 않고 그 앞의 익명 실행에 닿을 수 있는지를 잰다.

읽는 코드는 지금의 `gather_continued`(이어 가기를 시작할 때)와 `resumed_conversation`(재개할 때)
그대로이고 저장은 실제 JSONL 어댑터다. 읽은 실행 식별자를 차례대로 쌓기만 더했다. 새 실행의 지도도
제품 함수 `shortcuts_after` 가 짓는다.

**전수.** 대화 하나는 끝난 실행들과 그 뒤에 서는 새 실행 하나다. 넷을 짓고, 지도(바로가기)가 있는
대화와 지도가 없는 옛 대화(앞 실행을 하나씩 읽는다, `_walk`)로 두 번 돈다.

- 에이전트 하나, 에이전트 여럿: 끝난 실행 1~5개를 에이전트 셋의 모든 차례로 짓고 새 실행의 에이전트
  셋을 곱한다.
- 요약: 같은 대화에 대화 요약 하나를 넣는다. 새 실행의 에이전트가 처리한 실행이나 재개하는 새 실행
  자신이 요약을 들고, 그 앞에서 그 에이전트가 처리한 실행 하나까지 접었다. 짝을 모두 곱한다. 새 실행
  자신이 든 요약은 시작할 때의 읽기 뒤에 생기므로 재개만 잰다.
- 상한을 넘음: 그 에이전트의 실행이 읽기 상한(`READ_CAP`)보다 많다. 에이전트가 하나인 것과 둘이
  번갈아 서는 것이다.

대화마다 경계가 설 수 있는 모든 자리(둘째 실행부터 새 실행 자신까지)를 곱한다. 지금 코드는 주체가
갈리면 멈추므로 저장에는 모두 같은 주체를 적어 읽기를 끝까지 보내고, 읽은 차례에 참 주체(경계 앞은
익명, 경계부터 로그인)를 입혀 두 규칙이 멀쩡한 대화를 손상으로 읽는 수를 센다. 저장과 읽기는 경계의
자리와 무관하므로 대화마다 한 번만 하고, 판정은 자리마다 한다. 그래서 지은 대화의 수와 제품 코드로
읽은 횟수를 판정한 횟수와 따로 찍는다.

- 규칙 1: 경계만 넘겨받은 주체를 적는다(ADR 0060 의 문장). 읽는 쪽은 주체가 다른 실행을 만나면 그때
  까지 읽은 실행 가운데 하나가 그 주체를 적었는지 본다.
- 규칙 2: 경계 뒤의 실행도 앞 실행의 칸을 이어받아 적는다. 읽는 쪽은 읽은 실행을 바로 앞서 읽은(더
  새로운) 실행과 견준다. 주체가 같으면 칸도 같아야 하고, 주체가 다르면 더 새로운 실행의 칸에 적힌
  주체이고 자기 칸은 비어 있어야 한다.

어느 쪽이든 맨 처음 견주는 것은 새 실행이 적는(재개면 적어 둔) 주체와 칸이다.

**읽은 실행이 없는 것.** 재개하는 에이전트가 이 대화에서 처리한 실행이 없거나 모두 요약에 들었으면
읽기가 앞 실행을 하나도 읽지 않는다. 견줄 것이 없어 두 규칙 모두 손상으로 볼 수 없고 음성 대조도 할
수 없다. 그래서 판정하지 않고 표의 칸 하나에 따로 센다.

**실물.** 저장에 참 주체를 적은 대화를 지금 코드로 읽는다. 시작과 재개마다 둘이다. 하나는 전수에서
규칙 1이 가장 먼저 잘못 읽은 대화이고, 하나는 에이전트가 하나인 같은 길이의 대화다. 지금 코드는
넘겨받기를 모르므로 넷 다 "다른 주체의 실행이다"로 끝나야 한다. 가르는 것은 그때까지 읽은 실행에
경계가 들었는지다.

측정의 표지는 넷이다. 읽기가 모은 교환의 수가 기대와 같다(고리를 끝까지, 요약이 있으면 요약에 든
마지막 실행까지 갔다. 읽은 실행이 없는 것의 표지는 이것 하나다). 상한을 넘는 대화는 읽은
트레이스의 수가 읽기 상한이다(상한이 멈췄다). 판정할 때마다 음성 대조로 읽은 실행 하나의 주체를
셋째 사람으로 바꾸면 두 규칙 모두, 칸을 셋째 사람으로 바꾸면 규칙 2가 손상으로 본다(무엇이든
받아들이는 판정이 아니다). 실물의 회차는 그 문구로 끝난다.

못 보는 것: 규칙 2 로 쓰고 읽는 제품 코드(아직 없다. 판정은 이 파일의 함수이고, 제품 코드는 그것을
짓는 티켓의 시험이 본다). 요약이 둘 이상인 대화(어디서 멈출지는 가장 가까운 요약 하나가 정한다.
`_follow` 와 `_walk` 를 읽었다). 실행이 여섯 이상인 대화의 모든 차례(상한을 넘는 둘만 있다).

    PYTHONUTF8=1 uv run python .scratch/step-up-login/probes/boundary_reads.py
"""

from __future__ import annotations

import itertools
import sys
import tempfile
from collections import Counter
from collections.abc import Callable, Iterable, Iterator, Mapping, Sequence
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime, timedelta
from enum import Enum
from functools import partial
from pathlib import Path
from typing import NamedTuple

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import Rounds  # noqa: E402

from agent_os.adapters.jsonl import JsonlTrace  # noqa: E402
from agent_os.core.continuation import (  # noqa: E402
    READ_CAP,
    Link,
    gather_continued,
    link_of,
    read_link,
    resumed_conversation,
    shortcuts_after,
)
from agent_os.core.ports import PluginError, Trace  # noqa: E402
from agent_os.sdk import (  # noqa: E402
    AgentName,
    ConversationSummarized,
    Principal,
    RunFinished,
    RunId,
    RunPaused,
    RunStarted,
)

AGENTS = (AgentName("alpha"), AgentName("bravo"), AgentName("charlie"))
LONGEST = 5
PAST_CAP = READ_CAP + 5

SAME = Principal("https://shop.example|same")
ANON = Principal("https://shop.example|anon-1")
LOGIN = Principal("https://shop.example|kim")
OTHER = Principal("https://shop.example|park")

START = datetime(2026, 12, 28, 9, 0, tzinfo=UTC)
FOREIGN = "다른 주체의 실행이다"


class Route(Enum):
    """읽기가 앞 실행을 찾아가는 길. 값은 표에 쓰는 이름이다."""

    SHORTCUTS = "지도"
    PREVIOUS = "옛 대화"


class Recording(Enum):
    """넘겨받은 주체를 적는 실행."""

    BOUNDARY = "경계만"
    INHERITED = "경계와 그 뒤의 실행 모두"


WHENS = ("시작", "재개")
SHAPES = ("에이전트 하나", "에이전트 여럿", "요약", "상한을 넘음")
KINDS = tuple(f"{route.value}, {shape}" for route in Route for shape in SHAPES)

Reads = Mapping[str, tuple[int, ...]]
"""때(시작, 재개)마다 읽은 실행의 자리. 읽은 차례 그대로다."""


# --- 대화 -------------------------------------------------------------------------------


class RecordingTrace(JsonlTrace):
    """실제 어댑터에 읽은 실행 식별자를 차례대로 쌓기만 더한 것."""

    def __init__(self, root: Path) -> None:
        super().__init__(root)
        self.reads: list[RunId] = []

    def read(self, run_id: RunId) -> Trace | None:
        self.reads.append(run_id)
        return super().read(run_id)


@dataclass(frozen=True)
class Fold:
    """대화 요약 하나. `at` 자리의 실행이 들고 `covered` 자리의 실행까지 접었다."""

    at: int
    covered: int


@dataclass(frozen=True)
class Chain:
    """저장에 쓰는 대화. 끝난 실행들의 에이전트, 새 실행의 에이전트, 앞 실행을 찾아가는 길, 요약."""

    agents: tuple[AgentName, ...]
    newcomer: AgentName
    route: Route = Route.SHORTCUTS
    fold: Fold | None = None

    @property
    def size(self) -> int:
        return len(self.agents)

    @property
    def past_cap(self) -> bool:
        return self.size > LONGEST

    @property
    def lone(self) -> bool:
        """에이전트가 하나뿐인 대화인지."""
        return len({*self.agents, self.newcomer}) == 1

    @property
    def kind(self) -> str:
        if self.past_cap:
            shape = "상한을 넘음"
        elif self.fold is not None:
            shape = "요약"
        else:
            shape = f"에이전트 {'하나' if self.lone else '여럿'}"
        return f"{self.route.value}, {shape}"

    def agent(self, index: int) -> AgentName:
        return self.newcomer if index == self.size else self.agents[index]

    def expected_exchanges(self) -> int:
        """요약에 들지 않은, 새 실행의 에이전트가 처리한 실행의 수."""
        first = 0 if self.fold is None else self.fold.covered + 1
        return self.agents[first:].count(self.newcomer)


class Written(NamedTuple):
    """실행 하나가 시작 이벤트에 적은 주체와 넘겨받은 주체."""

    principal: Principal
    taken_over: Principal | None


@dataclass(frozen=True)
class Takeover:
    """경계의 자리를 정한 대화. 자리가 실행 수와 같으면 새 실행 자신이 경계다."""

    chain: Chain
    boundary: int

    def principal(self, index: int) -> Principal:
        return ANON if index < self.boundary else LOGIN

    def written(self, index: int, recording: Recording) -> Written:
        after = index > self.boundary and recording is Recording.INHERITED
        return Written(self.principal(index), ANON if index == self.boundary or after else None)

    def picture(self) -> str:
        chain = self.chain
        if chain.past_cap:
            return f"{chain.kind}, 실행 {chain.size}개, 경계 {self.boundary + 1}번째"
        runs = [
            f"{agent}/{'익명' if index < self.boundary else '로그인'}"
            for index, agent in enumerate(chain.agents)
        ]
        folded = ""
        if chain.fold is not None:
            at, covered = chain.fold.at + 1, chain.fold.covered + 1
            folded = f" ({at}번째가 {covered}번째까지 요약)"
        return f"{' → '.join(runs)} → [새 실행 {chain.newcomer}/로그인]{folded}"


@dataclass(frozen=True)
class Reading:
    """대화 하나를 한 번 읽은 것. `reads` 는 읽은 실행의 자리이고 읽은 차례 그대로다."""

    case: Takeover
    reads: tuple[int, ...]

    @property
    def crossed(self) -> bool:
        """경계 앞의 익명 실행까지 읽었는지."""
        return any(index < self.case.boundary for index in self.reads)

    def written(self, recording: Recording) -> tuple[Written, list[Written]]:
        """새 실행이 적는 것과, 읽은 차례대로 실행마다 적힌 것."""
        newest = self.case.written(self.case.chain.size, recording)
        return newest, [self.case.written(index, recording) for index in self.reads]


def chains() -> Iterator[Chain]:
    alpha, bravo, _ = AGENTS
    for route in Route:
        for size in range(1, LONGEST + 1):
            for agents in itertools.product(AGENTS, repeat=size):
                for newcomer in AGENTS:
                    plain = Chain(agents=agents, newcomer=newcomer, route=route)
                    yield plain
                    yield from (replace(plain, fold=fold) for fold in _folds(plain))
        yield Chain(agents=(alpha,) * PAST_CAP, newcomer=alpha, route=route)
        yield Chain(agents=(alpha, bravo) * PAST_CAP, newcomer=alpha, route=route)


def _folds(chain: Chain) -> Iterator[Fold]:
    """새 실행의 에이전트가 든 요약의 모든 짝. 다른 에이전트의 요약은 읽기가 보지 않는다."""
    own = [index for index in range(chain.size + 1) if chain.agent(index) == chain.newcomer]
    for covered, at in itertools.combinations(own, 2):
        yield Fold(at=at, covered=covered)


# --- 두 규칙 ----------------------------------------------------------------------------


def _boundary_only(newest: Written, read: Iterable[Written]) -> bool:
    """규칙 1 로 읽어 손상인지."""
    allowed, recorded = newest
    for principal, taken_over in read:
        if principal == allowed:
            recorded = recorded or taken_over
        elif recorded is not None and principal == recorded:
            allowed, recorded = recorded, None
        else:
            return True
    return False


def _inherited(newest: Written, read: Iterable[Written]) -> bool:
    """규칙 2 로 읽어 손상인지. 명세의 "넘겨받은 주체를 이어받아 적는다"가 정한 읽는 규칙이다."""
    newer = newest
    for older in read:
        if older.principal == newer.principal:
            sound = older.taken_over == newer.taken_over
        else:
            sound = older.principal == newer.taken_over and older.taken_over is None
        if not sound:
            return True
        newer = older
    return False


@dataclass(frozen=True)
class Rule:
    name: str
    recording: Recording
    judge: Callable[[Written, Iterable[Written]], bool]

    def misreads(self, reading: Reading) -> bool:
        newest, older = reading.written(self.recording)
        return self.judge(newest, older)

    def catches_forgeries(self, reading: Reading) -> bool:
        """음성 대조. 읽은 실행마다 하나씩 셋째 사람을 적어 넣으면 모두 손상으로 보는지. 읽은 실행이
        없으면 적어 넣을 곳이 없으므로 부르는 쪽이 거른다."""
        newest, older = reading.written(self.recording)
        for position, true in enumerate(older):
            forged = [true._replace(principal=OTHER)]
            if self.recording is Recording.INHERITED:
                forged.append(true._replace(taken_over=OTHER))
            for written in forged:
                older[position] = written
                if not self.judge(newest, older):
                    return False
            older[position] = true
        return True


RULES = (
    Rule("규칙 1", Recording.BOUNDARY, _boundary_only),
    Rule("규칙 2", Recording.INHERITED, _inherited),
)


# --- 저장과 읽기 ------------------------------------------------------------------------


def run_id_of(index: int) -> RunId:
    return RunId(f"run-{index}")


def write_run(store: JsonlTrace, chain: Chain, index: int, principal: Principal) -> None:
    """그 자리의 실행 하나를 쓴다. 끝난 실행의 다음 자리는 새 실행이고 멈춘 채로 쓴다."""
    run_id, ts = run_id_of(index), START + timedelta(minutes=index)
    store.write(
        RunStarted(
            run_id=run_id,
            ts=ts,
            agent=chain.agent(index),
            request=f"질문 {index}",
            principal=principal,
            previous_run=None if index == 0 else run_id_of(index - 1),
            shortcuts=_next_map(store, index) if chain.route is Route.SHORTCUTS else None,
        )
    )
    if chain.fold is not None and chain.fold.at == index:
        store.write(
            ConversationSummarized(
                run_id=run_id,
                ts=ts,
                summary="요약",
                last_covered_run=run_id_of(chain.fold.covered),
                model="fake",
                input_tokens=1,
                output_tokens=1,
            )
        )
    if index == chain.size:
        store.write(RunPaused(run_id=run_id, ts=ts, tool="add", args={}))
    else:
        store.write(RunFinished(run_id=run_id, ts=ts, output=f"답 {index}"))


def _next_map(store: JsonlTrace, index: int) -> Mapping[AgentName, RunId]:
    """앞 실행을 읽어 제품 함수로 짓는 지도."""
    if index == 0:
        return {}
    link = read_link(store, run_id_of(index - 1))
    assert link is not None
    shortcuts = shortcuts_after(link)
    assert shortcuts is not None
    return shortcuts


def starting_reads(store: RecordingTrace, chain: Chain) -> tuple[int, ...]:
    """이어 가기를 시작할 때 읽는 실행들."""
    store.reads.clear()
    continued = gather_continued(store, run_id_of(chain.size - 1), chain.newcomer, SAME)
    return _checked(chain, store, len(continued.gathered.conversation().exchanges))


def resuming_reads(store: RecordingTrace, chain: Chain) -> tuple[int, ...]:
    """그 새 실행이 멈췄다가 재개될 때 자기 트레이스 말고 읽는 실행들."""
    own = paused_newcomer(store, chain, SAME)
    return _checked(chain, store, len(resumed_conversation(store, own).exchanges))


def paused_newcomer(store: RecordingTrace, chain: Chain, principal: Principal) -> Link:
    """새 실행을 멈춘 채로 쓰고 읽는다. 쌓인 읽기를 비워 그 뒤의 읽기만 남긴다."""
    write_run(store, chain, chain.size, principal)
    own_id = run_id_of(chain.size)
    stored = store.read(own_id)
    assert stored is not None
    store.reads.clear()
    return link_of(stored, own_id)


def _checked(chain: Chain, store: RecordingTrace, exchanges: int) -> tuple[int, ...]:
    """읽기가 갈 데까지 갔다는 표지. 어긋나면 그 회차는 측정이 아니다."""
    reads = _indexes(store.reads)
    if chain.past_cap:
        if len(reads) != READ_CAP:
            raise AssertionError(f"읽은 트레이스 {len(reads)}개, 기대 {READ_CAP}개")
    elif exchanges != chain.expected_exchanges():
        raise AssertionError(f"교환 {exchanges}개, 기대 {chain.expected_exchanges()}개")
    return reads


def _indexes(reads: Sequence[RunId]) -> tuple[int, ...]:
    return tuple(int(run_id.removeprefix("run-")) for run_id in reads)


def measure(chain: Chain) -> Reads:
    with tempfile.TemporaryDirectory() as folder:
        store = RecordingTrace(Path(folder))
        for index in range(chain.size):
            write_run(store, chain, index, SAME)
        reads: dict[str, tuple[int, ...]] = {}
        if chain.fold is None or chain.fold.at < chain.size:
            reads["시작"] = starting_reads(store, chain)
        reads["재개"] = resuming_reads(store, chain)
        return reads


# --- 회차 -------------------------------------------------------------------------------


@dataclass
class Tally:
    """줄(때와 대화의 갈래)마다의 수. 멀쩡한 대화 가운데 읽은 실행이 없는 것은 따로 세고, 나머지를
    판정한다. `built` 와 `read` 는 경계의 자리를 곱하기 전의 수다."""

    built: int = 0
    read: int = 0
    sound: Counter[str] = field(default_factory=Counter[str])
    unread: Counter[str] = field(default_factory=Counter[str])
    crossed: Counter[str] = field(default_factory=Counter[str])
    misread: Counter[str] = field(default_factory=Counter[str])
    lone_misread: Counter[str] = field(default_factory=Counter[str])
    example: dict[str, Reading] = field(default_factory=dict[str, Reading])

    def add(self, when: str, reading: Reading) -> None:
        row = f"{when}, {reading.case.chain.kind}"
        self.sound[row] += 1
        if not reading.reads:
            self.unread[row] += 1
            return
        self.crossed[row] += reading.crossed
        for rule in RULES:
            if rule.misreads(reading):
                self.misread[f"{row}, {rule.name}"] += 1
                self.lone_misread[rule.name] += reading.case.chain.lone
                self.example.setdefault(f"{when}, {rule.name}", reading)

    def report(self) -> str:
        lines = [
            "| 때와 대화 | 멀쩡한 대화 | 읽은 실행이 없는 것 | 익명 실행까지 읽는 것 "
            "| 규칙 1이 손상으로 읽음 | 규칙 2가 손상으로 읽음 |",
            "|---|---|---|---|---|---|",
        ]
        for when, kind in itertools.product(WHENS, KINDS):
            row = f"{when}, {kind}"
            counts = [self.sound[row], self.unread[row], self.crossed[row]]
            counts += [self.misread[f"{row}, {rule.name}"] for rule in RULES]
            lines.append(f"| {row} | {' | '.join(f'{count:,}' for count in counts)} |")
        lines.append(f"지은 대화 {self.built:,}개, 제품 코드로 읽은 것 {self.read:,}번")
        unread = self.unread.total()
        judged = self.sound.total() - unread
        lines.append(f"판정한 것 {judged:,}번, 읽은 실행이 없어 판정하지 않은 것 {unread:,}번")
        for rule in RULES:
            misread = sum(self.misread[f"{row}, {rule.name}"] for row in self.sound)
            lines.append(
                f"{rule.name}: 판정한 것 가운데 손상으로 읽은 것 {misread:,}번, 그 가운데 "
                f"에이전트가 하나뿐인 대화 {self.lone_misread[rule.name]:,}번"
            )
        for name, reading in self.example.items():
            lines.append(
                f"가장 먼저 걸린 예({name}): {reading.case.picture()} "
                f"/ 경계 {reading.case.boundary + 1}번째 / 읽은 차례 {_shown(reading.reads)}"
            )
        return "\n".join(lines)


def _shown(reads: Sequence[int]) -> str:
    return ", ".join(f"{index + 1}번째" for index in reads)


def enumerate_chains(rounds: Rounds, tally: Tally) -> None:
    """읽는 실행은 경계의 자리와 무관하므로 저장은 대화마다 한 번만 쓴다."""
    for chain in chains():
        found: Reads | None = None
        for boundary in range(1, chain.size + 1):
            case = Takeover(chain, boundary)
            with rounds.round(case.picture()) as slot:
                if found is None:
                    found = measure(chain)
                    tally.built += 1
                    tally.read += len(found)
                readings = {when: Reading(case, reads) for when, reads in found.items()}
                judged = [reading for reading in readings.values() if reading.reads]
                caught = all(
                    rule.catches_forgeries(reading) for reading in judged for rule in RULES
                )
                if not caught:
                    slot.mark(measured=False, result="음성 대조가 서지 않았다")
                    continue
                for when, reading in readings.items():
                    tally.add(when, reading)
                slot.mark(measured=True, result="전수" if judged else "읽은 실행이 없다")


def real_principals(rounds: Rounds, when: str, case: Takeover) -> None:
    """참 주체를 저장에 적고 지금 코드로 읽는다. 다른 주체의 손상으로 끝나야 측정이다."""
    chain = case.chain
    label = f"실물 {when}, {chain.kind}"
    with rounds.round(label) as slot, tempfile.TemporaryDirectory() as folder:
        store = RecordingTrace(Path(folder))
        for index in range(chain.size):
            write_run(store, chain, index, case.principal(index))
        reader = _reader(store, when, chain)
        try:
            reader()
        except PluginError as error:
            reads = _indexes(store.reads)
            passed = case.boundary in reads
            print(
                f"{label}: {case.picture()} / 경계 {case.boundary + 1}번째를 "
                f"{'읽었다' if passed else '읽지 않았다'} / 읽은 차례 {_shown(reads)} / {error}"
            )
            slot.mark(measured=FOREIGN in str(error), result="실물")


def _reader(store: RecordingTrace, when: str, chain: Chain) -> Callable[[], object]:
    """제품 코드의 읽기 하나. 부르기 전에 쌓인 읽기를 비워 둔다."""
    if when == "재개":
        return partial(resumed_conversation, store, paused_newcomer(store, chain, LOGIN))
    store.reads.clear()
    return partial(gather_continued, store, run_id_of(chain.size - 1), chain.newcomer, LOGIN)


def main() -> int:
    rounds, tally = Rounds(), Tally()
    enumerate_chains(rounds, tally)
    print(tally.report())
    print()
    for when in WHENS:
        misread = tally.example[f"{when}, 규칙 1"].case
        lone = Chain(agents=(AGENTS[0],) * misread.chain.size, newcomer=AGENTS[0])
        real_principals(rounds, when, misread)
        real_principals(rounds, when, Takeover(lone, misread.boundary))
    print()
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    raise SystemExit(main())
