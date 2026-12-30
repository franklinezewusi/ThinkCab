"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { motion } from "framer-motion";
import {
  Car,
  MapPin,
  Users,
  Clock,
  CheckCircle2,
  LogOut,
  Loader2,
  Radio,
  History,
  ChevronDown,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  playChime,
  triggerVibration,
  requestNotificationPermission,
  showBrowserNotification,
} from "@/lib/alerts";
import {
  DRIVER_QUICK_STATUSES,
  DRIVER_LANDMARK_UPDATES,
} from "@/lib/driver-status";

interface OpenRequest {
  id: string;
  location_id: string;
  status: "PENDING_SPARK" | "ACTIVE" | "FULL" | "EXPIRED";
  student_count: number;
  slots_total: number;
  slots_claimed: number;
  last_tap_at: string;
  locations?: { name: string; short_code: string | null } | null;
}

interface ActiveClaim {
  id: string;
  request_id: string;
  driver_id: string;
  status: "ACTIVE" | "ARRIVED" | "CANCELLED" | "TIMED_OUT";
  claimed_at: string;
  eta_note?: string | null;
  ride_requests?: OpenRequest | null;
}

interface CompletedPickup {
  id: string;
  resolved_at: string;
  ride_requests?: {
    student_count: number;
    locations?: { name: string } | null;
  } | null;
}

