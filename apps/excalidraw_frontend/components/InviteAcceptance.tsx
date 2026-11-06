"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";
import { BACKEND_URL } from "@/config";
import { getToken } from "@/lib/auth";

export default function InviteAcceptance() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const [authMissing, setAuthMissing] = useState(true);
  const [message, setMessage] = useState("Checking invitation…");
  const [error, setError] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);

  useEffect(() => {
    const authToken = getToken();
    if (!authToken) {
      setAuthMissing(true);
      setMessage("Sign in with the invited email address to join this room.");
      return;
    }
    setAuthMissing(false);

    let active = true;
    void axios.post(
      `${BACKEND_URL}/invitations/accept`,
      { token },
      { headers: { Authorization: `Bearer ${authToken}` } },
    ).then((response) => {
      if (!active) return;
      router.replace(`/canvas/${response.data.room.id}`);
    }).catch((cause: unknown) => {
      if (!active) return;
      setError(true);
      const code = axios.isAxiosError(cause) ? cause.response?.data?.code : null;
      setNeedsVerification(code === "EMAIL_NOT_VERIFIED");
      setAuthMissing(axios.isAxiosError(cause) && cause.response?.status === 403 && code !== "EMAIL_NOT_VERIFIED");
      setMessage(axios.isAxiosError(cause)
        ? cause.response?.data?.message ?? "Could not accept this invitation."
        : "Could not accept this invitation.");
    });

    return () => { active = false; };
  }, [token, router]);

  const next = `/invite/${encodeURIComponent(token)}`;

  async function resendVerification() {
    const authToken = getToken();
    if (!authToken) return;
    window.localStorage.setItem("whitespace:verificationNext", next);
    setVerificationSent(false);
    try {
      const response = await axios.post(
        `${BACKEND_URL}/email/verification/resend`,
        {},
        { headers: { Authorization: `Bearer ${authToken}` } },
      );
      setVerificationSent(true);
      setMessage(response.data.alreadyVerified
        ? "Your email is already verified. Reload this page to accept the invitation."
        : "Verification email sent. Follow its link to return to this invitation.");
    } catch (cause) {
      setMessage(axios.isAxiosError(cause)
        ? cause.response?.data?.message ?? "Could not send the verification email."
        : "Could not send the verification email.");
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f7f7f4] px-5 text-[#242424]">
      <section className="w-full max-w-md rounded-2xl border border-black/[0.07] bg-white p-8 text-center shadow-sm">
        <h1 className="text-2xl font-semibold">Join this room</h1>
        <p role={error ? "alert" : "status"} className={`mt-3 text-sm ${error ? "text-red-700" : "text-neutral-600"}`}>{message}</p>
        {authMissing && <div className="mt-6 flex justify-center gap-3">
          <Link href={`/signin?next=${encodeURIComponent(next)}`} className="rounded-xl bg-[#242424] px-4 py-2.5 text-sm font-medium text-white">Sign in</Link>
          <Link href={`/signup?next=${encodeURIComponent(next)}`} className="rounded-xl border border-black/10 px-4 py-2.5 text-sm font-medium">Create account</Link>
        </div>}
        {needsVerification && <button type="button" onClick={() => void resendVerification()} className="mt-6 rounded-xl bg-[#242424] px-4 py-2.5 text-sm font-medium text-white">
          {verificationSent ? "Send another verification email" : "Send verification email"}
        </button>}
      </section>
    </main>
  );
}
