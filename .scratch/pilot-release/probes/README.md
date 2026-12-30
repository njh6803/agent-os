# pilot-release 프로브

명세(`.scratch/pilot-release/spec.md`)가 근거로 드는 측정 스크립트다. 규약은 `docs/agents/issue-tracker.md`의 "프로브와 근거", 짓는 규칙은 `.claude/rules/probes.md`다. ADR 0073이 명세에 넘긴 것(그 ADR의 Consequences "확인하지 못한 것")을 잰다. 티켓의 시험을 겨누는 변이 표(`*_mutations.toml`)도 여기에 둔다.

| 파일 | 재는 것 | 근거로 드는 자리 | 다시 돌 때 | 잰 판 |
|---|---|---|---|---|
| `image_licenses.py` | 낸 이미지 여섯의 파일 시스템을 꺼내(`docker export`), 파이썬 패키지와 node 패키지마다 라이선스 글로 보이는 파일이 그 패키지 폴더에 있는지 센다. 없는 패키지는 이름과 그 패키지가 스스로 적은 라이선스 이름을 찍는다. 데비안 패키지의 `copyright` 파일 수도 센다 | 명세 "이미지에 든 오픈소스의 라이선스 글" | Docker, Docker Hub에 닿는 네트워크, 이미지 여섯을 받고 하나씩 꺼낼 디스크(`docker image ls`가 적은 크기는 281MB에서 1.08GB까지였다. 손으로 봤다), 저장소 밖의 빈 폴더(`--work`) | 2026-12-29. Agent OS `0.1.0-rc.10`의 이미지 여섯(digest는 아래), Docker Engine 29.10.2, 이 저장소 `b0c03fc5` |
| `ai_notice_mutations.toml` | 티켓 04의 시험 가운데 빨강을 본 적 없는 것을 겨누는 변이 다섯을 담은 표. 배포 안내의 짧은 줄과 전문을 한 글자 고친 것, 담기를 켤 때 짧은 줄도 채운 것, 등록한 사이트를 열 때 빈 짧은 줄을 채운 것, 고치는 화면에 등록용 도움말을 띄운 것이다 | 티켓 04 | `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/pilot-release/probes/ai_notice_mutations.toml`. `web/` 의존성을 깐 체크아웃이면 되고 네트워크를 타지 않는다 | 2026-12-30, 변이 다섯 모두 기대대로 빨강(표지 포함). 커밋 전의 작업 트리에서 돌렸다 |

## image_licenses.py의 결과

2026-12-29에 이 저장소의 클라우드 세션(리눅스 x86-64)에서 돌렸다. 명령은 아래와 같고, 여섯 회차가 모두 측정이었다(회차마다 패키지를 하나 이상 찾았다).

```
uv run python .scratch/pilot-release/probes/image_licenses.py --namespace njh6803 --version 0.1.0-rc.10 --work <저장소 밖의 빈 폴더>
```

잰 이미지의 digest는 이렇다.

| 이미지 | digest |
|---|---|
| `agent-os-runtime` | `sha256:59ac6e75599c26c0aa7ee90dee6787ac576cf68992292e1af281f490176c941a` |
| `agent-os-widget-admin` | `sha256:460c31ef05af3da4954c72bfdbb96f428e3a30e407ad64bf93c46341f73635f6` |
| `agent-os-admin` | `sha256:24e4d4e587d6c262ad8cf957e62e5eae54d33fc2bc7998d179e37438800b5510` |
| `agent-os-widget-admin-ui` | `sha256:9ba7ec01f9be908bd067d4bd835a63cd9b765a6d5817a90e45a595faea4be57e` |
| `agent-os-widget` | `sha256:89f7fd064d9a50ef1dd71ac9aa82512fe457c4240a56ad046082365e7e9ba681` |
| `agent-os-widget-test-page` | `sha256:edf3f202e974ab11fd1e1d02c0c4c6744c0b7ddc95f6c4870013936c3a74164c` |

이미지마다의 수는 이렇다.

| 이미지 | 파이썬 패키지 | 라이선스 글 없음 | node 패키지 | 라이선스 글 없음 | 데비안 `copyright` |
|---|---|---|---|---|---|
| `agent-os-runtime` | 72 | 2 | 227 | 5 | 85 |
| `agent-os-widget-admin` | 24 | 1 | 0 | 0 | 85 |
| `agent-os-admin` | 0 | 0 | 344 | 18 | 78 |
| `agent-os-widget-admin-ui` | 0 | 0 | 343 | 18 | 78 |
| `agent-os-widget` | 0 | 0 | 339 | 18 | 78 |
| `agent-os-widget-test-page` | 0 | 0 | 314 | 14 | 78 |

