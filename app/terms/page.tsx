import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function TermsPage() {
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
            <h1 className="text-2xl font-bold tracking-tight">Terms of Use</h1>
            <p className="text-xs text-[#8E9B95] mt-1">
              Last updated: December 2026
            </p>
          </div>

          <section className="space-y-2 text-sm text-[#C8D1CD] leading-relaxed">
            <h2 className="text-base font-semibold text-white">
              1. What ThinkCab Is
            </h2>
            <p>
              ThinkCab is a campus coordination platform that connects
              university students waiting for rides with verified campus cab
              drivers through real-time text alerts. ThinkCab does not own cabs,
              employ drivers, or process ride fares directly.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#C8D1CD] leading-relaxed">
            <h2 className="text-base font-semibold text-white">
              2. User Accounts
            </h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                You must provide accurate information (name, phone number,
                department/level, or cab ID).
              </li>
              <li>
                Students may not spam or abuse the ride-request spark system.
              </li>
              <li>
                Cabman accounts must be verified before claiming live pickup
                slots.
              </li>
              <li>
                Drivers may hold only one active pickup claim at a time to
                ensure fair dispatch.
              </li>
            </ul>
          </section>

          <section className="space-y-2 text-sm text-[#C8D1CD] leading-relaxed">
            <h2 className="text-base font-semibold text-white">
              3. Safety & Responsibility
            </h2>
            <p>
              ThinkCab coordinates pickup availability only. Both students and
              drivers are responsible for their own conduct, campus traffic
              compliance, and fare agreements made directly at pickup.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#C8D1CD] leading-relaxed">
            <h2 className="text-base font-semibold text-white">
              4. Account Suspension
            </h2>
            <p>
              We reserve the right to suspend or remove accounts that submit
              fake ride requests, repeatedly fail to show up for claimed
              pickups, or violate campus rules.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
