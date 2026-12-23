"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import { ArrowLeft, ArrowUpRight, CirclePlus, LayoutDashboard, LogOut, Search, Users } from "lucide-react";
import { BACKEND_URL } from "@/config";
import { clearToken, getToken } from "@/lib/auth";

type Room = {
  id: number;
  name: string;
  slug: string;
  role: "OWNER" | "EDITOR" | "VIEWER";
  memberCount: number;
  createdAt: string;
};

export default function RoomsDashboard() {
  const router = useRouter();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const filteredRooms = rooms.filter(room => room.name.toLowerCase().includes(query.trim().toLowerCase()));
  const [previousBoard, setPreviousBoard] = useState<number | null>(null);

  async function openPersonalBoard() {
    const token = getToken();
    if (!token) return router.replace("/signin");
    try {
      const { data } = await axios.post(BACKEND_URL + "/room/default", {}, {
        headers: { Authorization: "Bearer " + token },
      });
      router.push("/canvas/" + data.roomId);
    } catch (cause) {
      if (axios.isAxiosError(cause) && cause.response?.status === 401) return router.replace("/signin");
      setError(apiError(cause, "Could not open your personal board."));
    }
  }

  async function loadRooms() {
    const token = getToken();
    if (!token) {
      router.replace("/signin");
      return;
    }
    try {
      const response = await axios.get(`${BACKEND_URL}/rooms`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setRooms(response.data.rooms);
      const from = Number(new URLSearchParams(window.location.search).get("from"));
      if (response.data.rooms.some((room: Room) => room.id === from)) setPreviousBoard(from);
    } catch (cause) {
      if (axios.isAxiosError(cause) && cause.response?.status === 401) {
        clearToken();
        router.replace("/signin");
        return;
      }
      setError(apiError(cause, "Could not load your rooms."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadRooms();
  }, []);

  async function createRoom(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = getToken();
    if (!token) return router.replace("/signin");
    setCreating(true);
    setError(null);
    try {
      const response = await axios.post(
        `${BACKEND_URL}/room`,
        { name },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      setQuery("");
      router.push(`/canvas/${response.data.roomId}`);
    } catch (cause) {
      setError(apiError(cause, "Could not create this room."));
    } finally {
      setCreating(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f7f4] px-5 py-8 text-[#242424] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-5 flex items-center justify-between">
          <button type="button" title="Open personal board" onClick={openPersonalBoard} className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <LayoutDashboard className="h-5 w-5" /> WhiteSpace
          </button>
          <button
            onClick={() => { clearToken(); router.replace("/"); }}
            className="inline-flex items-center gap-2 rounded-full border border-black/10 px-4 py-2 text-sm text-neutral-600 transition hover:bg-white"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </header>
        <nav className="mb-8 flex items-center gap-5 text-sm text-neutral-600">
          {previousBoard && <Link href={"/canvas/" + previousBoard} className="inline-flex items-center gap-1 hover:text-black">
            <ArrowLeft size={16} /> Back to board
          </Link>}
          <Link href="/" className="hover:text-black">Landing page</Link>
        </nav>

        <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="mb-2 text-sm font-medium uppercase tracking-[0.18em] text-neutral-500">Your workspace</p>
            <h1 className="text-4xl font-semibold tracking-tight">Rooms</h1>
            <p className="mt-2 text-neutral-600">Pick up a board or create a space for your next idea.</p>
          </div>
          <form onSubmit={createRoom} className="flex w-full gap-2 sm:w-auto">
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Name a room"
              aria-label="Room name"
              minLength={2}
              maxLength={20}
              required
              className="min-w-0 flex-1 rounded-xl border border-black/10 bg-white px-4 py-3 text-sm outline-none transition focus:border-neutral-500 sm:w-56"
            />
            <button disabled={creating} className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#242424] px-4 py-3 text-sm font-medium text-white transition hover:bg-black disabled:opacity-60">
              <CirclePlus className="h-4 w-4" /> {creating ? "Creating" : "New room"}
            </button>
          </form>
        </div>

        {error && <p role="alert" className="mb-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

        {rooms.length > 0 && <div className="mb-5 flex items-center justify-between gap-4">
          <label className="flex min-w-0 items-center gap-2 rounded-xl border border-black/10 bg-white px-3 text-neutral-500 focus-within:border-blue-500">
            <Search size={16} />
            <input type="search" aria-label="Search rooms" placeholder="Search rooms" value={query}
              onChange={event => setQuery(event.target.value)} className="min-w-0 py-2.5 text-sm text-neutral-900 outline-none" />
          </label>
          <span role="status" className="shrink-0 text-sm text-neutral-500">{filteredRooms.length} of {rooms.length}</span>
        </div>}
        {loading ? (
          <div className="rounded-2xl border border-black/5 bg-white p-8 text-neutral-500">Loading rooms…</div>
        ) : rooms.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-black/15 bg-white/60 px-6 py-16 text-center">
            <h2 className="text-xl font-medium">No rooms yet</h2>
            <p className="mt-2 text-sm text-neutral-500">Create a room above to start your first shared board.</p>
          </div>
        ) : (
          filteredRooms.length === 0 ? <p className="py-12 text-center text-neutral-600">No matching rooms. <button onClick={() => setQuery("")} className="font-medium text-blue-600">Clear search</button></p> :
          <div className="grid gap-4 sm:grid-cols-2">
            {filteredRooms.map((room, i) => (
              <article key={room.id} style={{ animationDelay: Math.min(i, 5) * 45 + "ms" }} className="arrive group rounded-2xl border border-black/[0.07] bg-white p-5 shadow-[0_2px_12px_rgba(0,0,0,.025)] transition hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(0,0,0,.07)]">
                <div className="mb-8 flex items-start justify-between">
                  <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#f1f0ec] text-neutral-600 transition-colors group-hover:bg-blue-50 group-hover:text-blue-600">
                    <LayoutDashboard className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-[#f5f4f1] px-3 py-1 text-xs font-medium capitalize text-neutral-600">{room.role.toLowerCase()}</span>
                </div>
                <h2 className="truncate text-xl font-semibold tracking-tight">{room.name}</h2>
                <p className="mt-2 flex items-center gap-1.5 text-sm text-neutral-500">
                  <Users className="h-4 w-4" /> {room.memberCount} {room.memberCount === 1 ? "member" : "members"}
                  <span className="px-1">·</span> Created {new Date(room.createdAt).toLocaleDateString()}
                </p>
                <div className="mt-6 flex gap-2 border-t border-black/[0.06] pt-4">
                  <Link href={`/canvas/${room.id}`} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#242424] px-3 py-2.5 text-sm font-medium text-white transition hover:bg-black">
                    Open board <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </Link>
                  <Link href={`/rooms/${room.id}`} className="rounded-lg border border-black/10 px-3 py-2.5 text-sm font-medium transition hover:bg-[#f7f7f4]">Manage</Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

function apiError(error: unknown, fallback: string) {
  return axios.isAxiosError(error) ? error.response?.data?.message ?? fallback : fallback;
}
