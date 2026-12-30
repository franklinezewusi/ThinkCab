import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#0B0E0D] text-[#F4F6F5] px-4 py-10">
      <div className="max-w-2xl mx-auto">
        <Link
          href="/auth"
          className="inline-flex items-center gap-2 text-xs text-[#8E9B95] hover:text-white mb-6 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to ThinkCab
        </Link>

        <div className="bg-[#141917] border border-white/[0.07] rounded-2xl p-6 md:p-8 space-y-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Privacy Policy
            </h1>
            <p className="text-xs text-[#8E9B95] mt-1">
              Last updated: December 2026
            </p>
          </div>

          <section className="space-y-2 text-sm text-[#C8D1CD] leading-relaxed">
            <h2 className="text-base font-semibold text-white">
              1. Information We Collect
            </h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Account Info:</strong> Name and email address (including
                via Google Sign-In if you choose that option).
              </li>
              <li>
                <strong>Profile Info:</strong> Phone number, role (Student or
                Cabman), department and level (students), or cab/plate ID
                (drivers).
              </li>
              <li>
                <strong>Ride Activity:</strong> Campus pickup spots tapped,
                timestamps, and driver slot claims. We do <strong>not</strong>{" "}
                track your live GPS location.
              </li>
            </ul>
          </section>

          <section className="space-y-2 text-sm text-[#C8D1CD] leading-relaxed">
            <h2 className="text-base font-semibold text-white">
              2. How We Use Your Data
            </h2>
            <p>
              We use your information strictly to authenticate your account,
              trigger campus cab alerts, verify drivers, and prevent spam or
              duplicate requests. We do not sell or rent your personal data to
              third parties.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#C8D1CD] leading-relaxed">
            <h2 className="text-base font-semibold text-white">
              3. Data Storage & Security
            </h2>
            <p>
              All data is stored securely using Supabase with Row Level Security
              (RLS) so users can only access and update their own profile
              details.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#C8D1CD] leading-relaxed">
            <h2 className="text-base font-semibold text-white">
              4. Account Deletion
            </h2>
            <p>
              You may request deletion of your ThinkCab account and associated
              profile data at any time by contacting the ThinkCab campus admin.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
