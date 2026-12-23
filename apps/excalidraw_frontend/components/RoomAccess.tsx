"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";
import { ArrowLeft, Copy, Link2, Trash2, UserPlus } from "lucide-react";
import { BACKEND_URL } from "@/config";
import { getToken } from "@/lib/auth";

type Role = "OWNER" | "EDITOR" | "VIEWER";
type Member = { role: Role; user: { id: string; name: string | null; email?: string } };
type Invite = { id: string; email: string; role: Role; expiresAt: string };

export default function RoomAccess() {
  const { roomId } = useParams<{ roomId: string }>();
  const router = useRouter();
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invite[]>([]);
  const [roomName, setRoomName] = useState("Room access");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"EDITOR" | "VIEWER">("EDITOR");
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isOwner, setIsOwner] = useState(false);

  const auth = () => {
    const token = getToken();
    if (!token) {
      router.replace("/signin");
      return null;
    }
    return { Authorization: `Bearer ${token}` };
  };

  async function reload() {
    const headers = auth();
    if (!headers) return;
    try {
      const [memberResponse, roomResponse] = await Promise.all([
        axios.get(`${BACKEND_URL}/rooms/${roomId}/members`, { headers }),
        axios.get(`${BACKEND_URL}/rooms/${roomId}`, { headers }),
      ]);
      setMembers(memberResponse.data.members);
      setRoomName(roomResponse.data.room.name ?? roomResponse.data.room.slug);
      const owner = memberResponse.data.currentRole === "OWNER";
      setIsOwner(owner);
      if (owner) {
        const inviteResponse = await axios.get(`${BACKEND_URL}/room/${roomId}/invitations`, { headers });
        setInvitations(inviteResponse.data.invitations);
      }
    } catch (cause) {
      setError(apiError(cause, "Could not load room access."));
    }
  }

  useEffect(() => { void reload(); }, [roomId]);

  async function createInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const headers = auth();
    if (!headers) return;
    setError(null);
    setNotice(null);
    try {
      const response = await axios.post(
        `${BACKEND_URL}/room/${roomId}/invitations`,
        { email, role },
        { headers },
      );
      setInviteUrl(`${window.location.origin}/invite/${response.data.invitation.token}`);
      setNotice(response.data.emailSent
        ? "Invitation email sent. You can also copy the link to share it directly."
        : "Invite link created, but email could not be sent. Copy the link to share it directly.");
      setEmail("");
      await reload();
    } catch (cause) {
      setError(apiError(cause, "Could not create invitation."));
    }
  }

  async function updateRole(userId: string, nextRole: "EDITOR" | "VIEWER") {
    const headers = auth();
    if (!headers) return;
    try {
      await axios.patch(`${BACKEND_URL}/room/${roomId}/members/${userId}`, { role: nextRole }, { headers });
      await reload();
    } catch (cause) { setError(apiError(cause, "Could not update member role.")); }
  }

  async function removeMember(userId: string) {
    const headers = auth();
    if (!headers) return;
    try {
      await axios.delete(`${BACKEND_URL}/room/${roomId}/members/${userId}`, { headers });
      await reload();
    } catch (cause) { setError(apiError(cause, "Could not remove member.")); }
  }

  async function revokeInvite(invitationId: string) {
    const headers = auth();
    if (!headers) return;
    try {
      await axios.delete(`${BACKEND_URL}/room/${roomId}/invitations/${invitationId}`, { headers });
      await reload();
    } catch (cause) { setError(apiError(cause, "Could not revoke invitation.")); }
  }

  async function copyInvite() {
    if (!inviteUrl) return;
    await navigator.clipboard.writeText(inviteUrl);
    setNotice("Invite link copied.");
  }

  return (
    <main className="min-h-screen bg-[#f7f7f4] px-5 py-8 text-[#242424] sm:px-8">
      <div className="mx-auto max-w-3xl">
        <Link href="/rooms" className="mb-10 inline-flex items-center gap-2 text-sm text-neutral-500 hover:text-black"><ArrowLeft className="h-4 w-4" /> All rooms</Link>
        <p className="mb-2 text-sm font-medium uppercase tracking-[0.18em] text-neutral-500">Room settings</p>
        <h1 className="mb-8 text-4xl font-semibold tracking-tight">{roomName}</h1>

        {error && <p role="alert" className="mb-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="mb-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

        {isOwner && <section className="mb-6 rounded-2xl border border-black/[0.07] bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Invite someone</h2>
          <p className="mt-1 text-sm text-neutral-500">Invites expire after seven days and can be used once.</p>
          <form onSubmit={createInvite} className="mt-5 grid gap-3 sm:grid-cols-[1fr_150px_auto]">
            <input type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" className="rounded-xl border border-black/10 px-4 py-3 text-sm outline-none focus:border-neutral-500" />
            <select value={role} onChange={(event) => setRole(event.target.value as "EDITOR" | "VIEWER")} className="rounded-xl border border-black/10 bg-white px-3 py-3 text-sm">
              <option value="EDITOR">Can edit</option><option value="VIEWER">Can view</option>
            </select>
            <button className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#242424] px-4 py-3 text-sm font-medium text-white hover:bg-black"><UserPlus className="h-4 w-4" /> Create invite</button>
          </form>
          {inviteUrl && <div className="mt-4 flex flex-col gap-2 rounded-xl bg-[#f7f7f4] p-3 sm:flex-row sm:items-center">
            <Link2 className="hidden h-4 w-4 shrink-0 text-neutral-500 sm:block" />
            <input readOnly value={inviteUrl} aria-label="Invitation link" className="min-w-0 flex-1 bg-transparent text-xs text-neutral-600 outline-none" />
            <button onClick={() => void copyInvite()} className="inline-flex items-center justify-center gap-2 rounded-lg border border-black/10 bg-white px-3 py-2 text-sm"><Copy className="h-4 w-4" /> Copy</button>
          </div>}
        </section>}

        <section className="rounded-2xl border border-black/[0.07] bg-white p-5 sm:p-6">
          <h2 className="mb-4 text-lg font-semibold">People with access</h2>
          <div className="divide-y divide-black/[0.06]">
            {members.map((member) => <div key={member.user.id} className="flex flex-wrap items-center gap-3 py-4 first:pt-0 last:pb-0">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#efeee9] text-sm font-semibold text-neutral-600">{(member.user.name || member.user.email || "Member").slice(0, 1).toUpperCase()}</div>
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{member.user.name || member.user.email || "Member"}</p><p className="truncate text-xs text-neutral-500">{member.user.email}</p></div>
              {member.role === "OWNER" ? <span className="px-2 text-xs text-neutral-500">Owner</span> : isOwner ? <>
                <select value={member.role} onChange={(event) => void updateRole(member.user.id, event.target.value as "EDITOR" | "VIEWER")} aria-label={`Role for ${member.user.email}`} className="rounded-lg border border-black/10 bg-white px-2 py-2 text-xs"><option value="EDITOR">Editor</option><option value="VIEWER">Viewer</option></select>
                <button onClick={() => void removeMember(member.user.id)} aria-label={`Remove ${member.user.email}`} className="rounded-lg p-2 text-neutral-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
              </> : <span className="px-2 text-xs capitalize text-neutral-500">{member.role.toLowerCase()}</span>}
            </div>)}
          </div>
        </section>

        {isOwner && invitations.length > 0 && <section className="mt-6 rounded-2xl border border-black/[0.07] bg-white p-5 sm:p-6">
          <h2 className="mb-4 text-lg font-semibold">Pending invitations</h2>
          <div className="divide-y divide-black/[0.06]">{invitations.map((invite) => <div key={invite.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{invite.email}</p><p className="text-xs text-neutral-500">{invite.role.toLowerCase()} · expires {new Date(invite.expiresAt).toLocaleDateString()}</p></div>
            <button onClick={() => void revokeInvite(invite.id)} className="text-xs text-neutral-500 hover:text-red-600">Revoke</button>
          </div>)}</div>
        </section>}
      </div>
    </main>
  );
}

function apiError(error: unknown, fallback: string) {
  return axios.isAxiosError(error) ? error.response?.data?.message ?? fallback : fallback;
}
