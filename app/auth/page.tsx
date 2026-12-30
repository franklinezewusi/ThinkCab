"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Eye, EyeOff, ArrowRight, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type AuthMode = "signin" | "signup";

export default function AuthPage() {
  const router = useRouter();
  const supabase = createClient();

  const [mode, setMode] = useState<AuthMode>("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) {
      setError(error.message);
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);

    try {
      if (mode === "signup") {
        if (!fullName.trim()) {
          setError("Please enter your full name.");
          setLoading(false);
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) throw error;

        if (data.session) {
          router.push("/onboarding");
          router.refresh();
        } else {
          setMessage("Check your email to confirm your account to login.");
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;

        if (data.user) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("is_onboarded, role")
            .eq("id", data.user.id)
            .single();

          if (!profile?.is_onboarded) {
            router.push("/onboarding");
          } else {
            router.push(profile.role === "driver" ? "/driver" : "/student");
          }
          router.refresh();
        }
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#0B0E0D] text-[#F4F6F5] flex items-center justify-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 360, damping: 32 }}
        className="w-full max-w-[400px]"
      >
        {/* Brand Header */}
        <div className="flex flex-col items-center -mt-3 mb-4">
          <div className="w-24 h-24 -mb-4 flex items-center justify-center">
            <Image
              src="/Logo.png"
              alt="ThinkCab Logo"
              width={96}
              height={96}
              className="w-full h-full object-contain scale-[2.4]"
              loading="eager"
            />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white flex items-center">
            Think
            <span className="text-[#0D73B8] font-extrabold italic ml-0.5">
              Cab
            </span>
          </h1>
        </div>

        {/* Auth Card */}
        <div className="bg-[#141917] border border-white/[0.07] rounded-2xl p-6">
          {/* Mode Switcher */}
          <div className="grid grid-cols-2 bg-[#0B0E0D] p-1 rounded-xl mb-6 border border-white/[0.05]">
            {(["signin", "signup"] as AuthMode[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setMode(tab);
                  setError(null);
                  setMessage(null);
                }}
                className={`relative py-2 text-sm font-medium rounded-lg transition-colors ${
                  mode === tab
                    ? "text-white"
                    : "text-[#8E9B95] hover:text-white"
                }`}
              >
                {mode === tab && (
                  <motion.div
                    layoutId="auth-tab"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 bg-[#1C2320] rounded-lg border border-white/[0.06]"
                  />
                )}
                <span className="relative z-10">
                  {tab === "signin" ? "Sign In" : "Create Account"}
                </span>
              </button>
            ))}
          </div>

          {/* Google OAuth Button */}
          <motion.button
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading || loading}
            className="w-full h-11 rounded-xl bg-[#0B0E0D] hover:bg-[#1A201E] border border-white/[0.09] text-sm font-medium text-white flex items-center justify-center gap-2.5 transition-colors disabled:opacity-50"
          >
            {googleLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#8E9B95]" />
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24">
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
              </svg>
            )}
            Continue with Google
          </motion.button>

          <div className="flex items-center gap-3 my-5">
            <div className="h-px flex-1 bg-white/[0.06]" />
            <span className="text-[11px] uppercase tracking-wider text-[#8E9B95]">
              or
            </span>
            <div className="h-px flex-1 bg-white/[0.06]" />
          </div>

          {/* Email / Password Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <AnimatePresence initial={false}>
              {mode === "signup" && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <label className="block text-xs text-[#8E9B95] mb-1.5">
                    Full name
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. John Doe"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#0B0E0D] border border-white/[0.08] text-sm text-white placeholder:text-[#55615C] focus:outline-none focus:border-[#0D73B8] transition-colors"
                  />
                </motion.div>
              )}
            </AnimatePresence>

            <div>
              <label className="block text-xs text-[#8E9B95] mb-1.5">
                Email address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@campus.edu"
                className="w-full h-11 px-3.5 rounded-xl bg-[#0B0E0D] border border-white/[0.08] text-sm text-white placeholder:text-[#55615C] focus:outline-none focus:border-[#0D73B8] transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs text-[#8E9B95] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 pl-3.5 pr-10 rounded-xl bg-[#0B0E0D] border border-white/[0.08] text-sm text-white placeholder:text-[#55615C] focus:outline-none focus:border-[#0D73B8] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8E9B95] hover:text-white transition-colors"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            {message && (
              <p className="text-xs text-[#22D3EE] bg-[#22D3EE]/10 border border-[#22D3EE]/20 rounded-lg px-3 py-2">
                {message}
              </p>
            )}

            <motion.button
              whileTap={{ scale: 0.98 }}
              type="submit"
              disabled={loading || googleLoading}
              className="w-full h-11 mt-1 rounded-xl bg-[#0D73B8] hover:bg-[#1585D1] text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  {mode === "signin" ? "Sign In" : "Create Account"}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </motion.button>
          </form>
        </div>

        {/* Terms & Privacy Footer */}
        <p className="text-[11px] text-center text-[#8E9B95] mt-5 leading-relaxed">
          By clicking, you agree to ThinkCab&apos;s{" "}
          <Link href="/terms" className="text-[#0D73B8] hover:underline">
            Terms of Use
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-[#0D73B8] hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      </motion.div>
    </main>
  );
}
