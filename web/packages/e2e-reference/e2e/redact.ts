// 통합 배포 e2e 가 남기는 컨테이너 로그에서 비밀 값을 지운다. 로그는 공개 저장소의 아티팩트로 올라간다. 로그 남기기(logs.ts)는
// 두 폴더의 .env 를 읽지 않으므로, 값을 아는 것(시험이 만든 비밀번호와 모델 서버의 키)은 그대로 지우고 값을 모르는 것은
// 모양으로 지운다. 모양은 셋이다: `Bearer`
// 뒤의 토큰, 개인 키 블록, 영문자·숫자·`_`·`-` 가 40자 이상 이어진 덩어리. 처음 채우기가 만드는 비밀번호와 키(16진수 64자)와
// 문서 검색 서버의 토큰(`rag_` 와 `token_urlsafe(32)`, 고정한 판의 `app/tokens.py`)이 셋째에 든다. 덩어리는 `/` 와 `=` 에서
// 끊어 본다. 40자 이상인 조각은 비밀이 아니어도 가려지고, UUID(36자)는 남는다.

const HIDDEN = "<가림>";
const BEARER = /Bearer\s+[^\s"']+/gu;
const PRIVATE_KEY = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/gu;
const LONG_RUN = /[A-Za-z0-9_-]{40,}/gu;

/** `known` 의 값과 비밀의 모양을 `<가림>` 으로 바꾼다. */
export function redact(text: string, known: readonly string[]): string {
  let out = text;
  for (const secret of known) {
    if (secret !== "") {
      out = out.replaceAll(secret, HIDDEN);
    }
  }
  return out
    .replaceAll(PRIVATE_KEY, HIDDEN)
    .replaceAll(BEARER, `Bearer ${HIDDEN}`)
    .replaceAll(LONG_RUN, HIDDEN);
}
