# cron_library

백업 예약의 "다음 실행 시각"을 서버가 계산할 때 쓸 cron 라이브러리를 고르려고 후보 둘(cronsim, croniter)을 잰 프로브다. 근거로 드는 자리는 명세 `.scratch/ops-backup-upgrade/spec.md`의 "예약과 cron"이다. 저장소의 `pyproject.toml`과 `uv.lock`은 건드리지 않고, 후보마다 임시 폴더에 `uv venv`로 가상환경을 만들어 고정한 판을 깐다.

| 파일 | 하는 일 |
|---|---|
| `probe.py` | 전체를 돈다. PyPI·GitHub 원문 받기, 임시 가상환경 설치, `py.typed`, pyright, 사례 실행, 시간대 자료. 회차와 표지는 `tools/probe_kit.py`의 `Rounds`로 센다 |
| `consumer_cronsim.py`, `consumer_croniter.py` | 소비 지점. 서버가 쓸 모양 그대로(표현식 읽기, 시간대가 붙은 시각에서 다음 시각 얻기, 라이브러리 예외를 `BadSchedule`로 가르기). pyright와 동작 사례가 이 파일을 함께 쓴다 |
| `run_cases.py` | 임시 가상환경의 파이썬이 돌리는 사례 실행기. 사례마다 소비 지점을 불러 JSON 한 줄을 낸다 |

## 다시 돌기

저장소 루트에서 `uv run python .scratch/ops-backup-upgrade/probes/cron_library/probe.py`. 네트워크(pypi.org, files.pythonhosted.org, api.github.com), uv, 도는 Docker 데몬과 로컬의 serve 바탕 이미지(`deploy/images/serve.Dockerfile`의 `PYTHON_IMAGE` digest)가 있어야 한다. 한 바퀴 약 1분(어림, 시각을 재지 않았다). `--keep`이면 임시 폴더를 남기고 경로를 찍는다. 받은 원문 JSON은 그 안의 `raw/`에 있다.

## 결과

2026-12-04, Windows 10, 파이썬 3.12.10, uv 0.10.8, pyright 1.1.414(저장소의 것), 지금 판으로 한 번 돌려 측정 51회차, 측정 아님 0회차, 종료 코드 0이었다. 아래 수와 갈래는 모두 그 실행에서 `probe.py`가 낸 것이다.

### 꾸러미와 관리 상태(PyPI JSON과 GitHub REST의 원문을 `probe.py`가 받아 읽었다)

| | cronsim | croniter |
|---|---|---|
| 최신 판(설치한 판) | 2.9 | 7.0.0 |
| 최신 판을 올린 시각 | 2026-11-23 | 2026-11-09 |
| 의존성(`requires_dist`) | 없음 | `python-dateutil`(깔린 판 4.0.0) |
| 파이썬 | `>=3.11` | `>=3.9` |
| 라이선스 | 분류자 BSD, GitHub `BSD-3-Clause` | `MIT` |
| 개발 상태 분류자 | `5 - Production/Stable` | `4 - Beta` |
| `py.typed` | 있다 | 없다 |
| 저장소 | `cuu508/cronsim`, 보관 아님, 마지막 푸시 2026-11-23 | `pallets-eco/croniter`, 보관 아님, 마지막 푸시 2026-11-27 |
| 이관 | 없음 | 옛 주소 `kiorky/croniter`를 물으면 `pallets-eco/croniter`가 돌아온다(이관됐다). 옛 주소는 기억으로 적었고, 프로브는 그 주소가 어디로 가는지만 봤다 |

croniter의 PyPI 설명이 Pallets Community Ecosystem의 일부라고 적은 것은 같은 날 `curl`로 따로 받은 PyPI JSON의 `info.description`을 정규식(`pallets|maintain|archiv` 등)으로 훑어 손으로 봤다. 같은 방법으로 cronsim의 설명이 서머타임 전환을 Debian cron과 같게 다룬다고 적은 것도 봤다. typeshed의 스텁 꾸러미 `types-croniter`의 최신 판은 6.2.4.20261122(2026-11-22)로, 판 번호가 croniter 6.2.4에 맞춘 것이고 7.0.0과 major가 다르다(`probe.py`가 받은 원문).

### 타입(소비 지점을 저장소의 pyright strict로, `probe.py`)

