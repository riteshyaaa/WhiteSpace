"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import axios from "axios";
import { BACKEND_URL } from "@/config";
import { getToken } from "@/lib/auth";

type State = "checking" | "pending" | "verified" | "error";

export default function EmailVerification() {
  const router = useRouter();
  const [state, setState] = useState<State>("checking");
  const [message, setMessage] = useState("Checking your verification link…");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    const token = new URLSearchParams(window.location.search).get("token");

    if (!token) {
      setState("pending");
      const deliveryMessage = window.localStorage.getItem("whitespace:verificationMessage");
      window.localStorage.removeItem("whitespace:verificationMessage");
      setMessage(deliveryMessage ?? "Check your inbox for a verification link. You need a verified email to accept room invitations.");
      return () => { active = false; };
    }

    void axios.post(`${BACKEND_URL}/verify-email`, { token }).then(async () => {
      if (!active) return;
      setState("verified");
      setMessage("Your email is verified.");

      const next = window.localStorage.getItem("whitespace:verificationNext");
      window.localStorage.removeItem("whitespace:verificationNext");
      if (next?.startsWith("/") && !next.startsWith("//")) {
        router.replace(next);
        return;
      }

      const authToken = getToken();
      if (authToken) {
        try {
          const room = await axios.post(
            `${BACKEND_URL}/room/default`,
            {},
            { headers: { Authorization: `Bearer ${authToken}` } },
          );
          if (active) router.replace(`/canvas/${room.data.roomId}`);
        } catch {
          // Keep the verified confirmation visible if the session expired.
        }
      }
    }).catch((cause: unknown) => {
      if (!active) return;
      setState("error");
      setMessage(axios.isAxiosError(cause)
        ? cause.response?.data?.message ?? "Could not verify this link."
        : "Could not verify this link.");
    });

    return () => { active = false; };
  }, [router]);

  async function resend() {
    const token = getToken();
    if (!token) {
      setMessage("Sign in first, then request a new verification email.");
      return;
    }
    setSending(true);
    try {
      const response = await axios.post(
        `${BACKEND_URL}/email/verification/resend`,
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (response.data.alreadyVerified) {
        setState("verified");
        setMessage("Your email is already verified. Continue to your rooms.");
      } else {
        setState("pending");
        setMessage("Verification email sent. Follow the link in your inbox.");
      }
    } catch (cause) {
      setState("error");
      setMessage(axios.isAxiosError(cause)
        ? cause.response?.data?.message ?? "Could not send a verification email."
        : "Could not send a verification email.");
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f7f7f4] px-5 text-[#242424]">
      <section className="w-full max-w-md rounded-2xl border border-black/[0.07] bg-white p-8 text-center shadow-sm">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-neutral-500">WhiteSpace account</p>
        <h1 className="mt-3 text-2xl font-semibold">Verify your email</h1>
        <p role={state === "error" ? "alert" : "status"} className={`mt-3 text-sm ${state === "error" ? "text-red-700" : "text-neutral-600"}`}>
          {message}
        </p>
        {(state === "pending" || state === "error") && getToken() && (
          <button type="button" disabled={sending} onClick={() => void resend()} className="mt-6 rounded-xl bg-[#242424] px-4 py-2.5 text-sm font-medium text-white disabled:opacity-60">
            {sending ? "Sending…" : "Send verification email"}
          </button>
        )}
        {(state === "verified" || !getToken()) && (
          <Link href="/signin" className="mt-6 inline-flex rounded-xl border border-black/10 px-4 py-2.5 text-sm font-medium">
            Sign in
          </Link>
        )}
      </section>
    </main>
  );
}
