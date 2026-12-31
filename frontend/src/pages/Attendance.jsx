import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Clock, MapPin, Navigation, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import dayjs from 'dayjs';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { formatDate } from '@/utils/formatters';
import { t } from '@/utils/i18n';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const STATUS_STYLE = {
  present: 'bg-emerald-50 text-emerald-700',
  late: 'bg-amber-50 text-amber-800',
  half_day: 'bg-amber-50 text-amber-800',
  absent: 'bg-red-50 text-red-700',
  off_day: 'bg-gray-100 text-gray-700',
  holiday: 'bg-blue-50 text-blue-700',
};

function fmtMinutes(min = 0) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function clientDistanceMeters(lat1, lng1, lat2, lng2) {
  const rad = (d) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return Math.round(2 * 6371000 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a))));
}

// Live watcher inspired by PR #2 — guides staff in real time; server still enforces the real check.
function useLiveLocation(enabled) {
  const [state, setState] = useState({ pos: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return undefined;
    if (!window.isSecureContext || !navigator.geolocation) {
      setState({ pos: null, error: 'Location needs a secure (HTTPS) connection and a supported browser.' });
      return undefined;
    }
    setState((prev) => ({ pos: prev.pos, error: null }));
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setState({
          pos: {
            lat: p.coords.latitude,
            lng: p.coords.longitude,
            accuracyMeters: Math.round(p.coords.accuracy || 0),
          },
          error: null,
        });
      },
      (err) => {
        setState({
          pos: null,
          error:
            err.code === 1
              ? 'Location permission is blocked. Allow precise location in browser settings.'
              : 'Could not read GPS location. Move closer to a window or retry.',
        });
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled, attempt]);

  return { ...state, retry: () => setAttempt((n) => n + 1) };
}

function getBrowserLocation({ targetAccuracy = 30, maxWaitMs = 12000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!window.isSecureContext || !navigator.geolocation) {
      reject(new Error('Location needs a secure (HTTPS) connection and a supported browser.'));
      return;
    }

    let settled = false;
    let best = null;
    let watchId = null;
    let timerId = null;

    const cleanup = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    };

    const finish = (loc) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(loc);
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    // Wait up to maxWaitMs for GPS/Wi-Fi to refine; keep the most accurate reading seen.
    timerId = setTimeout(() => {
      if (best) finish(best);
      else fail(new Error('Could not get GPS fix. Move closer to a window or try again.'));
    }, maxWaitMs);

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const candidate = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters: Math.round(pos.coords.accuracy || 0),
        };
        if (!best || (candidate.accuracyMeters > 0 && (best.accuracyMeters === 0 || candidate.accuracyMeters < best.accuracyMeters))) {
          best = candidate;
        }
        // Resolve early once we get a crisp fix meeting the target accuracy.
        if (best.accuracyMeters > 0 && best.accuracyMeters <= targetAccuracy) {
          finish(best);
        }
      },
      (err) => {
        if (err.code === 1) {
          fail(new Error('Precise location permission denied. Please allow location access.'));
        } else if (best) {
          finish(best);
        } else {
          fail(new Error('Could not get GPS fix. Move closer to a window or try again.'));
        }
      },
      { enableHighAccuracy: true, timeout: maxWaitMs, maximumAge: 0 },
    );
  });
}

