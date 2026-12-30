"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  MapPin,
  Clock,
  CheckCircle2,
  LogOut,
  Loader2,
  Radio,
  Users,
  X,
  Search,
  Car,
  Phone,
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

interface CampusLocation {
  id: string;
  name: string;
  category: "HOSTEL" | "CAFETERIA" | "LECTURE_HALL" | "OTHER";
  short_code: string | null;
  is_active: boolean;
}

interface ActiveRequest {
  id: string;
  location_id: string;
  status: "PENDING_SPARK" | "ACTIVE" | "FULL" | "EXPIRED";
  student_count: number;
  slots_total: number;
  slots_claimed: number;
  last_tap_at: string;
  locations?: { name: string; short_code: string | null } | null;
}

interface ClaimedDriver {
  id: string;
  driver_id: string;
  status: "ACTIVE" | "ARRIVED" | "CANCELLED" | "TIMED_OUT";
  eta_note?: string | null;
  profiles?: {
    full_name: string | null;
    cab_id: string | null;
    phone: string | null;
  } | null;
}

interface PastPickup {
  id: string;
  created_at: string;
  ride_requests?: {
    status: string;
    locations?: { name: string } | null;
  } | null;
}

export default function StudentDashboard() {
  const router = useRouter();
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [studentName, setStudentName] = useState("Student");
  const [department, setDepartment] = useState("");
  const [locations, setLocations] = useState<CampusLocation[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<string>("");
  const [recentLocationIds, setRecentLocationIds] = useState<string[]>([]);
  const [pastPickups, setPastPickups] = useState<PastPickup[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("ALL");
  const [activeRequest, setActiveRequest] = useState<ActiveRequest | null>(
    null,
  );
  const [claimedDrivers, setClaimedDrivers] = useState<ClaimedDriver[]>([]);
  const [hasTapped, setHasTapped] = useState(false);
  const [onlineDriversCount, setOnlineDriversCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const isCancellingRef = useRef(false);
  const prevArrivedRef = useRef(0);

  const loadLocations = useCallback(async () => {
    const { data, error } = await supabase
      .from("locations")
      .select("id, name, category, short_code, is_active")
      .eq("is_active", true)
      .order("name", { ascending: true });

    if (!error && data) {
      setLocations(data);
      setSelectedLocationId((prev) => prev || data[0]?.id || "");
    }
  }, [supabase]);

  const loadOnlineDrivers = useCallback(async () => {
    const { count } = await supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "driver")
      .eq("is_online", true);

    setOnlineDriversCount(count || 0);
  }, [supabase]);

  const loadRecentLocations = useCallback(
    async (uid: string) => {
      const { data } = await supabase
        .from("ride_taps")
        .select(
          "id, created_at, ride_requests(location_id, status, locations(name))",
        )
        .eq("student_id", uid)
        .order("created_at", { ascending: false })
        .limit(20);

      if (!data) return;

      const rows = data as unknown as {
        id: string;
        created_at: string;
        ride_requests?: {
          location_id?: string;
          status?: string;
          locations?: { name: string } | null;
        } | null;
      }[];

      const uniqueIds: string[] = [];
      for (const row of rows) {
        const locId = row.ride_requests?.location_id;
        if (locId && !uniqueIds.includes(locId)) {
          uniqueIds.push(locId);
        }
        if (uniqueIds.length === 3) break;
      }

      setRecentLocationIds(uniqueIds);
      setPastPickups(
        rows.slice(0, 5).map((r) => ({
          id: r.id,
          created_at: r.created_at,
          ride_requests: r.ride_requests
            ? {
                status: r.ride_requests.status || "EXPIRED",
                locations: r.ride_requests.locations || null,
              }
            : null,
        })),
      );
    },
    [supabase],
  );

  const loadMyActiveTap = useCallback(
    async (uid: string) => {
      const { data: tap } = await supabase
        .from("ride_taps")
        .select("request_id")
        .eq("student_id", uid)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!tap?.request_id) {
        setActiveRequest(null);
        setClaimedDrivers([]);
        setHasTapped(false);
        prevArrivedRef.current = 0;
        return;
      }

      const [{ data: req }, { data: claims }] = await Promise.all([
        supabase
          .from("ride_requests")
          .select(
            "id, location_id, status, student_count, slots_total, slots_claimed, last_tap_at, locations(name, short_code)",
          )
          .eq("id", tap.request_id)
          .in("status", ["PENDING_SPARK", "ACTIVE", "FULL"])
          .maybeSingle(),
        supabase
          .from("driver_claims")
          .select(
            "id, driver_id, status, eta_note, profiles:driver_id(full_name, cab_id, phone)",
          )
          .eq("request_id", tap.request_id)
          .in("status", ["ACTIVE", "ARRIVED"]),
      ]);

      if (req) {
        const nextClaims = (claims as unknown as ClaimedDriver[]) || [];
        const nextArrived = nextClaims.filter(
          (c) => c.status === "ARRIVED",
        ).length;

        if (nextArrived > prevArrivedRef.current) {
          playChime("arrived");
          triggerVibration([200, 100, 200]);
          showBrowserNotification(
            "Your ThinkCab has arrived!",
            `Head to ${(req as unknown as ActiveRequest).locations?.name || "your pickup spot"} now.`,
          );
        }
        prevArrivedRef.current = nextArrived;

        setActiveRequest(req as unknown as ActiveRequest);
        setClaimedDrivers(nextClaims);
        setHasTapped(true);
      } else {
        setActiveRequest(null);
        setClaimedDrivers([]);
        setHasTapped(false);
        prevArrivedRef.current = 0;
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
        .select("full_name, department, level, role, is_onboarded")
        .eq("id", user.id)
        .single();

      if (!profile?.is_onboarded) {
        router.replace("/onboarding");
        return;
      }

      if (profile.role === "driver") {
        router.replace("/driver");
        return;
      }

      setUserId(user.id);
      setStudentName(
        profile.full_name || user.user_metadata?.full_name || "Student",
      );
      setDepartment(
        [profile.department, profile.level].filter(Boolean).join(" • "),
      );

      await Promise.all([
        loadLocations(),
        loadMyActiveTap(user.id),
        loadRecentLocations(user.id),
        loadOnlineDrivers(),
      ]);
      setLoading(false);
    }

    init();
  }, [
    router,
    supabase,
    loadLocations,
    loadMyActiveTap,
    loadRecentLocations,
    loadOnlineDrivers,
  ]);

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel("student-ride-requests")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ride_requests" },
        () => {
          if (!isCancellingRef.current) {
            loadMyActiveTap(userId);
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "driver_claims" },
        () => {
          if (!isCancellingRef.current) {
            loadMyActiveTap(userId);
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "profiles" },
        () => {
          loadOnlineDrivers();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, userId, loadMyActiveTap, loadOnlineDrivers]);

  const handleSendAlert = async (overrideLocationId?: string) => {
    const targetLocationId = overrideLocationId || selectedLocationId;
    if (!userId || !targetLocationId) return;
    if (overrideLocationId) setSelectedLocationId(overrideLocationId);

    setError(null);
    setSubmitting(true);

    try {
      await requestNotificationPermission();

      const nowIso = new Date().toISOString();
      const expiresIso = new Date(Date.now() + 5 * 60 * 1000).toISOString();

      const { data: existing } = await supabase
        .from("ride_requests")
        .select("id, student_count, slots_total, slots_claimed, status")
        .eq("location_id", targetLocationId)
        .in("status", ["PENDING_SPARK", "ACTIVE"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      let requestId: string;

      if (existing) {
        requestId = existing.id;
        const nextCount = (existing.student_count || 0) + 1;
        const nextSlotsTotal =
          nextCount >= 5
            ? Math.max(existing.slots_total || 2, 4)
            : existing.slots_total || 2;

        await supabase
          .from("ride_requests")
          .update({
            student_count: nextCount,
            slots_total: nextSlotsTotal,
            last_tap_at: nowIso,
            status: "ACTIVE",
          })
          .eq("id", existing.id);
      } else {
        const { data: created, error: insertErr } = await supabase
          .from("ride_requests")
          .insert({
            location_id: targetLocationId,
            status: "ACTIVE",
            student_count: 1,
            slots_total: 2,
            slots_claimed: 0,
            is_class_rep_override: false,
            last_tap_at: nowIso,
            expires_at: expiresIso,
          })
          .select("id")
          .single();

        if (insertErr) throw insertErr;
        requestId = created.id;
      }

      const { error: tapErr } = await supabase.from("ride_taps").insert({
        request_id: requestId,
        student_id: userId,
      });

      if (tapErr) throw tapErr;

      await Promise.all([loadMyActiveTap(userId), loadRecentLocations(userId)]);
    } catch (err: unknown) {
      console.error("Send alert error:", err);
      const message =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Could not send alert right now.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLeaveQueue = async () => {
    if (!userId || !activeRequest) return;

    isCancellingRef.current = true;
    const prevRequest = activeRequest;
    const prevDrivers = claimedDrivers;

    setActiveRequest(null);
    setClaimedDrivers([]);
    setHasTapped(false);
    prevArrivedRef.current = 0;
    setError(null);

    try {
      const newCount = Math.max(0, (prevRequest.student_count || 1) - 1);

      await Promise.all([
        supabase
          .from("ride_taps")
          .delete()
          .eq("request_id", prevRequest.id)
          .eq("student_id", userId),
        supabase
          .from("ride_requests")
          .update({
            student_count: newCount,
            status: newCount === 0 ? "EXPIRED" : prevRequest.status,
          })
          .eq("id", prevRequest.id),
      ]);
    } catch (err) {
      setActiveRequest(prevRequest);
      setClaimedDrivers(prevDrivers);
      setHasTapped(true);
      setError(
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Could not cancel alert. Please try again.",
      );
    } finally {
      setTimeout(() => {
        isCancellingRef.current = false;
      }, 500);
    }
  };

  const handleSignOut = async () => {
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

  const selectedLocation = locations.find((l) => l.id === selectedLocationId);
  const recentLocations = recentLocationIds
    .map((id) => locations.find((l) => l.id === id))
    .filter((l): l is CampusLocation => Boolean(l));
  const filteredLocations = locations.filter((loc) => {
    const matchesCategory =
      activeCategory === "ALL" || loc.category === activeCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      loc.name.toLowerCase().includes(q) ||
      (loc.short_code?.toLowerCase().includes(q) ?? false);
    return matchesCategory && matchesSearch;
  });

  if (loading) {
    return (
      <main className="min-h-screen bg-[#0B0E0D] flex items-center justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-[#0D73B8]" />
      </main>
    );
  }

  const arrivedCount = claimedDrivers.filter(
    (c) => c.status === "ARRIVED",
  ).length;
  const cabArrived = arrivedCount > 0;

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
                Think<span className="text-[#0D73B8] italic">Cab</span>
              </p>
              <p className="text-[11px] text-[#8E9B95] mt-0.5">
                {department || "Student"}
              </p>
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

        {/* Greeting & Online Drivers Badge */}
        <section className="bg-[#141917] border border-white/[0.07] rounded-2xl p-5 flex items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              Hi, {studentName.split(" ")[0]}
            </h1>
            <p className="text-xs text-[#8E9B95] mt-1">
              Tap your pickup spot to alert verified campus cab drivers in real
              time.
            </p>
          </div>
          <span
            className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
              onlineDriversCount > 0
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                : "bg-[#0B0E0D] border-white/[0.08] text-[#8E9B95]"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                onlineDriversCount > 0
                  ? "bg-emerald-400 animate-pulse"
                  : "bg-[#55615C]"
              }`}
            />
            {onlineDriversCount} online
          </span>
        </section>

        {/* Active Request Status */}
        <AnimatePresence mode="wait">
          {hasTapped && activeRequest && (
            <motion.section
              key="active"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              transition={{ duration: 0.15 }}
              className={`rounded-2xl p-5 space-y-4 border ${
                cabArrived
                  ? "bg-emerald-500/15 border-emerald-400/50"
                  : activeRequest.slots_claimed > 0
                    ? "bg-emerald-500/10 border-emerald-500/30"
                    : "bg-[#0D73B8]/10 border-[#0D73B8]/40"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p
                    className={`text-[11px] uppercase tracking-wider font-semibold ${
                      cabArrived || activeRequest.slots_claimed > 0
                        ? "text-emerald-400"
                        : "text-[#0D73B8]"
                    }`}
                  >
                    {cabArrived
                      ? `${arrivedCount === 1 ? "Cab" : `${arrivedCount} Cabs`} Has Arrived!`
                      : activeRequest.slots_claimed > 0
                        ? `${activeRequest.slots_claimed} Cab${
                            activeRequest.slots_claimed === 1 ? "" : "s"
                          } On The Way`
                        : "Alert Broadcasted"}
                  </p>
                  <h2 className="text-base font-semibold text-white mt-0.5">
                    {activeRequest.locations?.name || "Pickup Spot"}
                  </h2>
                  <p className="text-xs text-[#8E9B95] mt-1 flex items-center gap-3">
                    {cabArrived ? (
                      <span>Head to your pickup spot now.</span>
                    ) : (
                      <>
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" />
                          {activeRequest.student_count} waiting
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {activeRequest.slots_claimed}/
                          {activeRequest.slots_total} claimed
                        </span>
                      </>
                    )}
                  </p>
                </div>
                {cabArrived ? (
                  <Car className="w-5 h-5 text-emerald-400 shrink-0 mt-1" />
                ) : activeRequest.slots_claimed > 0 ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-1" />
                ) : (
                  <Loader2 className="w-5 h-5 animate-spin text-[#0D73B8] shrink-0 mt-1" />
                )}
              </div>

              {claimedDrivers.length > 0 && (
                <div className="space-y-2 pt-1">
                  {claimedDrivers.map((claim) => {
                    const firstName =
                      claim.profiles?.full_name?.trim().split(" ")[0] ||
                      "Driver";
                    const cabId = claim.profiles?.cab_id || "Cab";
                    const phone = claim.profiles?.phone?.trim() || null;

                    return (
                      <div
                        key={claim.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-[#0B0E0D]/70 border border-white/[0.08] px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-semibold text-white truncate">
                              {firstName}
                            </p>
                            <span className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded bg-white/[0.08] text-[#C8D1CD]">
                              {cabId}
                            </span>
                          </div>
                          <p
                            className={`text-[10px] mt-0.5 ${
                              claim.status === "ARRIVED"
                                ? "text-emerald-400 font-medium"
                                : claim.eta_note
                                  ? "text-[#5AB2F5] font-medium"
                                  : "text-[#8E9B95]"
                            }`}
                          >
                            {claim.status === "ARRIVED"
                              ? "At pickup spot"
                              : claim.eta_note || "On the way"}
                          </p>
                        </div>

                        {phone && (
                          <a
                            href={`tel:${phone}`}
                            className="h-8 px-3 rounded-lg bg-[#0D73B8]/20 hover:bg-[#0D73B8]/30 border border-[#0D73B8]/40 text-[#5AB2F5] text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            Call
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                onClick={handleLeaveQueue}
                className={`w-full h-10 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                  cabArrived
                    ? "bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                    : "bg-[#0B0E0D] border border-white/[0.08] text-[#C8D1CD] hover:text-white"
                }`}
              >
                {cabArrived ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Got it, dismiss
                  </>
                ) : (
                  <>
                    <X className="w-3.5 h-3.5" />
                    Cancel Alert
                  </>
                )}
              </button>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Campus Locations Grid */}
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs uppercase tracking-wider text-[#8E9B95] font-medium">
              Select Pickup Spot
            </h2>
            <span className="text-[11px] text-[#8E9B95]">
              {filteredLocations.length} spots
            </span>
          </div>

          {recentLocations.length > 0 && !hasTapped && (
            <div className="space-y-2">
              <p className="text-[11px] text-[#8E9B95] px-1">
                Recent • One-tap alert
              </p>
              <div className="flex flex-wrap gap-2">
                {recentLocations.map((loc) => (
                  <button
                    key={loc.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSendAlert(loc.id)}
                    className="h-9 px-3 rounded-xl bg-[#0D73B8]/10 hover:bg-[#0D73B8]/20 border border-[#0D73B8]/30 text-xs font-medium text-white inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <Clock className="w-3 h-3 text-[#0D73B8]" />
                    {loc.short_code || loc.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="relative">
            <Search className="w-4 h-4 text-[#8E9B95] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              disabled={hasTapped}
              placeholder="Search pickup spot (e.g. 1500, Hostel, Gate)..."
              className="w-full h-10 pl-9 pr-8 rounded-xl bg-[#141917] border border-white/[0.08] text-xs text-white placeholder:text-[#55615C] focus:outline-none focus:border-[#0D73B8] transition-colors disabled:opacity-50"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8E9B95] hover:text-white"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {[
              { id: "ALL", label: "All" },
              { id: "LECTURE_HALL", label: "Lecture Halls" },
              { id: "HOSTEL", label: "Hostels" },
              { id: "CAFETERIA", label: "Cafeteria" },
              { id: "OTHER", label: "Other" },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                disabled={hasTapped}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-medium whitespace-nowrap border transition-colors disabled:opacity-50 ${
                  activeCategory === cat.id
                    ? "bg-[#0D73B8] border-[#0D73B8] text-white"
                    : "bg-[#141917] border-white/[0.07] text-[#8E9B95] hover:text-white"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {locations.length === 0 ? (
            <div className="bg-[#141917] border border-white/[0.06] rounded-2xl p-6 text-center text-xs text-[#8E9B95]">
              No active campus locations found yet. Add spots in your Supabase{" "}
              <code className="text-white">locations</code> table.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {filteredLocations.length === 0 ? (
                <div className="col-span-2 bg-[#141917] border border-white/[0.06] rounded-2xl p-6 text-center text-xs text-[#8E9B95]">
                  No pickup spots match &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                filteredLocations.map((loc) => {
                  const active = selectedLocationId === loc.id;
                  return (
                    <button
                      key={loc.id}
                      type="button"
                      disabled={hasTapped}
                      onClick={() => setSelectedLocationId(loc.id)}
                      className={`p-3.5 rounded-xl border text-left transition-all disabled:opacity-60 ${
                        active
                          ? "bg-[#0D73B8]/15 border-[#0D73B8] text-white"
                          : "bg-[#141917] border-white/[0.06] text-[#C8D1CD] hover:border-white/[0.15]"
                      }`}
                    >
                      <MapPin
                        className={`w-4 h-4 mb-2 ${
                          active ? "text-[#0D73B8]" : "text-[#8E9B95]"
                        }`}
                      />
                      <p className="text-xs font-medium leading-snug">
                        {loc.name}
                      </p>
                      <p className="text-[10px] text-[#8E9B95] mt-1 uppercase">
                        {loc.short_code || loc.category.replace("_", " ")}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </section>

        {/* Past Pickups */}
        {pastPickups.length > 0 && (
          <section className="bg-[#141917] border border-white/[0.07] rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-xs text-[#C8D1CD] hover:text-white transition-colors"
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <History className="w-3.5 h-3.5 text-[#0D73B8]" />
                Past Pickups ({pastPickups.length})
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#8E9B95] transition-transform ${
                  showHistory ? "rotate-180" : ""
                }`}
              />
            </button>

            {showHistory && (
              <div className="border-t border-white/[0.06] divide-y divide-white/[0.05]">
                {pastPickups.map((item) => (
                  <div
                    key={item.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <p className="text-white font-medium truncate">
                      {item.ride_requests?.locations?.name || "Campus Spot"}
                    </p>
                    <span className="text-[11px] text-[#8E9B95] shrink-0">
                      {new Date(item.created_at).toLocaleDateString([], {
                        month: "short",
                        day: "numeric",
                      })}{" "}
                      •{" "}
                      {new Date(item.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {error && (
          <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        {/* Primary CTA */}
        {!hasTapped && locations.length > 0 && (
          <motion.button
            whileTap={{ scale: 0.98 }}
            disabled={submitting || !selectedLocationId}
            onClick={() => handleSendAlert()}
            className="w-full h-12 rounded-xl bg-[#0D73B8] hover:bg-[#1585D1] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <Radio className="w-4 h-4" />
                Send Cab Alert • {selectedLocation?.name}
              </>
            )}
          </motion.button>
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
