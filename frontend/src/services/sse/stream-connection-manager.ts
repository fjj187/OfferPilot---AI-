import type {
  StreamConnectionSnapshot,
  StreamConnectionStatus,
} from "./sse-types";

export class StreamConnectionManager {
  private controller: AbortController | null = null;
  private status: StreamConnectionStatus = "idle";
  private lastActivityAt: number | null = null;
  private lastErrorAt: number | null = null;

  // 创建新连接信号并重置连接状态。
  open() {
    this.controller?.abort();
    this.controller = new AbortController();
    this.status = "connecting";
    this.lastActivityAt = null;
    this.lastErrorAt = null;

    return this.controller.signal;
  }

  // 记录最近活动时间并标记连接活跃。
  markActive() {
    this.lastActivityAt = Date.now();
    this.status = "active";
  }

  // 标记连接暂时无活动，不覆盖终态。
  markInactive() {
    if (
      this.status === "closed" ||
      this.status === "aborted" ||
      this.status === "error"
    )
      return;
    this.status = "inactive";
  }

  // 将连接标记为正常结束。
  markClosed() {
    this.status = "closed";
  }

  // 记录错误时间并将连接置为错误状态。
  markError() {
    this.status = "error";
    this.lastErrorAt = Date.now();
  }

  // 中止当前连接并记录取消状态。
  abort() {
    this.controller?.abort();
    this.status = "aborted";
  }

  // 返回连接状态快照供上层监控。
  getSnapshot(): StreamConnectionSnapshot {
    return {
      status: this.status,
      lastActivityAt: this.lastActivityAt,
      lastErrorAt: this.lastErrorAt,
      isAborted: this.controller?.signal.aborted ?? this.status === "aborted",
    };
  }
}
