"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { GraduationCap, Car, Loader2, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Role = "student" | "driver";

export default function OnboardingPage() {
  const router = useRouter();
  const supabase = createClient();

  const [role, setRole] = useState<Role>("student");
  const [phone, setPhone] = useState("");
  const [department, setDepartment] = useState("");
  const [level, setLevel] = useState("100L");
  const [levelOpen, setLevelOpen] = useState(false);
  const LEVELS = ["100L", "200L", "300L", "400L", "500L"];
  const [cabId, setCabId] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function checkUser() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/auth");
        return;
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("is_onboarded, role")
        .eq("id", user.id)
        .single();

      if (profile?.is_onboarded) {
        router.replace(profile.role === "driver" ? "/driver" : "/student");
        return;
      }
      setCheckingAuth(false);
    }
    checkUser();
  }, [router, supabase]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not signed in.");

      const payload =
        role === "student"
          ? {
              role: "student" as const,
              phone: phone.trim(),
              department: department.trim(),
              level,
              is_onboarded: true,
            }
          : {
              role: "driver" as const,
              phone: phone.trim(),
              cab_id: cabId.trim().toUpperCase(),
              is_onboarded: true,
            };

      const { error } = await supabase
        .from("profiles")
        .update(payload)
        .eq("id", user.id);

      if (error) throw error;

      router.push(role === "driver" ? "/driver" : "/student");
      router.refresh();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Could not save your profile.";
      setError(msg);
      setLoading(false);
    }
  };

  if (checkingAuth) {
    return (
      <main className="min-h-screen bg-[#0B0E0D] flex items-center justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-[#0D73B8]" />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#0B0E0D] text-[#F4F6F5] flex items-center justify-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 360, damping: 32 }}
        className="w-full max-w-[420px]"
      >
        <div className="mb-7 text-center">
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#0D73B8] font-medium mb-2">
            One last step
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            How will you use ThinkCab?
          </h1>
          <p className="text-sm text-[#8E9B95] mt-1.5">
            Select your account type to finish setting up.
          </p>
        </div>

        <form
          onSubmit={handleSave}
          className="bg-[#141917] border border-white/[0.07] rounded-2xl p-6 space-y-5"
        >
          {/* Role Picker */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setRole("student")}
              className={`p-4 rounded-xl border text-left transition-all ${
                role === "student"
                  ? "bg-[#0D73B8]/10 border-[#0D73B8] text-white"
                  : "bg-[#0B0E0D] border-white/[0.07] text-[#8E9B95] hover:border-white/[0.15]"
              }`}
            >
              <GraduationCap
                className={`w-5 h-5 mb-2.5 ${role === "student" ? "text-[#0D73B8]" : ""}`}
              />
              <p className="text-sm font-medium">Student</p>
              <p className="text-[11px] text-[#8E9B95] mt-0.5">
                Request campus cabs
              </p>
            </button>

            <button
              type="button"
              onClick={() => setRole("driver")}
              className={`p-4 rounded-xl border text-left transition-all ${
                role === "driver"
                  ? "bg-[#0D73B8]/10 border-[#0D73B8] text-white"
                  : "bg-[#0B0E0D] border-white/[0.07] text-[#8E9B95] hover:border-white/[0.15]"
              }`}
            >
              <Car
                className={`w-5 h-5 mb-2.5 ${role === "driver" ? "text-[#0D73B8]" : ""}`}
              />
              <p className="text-sm font-medium">Cabman</p>
              <p className="text-[11px] text-[#8E9B95] mt-0.5">
                Claim live pickups
              </p>
            </button>
          </div>

          {/* Dynamic Fields */}
          <div className="space-y-3.5">
            <div>
              <label className="block text-xs text-[#8E9B95] mb-1.5">
                Phone number
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0801 234 5678"
                className="w-full h-11 px-3.5 rounded-xl bg-[#0B0E0D] border border-white/[0.08] text-sm text-white placeholder:text-[#55615C] focus:outline-none focus:border-[#0D73B8] transition-colors"
              />
            </div>

            {role === "student" ? (
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs text-[#8E9B95] mb-1.5">
                    Department
                  </label>
                  <input
                    type="text"
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Computer Science"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#0B0E0D] border border-white/[0.08] text-sm text-white placeholder:text-[#55615C] focus:outline-none focus:border-[#0D73B8] transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#8E9B95] mb-1.5">
                    Level
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setLevelOpen((o) => !o)}
                      className="w-full h-11 px-3 rounded-xl bg-[#0B0E0D] border border-white/[0.08] text-sm text-white flex items-center justify-between focus:outline-none focus:border-[#0D73B8] transition-colors"
                    >
                      <span>{level}</span>
                      <span className="text-[#8E9B95] text-xs">▾</span>
                    </button>

                    {levelOpen && (
                      <div className="absolute z-20 mt-1.5 w-full rounded-xl bg-[#141917] border border-white/[0.08] p-1 shadow-xl">
                        {LEVELS.map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => {
                              setLevel(lvl);
                              setLevelOpen(false);
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                              level === lvl
                                ? "bg-[#0D73B8]/20 text-white font-medium"
                                : "text-[#C8D1CD] hover:bg-white/[0.05] hover:text-white"
                            }`}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs text-[#8E9B95] mb-1.5">
                  Cab / Plate number
                </label>
                <input
                  type="text"
                  required
                  value={cabId}
                  onChange={(e) => setCabId(e.target.value)}
                  placeholder="e.g. KJA-123AB"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#0B0E0D] border border-white/[0.08] text-sm text-white placeholder:text-[#55615C] focus:outline-none focus:border-[#0D73B8] transition-colors uppercase"
                />
                <p className="text-[11px] text-[#8E9B95] mt-1.5">
                  Driver accounts are manually verified before claiming pickups.
                </p>
              </div>
            )}
          </div>

          {error && (
            <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <motion.button
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={loading}
            className="w-full h-11 rounded-xl bg-[#0D73B8] hover:bg-[#1585D1] text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                Continue to ThinkCab
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </motion.button>
        </form>
      </motion.div>
    </main>
  );
}
