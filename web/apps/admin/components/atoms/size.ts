// 파일 크기를 사람이 읽는 글로 적는다. 단위 글자(KB, MB, GB)가 가리키는 대로 1000 단위로 올리고 소수 한 자리까지 적는다.
// 백업 목록의 크기 칸과 요약 줄(백업의 크기의 합, 디스크에 남은 자리)이 쓴다.

const UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

export function formatBytes(bytes: number): string {
  if (bytes < 1000) {
    return `${String(bytes)} B`;
  }
  let value = bytes;
  let step = 0;
  while (value >= 1000 && step < UNITS.length - 1) {
    value /= 1000;
    step += 1;
  }
  // 소수 한 자리로 반올림해 1000.0 이 되면 다음 단위의 1.0 으로 적는다.
  if (Number(value.toFixed(1)) >= 1000 && step < UNITS.length - 1) {
    value /= 1000;
    step += 1;
  }
  return `${value.toFixed(1)} ${UNITS[step] ?? "B"}`;
}
