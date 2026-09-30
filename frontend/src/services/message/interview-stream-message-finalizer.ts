import type { InterviewMessage } from "@/types/message";

interface FinalizeMessageOptions {
  patchMessage: (
    messageId: string,
    updater: (message: InterviewMessage) => InterviewMessage,
  ) => void;
  flushMessageQueue: (messageId: string) => void;
  unregisterMessageQueue: (messageId: string) => void;
}

// 创建统一处理完成、失败、中止和恢复状态的消息收尾器。
export const createInterviewStreamMessageFinalizer = ({
  patchMessage,
  flushMessageQueue,
  unregisterMessageQueue,
}: FinalizeMessageOptions) => {
  // 先刷新剩余内容，再解除消息队列注册。
  const releaseMessageQueue = (messageId: string) => {
    flushMessageQueue(messageId);
    unregisterMessageQueue(messageId);
  };

  return {
    // 将消息置为完成并同步最后一批流内容。
    finalizeDone(messageId: string) {
      releaseMessageQueue(messageId);
      patchMessage(messageId, (item) => ({
        ...item,
        status: "done",
      }));
    },
    // 将消息置为错误并在无正文时显示兜底文本。
    finalizeError(messageId: string, fallbackMessage: string) {
      releaseMessageQueue(messageId);
      patchMessage(messageId, (item) => ({
        ...item,
        status: "error",
        displayContent: item.displayContent || fallbackMessage,
        content: item.content || fallbackMessage,
      }));
    },
    // 标记中止结果，同时保留已生成的部分内容。
    finalizeAbort(messageId: string) {
      releaseMessageQueue(messageId);
      patchMessage(messageId, (item) => ({
        ...item,
        status: item.content || item.displayContent ? "aborted" : "done",
      }));
    },
    // 将恢复得到的完整内容写回消息并结束队列。
    finalizeRestore(messageId: string, restoredContent: string) {
      releaseMessageQueue(messageId);
      patchMessage(messageId, (item) => ({
        ...item,
        status: restoredContent ? "aborted" : "done",
        content: restoredContent,
        displayContent: restoredContent,
      }));
    },
  };
};
