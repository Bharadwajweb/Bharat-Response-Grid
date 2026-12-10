import React from 'react';
import { AlertTriangle, ArrowRight, LifeBuoy, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';

export const CitizenPortalPage: React.FC = () => (
  <div className="min-h-screen bg-[#07111F] text-slate-100 flex flex-col">
    <header className="border-b border-white/10 px-4 py-4 sm:px-6">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/15 text-red-400">
            <LifeBuoy size={20} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white">Citizen Safety &amp; Distress Gateway</h1>
            <p className="text-sm text-slate-400">Bharat Response Grid</p>
          </div>
        </div>
        <Link to="/login" className="text-sm text-slate-300 underline underline-offset-4 hover:text-white">
          Command login
        </Link>
      </div>
    </header>

    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-12">
      <section aria-labelledby="report-status" className="rounded-2xl border border-amber-500/30 bg-[#0D1828] p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
            <AlertTriangle size={22} aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold uppercase tracking-wider text-amber-400">Reporting unavailable</p>
            <h2 id="report-status" className="text-balance text-2xl font-bold text-white">This portal cannot receive emergency reports</h2>
            <p className="text-sm leading-relaxed text-slate-300">
              Report submission is disabled because reliable storage and delivery to emergency responders are not available. No report will be sent or tracking number issued here.
            </p>
            <p className="text-sm leading-relaxed text-slate-300">
              If you need immediate help, call emergency services directly. Follow instructions from local authorities and give the dispatcher your location and situation.
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="emergency-contacts" className="rounded-2xl border border-white/10 bg-[#0D1828] p-6 sm:p-8">
        <div className="flex items-center gap-2 text-slate-300">
          <Phone size={18} aria-hidden="true" />
          <h2 id="emergency-contacts" className="text-sm font-semibold uppercase tracking-wider">Emergency contacts</h2>
        </div>
        <a href="tel:112" className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300 hover:bg-red-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400">
          <span className="flex flex-col gap-1">
            <span className="text-base font-bold text-white">Call 112</span>
            <span className="text-sm text-slate-300">India national emergency number</span>
          </span>
          <ArrowRight size={20} aria-hidden="true" />
        </a>
        <p className="mt-4 text-sm leading-relaxed text-slate-400">
          You can also contact your local emergency services or district authorities directly.
        </p>
      </section>
    </main>
    <footer className="border-t border-white/10 px-6 py-4 text-center text-sm text-slate-400">
      This demonstration portal is not an emergency dispatch service.
    </footer>
  </div>
);
