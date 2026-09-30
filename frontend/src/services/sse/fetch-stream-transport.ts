export type FetchStreamErrorKind =
  | "abort"
  | "network"
  | "http"
  | "empty-body"
  | "unknown";

// 创建一个接口，用于定义流错误对象的结构，包括错误代码、错误类型、是否可重试以及可选的HTTP状态码
export interface FetchStreamTransportError extends Error {
  code: string;
  kind: FetchStreamErrorKind;
  retryable: boolean;
  status?: number;
}

// 创建一个接口，用于定义创建 FetchStreamReader 时所需的选项，包括端点、请求体和可选的中止信号
interface FetchStreamReaderOptions {
  endpoint: string;
  body: unknown;
  signal?: AbortSignal;
}

// 创建带传输分类信息的标准错误对象。
const createTransportError = (
  message: string,
  code: string,
  kind: FetchStreamErrorKind,
  retryable: boolean,
  status?: number,
): FetchStreamTransportError => {
  const error = new Error(message) as FetchStreamTransportError;
  error.name = "FetchStreamTransportError";
  error.code = code;
  error.kind = kind;
  error.retryable = retryable;
  error.status = status;

  return error;
};

// 判断未知错误是否已具有流传输错误结构。
export const isFetchStreamTransportError = (
  error: unknown,
): error is FetchStreamTransportError =>
  error instanceof Error &&
  error.name === "FetchStreamTransportError" &&
  "code" in error &&
  "kind" in error;

// 将网络、取消及未知错误归一化为传输层错误。
export const classifyFetchStreamError = (
  error: unknown,
): FetchStreamTransportError => {
  if (isFetchStreamTransportError(error)) return error;

  if (error instanceof DOMException && error.name === "AbortError") {
    return createTransportError("流式请求已取消。", "ABORTED", "abort", false);
  }

  if (error instanceof TypeError) {
    return createTransportError(
      "网络连接异常，请检查后重试。",
      "NETWORK_ERROR",
      "network",
      true,
    );
  }

  if (error instanceof Error) {
    return createTransportError(
      error.message || "流式请求失败。",
      "STREAM_ERROR",
      "unknown",
      true,
    );
  }

  return createTransportError(
    "流式请求失败。",
    "STREAM_ERROR",
    "unknown",
    true,
  );
};

// 发起流式 POST 请求并返回解码后的响应读取器。
export const createFetchStreamReader = async ({
  endpoint,
  body,
  signal,
}: FetchStreamReaderOptions): Promise<ReadableStreamDefaultReader<string>> => {
  let response: Response;

  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    throw classifyFetchStreamError(error);
  }

  if (!response.ok) {
    throw createTransportError(
      `Interview stream request failed: ${response.status}`,
      `HTTP_${response.status}`,
      "http",
      response.status >= 500 ||
        response.status === 408 ||
        response.status === 429,
      response.status,
    );
  }

  if (!response.body) {
    throw createTransportError(
      "Interview stream response body is empty.",
      "EMPTY_BODY",
      "empty-body",
      true,
    );
  }

  return response.body.pipeThrough(new TextDecoderStream()).getReader();
};
