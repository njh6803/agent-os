#!/bin/bash
# agent-os 클라우드 환경 설정 스크립트(claude.ai 의 클라우드 환경 → Edit → Setup script 에 붙여 넣는 원본). 세션이 뜨기 전에 root 로 돈다.
# 어느 단계가 실패해도 세션은 뜨도록 단계마다 실패를 stderr 에 알리기만 하고 넘어가며, 끝에서 0 으로 나간다.
# 내려받기와 apt 에는 시간 제한을 둔다. 멈춘 채로 두면 세션이 뜨지 않는다.
# 저장소 안의 설치(uv run pre-commit install, pnpm -C web install --frozen-lockfile)는 여기 두지
# 않는다. 공식 문서는 이 스크립트를 VM 을 갖추는 자리로 두고, 환경 캐시가 있으면 건너뛴다. 그 설치는
# SessionStart 훅(tools/hook_session_web_deps.py)이 세션이 시작되거나 이어질 때마다 한다. uv sync 는
# 그 훅의 uv run 이 따라 한다. 저장소의 판에 맞춰야 하는 것(Node 24, Docker 데몬, web 시험의 브라우저)도
# 같은 훅이 한다. 여기 두면 저장소가 판을 올릴 때 이 칸을 손으로 고쳐야 하고, 캐시가 있으면 돌지도 않는다.
export DEBIAN_FRONTEND=noninteractive
CURL="curl -fsSL --connect-timeout 20 --max-time 300 --retry 2"

# PowerShell 7. pytest 의 tests/tools/test_open_session.py 가 pwsh 로 스크립트 함수를 부른다.
if ! command -v pwsh >/dev/null 2>&1; then
  (
    . /etc/os-release
    $CURL -o /tmp/packages-microsoft-prod.deb \
      "https://packages.microsoft.com/config/ubuntu/${VERSION_ID}/packages-microsoft-prod.deb" &&
      dpkg -i /tmp/packages-microsoft-prod.deb &&
      timeout 240 apt-get update -o Dir::Etc::sourcelist=sources.list.d/microsoft-prod.list \
        -o Dir::Etc::sourceparts=- -o APT::Get::List-Cleanup=0 &&
      timeout 240 apt-get install -y --no-install-recommends powershell
  ) || echo "setup: PowerShell 설치 실패" >&2
  rm -f /tmp/packages-microsoft-prod.deb
fi

exit 0
