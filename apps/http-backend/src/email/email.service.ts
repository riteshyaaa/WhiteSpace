import nodemailer, { type Transporter } from "nodemailer";

export class EmailDeliveryNotConfiguredError extends Error {
  constructor() {
    super("Email delivery is not configured");
    this.name = "EmailDeliveryNotConfiguredError";
  }
}

let transporter: Transporter | undefined;

function getTransporter() {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST?.trim();
  const from = process.env.SMTP_FROM?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASS;

  if (!host || !from || !Number.isSafeInteger(port) || port < 1 || port > 65535) {
    throw new EmailDeliveryNotConfiguredError();
  }
  if (Boolean(user) !== Boolean(password)) {
    throw new Error("Configure both SMTP_USER and SMTP_PASS, or leave both empty");
  }

  const secure = port === 465;
  transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    requireTLS: !secure,
    ...(user && password ? { auth: { user, pass: password } } : {}),
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    disableFileAccess: true,
    disableUrlAccess: true,
  }, { from });
  return transporter;
}

export async function sendEmail(message: {
  to: string;
  subject: string;
  text: string;
  html: string;
}) {
  await getTransporter().sendMail(message);
}

export async function sendVerificationEmail(email: string, verificationUrl: string) {
  const safeUrl = escapeHtml(verificationUrl);
  await sendEmail({
    to: email,
    subject: "Verify your WhiteSpace email",
    text: `Verify your email address to accept WhiteSpace room invitations: ${verificationUrl}\n\nThis link expires in 24 hours. If you did not request this, you can ignore this message.`,
    html: `<p>Verify your email address to accept WhiteSpace room invitations.</p><p><a href="${safeUrl}">Verify email</a></p><p>This link expires in 24 hours. If you did not request this, you can ignore this message.</p>`,
  });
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
