import type { InterviewStreamEvent } from "@/services/sse/sse-types";

// 清理流片段并转换为带消息标识的 chunk 或 done 事件。
export const parseInterviewStreamChunk = (
  messageId: string,
  chunk: string,
): InterviewStreamEvent | null => {
  const normalized = chunk.replace(/\r/g, "");

  if (!normalized) {
    return null;
  }

  if (normalized.trim() === "[DONE]") {
    return {
      type: "done",
      messageId,
    };
  }

  return {
    type: "chunk",
    messageId,
    chunk: normalized,
  };
};
