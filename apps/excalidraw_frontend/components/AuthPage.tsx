"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Pencil, LoaderCircle } from "lucide-react";
import Link from "next/link";
import axios from "axios";
import { BACKEND_URL } from "@/config";
import { setToken } from "@/lib/auth";

export function AuthPage({ isSignin }: { isSignin: boolean }) {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const endpoint = isSignin ? "/signin" : "/signup";
      const { data } = await axios.post<{ token: string }>(
        BACKEND_URL + endpoint,
        isSignin ? { email, password } : { name, email, password },
      );
      const { token } = data;
      setToken(token);

      const nextPath = new URLSearchParams(window.location.search).get("next");
      if (nextPath?.startsWith("/") && !nextPath.startsWith("//") && !nextPath.includes("\\")) {
        router.replace(nextPath);
        return;
      }
      const room = await axios.post(
        `${BACKEND_URL}/room/default`,
        {},
        { headers: { Authorization: token } },
      );
      router.replace(`/canvas/${room.data.roomId}`);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.message ??
            "Something went wrong. Please try again."
        );
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="paper-grid flex min-h-dvh items-center justify-center bg-slate-50 px-5 py-10">
      <form
        onSubmit={handleSubmit}
        className="arrive flex w-full max-w-sm flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-7 text-slate-950 shadow-xl shadow-slate-900/5 sm:p-9"
      >
        <Link href="/" className="flex items-center gap-2 font-semibold"><Pencil size={21} className="text-blue-600" />WhiteSpace</Link>
        <h1 className="text-2xl font-bold text-gray-900">
          {isSignin ? "Welcome back" : "Create your account"}
        </h1>

        {!isSignin && (
          <input
            className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-blue-500"
            type="text"
            aria-label="Name" autoComplete="name" placeholder="Your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            minLength={3}
            maxLength={50}
          />
        )}

        <input
          className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-blue-500"
          type="email"
          aria-label="Email" autoComplete="email" placeholder="Email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <div className="relative">
        <input
          className="w-full rounded-xl border border-slate-200 px-4 py-3 pr-12 text-sm focus:border-blue-500"
          aria-label="Password"
          autoComplete={isSignin ? "current-password" : "new-password"}
          type={visible ? "text" : "password"}
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={5}
          maxLength={50}
        />

        <button type="button" aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)}
          className="absolute inset-y-0 right-0 px-4 text-slate-500 hover:text-blue-600">
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-600 w-full text-center">{error}</p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 font-medium text-white hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading && <LoaderCircle className="animate-spin" size={18} />}
          {loading
            ? "Please wait..."
            : isSignin
              ? "Sign In"
              : "Sign Up"}
        </button>

        <p className="text-center text-sm text-gray-600">
          {isSignin ? (
            <>
              Don&apos;t have an account?{" "}
              <Link href="/signup" className="text-blue-600 hover:underline">
                Sign up
              </Link>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <Link href="/signin" className="text-blue-600 hover:underline">
                Sign in
              </Link>
            </>
          )}
        </p>
      </form>
    </div>
  );
}
