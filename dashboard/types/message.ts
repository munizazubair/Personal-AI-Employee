export type Platform = "facebook" | "instagram" | "linkedin" | "twitter" | "whatsapp";

export interface IncomingMessage {
  id: string;
  platform: Platform;
  from: string;
  message: string;
  timestamp: string;
  filename: string;
}

export interface OutgoingMessage {
  id: string;
  platform: Platform;
  type: "POST" | "REPLY";
  content: string;
  status: "queued" | "sent" | "failed";
  timestamp: string;
  filename: string;
}
