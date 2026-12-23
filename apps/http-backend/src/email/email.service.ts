import { Resend } from "resend";

export class EmailDeliveryNotConfiguredError extends Error {
  constructor() {
    super("Email delivery is not configured");
    this.name = "EmailDeliveryNotConfiguredError";
  }
}

let resendClient: Resend | undefined;

function getEmailConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  if (!apiKey || !from) {
    throw new EmailDeliveryNotConfiguredError();
  }
  resendClient ??= new Resend(apiKey);
  return { resend: resendClient, from };
}

export async function sendEmail(message: {
  to: string;
  subject: string;
  text: string;
  html: string;
}) {
  const { resend, from } = getEmailConfig();
  const { data, error } = await resend.emails.send({
    from,
    to: [message.to],
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
  if (error) {
    const deliveryError = new Error("Resend rejected the email request");
    deliveryError.name = "ResendDeliveryError";
    throw deliveryError;
  }
  if (data?.id) console.info("Resend accepted email", { id: data.id });
}

export async function sendRoomInvitationEmail(input: {
  to: string;
  roomName: string;
  inviterName: string;
  role: "EDITOR" | "VIEWER";
  invitationUrl: string;
}) {
  const roomName = cleanHeader(input.roomName, "a WhiteSpace room");
  const roleDescription = input.role === "EDITOR" ? "edit" : "view";
  const inviterName = cleanHeader(input.inviterName, "A WhiteSpace member");
  const safeRoomName = escapeHtml(roomName);
  const safeInviterName = escapeHtml(inviterName);
  const safeUrl = escapeHtml(input.invitationUrl);

  await sendEmail({
    to: input.to,
    subject: `${inviterName} invited you to ${roomName}`,
    text: `${inviterName} invited you to ${roomName} as a member who can ${roleDescription}. Accept the invitation: ${input.invitationUrl}\n\nThe link expires in seven days and can be used once.`,
    html: `<p>${safeInviterName} invited you to <strong>${safeRoomName}</strong> as a member who can ${roleDescription}.</p><p><a href="${safeUrl}">Accept invitation</a></p><p>The link expires in seven days and can be used once.</p>`,
  });
}

function cleanHeader(value: string, fallback: string) {
  return value.replace(/[\r\n\u0000-\u001f\u007f]/g, " ").trim().slice(0, 120) || fallback;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]!);
}