| 환경 | 소비 지점의 오류 | 소비 지점이 부르는 메서드의 형식 출처 |
|---|---|---|
| cronsim 2.9 | 0 | 패키지의 주석. `CronSim.__next__`가 `() -> datetime` |
| croniter 7.0.0 | 0 | 스텁(Overload). 깐 스텁이 없으니 pyright 1.1.414에 든 typeshed 스텁이다 |
| croniter 7.0.0 + `types-croniter==6.2.4.20261122` | 1. `reportUnknownMemberType: Type of "get_next" is partially unknown` | 스텁(Overload). `start_time`이 `Unknown \| datetime \| None`으로 찍힌다 |

세 환경 모두 같은 자리의 대조 파일이 strict 규칙(`reportMissingParameterType`)과 라이브러리 형식 이름이 든 대입 오류를 냈고, 소비 지점의 `filesAnalyzed`는 1이었다. croniter 7.0.0의 `croniter/croniter.py`에는 `overload`가 없다(임시 가상환경의 사본에 `grep -n overload <site-packages>/croniter/croniter.py`를 쳐 한 줄도 나오지 않는 것을 손으로 봤다). 그래서 Overload는 소스에서 오지 않는다. 깐 스텁에서 `start_time`이 Unknown이 되는 까닭은 재지 않았다.

### 동작(소비 지점으로, `probe.py`. 두 라이브러리 모두 tzdata 2026.6을 같이 깔았다)

| 사례 | cronsim 2.9 | croniter 7.0.0 |
|---|---|---|
| `30 4 * * 0`, Asia/Seoul, 2026-12-02 00:00부터 셋 | 12-06·12-13·12-20 04:30+09:00 | 같다 |
| `0 3 31 * *`, 2026-01-01부터 여섯 | 1·3·5·7·8·10월 31일. 31일 없는 달을 건너뛴다 | 같다 |
| `0 */6 * * *`, 2026-12-02 00:00부터 넷 | 06·12·18시, 다음 날 00시. 시작 시각과 같은 00:00은 넣지 않는다 | 같다 |
| `0 3 1 * 1`(일과 요일을 함께), 다섯 | OR. 12-07·12-14·12-21·12-28(월요일), 2027-01-01(금요일, 1일) | 같다 |
| `30 2 * * *`, America/New_York, 봄(2026-03-08에 02:30이 없다) | 그날 03:00-04:00에 한 번 돈다 | 같다 |
| `30 1 * * *`, America/New_York, 가을(2026-11-01에 01:30이 두 번) | 그날 한 번(01:30-04:00, fold 0) | 그날 두 번(01:30-04:00 fold 0, 01:30-05:00 fold 1) |
| `30 4 * * 0`을 UTC 시각(2026-12-01 15:00Z = 서울 12-02 00:00)으로 넣기 | UTC 04:30(서울 13:30)으로 센다 | 같다 |
| `0 3 * *`(네 칸) | `CronSimError: Wrong number of fields` | `CroniterBadCronError: Exactly 5, 6 or 7 columns ...` |
| `61 * * * *` | `CronSimError: Bad minute` | `CroniterBadCronError: [61 * * * *] is not acceptable, out of range` |
| `0 3 * * 8` | `CronSimError: Bad day-of-week` | `CroniterBadCronError: ... out of range` |
| `0 0 3 * * *`(여섯 칸) | 받아들인다. 초를 맨 앞 칸으로 읽어 매일 03:00:00 | 받아들인다. 초를 맨 끝 칸으로 읽어 3일 00:00:00부터 매초 |
| `@daily` | `CronSimError: Wrong number of fields` | 받아들인다. 매일 00:00 |
| 덤: `0 3 * * 7` | 받아들인다(일요일) | 같다 |
| 덤: `0 3 30 2 *`(2월 30일) | 만들 때 `CronSimError: Bad day-of-month` | 만들 때는 지나고, 다음 시각을 구할 때 `CroniterBadDateError: failed to find next date` |

`CronSimError`는 `Exception`의 자식이고 `ValueError`가 아니며, croniter의 예외는 모두 `CroniterError`(`ValueError`의 자식) 아래다(프로브를 짓기 전 커밋하지 않은 스크래치 스크립트로 같은 사례를 임시 가상환경에서 돌려 예외의 `__mro__`를 찍어 손으로 봤다).

### 시간대 자료(`probe.py`)

- tzdata를 깔지 않은 빈 가상환경(win32)에서 `ZoneInfo("Asia/Seoul")`이 `ZoneInfoNotFoundError`였다. 윈도에는 운영체제의 시간대 자료가 없어 개발 PC의 서버와 시험에는 `tzdata` 꾸러미가 있어야 한다.
- serve 바탕 이미지 안(네트워크 없음)에서는 tzdata 꾸러미 없이 읽혀 2026-12-02의 차이가 9:00:00이었다.