export default function DriverDashboard() {
  const router = useRouter();
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sendingEta, setSendingEta] = useState(false);
  const [showLandmarks, setShowLandmarks] = useState(false);
  const [landmarkSearch, setLandmarkSearch] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [driverName, setDriverName] = useState("Cabman");
  const [cabId, setCabId] = useState("UNSET");
  const [isOnline, setIsOnline] = useState(false);
  const [requests, setRequests] = useState<OpenRequest[]>([]);
  const [activeClaim, setActiveClaim] = useState<ActiveClaim | null>(null);
  const [myClaimedRequestIds, setMyClaimedRequestIds] = useState<string[]>([]);
  const [completedCount, setCompletedCount] = useState(0);
  const [todayCount, setTodayCount] = useState(0);
  const [recentPickups, setRecentPickups] = useState<CompletedPickup[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const isClaimingRef = useRef(false);
  const seenRequestIdsRef = useRef<Set<string> | null>(null);
  const isOnlineRef = useRef(false);

  useEffect(() => {
    isOnlineRef.current = isOnline;
  }, [isOnline]);

  const getErrMsg = (err: unknown, fallback: string) =>
    err && typeof err === "object" && "message" in err
      ? String((err as { message: string }).message)
      : fallback;

  const loadQueue = useCallback(
    async (uid: string) => {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);

      const [
        { data: openReqs },
        { data: myClaim },
        { data: myClaims },
        { count: arrivedCount },
        { count: todayArrivedCount },
        { data: historyRows },
      ] = await Promise.all([
        supabase
          .from("ride_requests")
          .select(
            "id, location_id, status, student_count, slots_total, slots_claimed, last_tap_at, locations(name, short_code)",
          )
          .in("status", ["ACTIVE", "PENDING_SPARK"])
          .order("last_tap_at", { ascending: false }),
        supabase
          .from("driver_claims")
          .select(
            "id, request_id, driver_id, status, claimed_at, eta_note, ride_requests(id, location_id, status, student_count, slots_total, slots_claimed, last_tap_at, locations(name, short_code))",
          )
          .eq("driver_id", uid)
          .eq("status", "ACTIVE")
          .order("claimed_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("driver_claims")
          .select("request_id")
          .eq("driver_id", uid)
          .in("status", ["ACTIVE", "ARRIVED"]),
        supabase
          .from("driver_claims")
          .select("id", { count: "exact", head: true })
          .eq("driver_id", uid)
          .eq("status", "ARRIVED"),
        supabase
          .from("driver_claims")
          .select("id", { count: "exact", head: true })
          .eq("driver_id", uid)
          .eq("status", "ARRIVED")
          .gte("resolved_at", startOfToday.toISOString()),
        supabase
          .from("driver_claims")
          .select(
            "id, resolved_at, ride_requests(student_count, locations(name))",
          )
          .eq("driver_id", uid)
          .eq("status", "ARRIVED")
          .order("resolved_at", { ascending: false })
          .limit(5),
      ]);

      const incoming = (openReqs as unknown as OpenRequest[]) || [];
      setRequests(incoming);

      if (seenRequestIdsRef.current === null) {
        seenRequestIdsRef.current = new Set(incoming.map((r) => r.id));
      } else {
        const brandNew = incoming.filter(
          (r) => !seenRequestIdsRef.current!.has(r.id),
        );
        if (brandNew.length > 0 && isOnlineRef.current) {
          playChime("alert");
          triggerVibration([180, 80, 180]);
          const latest = brandNew[0];
          showBrowserNotification(
            "New ThinkCab Pickup!",
            `${latest.student_count} waiting at ${latest.locations?.name || "campus spot"}`,
          );
        }
        seenRequestIdsRef.current = new Set(incoming.map((r) => r.id));
      }

      setMyClaimedRequestIds((myClaims || []).map((c) => c.request_id));
      setCompletedCount(arrivedCount || 0);
      setTodayCount(todayArrivedCount || 0);
      setRecentPickups((historyRows as unknown as CompletedPickup[]) || []);

      const claim = (myClaim as unknown as ActiveClaim) || null;

      if (
        claim?.ride_requests &&
        (claim.ride_requests.status === "EXPIRED" ||
          claim.ride_requests.student_count === 0)
      ) {
        await supabase
          .from("driver_claims")
          .update({
            status: "CANCELLED",
            resolved_at: new Date().toISOString(),
          })
          .eq("id", claim.id);

        setActiveClaim(null);
        setShowLandmarks(false);
        setLandmarkSearch("");
        setError("The student cancelled this pickup alert.");
      } else {
        setActiveClaim(claim);
      }
    },
    [supabase],
  );

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/auth");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name, cab_id, role, is_onboarded, is_online")
        .eq("id", user.id)
        .single();

      if (!profile?.is_onboarded) {
        router.replace("/onboarding");
        return;
      }

      if (profile.role !== "driver") {
        router.replace("/student");
        return;
      }

      setUserId(user.id);
      setDriverName(
        profile.full_name || user.user_metadata?.full_name || "Cabman",
      );
      setCabId(profile.cab_id || "UNSET");
      setIsOnline(Boolean(profile.is_online));
      isOnlineRef.current = Boolean(profile.is_online);
      await loadQueue(user.id);
      setLoading(false);
    }

    init();
  }, [router, supabase, loadQueue]);

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel("driver-live-queue")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ride_requests" },
        () => loadQueue(userId),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "driver_claims" },
        () => loadQueue(userId),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, userId, loadQueue]);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  const handleToggleOnline = async () => {
    if (!userId) return;
    const next = !isOnline;
    setIsOnline(next);
    setError(null);
    if (next) requestNotificationPermission();

    const { error: toggleErr } = await supabase
      .from("profiles")
      .update({ is_online: next })
      .eq("id", userId);

    if (toggleErr) {
      console.error("Toggle online error:", toggleErr);
      setIsOnline(!next);
      setError("Could not update your availability status.");
    }
  };

  const handleSetEtaNote = async (note: string) => {
    if (!activeClaim || sendingEta) return;
    setSendingEta(true);
    setError(null);
    const nextNote = activeClaim.eta_note === note ? null : note;

    setActiveClaim((prev) => (prev ? { ...prev, eta_note: nextNote } : prev));

    const { error: etaErr } = await supabase
      .from("driver_claims")
      .update({ eta_note: nextNote })
      .eq("id", activeClaim.id);

    if (etaErr) {
      console.error("ETA note error:", etaErr);
      setError("Could not update status note.");
    }
    setSendingEta(false);
  };

  const handleClaim = async (req: OpenRequest) => {
    if (
      !userId ||
      activeClaim ||
      isClaimingRef.current ||
      myClaimedRequestIds.includes(req.id)
    ) {
      return;
    }
    isClaimingRef.current = true;
    setError(null);
    setBusyId(req.id);

    try {
      const { error: rpcErr } = await supabase.rpc("claim_ride_request", {
        p_request_id: req.id,
      });

      if (rpcErr) throw rpcErr;
      await loadQueue(userId);
    } catch (err: unknown) {
      console.error("Claim error:", err);
      setError(getErrMsg(err, "Could not claim this pickup."));
    } finally {
      isClaimingRef.current = false;
      setBusyId(null);
    }
  };

  const handleRelease = async () => {
    if (!userId || !activeClaim) return;
    const prevClaim = activeClaim;
    setActiveClaim(null);
    setShowLandmarks(false);
    setLandmarkSearch("");
    setError(null);

    try {
      const req = prevClaim.ride_requests;
      const tasks = [
        supabase
          .from("driver_claims")
          .update({
            status: "CANCELLED",
            resolved_at: new Date().toISOString(),
          })
          .eq("id", prevClaim.id),
      ];

      if (req) {
        const nextClaimed = Math.max(0, (req.slots_claimed || 1) - 1);
        tasks.push(
          supabase
            .from("ride_requests")
            .update({
              slots_claimed: nextClaimed,
              status: "ACTIVE",
            })
            .eq("id", req.id),
        );
      }

      const results = await Promise.all(tasks);
      const firstErr = results.find((r) => r.error)?.error;
      if (firstErr) throw firstErr;

      await loadQueue(userId);
    } catch (err: unknown) {
      console.error("Release error:", err);
      setActiveClaim(prevClaim);
      setError(getErrMsg(err, "Could not release this pickup."));
    }
  };

  const handleArrived = async () => {
    if (!userId || !activeClaim) return;
    const prevClaim = activeClaim;
    setActiveClaim(null);
    setShowLandmarks(false);
    setLandmarkSearch("");
    setCompletedCount((c) => c + 1);
    setTodayCount((c) => c + 1);
    setError(null);

    try {
      const { error: arriveErr } = await supabase
        .from("driver_claims")
        .update({
          status: "ARRIVED",
          resolved_at: new Date().toISOString(),
        })
        .eq("id", prevClaim.id);

      if (arriveErr) throw arriveErr;
      await loadQueue(userId);
    } catch (err: unknown) {
      console.error("Arrived error:", err);
      setActiveClaim(prevClaim);
      setCompletedCount((c) => Math.max(0, c - 1));
      setTodayCount((c) => Math.max(0, c - 1));
      setError(getErrMsg(err, "Could not mark arrival."));
    }
  };

  const handleSignOut = async () => {
    if (userId && isOnline) {
      await supabase
        .from("profiles")
        .update({ is_online: false })
        .eq("id", userId);
    }
    await supabase.auth.signOut();
    router.push("/auth");
    router.refresh();
  };

  const handleDeleteAccount = async () => {
    const confirmed = window.confirm(
      "Delete your ThinkCab account permanently? This cannot be undone.",
    );
    if (!confirmed) return;

    setDeletingAccount(true);
    setError(null);

    try {
      const res = await fetch("/api/delete-account", { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Could not delete account.");
      }
      await supabase.auth.signOut();
      router.push("/auth");
      router.refresh();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not delete account.",
      );
      setDeletingAccount(false);
    }
  };

  const timeAgo = (iso: string) => {
    const mins = Math.max(
      0,
      Math.floor((Date.now() - new Date(iso).getTime()) / 60000),
    );
    return mins === 0 ? "Just now" : `${mins}m ago`;
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-[#0B0E0D] flex items-center justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-[#0D73B8]" />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#0B0E0D] text-[#F4F6F5] px-4 py-6">
      <div className="max-w-md mx-auto space-y-5">
        {/* Top Bar */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl overflow-hidden flex items-center justify-center bg-[#0D73B8] shrink-0">
              <Image
                src="/Logo.png"
                alt="ThinkCab"
                width={36}
                height={36}
                className="w-full h-full object-cover scale-[1.9] translate-y-[6px]"
              />
            </div>
            <div>
              <p className="text-sm font-bold leading-none">
                Think<span className="text-[#0D73B8] italic">Cab</span>{" "}
                <span className="text-[10px] font-medium text-[#8E9B95] uppercase ml-1">
                  Driver
                </span>
              </p>
              <p className="text-[11px] text-[#8E9B95] mt-0.5">{cabId}</p>
            </div>
          </div>

          <button
            onClick={handleSignOut}
            className="h-9 px-3 rounded-xl bg-[#141917] border border-white/[0.07] text-xs text-[#8E9B95] hover:text-white flex items-center gap-1.5 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </header>

        {/* Online Toggle & Stats */}
        <section className="bg-[#141917] border border-white/[0.07] rounded-2xl p-5 flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold">
              {driverName.split(" ")[0]}
            </h1>
            <p className="text-xs text-[#8E9B95] mt-0.5">
              <span className="text-white font-medium">{todayCount}</span> today
              • <span>{completedCount}</span> all time
            </p>
          </div>

          <button
            onClick={handleToggleOnline}
            className={`h-9 px-3.5 rounded-full text-xs font-medium flex items-center gap-1.5 border transition-colors ${
              isOnline
                ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                : "bg-[#0B0E0D] border-white/[0.08] text-[#8E9B95]"
            }`}
          >
            <Radio
              className={`w-3.5 h-3.5 ${isOnline ? "animate-pulse" : ""}`}
            />
            {isOnline ? "Online" : "Offline"}
          </button>
        </section>

        {error && (
          <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        {/* Active Claimed Pickup */}
        {activeClaim && (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-[#0D73B8]/10 border border-[#0D73B8]/40 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#0D73B8] font-semibold">
                  Active Pickup
                </p>
                <h2 className="text-lg font-semibold text-white mt-0.5">
                  {activeClaim.ride_requests?.locations?.name || "Pickup Spot"}
                </h2>
                <p className="text-xs text-[#8E9B95] mt-1 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    {activeClaim.ride_requests?.student_count || 1} waiting
                  </span>
                  <span>• Claimed {timeAgo(activeClaim.claimed_at)}</span>
                </p>
              </div>
              <Car className="w-5 h-5 text-[#0D73B8]" />
            </div>

            {/* Compact Quick ETA / Status Chips + Searchable Landmark Picker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] uppercase tracking-wider text-[#8E9B95] font-medium">
                  Quick update for student
                </p>
                {activeClaim.eta_note && (
                  <span className="text-[10px] text-[#5AB2F5] font-medium truncate max-w-[160px]">
                    Sent: {activeClaim.eta_note}
                  </span>
                )}
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {DRIVER_QUICK_STATUSES.map((note) => {
                  const selected = activeClaim.eta_note === note;
                  return (
                    <button
                      key={note}
                      type="button"
                      disabled={sendingEta}
                      onClick={() => handleSetEtaNote(note)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap border transition-colors shrink-0 ${
                        selected
                          ? "bg-[#0D73B8] border-[#0D73B8] text-white"
                          : "bg-[#0B0E0D]/70 border-white/[0.08] text-[#C8D1CD] hover:border-white/20"
                      }`}
                    >
                      {note}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowLandmarks((v) => !v)}
                className="w-full h-9 px-3 rounded-xl bg-[#0B0E0D]/70 border border-white/[0.08] text-[11px] font-medium text-[#C8D1CD] hover:text-white flex items-center justify-between transition-colors"
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <MapPin className="w-3.5 h-3.5 text-[#0D73B8] shrink-0" />
                  <span className="truncate">
                    {DRIVER_LANDMARK_UPDATES.includes(
                      activeClaim.eta_note as (typeof DRIVER_LANDMARK_UPDATES)[number],
                    )
                      ? activeClaim.eta_note
                      : "I'm at a specific spot..."}
                  </span>
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#8E9B95] shrink-0 transition-transform ${
                    showLandmarks ? "rotate-180" : ""
                  }`}
                />
              </button>

              {showLandmarks && (
                <div className="bg-[#0B0E0D] border border-white/[0.08] rounded-xl p-2.5 space-y-2">
                  <input
                    type="text"
                    value={landmarkSearch}
                    onChange={(e) => setLandmarkSearch(e.target.value)}
                    placeholder="Filter spot (e.g. COLAW, Chapel, Gate)..."
                    className="w-full h-8 px-2.5 rounded-lg bg-[#141917] border border-white/[0.08] text-[11px] text-white placeholder:text-[#55615C] focus:outline-none focus:border-[#0D73B8]"
                  />
                  <div className="max-h-40 overflow-y-auto grid grid-cols-2 gap-1.5 pr-1">
                    {DRIVER_LANDMARK_UPDATES.filter((loc) =>
                      loc
                        .toLowerCase()
                        .includes(landmarkSearch.trim().toLowerCase()),
                    ).map((note) => {
                      const selected = activeClaim.eta_note === note;
                      return (
                        <button
                          key={note}
                          type="button"
                          disabled={sendingEta}
                          onClick={() => {
                            handleSetEtaNote(note);
                            setShowLandmarks(false);
                            setLandmarkSearch("");
                          }}
                          className={`px-2 py-1.5 rounded-lg text-[10px] font-medium text-left truncate border transition-colors ${
                            selected
                              ? "bg-[#0D73B8] border-[#0D73B8] text-white"
                              : "bg-[#141917] border-white/[0.06] text-[#C8D1CD] hover:border-white/20"
                          }`}
                        >
                          {note.replace(/^I'm at (the )?/, "")}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={handleRelease}
                className="h-10 rounded-xl bg-[#0B0E0D] border border-white/[0.08] text-xs font-medium text-[#C8D1CD] hover:text-white transition-colors"
              >
                Release
              </button>
              <button
                onClick={handleArrived}
                className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                Arrived
              </button>
            </div>
          </motion.section>
        )}

        {/* Live Pickup Queue */}
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs uppercase tracking-wider text-[#8E9B95] font-medium">
              Live Pickup Alerts
            </h2>
            <span className="text-[11px] text-[#8E9B95]">
              {requests.length} open
            </span>
          </div>

          {!isOnline ? (
            <div className="bg-[#141917] border border-white/[0.06] rounded-2xl p-6 text-center">
              <p className="text-sm text-[#8E9B95]">
                Go <span className="text-emerald-400 font-medium">Online</span>{" "}
                to see and claim live student alerts.
              </p>
            </div>
          ) : requests.length === 0 ? (
            <div className="bg-[#141917] border border-white/[0.06] rounded-2xl p-6 text-center">
              <p className="text-sm text-[#8E9B95]">
                No open pickup alerts right now.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {requests.map((req) => {
                const alreadyClaimedByMe = myClaimedRequestIds.includes(req.id);
                const isHighDemand = req.student_count >= 5;
                return (
                  <div
                    key={req.id}
                    className={`bg-[#141917] rounded-2xl p-4 flex items-center justify-between gap-3 border ${
                      isHighDemand
                        ? "border-amber-500/40"
                        : "border-white/[0.07]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-white font-medium text-sm">
                        <MapPin
                          className={`w-4 h-4 shrink-0 ${
                            isHighDemand ? "text-amber-400" : "text-[#0D73B8]"
                          }`}
                        />
                        <span className="truncate">
                          {req.locations?.name || "Campus Spot"}
                        </span>
                        {isHighDemand && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-400 shrink-0">
                            High demand
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-[#8E9B95] mt-1.5">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          {req.student_count} waiting
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {timeAgo(req.last_tap_at)}
                        </span>
                        <span>
                          {req.slots_claimed}/{req.slots_total} slots
                        </span>
                      </div>
                    </div>

                    <motion.button
                      whileTap={{ scale: 0.96 }}
                      disabled={
                        Boolean(activeClaim) ||
                        busyId === req.id ||
                        alreadyClaimedByMe
                      }
                      onClick={() => handleClaim(req)}
                      className="h-9 px-4 rounded-xl bg-[#0D73B8] hover:bg-[#1585D1] text-white text-xs font-semibold shrink-0 transition-colors disabled:opacity-40"
                    >
                      {busyId === req.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : alreadyClaimedByMe ? (
                        "Claimed"
                      ) : (
                        "Claim"
                      )}
                    </motion.button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Completed Pickups */}
        {recentPickups.length > 0 && (
          <section className="bg-[#141917] border border-white/[0.07] rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-xs text-[#C8D1CD] hover:text-white transition-colors"
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <History className="w-3.5 h-3.5 text-[#0D73B8]" />
                Recent Completed Pickups ({recentPickups.length})
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#8E9B95] transition-transform ${
                  showHistory ? "rotate-180" : ""
                }`}
              />
            </button>

            {showHistory && (
              <div className="border-t border-white/[0.06] divide-y divide-white/[0.05]">
                {recentPickups.map((item) => (
                  <div
                    key={item.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="text-white font-medium truncate">
                        {item.ride_requests?.locations?.name || "Campus Spot"}
                      </p>
                      <p className="text-[11px] text-[#8E9B95] mt-0.5">
                        {item.ride_requests?.student_count || 1} waiting
                      </p>
                    </div>
                    <span className="text-[11px] text-[#8E9B95] shrink-0">
                      {item.resolved_at
                        ? new Date(item.resolved_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "Done"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Subtle Delete Account Action */}
        <div className="pt-4 pb-2 text-center">
          <button
            type="button"
            disabled={deletingAccount}
            onClick={handleDeleteAccount}
            className="text-[11px] text-[#55615C] hover:text-red-400 transition-colors disabled:opacity-50"
          >
            {deletingAccount ? "Deleting account..." : "Delete my account"}
          </button>
        </div>
      </div>
    </main>
  );
}
