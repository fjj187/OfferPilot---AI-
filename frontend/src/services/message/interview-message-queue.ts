type FlushHandler = (delta: string) => void

export class InterviewMessageQueue {
  private buffers = new Map<string, string[]>()
  private handlers = new Map<string, FlushHandler>()
  private frameId: number | null = null
  private timeoutId: ReturnType<typeof setTimeout> | null = null

  // 关联消息标识与该消息的批量更新回调。
  register(messageId: string, handler: FlushHandler) {
    this.handlers.set(messageId, handler)
  }

  // 移除消息回调及尚未刷新的内容。
  unregister(messageId: string) {
    this.handlers.delete(messageId)
    this.buffers.delete(messageId)

    if (!this.buffers.size && this.frameId !== null) {
      cancelAnimationFrame(this.frameId)
      this.frameId = null
    }

    if (!this.buffers.size && this.timeoutId !== null) {
      clearTimeout(this.timeoutId)
      this.timeoutId = null
    }
  }

  // 暂存消息增量并安排下一帧统一刷新。
  enqueue(messageId: string, delta: string) {
    if (!delta) return

    const nextBuffer = this.buffers.get(messageId) || []
    nextBuffer.push(delta)
    this.buffers.set(messageId, nextBuffer)
    this.scheduleFlush()
  }

  // 立即刷新指定消息或当前队列中的全部消息。
  flushNow(messageId?: string) {
    if (messageId) {
      this.flushMessage(messageId)
      return
    }

    Array.from(this.buffers.keys()).forEach((id) => this.flushMessage(id))
  }

  // 清空所有待处理内容、回调和帧任务。
  clear() {
    this.buffers.clear()
    this.handlers.clear()

    if (this.frameId !== null) {
      cancelAnimationFrame(this.frameId)
      this.frameId = null
    }

    if (this.timeoutId !== null) {
      clearTimeout(this.timeoutId)
      this.timeoutId = null
    }
  }

  // 保证每一帧最多安排一次批量刷新。
  private scheduleFlush() {
    if (this.frameId !== null || this.timeoutId !== null) return

    if (typeof requestAnimationFrame === 'function') {
      this.frameId = requestAnimationFrame(() => {
        this.frameId = null
        this.flushNow()

        if (this.buffers.size) {
          this.scheduleFlush()
        }
      })
      return
    }

    this.timeoutId = setTimeout(() => {
      this.timeoutId = null
      this.flushNow()

      if (this.buffers.size) {
        this.scheduleFlush()
      }
    }, 16)
  }

  // 合并单条消息的增量并调用对应刷新回调。
  private flushMessage(messageId: string) {
    const buffer = this.buffers.get(messageId)
    const handler = this.handlers.get(messageId)

    if (!buffer?.length || !handler) return

    this.buffers.delete(messageId)
    handler(buffer.join(''))
  }
}