## 해석의 갈래

- pyright 오류 0: "형식을 실제로 따졌다"와 "라이브러리를 찾지 못해 Unknown이라 조용했다"·"점 폴더라 분석하지 않았다"를 가른다. 같은 환경의 대조 파일이 라이브러리 형식 이름이 든 대입 오류와 strict 규칙을 함께 내야 측정으로 세고, 소비 지점의 `filesAnalyzed`가 1이어야 한다. 깐 `types-croniter`가 오류 1을 내는 것이 같은 길이 Unknown을 실제로 잡는다는 양성 대조다.
- `py.typed` 없음: 배포판 파일 목록을 읽지 못한 것과 가르려고 목록에 `<이름>/__init__.py`가 있어야 측정으로 센다. cronsim의 "있다"가 양성 대조다.
- 동작 사례: 시간대를 붙이지 못한 채 돈 것과 가르려고, 실행기가 되돌린 시작 시각의 UTC 차이가 기대(서울 540분, UTC 0분)와 같아야 측정이다. 서머타임 두 사례는 시작 시각과 마지막 결과의 UTC 차이가 달라야(창 안에서 전환이 났다) 측정이다.
- 일과 요일: OR은 "1일이 아닌 월요일"과 "월요일이 아닌 1일"이 둘 다 나올 때, AND는 모두 "1일이면서 월요일"일 때로 가른다. 두 라이브러리 모두 앞의 것이었다.
- 여섯 칸: 첫 결과가 03시이고 간격이 하루면 "초가 맨 앞", 간격이 1초면 "초가 맨 끝"으로 가른다. 두 라이브러리가 각각 한쪽씩 나와 두 갈래 모두 실제로 나는 것을 봤다.
- 형식 출처: Overload면 스텁, 아니면 패키지의 주석이나 추론으로 가른다. croniter 소스에 overload가 없다는 것(위, 손으로 봤다)이 이 가름의 전제다.

## 결과를 본 뒤 바꾼 것

- 첫 실행은 실행기의 출력을 UTF-8로 읽다 윈도의 cp949 출력에서 예외로 끝났다. 실행기가 표준 흐름을 UTF-8로 맞추게 고쳤다(판정 기준은 그대로).
- 둘째 실행에서 croniter의 pyright 대조가 측정 아님이었다. 표지를 `"croniter"`(닫는 따옴표까지)로 골랐는데 pyright가 `"croniter[float]"`로 찍었다(원본 JSON에서 봤다). 표지를 형식 이름 뒤에 닫는 따옴표나 여는 대괄호가 오는 것으로 넓혔다. 넓힌 표지도 라이브러리를 찾지 못한 Unknown에서는 나지 않는다.
- 같은 실행 뒤, 깐 스텁 없는 croniter가 0 오류인 까닭을 보려 `reveal_type`을 손으로 돌려 Overload를 봤고, 그 확인을 "형식 출처" 회차로 프로브에 넣었다. serve 바탕 이미지의 확인은 `utcoffset(None)`이 `None`을 찍어 값이 보이지 않아, 날짜를 붙여 차이를 찍게 바꿨다.

## 재지 못한 것

- 사례 밖의 문법(`L`, `#`, 이름 요일, 해시 `H`), 범위와 목록의 조합, 성능.
- 리눅스 CI 러너의 시간대 자료. serve 바탕 이미지만 봤다.
- 깐 `types-croniter`에서 `start_time`이 Unknown이 되는 까닭, 그리고 pyright 판을 올리면 pyright에 든 croniter 스텁이 바뀌어 0 오류가 바뀌는지.
- 세 번째 후보. APScheduler의 `CronTrigger` 같은 것은 스케줄러 전체를 들여야 해 넣지 않았다(어림, 재지 않았다).
- 서버가 `datetime.now(UTC).astimezone(ZoneInfo(<이름>))`으로 만든 시각을 넣는 길. 프로브는 벽시계 시각에 `ZoneInfo`를 붙여 넣었고, 두 길이 같은 시각 객체를 만든다는 것은 어림이다.

PR 685의 CodeRabbit 첫 회차(2026-12-04) 뒤 `probe.py`를 고쳤다. 스텁 설치를 `rounds.round`로 감싸 설치가 실패해도 집계가 찍히고 pyright 회차는 설치가 된 때만 돈다. 고친 판은 다시 돌리지 않았다(`ruff check`와 `ruff format --check`만 지났다). 기록한 실행의 값에는 닿지 않는 길이다(어림).
