export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export type AIErrorCode = "disabled" | "offline" | "config" | "upstream" | "timeout" | "aborted";

export class AIError extends Error {
  constructor(
    public code: AIErrorCode,
    message: string,
  ) {
    super(message);
  }
}
