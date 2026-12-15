// 화면의 바깥 틀(서버 컴포넌트). 시작 값 둘(관리 화면의 주소, 위젯 테스트 페이지의 주소)을 요청마다 환경에서 읽어 브라우저 쪽
// 그림에 넘긴다. `connection()` 으로 요청 범위에 들어간 뒤에 읽어야 빌드 때 굳지 않는다. 굳으면 컨테이너가 뜰 때 받는 값이
// 이미지에 박힌다. 틀린 값은 시작 래퍼가 이미 거절하지만, 래퍼를 거치지 않은 시작에도 환경 변수의 이름을 말하며 던진다.
// 모든 주소가 같은 문(`OperatorScreen`)을 지나 로그인을 확인한 뒤에야 틀과 본문을 그린다.

import "@agent-os/ui/fonts.css";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { StartValuesProvider } from "../../hooks/links";
import { startValuesFrom } from "../../lib/start-values";
import "../../styles/widget-admin-ui.css";
import { OperatorScreen } from "./OperatorScreen";

export async function WidgetAdminScreen({ children }: { readonly children: ReactNode }) {
  await connection();
  const read = startValuesFrom(process.env);
  if ("problem" in read) {
    throw new Error(read.problem);
  }
  return (
    <StartValuesProvider values={read.values}>
      <OperatorScreen>{children}</OperatorScreen>
    </StartValuesProvider>
  );
}
