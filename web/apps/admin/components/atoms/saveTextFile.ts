// 받은 글을 파일 하나로 저장한다(answer-eval 명세 "보고서 파일"의 "내려받는 길"). 서버는 파일의 글을 JSON 응답으로 주고
// 브라우저가 저장한다. HTML 이 관리 화면과 같은 주소에서 열리지 않게 하려는 것이다.

export function saveTextFile(name: string, mediaType: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: mediaType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // 누르자마자 거두면 저장이 시작되기 전에 주소가 사라질 수 있다
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}
