import React, { useEffect, useState } from 'react';
import { Building2, HeartPulse, AlertTriangle } from 'lucide-react';
import { apiClient, type HospitalItem } from '../services/apiClient';
import { useAppStore } from '../store/appStore';
import { Button } from '../components/ui/Button';

const INITIAL_HOSPITALS: HospitalItem[] = [
  {
    id: 'HOSP-001',
    name: 'King George Hospital — Visakhapatnam',
    state: 'Andhra Pradesh',
    district: 'Visakhapatnam',
    coordinates: { lat: 17.7072, lng: 83.3059 },
    totalBeds: 1200,
    availableBeds: 210,
    icuBedsAvailable: 24,
    traumaLevel: 'level_1',
    oxygenStatus: 'adequate',
    status: 'operational',
  },
  {
    id: 'HOSP-002',
    name: 'Rajiv Gandhi Government General Hospital',
    state: 'Tamil Nadu',
    district: 'Chennai',
    coordinates: { lat: 13.0815, lng: 80.2775 },
    totalBeds: 1800,
    availableBeds: 310,
    icuBedsAvailable: 32,
    traumaLevel: 'level_1',
    oxygenStatus: 'adequate',
    status: 'operational',
  },
];

export const MedicalResponsePage: React.FC = () => {
  const { currentUser } = useAppStore();
  const [hospitals, setHospitals] = useState<HospitalItem[]>(INITIAL_HOSPITALS);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    apiClient
      .fetchHospitals()
      .then((res) => {
        if (res.hospitals.length > 0) setHospitals(res.hospitals);
      })
      .catch(() => {});
  }, []);

  const canManage =
    currentUser?.role === 'national_admin' ||
    currentUser?.role === 'state_officer' ||
    currentUser?.role === 'medical_coordinator';

  const handleAdjustBeds = async (h: HospitalItem, delta: number) => {
    const nextBeds = Math.max(0, Math.min(h.totalBeds, h.availableBeds + delta));
    setFeedback('');
    try {
      const res = await apiClient.updateHospital(h.id, { availableBeds: nextBeds });
      setHospitals((prev) => prev.map((x) => (x.id === h.id ? res.hospital : x)));
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Updated locally (Gateway offline)');
      setHospitals((prev) => prev.map((x) => (x.id === h.id ? { ...x, availableBeds: nextBeds } : x)));
    }
  };

  return (
    <div className="p-6 max-w-screen-2xl mx-auto space-y-6">
      <div className="border-b border-white/8 pb-4">
        <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <HeartPulse size={20} className="text-rose-400" />
          Hospital & Medical Surge Response
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Trauma center bed capacity, ICU availability, oxygen readiness, and medical diversion status
        </p>
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2">
          <AlertTriangle size={14} className="text-amber-400" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {hospitals.map((h) => (
          <div key={h.id} className="bg-[#0D1828] border border-white/10 rounded-xl p-5 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <Building2 size={16} className="text-sky-400" />
                  {h.name}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">{h.district}, {h.state} · {h.traumaLevel.toUpperCase()}</p>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                {h.status}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs bg-[#07111F] p-3 rounded-lg border border-white/8">
              <div>
                <p className="text-slate-500">Available Beds</p>
                <p className="text-lg font-bold font-mono text-slate-100">{h.availableBeds} / {h.totalBeds}</p>
              </div>
              <div>
                <p className="text-slate-500">ICU Free</p>
                <p className="text-lg font-bold font-mono text-cyan-300">{h.icuBedsAvailable}</p>
              </div>
              <div>
                <p className="text-slate-500">Oxygen Supply</p>
                <p className="text-sm font-bold uppercase text-emerald-400 mt-1">{h.oxygenStatus}</p>
              </div>
            </div>

            {canManage && (
              <div className="flex items-center gap-2 pt-1">
                <Button size="xs" variant="secondary" onClick={() => handleAdjustBeds(h, -10)}>
                  Admit 10 Patients
                </Button>
                <Button size="xs" variant="outline" onClick={() => handleAdjustBeds(h, 10)}>
                  Release 10 Beds
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

