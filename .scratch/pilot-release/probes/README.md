# pilot-release 프로브

명세(`.scratch/pilot-release/spec.md`)가 근거로 드는 측정 스크립트다. 규약은 `docs/agents/issue-tracker.md`의 "프로브와 근거", 짓는 규칙은 `.claude/rules/probes.md`다. ADR 0073이 명세에 넘긴 것(그 ADR의 Consequences "확인하지 못한 것")을 잰다. 티켓의 시험을 겨누는 변이 표(`*_mutations.toml`)도 여기에 둔다.

| 파일 | 재는 것 | 근거로 드는 자리 | 다시 돌 때 | 잰 판 |
|---|---|---|---|---|
| `image_licenses.py` | 낸 이미지 여섯의 파일 시스템을 꺼내(`docker export`), 파이썬 패키지와 node 패키지마다 라이선스 글로 보이는 파일이 그 패키지 폴더에 있는지 센다. 없는 패키지는 이름과 그 패키지가 스스로 적은 라이선스 이름을 찍는다. 데비안 패키지의 `copyright` 파일 수도 센다. 티켓 03부터 채운 자리(`/usr/share/licenses/agent-os/LICENSE`와 `third-party/<패키지 이름>/`)도 세고, 이미지에 없는 패키지의 폴더는 "남는 폴더"로 적는다. `--local`은 받지 않고 로컬 이미지를 잰다 | 명세 "이미지에 든 오픈소스의 라이선스 글", 티켓 03, 출시 티켓의 차례 4 | Docker, Docker Hub에 닿는 네트워크(`--local`이면 그 이름공간의 로컬 이미지), 이미지 여섯을 받고 하나씩 꺼낼 디스크(`docker image ls`가 적은 크기는 281MB에서 1.08GB까지였다. 손으로 봤다), 저장소 밖의 빈 폴더(`--work`) | 2026-12-29. Agent OS `0.1.0-rc.10`의 이미지 여섯(digest는 아래), Docker Engine 29.10.2, 이 저장소 `b0c03fc5`. 채운 자리는 2026-12-30에 로컬 빌드로 봤다(아래 "티켓 03의 결과") |
| `ai_notice_mutations.toml` | 티켓 04의 시험 가운데 빨강을 본 적 없는 것을 겨누는 변이 다섯을 담은 표. 배포 안내의 짧은 줄과 전문을 한 글자 고친 것, 담기를 켤 때 짧은 줄도 채운 것, 등록한 사이트를 열 때 빈 짧은 줄을 채운 것, 고치는 화면에 등록용 도움말을 띄운 것이다 | 티켓 04 | `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/pilot-release/probes/ai_notice_mutations.toml`. `web/` 의존성을 깐 체크아웃이면 되고 네트워크를 타지 않는다 | 2026-12-30, 이 저장소 `92c4389`에서 변이 다섯 모두 기대대로 빨강(표지 포함) |
| `llm_local_gpu_mutations.toml` | 티켓 01이 `tools/llm_local.py`와 `tools/llm_local_server/main.tf`에 더한 동작(GPU 고정, 켜 두는 시간, SIGTERM, 서버 옵션의 셸 따옴표, GPU를 혼자 쓰는 서버의 옵션)을 하나씩 깨는 변이 열하나 | 티켓 01 | `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/pilot-release/probes/llm_local_gpu_mutations.toml`. 실제로 빌리지 않고 네트워크를 타지 않는다. `bash`가 있어야 한다 | 2026-12-31, 이 저장소 `a1e17611` 위의 커밋 전 작업 트리에서 변이 열하나 모두 기대대로 빨강(표지 포함) |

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

## 티켓 03의 결과

2026-12-30에 이 저장소의 클라우드 세션(리눅스 x86-64, Docker Engine 29.10.2, buildx 0.39.1)에서 이 저장소 `9e51da4` 위에 티켓 03의 고친 파일을 얹은 작업 트리로 이미지 여섯을 지어 돌렸다. 여섯은 판을 내는 목록(`deploy/images/docker-bake.hcl`)으로 지었다. 클라우드 컨테이너의 도커 빌드는 프록시의 인증서를 믿지 않아, 바탕 이미지 둘(python, node)에 `ca-bundle.crt`와 그 환경 변수를 더한 임시 이미지를 저장소 밖에 만들고 `--set '*.args.PYTHON_IMAGE=…'`와 `'*.args.NODE_IMAGE=…'`로 끼웠다. 저장소의 Dockerfile과 bake 파일은 글자 그대로다. 그래서 아래 digest는 낸 이미지의 것이 아니라 이 로컬 빌드의 것이다.

