import { consumeSSEStream, consumeStreamText } from "./sse-client";
import {
  classifyFetchStreamError,
  createFetchStreamReader,
  isFetchStreamTransportError,
} from "./fetch-stream-transport";
import { createMockInterviewStreamReader } from "./interview-stream-mock";
import {
  normalizeInterviewStreamRequest,
  resolveInterviewStreamEndpoint,
  resolveInterviewStreamMode,
} from "./interview-stream-payload";
import { StreamConnectionManager } from "./stream-connection-manager";
import {
  createFallbackStreamError,
  routeInterviewSSEFrame,
} from "./stream-event-router";
import type {
  InterviewApiError,
  InterviewStreamHandlers,
  InterviewStreamLaunchPayload,
  InterviewStreamRequest,
  InterviewStreamTask,
} from "./sse-types";

// 为本次流式响应生成唯一消息标识。
const createId = () =>
  `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// 生成统一结构的面试流错误。
const createStreamError = (
  message: string,
  code = "INTERVIEW_STREAM_ERROR",
  retryable = true,
): InterviewApiError => ({
  code,
  message,
  retryable,
});

// 根据当前模式创建远端或本地模拟流读取器。
const createInterviewStreamReader = async (
  request: InterviewStreamRequest,
  signal?: AbortSignal,
): Promise<ReadableStreamDefaultReader<string>> => {
  const endpoint = resolveInterviewStreamEndpoint();
  const normalizedRequest = normalizeInterviewStreamRequest(request);

  if (!endpoint) {
    return createMockInterviewStreamReader(normalizedRequest);
  }

  return createFetchStreamReader({
    endpoint,
    body: normalizedRequest,
    signal,
  });
};

// 启动面试流并将传输事件转换为统一的应用事件。
export const startInterviewStream = (
  payload: InterviewStreamLaunchPayload,
  handlers: InterviewStreamHandlers,
): InterviewStreamTask => {
  const connectionManager = new StreamConnectionManager();
  const messageId = createId();
  const mode = resolveInterviewStreamMode();
  let hasCompleted = false;
  const signal = connectionManager.open();
  // 绑定当前消息标识并创建底层传输读取器。
  const createReader = (nextSignal?: AbortSignal) =>
    createInterviewStreamReader(
      {
        ...payload,
        messageId,
      },
      nextSignal,
    );

  // 更新连接活动状态并通知订阅方。
  const emitActivity = () => {
    connectionManager.markActive();
    // onEvent是InterviewStreamHandlers接口中的一个方法，用于处理流事件
    handlers.onEvent({
      type: "activity",
      messageId,
      mode,
    });
  };

  // 将传输错误转换为应用层统一错误结构。
  const resolveStreamError = (error: Error): InterviewApiError => {
    if (isFetchStreamTransportError(error)) {
      return createStreamError(error.message, error.code, error.retryable);
    }

    if ("code" in error && "message" in error) {
      return error as InterviewApiError;
    }

    const transportError = classifyFetchStreamError(error);
    return createStreamError(
      transportError.message,
      transportError.code,
      transportError.retryable,
    );
  };

  if (mode === "remote") {
    consumeSSEStream({
      signal,
      createReader,
      onStart: () => {
        emitActivity();
        handlers.onEvent({
          type: "start",
          messageId,
          mode,
        });
      },
      onEvent: (frame) => {
        emitActivity();

        routeInterviewSSEFrame(frame, messageId).forEach((event) => {
          if (event.type === "done") {
            hasCompleted = true;
            connectionManager.markClosed();
          }

          if (event.type === "error") {
            connectionManager.markError();
            event.error =
              event.error || createFallbackStreamError("Stream request failed");
          }

          if (event.type === "heartbeat" || event.type === "checkpoint") {
            connectionManager.markActive();
          }

          handlers.onEvent(event);
        });
      },
      onDone: () => {
        emitActivity();
        if (hasCompleted) return;
        hasCompleted = true;
        connectionManager.markClosed();
        handlers.onEvent({
          type: "done",
          messageId,
        });
      },
      onError: (error) => {
        connectionManager.markError();
        handlers.onEvent({
          type: "error",
          messageId,
          error: resolveStreamError(error),
        });
      },
    });
  } else {
    consumeStreamText({
      signal,
      createReader,
      onStart: () => {
        emitActivity();
        handlers.onEvent({
          type: "start",
          messageId,
          mode,
        });
      },
      onChunk: (chunk) => {
        emitActivity();
        handlers.onEvent({
          type: "chunk",
          messageId,
          chunk,
        });
      },
      onDone: () => {
        emitActivity();
        if (hasCompleted) return;
        hasCompleted = true;
        connectionManager.markClosed();
        handlers.onEvent({
          type: "done",
          messageId,
        });
      },
      onError: (error) => {
        connectionManager.markError();
        handlers.onEvent({
          type: "error",
          messageId,
          error: resolveStreamError(error),
        });
      },
    });
  }

  return {
    messageId,
    abort: () => {
      connectionManager.abort();
    },
    getSnapshot: () => connectionManager.getSnapshot(),
  };
};
