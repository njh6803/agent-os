# adr-history-reread-body: ADR 이력을 쓴 뒤 본문을 처음부터 다시 읽게 한다

**What to build:** ADR에 이력을 쌓거나 새 ADR을 쓴 세션이, 그 결정 때문에 거짓이 되는 본문 문장의 포인터를 거듭 빠뜨렸다. `.claude/rules/adr.md`에 다시 읽으라는 항목을 더한다. 항목이 담을 것은 넷이다.

- 읽는 때: 이력이나 새 ADR을 쓴 뒤다. 포인터를 하나도 달지 않았어도 읽는다(대기열의 9회차는 본문이 참인 채라고 적고 포인터를 달지 않았다).
- 다시 읽고 세는 것: 바뀐 이름으로 grep해서는 그 이름을 들지 않고 수나 순서를 적은 문장을 찾지 못한다.
- 읽는 범위: 자기 ADR만이 아니라 다른 ADR을 다루는 둘째 항목이 보라는 ADR의 본문까지다.
- 제목: ADR의 제목(`#` 줄)도 거짓이 될 수 있고, 그때는 제목 줄 바로 아래에 포인터를 단다(ADR 0069의 모양).

새 검사와 ADR은 없다. 빠진 포인터는 문장의 뜻을 읽어야 가려져 `tools/check_adr_pointers.py`가 보지 못한다. 이력 자체를 쓰지 않은 꼴(대기열 항목의 12회차)은 이 문장이 잡지 못하고, 이 티켓의 범위가 아니다.

**대기열:** adr-pointer-missed-on-uncited-sentence

**Status:** done

## 수용 기준

- [x] `.claude/rules/adr.md`의 새 항목이 위 넷을 담는다
- [x] 새 세션이 `docs/adr/`의 파일을 Read로 열면 새 문장이 컨텍스트에 실린다(`.scratch/harness/probes/canary/adr_rule_reread_body.toml`, 통과 4)
- [x] 대기열 항목의 상태 줄이 닫힘이다
- [x] 검증 명령이 모두 초록이다(손으로 치는 다섯은 커밋의 pre-commit)