```
uv run python .scratch/pilot-release/probes/image_licenses.py --namespace agent-os-bake --version bake --work <저장소 밖의 빈 폴더> --local
```

| 이미지 | 로컬 digest | 파이썬: 폴더에 없음 → 채우지 않음 | node: 폴더에 없음 → 채우지 않음 | 제품의 글 | 채운 남의 글 폴더 |
|---|---|---|---|---|---|
| `agent-os-runtime` | `sha256:a455da429153e261d441feb42ae67faed4e8f41c88f755f8eabcf39c0356eb09` | 2 → 0 | 5 → 0 | 있음 | 6 |
| `agent-os-widget-admin` | `sha256:d200fea296a8445b0e5034d5cd5f4b6b4451440e7a9d951a635f788c764c3ca0` | 1 → 0 | 0 → 0 | 있음 | 0 |
| `agent-os-admin` | `sha256:788825eb9a4e9320f597736ea1918e879e30ba0afdb65f25b62c92d41d5ae3ae` | 0 → 0 | 18 → 0 | 있음 | 18 |
| `agent-os-widget-admin-ui` | `sha256:b1e69501add7bd348cd62a39a9cc74fb2a764793450a49d6a030748f04436c9f` | 0 → 0 | 18 → 0 | 있음 | 18 |
| `agent-os-widget` | `sha256:da53635e3850e4a1a74a344dbb806ad593fff2597b98f4bd94dcd98adc2dbe39` | 0 → 0 | 18 → 0 | 있음 | 18 |
| `agent-os-widget-test-page` | `sha256:ed1737f56e4edeba3be38de0e113e0ce7dcf226849e138cb1751fa874f5d3670` | 0 → 0 | 14 → 0 | 있음 | 14 |

여섯 회차가 모두 측정이었고 결과는 "빠진 것 없음" 6이다. "남는 폴더"는 없었다. 폴더에 글이 없는 패키지의 이름은 위 2026-12-29의 스물둘과 같고, 판도 이 빌드에서 `deploy/images/third-party/README.md`의 표와 같았다(출력의 판을 손으로 맞댔다).

**프로브가 빠진 것을 알아보는지(대조).** 같은 이미지에서 서버의 `third-party/langsmith`를 지우고, 위젯 관리 서버의 `LICENSE`를 지우고, 위젯 테스트 페이지에 그 이미지에 없는 `third-party/langsmith`를 더한 이미지를 만들어 다시 돌렸다. 결과는 "빠진 것 있음" 2(`langsmith`, `widget_admin`), "남는 폴더 있음" 1(`langsmith`), "빠진 것 없음" 3이었다.

**글이 저장소의 것과 같은지(손으로 봤다).** 이미지마다 `/usr/share/licenses/agent-os/`를 `docker cp`로 꺼내 저장소의 `LICENSE`와 `deploy/images/third-party/`의 파일과 `cmp`로 맞댔다. 다른 파일이 없었고 `LICENSE`의 모드는 644였다.

**LGPL의 고지 파일.** 태그 `v1.3.4`의 `THIRD-PARTY-NOTICES.md`(표 29행)와 이미지에 든 `@img/sharp-libvips-linux-x64` 1.3.4의 `versions.json`(라이브러리 28개)을 손으로 맞댔다. 28개가 모두 표에 있었고 남는 한 행은 `libnsgif`다. 위 2026-12-30의 "서른하나"는 `main` 가지의 표를 센 값이다.

**원본에 라이선스 파일이 없던 것.** 태그와 배포 압축에서 찾지 못한 것은 `@npmcli/agent`, `spdx-exceptions`, `spdx-license-ids`, `client-only`, `@reflink/reflink`와 그 묶음 넷이다(태그의 파일 목록과 배포 압축의 파일 목록을 손으로 봤다. `client-only`는 등록 정보에 원본 저장소가 없어 태그가 없다). `chownr`은 태그에는 없고 배포 압축에 있었다.