export default function Attendance() {
  const { user } = useAuthStore();
  const viewAsRole = useSettingsStore((s) => s.viewAsRole);
  const dateSystem = useSettingsStore((s) => s.dateSystem); // re-render immediately on AD/BS toggle
  const queryClient = useQueryClient();

  const effectiveRole =
    user?.role === 'admin'
      ? (['admin', 'manager', 'staff'].includes(viewAsRole) ? viewAsRole : 'admin')
      : user?.role === 'manager'
        ? (viewAsRole === 'staff' ? 'staff' : 'manager')
        : 'staff';

  const canViewTeam = effectiveRole === 'admin' || effectiveRole === 'manager';
  const canConfigure = effectiveRole === 'admin';

  const [tab, setTab] = useState('clock');
  const [month, setMonth] = useState(dayjs().format('YYYY-MM'));
  const [punching, setPunching] = useState(false);

  const { data: cfgRes, isLoading } = useQuery({
    queryKey: ['attendanceConfig'],
    queryFn: () => api.get('/attendance/config').then((r) => r.data),
  });

  const { data: myRes } = useQuery({
    queryKey: ['attendanceMy', month],
    queryFn: () => api.get(`/attendance/my?month=${month}`).then((r) => r.data),
    enabled: Boolean(cfgRes?.config?.enabled),
  });

  const { data: teamRes } = useQuery({
    queryKey: ['attendanceTeam', month],
    queryFn: () => api.get(`/attendance/records?month=${month}`).then((r) => r.data || []),
    enabled: Boolean(cfgRes?.config?.enabled && canViewTeam && tab === 'team'),
  });

  const assignedShift = cfgRes?.assignedShift;
  const config = cfgRes?.config;
  const todayRecord = cfgRes?.todayRecord;
  const dayInfo = cfgRes?.dayInfo || {};
  const myRecords = myRes?.records || [];
  const mySummary = myRes?.summary || { daysWorked: 0, lateDays: 0, totalMinutes: 0 };
  const teamRecords = Array.isArray(teamRes) ? teamRes : [];

  const live = useLiveLocation(Boolean(config?.enabled && tab === 'clock'));
  const hasSite = typeof config?.latitude === 'number' && typeof config?.longitude === 'number';
  const liveDistance = hasSite && live.pos
    ? clientDistanceMeters(config.latitude, config.longitude, live.pos.lat, live.pos.lng)
    : null;
  const maxAcc = Number(config?.maxAccuracyMeters) || 120;
  const radius = Number(config?.radiusMeters) || 50;
  const liveCoarse = Boolean(live.pos && live.pos.accuracyMeters > maxAcc);
  const liveInRange = liveDistance !== null && !liveCoarse && liveDistance <= radius;

  const handlePunch = async (type) => {
    try {
      setPunching(true);
      const loc = liveInRange && live.pos
        ? live.pos
        : await getBrowserLocation({ targetAccuracy: Math.min(40, maxAcc), maxWaitMs: 12000 });
      await api.post(`/attendance/${type}`, { ...loc, isMock: false });
      toast.success(type === 'clock-in' ? 'Clocked in successfully' : 'Clocked out successfully');
      queryClient.invalidateQueries({ queryKey: ['attendanceConfig'] });
      queryClient.invalidateQueries({ queryKey: ['attendanceMy'] });
      queryClient.invalidateQueries({ queryKey: ['attendanceTeam'] });
    } catch (err) {
      toast.error(err.message || 'Attendance failed');
    } finally {
      setPunching(false);
    }
  };

  if (isLoading) {
    return <div className="p-8 text-center text-sm text-gray-500">Loading attendance...</div>;
  }

  if (!config?.enabled) {
    return (
      <div className="max-w-xl rounded-2xl border border-gray-200 bg-white p-6 text-sm text-gray-700 card-shadow">
        <div className="flex items-center gap-2 font-display text-base font-bold text-gray-900">
          <MapPin size={18} className="text-teal-700" />
          Attendance Not Enabled
        </div>
        <p className="mt-1.5 text-xs text-gray-500">
          Ask SuperAdmin to enable the GPS Staff Attendance module for this pharmacy.
        </p>
      </div>
    );
  }

  const tabs = [
    ['clock', 'My Attendance'],
    ...(canViewTeam ? [['team', 'Team Log']] : []),
    ...(canConfigure ? [['settings', 'Schedule & GPS']] : []),
  ];

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center font-display text-2xl font-bold text-gray-900">
          <MapPin className="mr-2.5 text-teal-700" size={24} />
          Attendance
        </h1>
        <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 text-xs font-semibold shadow-sm">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-md px-3 py-1.5 transition ${
                tab === id ? 'bg-teal-700 text-white' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'clock' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-medstore-border bg-white p-5 card-shadow">
            <div className="flex items-center gap-4">
              {hasSite && (
                <div
                  className={`flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-full border-4 text-center transition ${
                    liveInRange
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                      : liveDistance !== null
                        ? 'border-amber-400 bg-amber-50 text-amber-800'
                        : 'border-dashed border-gray-300 bg-gray-50 text-gray-500'
                  }`}
                >
                  <span className="text-base font-bold leading-none tabular-nums">
                    {liveDistance === null ? '—' : liveDistance < 1000 ? `${liveDistance}m` : `${(liveDistance / 1000).toFixed(1)}km`}
                  </span>
                  <span className="mt-0.5 text-[10px] opacity-80">/{radius}m</span>
                </div>
              )}
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-base font-bold text-gray-900">{config.officeName}</span>
                  {dayInfo.label && (
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                      {dayInfo.label}
                    </span>
                  )}
                </div>
                <div className="text-xs text-gray-500">
                  {assignedShift?.isFlexible || config.shiftMode === 'flexible'
                    ? `Flexible / Open hours · Radius ${config.radiusMeters}m`
                    : `${assignedShift?.name || `${config.shiftStart}–${config.shiftEnd}`} · Grace ${assignedShift?.graceMinutes ?? config.graceMinutes}m · Radius ${config.radiusMeters}m`}
                </div>
                <div className="text-[11px] text-gray-600" role="status">
                  {!hasSite
                    ? 'Office GPS location not configured yet.'
                    : live.error
                      ? live.error
                      : !live.pos
                        ? 'Finding your live GPS location…'
                        : liveCoarse
                          ? `GPS accuracy ±${live.pos.accuracyMeters}m (need ≤${maxAcc}m). Move near a window.`
                          : liveInRange
                            ? `Inside range (±${live.pos.accuracyMeters}m) — ready to punch.`
                            : `Outside range by ${liveDistance - radius}m (±${live.pos.accuracyMeters}m).`}
                </div>
                {todayRecord?.clockIn && (
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-medium text-gray-700">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      In: {dayjs(todayRecord.clockIn.at).format('hh:mm A')} ({todayRecord.clockIn.distanceMeters}m)
                    </span>
                    {todayRecord.clockOut && (
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-blue-500" />
                        Out: {dayjs(todayRecord.clockOut.at).format('hh:mm A')} · {fmtMinutes(todayRecord.workedMinutes)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {live.error && (
                <Button variant="outline" size="sm" onClick={live.retry}>
                  <RefreshCw size={13} className="mr-1" /> Retry GPS
                </Button>
              )}
              {!todayRecord?.clockIn ? (
                <Button isLoading={punching} onClick={() => handlePunch('clock-in')}>
                  <Clock size={15} className="mr-1.5" /> {t('Clock in')}
                </Button>
              ) : !todayRecord?.clockOut ? (
                <Button variant="outline" isLoading={punching} onClick={() => handlePunch('clock-out')}>
                  <Clock size={15} className="mr-1.5" /> {t('Clock out')}
                </Button>
              ) : (
                <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                  Done for today
                </span>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-medstore-border bg-white card-shadow">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-3">
              <div className="flex items-center gap-3 text-xs text-gray-600">
                <strong className="font-semibold text-gray-900">{mySummary.daysWorked}</strong> days
                <span>·</span>
                <strong className={mySummary.lateDays > 0 ? 'text-amber-700' : 'text-gray-900'}>{mySummary.lateDays}</strong> late
                <span>·</span>
                <strong className="text-gray-900">{fmtMinutes(mySummary.totalMinutes)}</strong>
              </div>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="h-8 rounded-md border border-gray-200 px-2 text-xs"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                    <th className="px-5 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Shift</th>
                    <th className="px-4 py-2.5">In</th>
                    <th className="px-4 py-2.5">Out</th>
                    <th className="px-4 py-2.5 text-right">Worked</th>
                    <th className="px-5 py-2.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {myRecords.length === 0 ? (
                    <tr><td colSpan={6} className="py-10 text-center text-xs text-gray-500">No attendance logged for {month}.</td></tr>
                  ) : myRecords.map((r) => (
                    <tr key={r._id} className={`border-b border-gray-50 ${r.flagged ? 'bg-red-50/40' : r.status === 'late' ? 'bg-amber-50/30' : ''}`}>
                      <td className="px-5 py-2.5 text-xs font-medium whitespace-nowrap" data-cal={dateSystem}>{formatDate(r.dateKey)}</td>
                      <td className="px-4 py-2.5 text-xs text-gray-600">{r.shiftName || 'Flexible'}</td>
                      <td className="px-4 py-2.5 text-xs">{r.clockIn ? dayjs(r.clockIn.at).format('hh:mm A') : '—'}</td>
                      <td className="px-4 py-2.5 text-xs">{r.clockOut ? dayjs(r.clockOut.at).format('hh:mm A') : '—'}</td>
                      <td className="px-4 py-2.5 text-right text-xs font-semibold tabular-nums">{r.workedMinutes ? fmtMinutes(r.workedMinutes) : '—'}</td>
                      <td className="px-5 py-2.5 text-center">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${STATUS_STYLE[r.status] || 'bg-gray-100 text-gray-700'}`}>
                          {r.status.replace('_', ' ')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'team' && canViewTeam && (
        <div className="overflow-hidden rounded-2xl border border-medstore-border bg-white card-shadow">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-3">
            <span className="text-xs font-semibold text-gray-700">Team Attendance Log</span>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="h-8 rounded-md border border-gray-200 px-2 text-xs"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                  <th className="px-5 py-2.5">Staff</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">In / Dist</th>
                  <th className="px-4 py-2.5">Out</th>
                  <th className="px-4 py-2.5">Network / Flags</th>
                  <th className="px-5 py-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {teamRecords.length === 0 ? (
                  <tr><td colSpan={6} className="py-10 text-center text-xs text-gray-500">No team records for {month}.</td></tr>
                ) : teamRecords.map((r) => (
                  <tr key={r._id} className={`border-b border-gray-50 ${r.flagged ? 'bg-red-50/50' : r.status === 'late' ? 'bg-amber-50/40' : ''}`}>
                    <td className="px-5 py-2.5">
                      <div className="font-semibold text-gray-900">{r.userId?.name || '—'}</div>
                      <div className="text-[11px] capitalize text-gray-500">{r.userId?.role === 'staff' ? 'Pharmacist / Staff' : r.userId?.role} · {r.shiftName || 'Flexible'}</div>
                    </td>
                    <td className="px-4 py-2.5 text-xs whitespace-nowrap">{formatDate(r.dateKey)}</td>
                    <td className="px-4 py-2.5 text-xs">
                      {r.clockIn ? `${dayjs(r.clockIn.at).format('hh:mm A')} · ${r.clockIn.distanceMeters}m` : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      {r.clockOut ? `${dayjs(r.clockOut.at).format('hh:mm A')} (${fmtMinutes(r.workedMinutes)})` : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      <div className="font-mono text-[11px] text-gray-600">{r.clockIn?.ip || '—'}</div>
                      {r.flagged && (
                        <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-red-700">
                          <AlertTriangle size={11} />
                          {(r.clockIn?.suspiciousFlags || r.clockOut?.suspiciousFlags || ['Flagged']).join(', ')}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-2.5 text-center">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${STATUS_STYLE[r.status] || 'bg-gray-100 text-gray-700'}`}>
                        {r.status.replace('_', ' ')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'settings' && canConfigure && (
        <AttendanceSettingsForm
          initial={config}
          onSaved={() => queryClient.invalidateQueries({ queryKey: ['attendanceConfig'] })}
        />
      )}
    </div>
  );
}

function AttendanceSettingsForm({ initial, onSaved }) {
  const [form, setForm] = useState(initial);
  const [holidayDate, setHolidayDate] = useState('');
  const [holidayName, setHolidayName] = useState('');
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [capturedAccuracy, setCapturedAccuracy] = useState(null);

  useEffect(() => {
    setForm(initial);
  }, [initial]);

  const maxAccuracy = Number(form.maxAccuracyMeters) || 120;
  const accuracyTooLow = capturedAccuracy !== null && capturedAccuracy > maxAccuracy;

  const useCurrentLocation = async () => {
    try {
      setLocating(true);
      const loc = await getBrowserLocation({ targetAccuracy: Math.min(30, maxAccuracy), maxWaitMs: 12000 });
      setForm((f) => ({ ...f, latitude: Number(loc.lat.toFixed(6)), longitude: Number(loc.lng.toFixed(6)) }));
      setCapturedAccuracy(loc.accuracyMeters);
      if (loc.accuracyMeters > maxAccuracy) {
        toast.error(
          `Coarse location captured (±${loc.accuracyMeters}m), above max allowed (${maxAccuracy}m). Clock-ins on this device will fail unless you capture on a phone with GPS or raise Max GPS Accuracy.`,
        );
      } else {
        toast.success(`Location set (±${loc.accuracyMeters}m accuracy)`);
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLocating(false);
    }
  };

  const toggleOffDay = (dayIdx) => {
    setForm((f) => {
      const cur = Array.isArray(f.weeklyOffDays) ? f.weeklyOffDays : [];
      return {
        ...f,
        weeklyOffDays: cur.includes(dayIdx) ? cur.filter((d) => d !== dayIdx) : [...cur, dayIdx],
      };
    });
  };

  const addHoliday = () => {
    if (!holidayDate || !holidayName.trim()) return;
    setForm((f) => ({
      ...f,
      holidays: [...(f.holidays || []), { date: holidayDate, name: holidayName.trim() }],
    }));
    setHolidayDate('');
    setHolidayName('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.put('/attendance/config', form);
      toast.success('Attendance settings saved');
      onSaved();
    } catch (err) {
      toast.error(err.message || 'Could not save attendance settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-2xl space-y-5 rounded-2xl border border-medstore-border bg-white p-6 card-shadow">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-base font-bold text-gray-900">Office Geofence &amp; Shift Rules</h2>
        <Button type="button" variant="outline" size="sm" isLoading={locating} onClick={useCurrentLocation}>
          <Navigation size={14} className="mr-1.5" /> {locating ? 'Refining GPS...' : 'Use My Location'}
        </Button>
      </div>

      <Input label="Branch / Office Name" value={form.officeName || ''} onChange={(e) => setForm((f) => ({ ...f, officeName: e.target.value }))} />

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Input label="Latitude" type="number" step="any" value={form.latitude ?? ''} onChange={(e) => setForm((f) => ({ ...f, latitude: e.target.value }))} />
        <Input label="Longitude" type="number" step="any" value={form.longitude ?? ''} onChange={(e) => setForm((f) => ({ ...f, longitude: e.target.value }))} />
        <Input label="Allowed Radius (m)" type="number" min="20" max="500" value={form.radiusMeters ?? 50} onChange={(e) => setForm((f) => ({ ...f, radiusMeters: e.target.value }))} />
        <Input label="Max GPS Accuracy (m)" type="number" min="30" max="500" value={form.maxAccuracyMeters ?? 120} onChange={(e) => setForm((f) => ({ ...f, maxAccuracyMeters: e.target.value }))} />
      </div>

      {capturedAccuracy !== null && (
        <div
          className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            accuracyTooLow
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span>
            {accuracyTooLow ? (
              <>
                Last fix was <strong>±{capturedAccuracy}m</strong>, which exceeds Max GPS Accuracy (<strong>{maxAccuracy}m</strong>).
                Laptops/desktops and indoor devices often report 150–1000m using Wi-Fi geolocation — set the pin from a phone with GPS outdoors/near the entrance, or raise Max GPS Accuracy (up to 500m).
              </>
            ) : (
              <>
                Last fix accuracy: <strong>±{capturedAccuracy}m</strong> (within the <strong>{maxAccuracy}m</strong> limit).
              </>
            )}
          </span>
        </div>
      )}

      <div className="space-y-2">
        <div className="text-xs font-semibold uppercase tracking-wider text-gray-500">Shift Mode</div>
        <div className="inline-flex rounded-lg border border-gray-200 bg-gray-100 p-0.5 text-xs font-semibold">
          {[
            ['flexible', 'Flexible / Open Hours'],
            ['shifts', 'Multiple Fixed Shifts (24hr / Rotating)'],
          ].map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setForm((f) => ({ ...f, shiftMode: mode }))}
              className={`rounded-md px-3 py-1.5 transition ${
                (form.shiftMode || 'flexible') === mode ? 'bg-teal-700 text-white shadow-sm' : 'text-gray-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {(form.shiftMode || 'flexible') === 'flexible' ? (
          <p className="text-xs text-gray-500">
            Tracks clock-in/out times and total worked hours without marking anyone &ldquo;Late&rdquo; — ideal for small or flexible pharmacies.
          </p>
        ) : (
          <div className="space-y-2.5 rounded-xl border border-gray-200 bg-gray-50/50 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-gray-700">Shift Templates (assign per employee in Team &amp; Roles)</span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      shifts: [
                        { id: 'morning', name: 'Morning', start: '06:00', end: '14:00', graceMinutes: 15, overnight: false },
                        { id: 'evening', name: 'Evening', start: '14:00', end: '22:00', graceMinutes: 15, overnight: false },
                        { id: 'night', name: 'Night', start: '22:00', end: '06:00', graceMinutes: 15, overnight: true },
                      ],
                    }))
                  }
                  className="rounded-md border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100"
                >
                  Load 24hr Preset
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      shifts: [
                        ...(f.shifts || []),
                        { id: `shift_${Date.now()}`, name: 'Shift', start: '09:00', end: '17:00', graceMinutes: 15, overnight: false },
                      ],
                    }))
                  }
                  className="inline-flex items-center rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-100"
                >
                  <Plus size={12} className="mr-0.5" /> Add Shift
                </button>
              </div>
            </div>

            {(form.shifts || []).length === 0 ? (
              <div className="text-xs text-gray-500">No shifts defined yet — click &ldquo;Load 24hr Preset&rdquo; or &ldquo;Add Shift&rdquo;.</div>
            ) : (
              <div className="space-y-2">
                {form.shifts.map((sh, idx) => (
                  <div key={sh.id || idx} className="grid grid-cols-2 items-center gap-2 rounded-lg border border-gray-200 bg-white p-2 sm:grid-cols-6">
                    <input
                      type="text"
                      value={sh.name}
                      onChange={(e) => setForm((f) => ({ ...f, shifts: f.shifts.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)) }))}
                      placeholder="Name"
                      className="col-span-2 h-8 rounded border border-gray-200 px-2 text-xs font-medium"
                    />
                    <input
                      type="time"
                      value={sh.start}
                      onChange={(e) => setForm((f) => ({ ...f, shifts: f.shifts.map((x, i) => (i === idx ? { ...x, start: e.target.value, overnight: x.end <= e.target.value } : x)) }))}
                      className="h-8 rounded border border-gray-200 px-1.5 text-xs"
                    />
                    <input
                      type="time"
                      value={sh.end}
                      onChange={(e) => setForm((f) => ({ ...f, shifts: f.shifts.map((x, i) => (i === idx ? { ...x, end: e.target.value, overnight: e.target.value <= x.start } : x)) }))}
                      className="h-8 rounded border border-gray-200 px-1.5 text-xs"
                    />
                    <input
                      type="number"
                      min="0"
                      max="120"
                      value={sh.graceMinutes ?? 15}
                      onChange={(e) => setForm((f) => ({ ...f, shifts: f.shifts.map((x, i) => (i === idx ? { ...x, graceMinutes: Number(e.target.value) || 0 } : x)) }))}
                      title="Grace minutes"
                      className="h-8 rounded border border-gray-200 px-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, shifts: f.shifts.filter((_, i) => i !== idx) }))}
                      className="inline-flex h-8 items-center justify-center rounded border border-red-100 text-red-500 hover:bg-red-50"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="space-y-2">
        <div className="text-xs font-semibold uppercase tracking-wider text-gray-500">Weekly Off Days</div>
        <div className="flex flex-wrap gap-1.5">
          {DAY_LABELS.map((lbl, idx) => {
            const active = (form.weeklyOffDays || []).includes(idx);
            return (
              <button
                key={lbl}
                type="button"
                onClick={() => toggleOffDay(idx)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  active ? 'border-teal-700 bg-teal-700 text-white' : 'border-gray-200 bg-white text-gray-600'
                }`}
              >
                {lbl}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-xs font-semibold uppercase tracking-wider text-gray-500">Holidays</div>
        <div className="flex flex-wrap gap-2">
          <input type="date" value={holidayDate} onChange={(e) => setHolidayDate(e.target.value)} className="h-9 rounded-lg border border-gray-300 px-2.5 text-xs" />
          <input type="text" placeholder="Holiday name (e.g. Dashain)" value={holidayName} onChange={(e) => setHolidayName(e.target.value)} className="h-9 flex-1 min-w-[160px] rounded-lg border border-gray-300 px-2.5 text-xs" />
          <Button type="button" variant="outline" size="sm" onClick={addHoliday}>
            <Plus size={14} className="mr-1" /> Add
          </Button>
        </div>
        {(form.holidays || []).length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {form.holidays.map((h, i) => (
              <span key={`${h.date}-${i}`} className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800">
                {formatDate(h.date)} · {h.name}
                <button type="button" onClick={() => setForm((f) => ({ ...f, holidays: f.holidays.filter((_, idx) => idx !== i) }))} className="hover:text-red-600">
                  <Trash2 size={11} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          label="Shop Wi-Fi Public IP (optional anti-spoof)"
          placeholder="e.g. 203.0.113.10"
          value={form.allowedWifiIp || ''}
          onChange={(e) => setForm((f) => ({ ...f, allowedWifiIp: e.target.value }))}
        />
        <label className="flex items-center gap-2 self-end rounded-lg border border-gray-200 px-3 py-2.5 text-xs">
          <input
            type="checkbox"
            checked={Boolean(form.requireStrictIp)}
            onChange={(e) => setForm((f) => ({ ...f, requireStrictIp: e.target.checked }))}
            className="h-4 w-4 accent-teal-700"
          />
          <span>Hard-block IP mismatch (OFF recommended for 4G)</span>
        </label>
      </div>

      <Button type="submit" isLoading={saving}>
        <Save size={15} className="mr-1.5" /> Save Attendance Settings
      </Button>
    </form>
  );
}
