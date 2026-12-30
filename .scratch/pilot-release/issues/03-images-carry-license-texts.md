# 03: 이미지 여섯에 빠진 오픈소스의 라이선스 글이 들어 있다

**What to build:** Docker Hub에서 받는 이미지 여섯 어디에서든, 그 안에 든 파이썬 패키지와 node 패키지마다 라이선스 글을 찾을 수 있다. 지금은 스물두 패키지에 글이 없다. 제품 자신 둘과, 남이 만든 스무 개다. 배포 안내는 그 글들이 이미지의 어디에 있는지 알려 준다.

근거는 명세 `.scratch/pilot-release/spec.md`의 "이미지에 든 오픈소스의 라이선스 글"이다. 스물둘의 이름과 이미지는 `.scratch/pilot-release/probes/README.md`에 있다.

**Blocked by:** 02 (저장소와 단독 배포의 묶음에 라이선스 파일이 있다). 이미지에 넣을 제품의 `LICENSE`를 02가 만든다

**Status:** ready-for-agent

### 글을 모으기

- [ ] 남의 패키지 스무 개의 라이선스 글을 `deploy/images/` 아래 한 폴더에 패키지 이름별로 둔다. 이미지에 든 판의 태그에서 받고 `main` 가지에서 받지 않는다. 저장소에 커밋하고, 이미지를 지을 때 내려받지 않는다
- [ ] 원본에 라이선스 글을 담은 파일이 없는 패키지(명세가 셋을 들었고 더 있을 수 있다)에는, 그 패키지가 스스로 적은 이름의 라이선스 표준 글과 만든 사람과 판을 적은 한 줄을 둔다
- [ ] LGPL인 `@img/sharp-libvips-linux-x64`에는 넷을 함께 둔다. LGPL 3.0의 글, GPL 3.0의 글, 원본이 주는 고지 파일(`THIRD-PARTY-NOTICES.md`), 소스를 받을 곳을 적은 한 줄이다. 고지 파일은 이미지에 든 판의 것인지 대 본다
- [ ] 그 폴더의 표에 패키지마다 판, 받은 곳, 원본의 글인지 표준 글인지를 적는다

### 이미지에 넣기

- [ ] 이미지 여섯에 제품의 `LICENSE`가 `/usr/share/licenses/agent-os/LICENSE`로, 그 이미지에 든 남의 패키지의 글이 `/usr/share/licenses/agent-os/third-party/<패키지 이름>/`으로 들어간다. 이미지마다 자기에게 든 패키지의 것만 담는다
- [ ] 화면 이미지 넷은 `web/` 폴더만 받아 지으므로 그 파일들에 닿지 못한다. 저장소 맨 위를 이름 붙인 둘째 빌드 맥락(이미지를 지을 때 Docker에 넘기는 폴더)으로 준다. 이미지를 짓는 두 자리(`deploy/images/docker-bake.hcl`과 `web/packages/e2e-standalone/e2e/stack.ts`)와 각 Dockerfile 머리의 짓는 명령을 함께 고친다. 한쪽만 고치면 판 내기나 단독 배포 시험이 이미지를 짓지 못한다. 둘째 맥락에서는 `LICENSE`와 패키지마다의 폴더를 경로로 적어 복사하고, 맨 위를 통째로나 와일드카드로 복사하지 않는다. `web/`의 제외 목록은 둘째 맥락에 걸리지 않고 저장소 맨 위에는 제외 목록이 없는데, PC의 맨 위에는 `.env`가 있다
- [ ] 파이썬 이미지 둘은 허용 목록(`serve.Dockerfile.dockerignore`, `widget-admin.Dockerfile.dockerignore`)에 그 파일과 폴더를 더한다
- [ ] 이미지를 짓는 다른 스크립트(`.scratch/` 아래의 프로브)가 고친 Dockerfile을 쓰는지 찾아본다. 뒤의 티켓이 다시 돌릴 것이면 함께 고친다. 통합 배포 시험(deploy-package 13)이 이미 섰으면 그것이 이미지를 짓는 자리도 함께 고친다

### 확인

- [ ] 프로브 `image_licenses.py`를 채운 자리까지 보게 고친다. 제품 자신 둘은 `/usr/share/licenses/agent-os/LICENSE`로, 나머지는 채운 폴더로 센다. 고친 뒤에도 이미지를 띄우지 않고 꺼낸 파일을 디스크에 풀지 않는다
- [ ] 로컬에서 지은 이미지 여섯에 프로브를 돌려 "빠진 것 없음"을 본다. 프로브가 Docker Hub의 이미지만 받게 되어 있으면 로컬 이미지도 받게 넓힌다. 글 하나를 뺀 이미지에서 빠졌다고 나오는 것도 본다. 출시 후보의 이미지는 10이 본다
- [ ] 결과와 이미지의 digest를 프로브의 `README.md`에 적는다
- [ ] 단독 배포 안내(`deploy/standalone/README.md`) 2절의 `LICENSE` 줄에, 이미지에 든 남의 라이선스 글이 있는 자리(패키지 폴더와 `/usr/share/licenses/agent-os/`)를 이어 적는다

### 검증

- [ ] `CLAUDE.md`의 검증 명령이 모두 초록이다. 이미지의 Dockerfile과 `deploy/standalone/`을 고치므로 단독 배포 e2e와 그 실제 모델 시험(`docs/constitution/operations.md` LLM 테스트)을 로컬에서 친다. 판을 내는 목록(`docker-bake.hcl`)으로도 여섯이 지어지는지 로컬에서 한 번 짓는다
