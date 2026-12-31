# 이미지에 넣는 남의 라이선스 글

이미지에 든 패키지 가운데 패키지 폴더에 라이선스 글이 없는 것의 글이다(pilot-release 명세 "이미지에 든 오픈소스의 라이선스 글"). 폴더 이름은 패키지 이름이고, 이미지의 `/usr/share/licenses/agent-os/third-party/<패키지 이름>/`에 그대로 복사한다. 이미지마다 자기에게 든 패키지의 폴더만 담는다(`deploy/images/`의 Dockerfile이 경로를 하나씩 적는다).

글은 이미지에 든 판의 태그에서 받아 여기에 커밋했다. 이미지를 지을 때 내려받지 않는다. 태그에는 없고 같은 판의 npm 배포 압축에 있으면 압축의 것이다. 둘 다 없으면 그 패키지가 `package.json`에 적은 라이선스의 표준 글을 두고, 만든 사람과 판을 적은 한 줄(`ATTRIBUTION.txt`)을 함께 둔다. 표준 글은 [spdx/license-list-data](https://github.com/spdx/license-list-data) 태그 `v3.29.0`의 `text/`에서 받았다.

이미지에 든 패키지의 판이 바뀌면 이 표는 낡는다. 저절로 잡는 검사는 없다. 낡거나 빠진 것은 `.scratch/pilot-release/probes/image_licenses.py`를 돌리면 보인다(파일이 있는지만 본다. 판은 이 표와 눈으로 맞댄다).

"든 이미지"는 이렇게 줄여 적는다. 서버는 `agent-os-runtime`, 화면 셋은 `agent-os-admin`·`agent-os-widget`·`agent-os-widget-admin-ui`, 화면 넷은 화면 셋과 `agent-os-widget-test-page`다. `agent-os-widget-admin`에는 채울 남의 글이 없다.

| 패키지 | 판 | 든 이미지 | 글 | 받은 곳 |
|---|---|---|---|---|
| `langsmith` | 0.13.0 | 서버 | 원본의 글 | `langchain-ai/langsmith-sdk` 태그 `v0.13.0`의 `LICENSE` |
| `@modelcontextprotocol/server-everything` | 2.3.0 | 서버 | 원본의 글 | `modelcontextprotocol/servers` 태그 `v2.3.0`의 `LICENSE` |
| `@npmcli/agent` | 4.0.2 | 서버, 화면 넷 | 표준 글 ISC | 원본 `npm/agent` 태그 `v4.0.2`와 배포 압축에 글이 없다 |
| `@sigstore/verify` | 3.1.1 | 서버, 화면 넷 | 원본의 글 | `sigstore/sigstore-js` 태그 `@sigstore/verify@3.1.1`의 `LICENSE` |
| `spdx-exceptions` | 2.5.0 | 서버, 화면 넷 | 표준 글 CC-BY-3.0 | 원본 `kemitchell/spdx-exceptions.json` 태그 `v2.5.0`과 배포 압축에 글이 없다 |
| `spdx-license-ids` | 3.0.23 | 서버, 화면 넷 | 표준 글 CC0-1.0 | 원본 `jslicense/spdx-license-ids` 태그 `v3.0.23`과 배포 압축에 글이 없다 |
| `@img/sharp-libvips-linux-x64` | 1.3.4 | 화면 셋 | LGPL·GPL의 표준 글, 원본의 고지 파일, 소스의 자리 | 고지 파일은 `lovell/sharp-libvips` 태그 `v1.3.4`의 `THIRD-PARTY-NOTICES.md`. LGPL 3.0과 GPL 3.0은 SPDX의 `LGPL-3.0-only`·`GPL-3.0-only` 글 |
| `@next/env` | 16.3.6 | 화면 셋 | 원본의 글 | `vercel/next.js` 태그 `v16.3.6`의 `license.md` |
| `@next/swc-linux-x64-gnu` | 16.3.6 | 화면 셋 | 원본의 글 | `vercel/next.js` 태그 `v16.3.6`의 `license.md` |
| `client-only` | 0.0.1 | 화면 셋 | 표준 글 MIT | 등록 정보에 원본 저장소가 없고 배포 압축에 글이 없다 |
| `@reflink/reflink` | 0.1.19 | 화면 넷 | 표준 글 MIT | 원본 `pnpm/reflink` 태그 `v0.1.19`와 배포 압축에 글이 없다 |
| `@reflink/reflink-darwin-arm64` | 0.1.19 | 화면 넷 | 표준 글 MIT | 위와 같다 |
| `@reflink/reflink-darwin-x64` | 0.1.19 | 화면 넷 | 표준 글 MIT | 위와 같다 |
| `@reflink/reflink-win32-arm64-msvc` | 0.1.19 | 화면 넷 | 표준 글 MIT | 위와 같다 |
| `@reflink/reflink-win32-x64-msvc` | 0.1.19 | 화면 넷 | 표준 글 MIT | 위와 같다 |
| `chownr` | 3.0.0 | 화면 넷 | 원본의 글 | npm 배포 압축 `chownr-3.0.0.tgz`의 `LICENSE.md`(태그 `v3.0.0`에는 없다) |
| `isexe` | 4.0.0 | 화면 넷 | 원본의 글 | `isaacs/isexe` 태그 `v4.0.0`의 `LICENSE.md` |
| `minipass` | 7.1.3 | 화면 넷 | 원본의 글 | `isaacs/minipass` 태그 `v7.1.3`의 `LICENSE.md` |
| `tar` | 7.5.22 | 화면 넷 | 원본의 글 | `isaacs/node-tar` 태그 `v7.5.22`의 `LICENSE.md` |
| `yallist` | 5.0.0 | 화면 넷 | 원본의 글 | `isaacs/yallist` 태그 `v5.0.0`의 `LICENSE.md` |

LGPL 3.0의 글은 GPL 3.0의 글에 덧붙는 허락이라 둘을 함께 둔다. 원본의 고지 파일은 묶음이 품은 라이브러리의 이름과 라이선스 이름을 적은 표이고 라이브러리마다의 라이선스 글은 담지 않는다. 태그 `v1.3.4`의 표는 29행이다. 패키지의 `versions.json`이 적은 라이브러리 28개가 모두 그 표에 있고, 남는 한 행인 `libnsgif`는 `libvips`에 함께 빌드되는 것으로 본다.
