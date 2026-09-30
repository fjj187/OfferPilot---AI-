import type {
  StreamConnectionSnapshot,
  StreamHeartbeatState,
} from "./sse-types";

interface StreamHeartbeatOptions {
  getSnapshot: () => StreamConnectionSnapshot;
  inactiveTimeoutMs?: number;
  onHeartbeat: (state: StreamHeartbeatState) => void;
}

// 定期检查连接活动时间并向上层报告超时状态。
export const createStreamHeartbeat = ({
  getSnapshot,
  inactiveTimeoutMs = 15000,
  onHeartbeat,
}: StreamHeartbeatOptions) => {
  let timer: ReturnType<typeof window.setInterval> | null = null;

  // 根据连接快照计算是否超过无响应阈值。
  const emit = () => {
    const snapshot = getSnapshot();
    const inactive =
      snapshot.status === "active" &&
      !!snapshot.lastActivityAt &&
      Date.now() - snapshot.lastActivityAt > inactiveTimeoutMs;

    onHeartbeat({
      status: inactive ? "inactive" : snapshot.status,
      lastActivityAt: snapshot.lastActivityAt,
      inactive,
    });
  };

  return {
    // 立即报告一次状态并启动周期检查。
    start() {
      this.stop();
      emit();
      timer = window.setInterval(emit, 1000);
    },
    // 停止周期检查并释放定时器。
    stop() {
      if (!timer) return;
      window.clearInterval(timer);
      timer = null;
    },
  };
};
