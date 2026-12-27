# default-models-5-6: 기본 모델을 Sonnet 5.6, Opus 5.6, Fable 5.2로 옮긴다

**What to build:** 사용자가 "이제 소넷5.6이랑 opus5.6이랑 fable5.2가 기본이야"라고 말했다(2026-12-22). `next-session` 결정표의 "모델" 칸, 올리기 사다리, 인계 지시문의 값을 새 판의 이름으로 옮긴다. 모델 메뉴의 이름이 따라가지 않는 살아 있는 도구·지침(`open_session.ps1`, `token_report.py`)과 `docs/model-selection.md`도 함께 맞춘다. 같은 계열의 새 판으로 옮기는 조건(ADR 0029 이력 2026-10-13: 후속 판이고 입력·출력·캐시 읽기 단가가 높지 않다)을 공식 원문으로 대 보고 이력에 쌓는다. 레벨은 옮기지 않는다. 대기열 `model-menu-name-fable-5-1-stale`이 여기서 닫힌다. ADR과 일지의 지난 이름은 고치지 않는다.

`tools/rerun_cost.py`·`rerun_files.py`는 끝난 "다시 풀기"의 사전 등록에 묶인 갈래와 단가라 두고, 훅 페이로드와 시험 픽스처의 모델 이름은 판정에 영향이 없어 둔다.

하는 중에 나온 고장 하나를 같이 고친다. 데스크톱 앱이 판을 올려 창 이름이 `Claude`에서 `<세션 제목> — Claude`로 바뀌었고, `open_session.ps1`이 앱 창을 하나도 찾지 못했다. 이제 창 이름의 두 모양을 알아보고, 다른 프로그램의 창이 잡히지 않게 주인 프로세스 이름도 본다.

**대기열:** model-menu-name-fable-5-1-stale

**Status:** done

## 수용 기준

- [x] `claude-sonnet-5-6`, `claude-opus-5-6`, `claude-fable-5-2`의 ID·단가·노력 단계를 공식 원문으로 확인했고, `docs/model-selection.md` 2절이 그 원문과 맞는다
- [x] 결정표의 "모델" 칸과 올리기 사다리, 인계 지시문의 값이 새 판의 이름이고 `tests/tools/test_open_session.py`가 초록이다
- [x] `tools/token_report.py`의 `PRICES`와 `costs.py`에 세 모델의 단가가 있다
- [x] 새 모델 메뉴의 이름을 손으로 확인했고, 옛 `모델: … 5.5` 줄이 든 지시문을 `open_session.ps1`이 어떻게 하는지 확인했다(고르기에서 멈춰 보내지 않는다)
- [x] 살아 있는 지침·도구에 옛 이름이 남지 않았다(기록은 그대로 둔다)
- [x] ADR 0029에 이력을 쌓았다
- [x] `open_session.ps1`이 새 창 이름의 데스크톱 앱을 찾는다
- [x] 검증 명령이 모두 초록이다

**확인하지 못한 것:** 새 이름의 모델 줄로 시험 세션을 보내 `get_session`을 보는 일. 새 세션 화면의 폴더가 다른 저장소였고 지금 앱에서는 스크립트가 폴더를 바꾸지 못해 보내기 전에 멈췄다. 모델 고르기는 `-Action defaults`로, Fable의 동의 조건은 대화 기록으로 갈음했다(ADR 0029 이력 2026-12-22). 바꾼 스킬의 카나리아는 로그인 뒤 셋(`next_session_ladder_rows`, `next_session_continue_ladder`, `open_session_model_pick`)을 돌려 통과했고, `open-session`의 나머지 명세 여섯은 돌리지 않았다. `Invoke-Row`의 별도 작업은 없는 행 이름으로 돌려 창 하나를 찾는 데까지 봤고(`row-missing`), 행을 실제로 누르는 `split`·`focus`는 돌리지 않았다.

**후속:** `.scratch/harness/probes/`의 다른 화면 진단 프로브(`composer_defaults`, `composer_env_menu`, `composer_folder`, `composer_folder_source`, `composer_patterns`, `foreground_window`, `probe_deeplink`, `probe_send`, `probe_tree`)는 옛 창 이름 `Claude`만 알아, 새 판의 앱에서는 창을 찾지 못한다(코드를 읽었다). 모델 이름 옮기기와 관계없는 진단 도구라 여기서 고치지 않았다.