라이선스 글이 없는 패키지는 겹치는 것을 빼면 스물둘이다(스크립트가 이미지마다 찍은 이름을 손으로 모아 셌다. 판 번호만 다른 같은 이름은 하나로 셌고, 아래의 네 갈래는 경로를 보고 나눴다). 괄호 안은 그 패키지가 스스로 적은 라이선스 이름이고 스크립트가 찍은 글자 그대로다.

- 제품 자신 둘. `agent_os`(서버 이미지), `widget_admin`(위젯 관리 서버 이미지). 둘 다 라이선스 이름을 적지 않았다. 제품의 라이선스 파일이 아직 없기 때문이다.
- 제품이 실행할 때 쓰는 것 여섯. `langsmith`(MIT), `@modelcontextprotocol/server-everything`(`SEE LICENSE IN LICENSE`라고 적었지만 그 파일이 없다), `@img/sharp-libvips-linux-x64`(LGPL-3.0-or-later), `@next/env`(MIT), `@next/swc-linux-x64-gnu`(MIT), `client-only`(MIT). 앞의 둘은 서버 이미지에, 뒤의 넷은 화면 이미지 셋(관리 화면, 위젯 관리 화면, 위젯)에 있다.
- 이미지에 든 도구 npm의 안쪽 부품 넷. `@npmcli/agent`(ISC), `@sigstore/verify`(Apache-2.0), `spdx-exceptions`(CC-BY-3.0), `spdx-license-ids`(CC0-1.0). 서버 이미지와 화면 이미지 넷에 있다.
- 이미지에 든 도구 pnpm의 안쪽 부품 열. `@reflink/reflink`와 그 운영체제별 묶음 넷(모두 MIT), `chownr`, `isexe`, `minipass`, `tar`, `yallist`(모두 BlueOak-1.0.0). 화면 이미지 넷에 있다. pnpm 자신의 `LICENSE`는 그 폴더 맨 위에 있다.

해석의 갈래. 이 스크립트는 파일 이름만 본다. "글이 없다"가 "다른 이름이나 다른 자리에 있다"일 수 있어, 없다고 나온 패키지 다섯의 폴더를 손으로 열어 봤다(`docker create` 뒤 `docker cp <컨테이너>:<폴더> -`를 `tar -t`로 읽었다. `agent-os-admin` 이미지). `@img/sharp-libvips-linux-x64`에는 `README.md`, `lib/`, `package.json`, `versions.json`뿐이고, `@next/env`에는 `README.md`, `dist/`, `package.json`뿐이며, `client-only`와 npm의 `@npmcli/agent`와 pnpm의 `tar`에는 코드와 `package.json`뿐이다. 라이선스 글을 담은 파일은 없었다. 나머지 열일곱은 열어 보지 않았다. 글이 있는 쪽의 대조는 같은 실행이 센 "있음"이다(관리 화면 이미지에서 344개 가운데 326개).

글꼴. 제품은 Noto Sans 글꼴 둘(`@fontsource/noto-sans-kr`, `@fontsource/noto-sans-mono`)의 파일을 이미지에 싣는다. 2026-12-30에 같은 판(`0.1.0-rc.10`)의 web 이미지 넷에서 `docker run --rm --entrypoint sh <이미지> -c "find / -xdev -name LICENSE -path '*@fontsource/noto-sans-*'"`로 손으로 봤다. 넷 모두 두 패키지의 `LICENSE`가 하나씩(이미지마다 둘) 있었다. 글꼴 파일(`*.woff2`)은 이미지마다 1188~1968개였다. 그 `LICENSE`의 내용이 글꼴의 라이선스 글인지는 열어 보지 않았다.

못 보는 것은 스크립트의 독스트링에 있다. 바탕 이미지에 든 프로그램 가운데 데비안 패키지가 아닌 것(node와 python의 실행 파일 자신)은 세지 않았고, 번들러가 자바스크립트 조각 안에 주석으로 남긴 라이선스 글도 보지 않았다.

LGPL인 묶음의 고지 파일. `@img/sharp-libvips-linux-x64`의 원본 저장소(`lovell/sharp-libvips`)가 주는 `THIRD-PARTY-NOTICES.md`를 2026-12-30에 `curl`로 받아 손으로 봤다(`raw.githubusercontent.com/lovell/sharp-libvips/main/THIRD-PARTY-NOTICES.md`, HTTP 200, 44줄). 묶음이 품은 라이브러리 서른하나의 이름과 라이선스 이름을 적은 표이고 라이선스의 글은 담지 않는다. `LGPLv3`라는 말이 든 줄은 아홉이다. 이미지 안의 그 패키지 폴더에 이 파일이 있는지는 스크립트가 보지 않는다. 받은 것은 그날의 `main` 가지이고, 이미지에 든 판의 것과 같은지는 대 보지 않았다.
