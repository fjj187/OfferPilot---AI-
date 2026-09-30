import type { InterviewApiError, InterviewStreamEvent } from "./sse-types";

interface SSEFrame {
  event: string;
  data: string;
}

// 安全解析事件载荷；空内容或无效 JSON 返回 null。
// 泛型 JSON 解析工具函数
const parseFrameJson = <T>(data: string): T | null => {
  const normalized = data.trim();
  if (!normalized) return null;

  try {
    return JSON.parse(normalized) as T;
  } catch {
    return null;
  }
};

// 构造统一格式的可重试流式错误。
export const createFallbackStreamError = (message: string) => ({
  code: "INTERVIEW_STREAM_ERROR",
  message,
  retryable: true,
});

// 将不同 SSE 事件帧转换为应用内部的流事件。
export const routeInterviewSSEFrame = (
  frame: SSEFrame,
  messageId: string,
): InterviewStreamEvent[] => {
  if (frame.event === "chunk" || frame.event === "message") {
    const chunkPayload = parseFrameJson<{ content?: string }>(frame.data);

    return [
      {
        type: "chunk",
        messageId,
        chunk: chunkPayload?.content || frame.data,
      },
    ];
  }

  if (frame.event === "done") {
    return [{ type: "done", messageId }];
  }

  if (frame.event === "heartbeat") {
    const heartbeatPayload = parseFrameJson<{
      idempotentKey?: string;
      sequence?: number;
    }>(frame.data);

    return [
      {
        type: "heartbeat",
        messageId,
        idempotentKey: heartbeatPayload?.idempotentKey,
        checkpointSequence: heartbeatPayload?.sequence,
      },
    ];
  }

  if (frame.event === "checkpoint") {
    const checkpointPayload = parseFrameJson<{
      idempotentKey?: string;
      sequence?: number;
      status?: "streaming" | "done" | "error" | "aborted";
    }>(frame.data);

    return [
      {
        type: "checkpoint",
        messageId,
        idempotentKey: checkpointPayload?.idempotentKey,
        checkpointSequence: checkpointPayload?.sequence,
        checkpointStatus: checkpointPayload?.status,
      },
    ];
  }

  if (frame.event === "error") {
    const parsedError = parseFrameJson<InterviewApiError>(frame.data);

    return [
      {
        type: "error",
        messageId,
        error:
          parsedError ||
          createFallbackStreamError(frame.data || "Stream request failed"),
      },
    ];
  }

  return [];
};
