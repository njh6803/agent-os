// 백업이나 예약의 마지막 실행의 상태(성공, 실패, 백업 중). 아이콘과 글자를 함께 쓴다(색만으로 상태를 보이지 않는다). 백업 목록의
// 상태 열과 예약 표의 상태 열이 함께 쓴다. 백업 중의 아이콘은 돌지 않고 "백업 중" 글이 상태를 알린다.
import { Icon } from "@agent-os/ui";

interface BackupStatusProps {
  readonly status: "succeeded" | "failed" | "running";
}

export function BackupStatus({ status }: BackupStatusProps) {
  switch (status) {
    case "succeeded":
      return (
        <span className="flex items-center gap-1">
          <Icon name="circle-check" size="14" />
          성공
        </span>
      );
    case "failed":
      return (
        <span className="flex items-center gap-1 text-danger">
          <Icon name="circle-x" size="14" />
          실패
        </span>
      );
    case "running":
      return (
        <span className="flex items-center gap-1">
          <Icon name="loader-circle" size="14" />
          백업 중
        </span>
      );
  }
}
