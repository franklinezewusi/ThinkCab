"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  ShieldCheck,
  Car,
  MapPin,
  Plus,
  CheckCircle2,
  XCircle,
  Loader2,
  LogOut,
  Users,
  Activity,
  Phone,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface DriverProfile {
  id: string;
  full_name: string | null;
  cab_id: string | null;
  phone: string | null;
  is_online: boolean;
  is_verified: boolean;
  created_at: string;
}

interface CampusLocation {
  id: string;
  name: string;
  category: "HOSTEL" | "CAFETERIA" | "LECTURE_HALL" | "OTHER";
  short_code: string | null;
  is_active: boolean;
}

export default function AdminDashboard() {
  const router = useRouter();
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"drivers" | "locations">("drivers");
  const [drivers, setDrivers] = useState<DriverProfile[]>([]);
  const [locations, setLocations] = useState<CampusLocation[]>([]);
  const [stats, setStats] = useState({
    ridesToday: 0,
    ridesTotal: 0,
    activeAlerts: 0,
    onlineDrivers: 0,
  });

  // New location form state
  const [newName, setNewName] = useState("");
  const [newShortCode, setNewShortCode] = useState("");
  const [newCategory, setNewCategory] =
    useState<CampusLocation["category"]>("LECTURE_HALL");
  const [savingLoc, setSavingLoc] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      { data: driverRows },
      { data: locationRows },
      { count: ridesToday },
      { count: ridesTotal },
      { count: activeAlerts },
    ] = await Promise.all([
      supabase
        .from("profiles")
        .select(
          "id, full_name, cab_id, phone, is_online, is_verified, created_at",
        )
        .eq("role", "driver")
        .order("is_verified", { ascending: true })
        .order("created_at", { ascending: false }),
      supabase
        .from("locations")
        .select("id, name, category, short_code, is_active")
        .order("name", { ascending: true }),
      supabase
        .from("ride_requests")
        .select("id", { count: "exact", head: true })
        .gte("created_at", startOfToday.toISOString()),
      supabase
        .from("ride_requests")
        .select("id", { count: "exact", head: true }),
      supabase
        .from("ride_requests")
        .select("id", { count: "exact", head: true })
        .in("status", ["ACTIVE", "PENDING_SPARK"]),
    ]);

    const dList = (driverRows as DriverProfile[]) || [];
    setDrivers(dList);
    setLocations((locationRows as CampusLocation[]) || []);
    setStats({
      ridesToday: ridesToday || 0,
      ridesTotal: ridesTotal || 0,
      activeAlerts: activeAlerts || 0,
      onlineDrivers: dList.filter((d) => d.is_online).length,
    });
  }, [supabase]);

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
        .select("role, is_admin")
        .eq("id", user.id)
        .single();

      if (!profile?.is_admin) {
        router.replace(profile?.role === "driver" ? "/driver" : "/student");
        return;
      }

      await loadData();
      setLoading(false);
    }

    init();
  }, [router, supabase, loadData]);

  const handleToggleVerify = async (driver: DriverProfile) => {
    setBusyId(driver.id);
    setError(null);
    const next = !driver.is_verified;

    setDrivers((prev) =>
      prev.map((d) => (d.id === driver.id ? { ...d, is_verified: next } : d)),
    );

    const { error: updErr } = await supabase
      .from("profiles")
      .update({ is_verified: next })
      .eq("id", driver.id);

    if (updErr) {
      setError("Could not update driver verification.");
      setDrivers((prev) =>
        prev.map((d) =>
          d.id === driver.id ? { ...d, is_verified: !next } : d,
        ),
      );
    }
    setBusyId(null);
  };

  const handleToggleLocation = async (loc: CampusLocation) => {
    setBusyId(loc.id);
    setError(null);
    const next = !loc.is_active;

    setLocations((prev) =>
      prev.map((l) => (l.id === loc.id ? { ...l, is_active: next } : l)),
    );

    const { error: updErr } = await supabase
      .from("locations")
      .update({ is_active: next })
      .eq("id", loc.id);

    if (updErr) {
      setError("Could not update location status.");
      setLocations((prev) =>
        prev.map((l) => (l.id === loc.id ? { ...l, is_active: !next } : l)),
      );
    }
    setBusyId(null);
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSavingLoc(true);
    setError(null);

    const { error: insErr } = await supabase.from("locations").insert({
      name: newName.trim(),
      short_code: newShortCode.trim() || null,
      category: newCategory,
      is_active: true,
    });

    if (insErr) {
      setError(insErr.message || "Could not add location.");
    } else {
      setNewName("");
      setNewShortCode("");
      await loadData();
    }
    setSavingLoc(false);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/auth");
    router.refresh();
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-[#0B0E0D] flex items-center justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-[#0D73B8]" />
      </main>
    );
  }

  const pendingCount = drivers.filter((d) => !d.is_verified).length;

  return (
    <main className="min-h-screen bg-[#0B0E0D] text-[#F4F6F5] px-4 py-6">
      <div className="max-w-lg mx-auto space-y-5">
        {/* Header */}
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
                <span className="text-[10px] font-medium text-amber-400 uppercase ml-1">
                  Admin
                </span>
              </p>
              <p className="text-[11px] text-[#8E9B95] mt-0.5">
                Verification &amp; Campus Controls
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

        {/* Quick Stats Grid */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { label: "Rides Today", value: stats.ridesToday, icon: Activity },
            { label: "All Time", value: stats.ridesTotal, icon: ShieldCheck },
            { label: "Open Alerts", value: stats.activeAlerts, icon: Users },
            { label: "Drivers Online", value: stats.onlineDrivers, icon: Car },
          ].map((s) => (
            <div
              key={s.label}
              className="bg-[#141917] border border-white/[0.07] rounded-2xl p-3.5"
            >
              <s.icon className="w-3.5 h-3.5 text-[#0D73B8] mb-2" />
              <p className="text-xl font-bold text-white leading-none">
                {s.value}
              </p>
              <p className="text-[10px] text-[#8E9B95] mt-1">{s.label}</p>
            </div>
          ))}
        </section>

        {error && (
          <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        {/* Tabs */}
        <div className="grid grid-cols-2 gap-2 bg-[#141917] p-1 rounded-xl border border-white/[0.07]">
          <button
            onClick={() => setTab("drivers")}
            className={`h-9 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
              tab === "drivers"
                ? "bg-[#0D73B8] text-white"
                : "text-[#8E9B95] hover:text-white"
            }`}
          >
            <Car className="w-3.5 h-3.5" />
            Drivers
            {pendingCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-semibold">
                {pendingCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setTab("locations")}
            className={`h-9 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
              tab === "locations"
                ? "bg-[#0D73B8] text-white"
                : "text-[#8E9B95] hover:text-white"
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            Locations ({locations.length})
          </button>
        </div>

        {/* Drivers Tab */}
        {tab === "drivers" && (
          <section className="space-y-2.5">
            {drivers.length === 0 ? (
              <div className="bg-[#141917] border border-white/[0.06] rounded-2xl p-6 text-center text-xs text-[#8E9B95]">
                No driver accounts found yet.
              </div>
            ) : (
              drivers.map((driver) => (
                <div
                  key={driver.id}
                  className="bg-[#141917] border border-white/[0.07] rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-white truncate">
                        {driver.full_name || "Unnamed Driver"}
                      </p>
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          driver.is_online ? "bg-emerald-400" : "bg-[#55615C]"
                        }`}
                      />
                    </div>
                    <div className="flex items-center flex-wrap gap-2 text-[11px] text-[#8E9B95] mt-1">
                      <span className="font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-[#C8D1CD]">
                        {driver.cab_id || "NO CAB ID"}
                      </span>
                      {driver.phone && (
                        <a
                          href={`tel:${driver.phone}`}
                          className="inline-flex items-center gap-1 text-[#5AB2F5] hover:underline"
                        >
                          <Phone className="w-3 h-3" />
                          {driver.phone}
                        </a>
                      )}
                    </div>
                  </div>

                  <button
                    disabled={busyId === driver.id}
                    onClick={() => handleToggleVerify(driver)}
                    className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border shrink-0 transition-colors disabled:opacity-50 ${
                      driver.is_verified
                        ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400 hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-400"
                        : "bg-[#0D73B8] border-[#0D73B8] text-white hover:bg-[#1585D1]"
                    }`}
                  >
                    {busyId === driver.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : driver.is_verified ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verified
                      </>
                    ) : (
                      "Approve"
                    )}
                  </button>
                </div>
              ))
            )}
          </section>
        )}

        {/* Locations Tab */}
        {tab === "locations" && (
          <section className="space-y-4">
            {/* Add New Location Form */}
            <form
              onSubmit={handleAddLocation}
              className="bg-[#141917] border border-white/[0.07] rounded-2xl p-4 space-y-3"
            >
              <p className="text-xs font-semibold text-white">
                Add Pickup Spot
              </p>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Spot name (e.g. 1500 Lecture Theatre)"
                className="w-full h-10 px-3 rounded-xl bg-[#0B0E0D] border border-white/[0.08] text-xs text-white placeholder:text-[#55615C] focus:outline-none focus:border-[#0D73B8]"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={newShortCode}
                  onChange={(e) => setNewShortCode(e.target.value)}
                  placeholder="Short code (e.g. 1500 LT)"
                  className="h-10 px-3 rounded-xl bg-[#0B0E0D] border border-white/[0.08] text-xs text-white placeholder:text-[#55615C] focus:outline-none focus:border-[#0D73B8]"
                />
                <select
                  value={newCategory}
                  onChange={(e) =>
                    setNewCategory(e.target.value as CampusLocation["category"])
                  }
                  className="h-10 px-3 rounded-xl bg-[#0B0E0D] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-[#0D73B8]"
                >
                  <option value="LECTURE_HALL">Lecture Hall</option>
                  <option value="HOSTEL">Hostel</option>
                  <option value="CAFETERIA">Cafeteria</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={savingLoc || !newName.trim()}
                className="w-full h-10 rounded-xl bg-[#0D73B8] hover:bg-[#1585D1] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {savingLoc ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    Add Spot
                  </>
                )}
              </button>
            </form>

            {/* Locations List */}
            <div className="space-y-2">
              {locations.map((loc) => (
                <div
                  key={loc.id}
                  className={`bg-[#141917] border rounded-2xl px-4 py-3 flex items-center justify-between gap-3 ${
                    loc.is_active
                      ? "border-white/[0.07]"
                      : "border-white/[0.04] opacity-60"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">
                      {loc.name}
                    </p>
                    <p className="text-[10px] text-[#8E9B95] uppercase mt-0.5">
                      {loc.short_code || loc.category.replace("_", " ")}
                    </p>
                  </div>
                  <button
                    disabled={busyId === loc.id}
                    onClick={() => handleToggleLocation(loc)}
                    className={`h-8 px-3 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 border shrink-0 transition-colors disabled:opacity-50 ${
                      loc.is_active
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-400"
                        : "bg-[#0B0E0D] border-white/[0.1] text-[#8E9B95] hover:text-white"
                    }`}
                  >
                    {busyId === loc.id ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : loc.is_active ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" />
                        Active
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3 h-3" />
                        Hidden
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
