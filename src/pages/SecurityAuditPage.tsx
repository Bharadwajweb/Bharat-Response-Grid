import React, { useEffect, useState } from 'react';
import { ShieldAlert, Lock, RefreshCw } from 'lucide-react';
import { apiClient, type AuditLogItem } from '../services/apiClient';
import { Button } from '../components/ui/Button';

const RBAC_MATRIX = [
  { role: 'national_admin', scope: 'National', capOfficial: 'Yes', verifyIncidents: 'Yes', manageUsers: 'Yes', hospitals: 'Yes' },
  { role: 'state_officer', scope: 'State', capOfficial: 'Yes', verifyIncidents: 'Yes', manageUsers: 'No', hospitals: 'Yes' },
  { role: 'district_officer', scope: 'District', capOfficial: 'Yes', verifyIncidents: 'Yes', manageUsers: 'No', hospitals: 'No' },
  { role: 'responder', scope: 'Field', capOfficial: 'No', verifyIncidents: 'No', manageUsers: 'No', hospitals: 'No' },
  { role: 'medical_coordinator', scope: 'Medical', capOfficial: 'No', verifyIncidents: 'No', manageUsers: 'No', hospitals: 'Yes' },
  { role: 'resource_manager', scope: 'Logistics', capOfficial: 'No', verifyIncidents: 'No', manageUsers: 'No', hospitals: 'No' },
  { role: 'citizen', scope: 'Public', capOfficial: 'No', verifyIncidents: 'No', manageUsers: 'No', hospitals: 'No' },
];

export const SecurityAuditPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [error, setError] = useState('');

  const loadLogs = async () => {
    setError('');
    try {
      const res = await apiClient.fetchAuditLogs();
      setLogs(res.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch audit logs from Gateway');
    }
  };

  useEffect(() => {
    void loadLogs();
  }, []);

  return (
    <div className="p-6 max-w-screen-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between border-b border-white/8 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <ShieldAlert size={20} className="text-amber-400" />
            Audit & Security Center
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Server-side RBAC enforcement matrix, CAP 1.2 authority verification, and immutable security audit stream
          </p>
        </div>
        <Button size="sm" variant="secondary" icon={<RefreshCw size={14} />} onClick={loadLogs}>
          Refresh Audit Stream
        </Button>
      </div>

      {/* RBAC Matrix */}
      <div className="bg-[#0D1828] border border-white/10 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-white/8 flex items-center gap-2">
          <Lock size={14} className="text-cyan-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">Server-Enforced 7-Role RBAC Matrix</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#07111F] text-slate-400 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Command Scope</th>
                <th className="px-4 py-2.5">Official CAP 1.2 Alert</th>
                <th className="px-4 py-2.5">Verify Incidents / Closures</th>
                <th className="px-4 py-2.5">Manage Hospitals</th>
                <th className="px-4 py-2.5">Manage Users</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-300">
              {RBAC_MATRIX.map((r) => (
                <tr key={r.role}>
                  <td className="px-4 py-2.5 font-mono font-semibold text-cyan-300">{r.role}</td>
                  <td className="px-4 py-2.5">{r.scope}</td>
                  <td className="px-4 py-2.5">{r.capOfficial}</td>
                  <td className="px-4 py-2.5">{r.verifyIncidents}</td>
                  <td className="px-4 py-2.5">{r.hospitals}</td>
                  <td className="px-4 py-2.5">{r.manageUsers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Stream */}
      <div className="bg-[#0D1828] border border-white/10 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-white/8">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">Recent Gateway Audit Logs</h2>
        </div>
        {error ? (
          <p className="p-4 text-xs text-amber-300">{error}</p>
        ) : logs.length === 0 ? (
          <p className="p-4 text-xs text-slate-500">No audit entries recorded yet in this session.</p>
        ) : (
          <div className="divide-y divide-white/5 text-xs">
            {logs.slice(0, 20).map((log) => (
              <div key={log.id} className="px-4 py-2.5 flex items-center justify-between gap-4">
                <div>
                  <span className="font-mono font-bold text-slate-200">{log.action}</span>
                  <span className="text-slate-400 ml-2">by {log.actorEmail} ({log.actorRole})</span>
                </div>
                <span className="text-[11px] font-mono text-slate-500">{new Date(log.createdAt).toLocaleTimeString('en-IN')}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

