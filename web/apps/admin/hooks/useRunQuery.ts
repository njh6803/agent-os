import { useQueryValue } from "./useAddressQuery";

/**
 * 주소의 `?run=<실행>` 질의. 대화 화면이 실행 패널을 열고 닫는 상태다. 패널의 여닫기가 방문 기록을 늘리지 않아, 뒤로 가기가
 * 패널이 열리기 전의 화면이 아니라 대화 목록으로 간다.
 */
export function useRunQuery(): readonly [string | null, (run: string | null) => void] {
  return useQueryValue("run");
}
