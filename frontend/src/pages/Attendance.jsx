import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { formatDate, formatDateTime } from '@/utils/formatters';
import { t } from '@/utils/i18n';

// Used only to guide the user; the server makes the real decision
const distanceM = (a, b) => {
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
};

const useLocation = () => {
  const [state, setState] = useState({ position: null, error: null });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!window.isSecureContext || !navigator.geolocation) {
      setState({ position: null, error: 'Location needs a secure (https) connection and a supported browser.' });
      return;
    }
    setState({ position: null, error: null });
    const id = navigator.geolocation.watchPosition(
      ({ coords }) => setState({ position: { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy }, error: null }),
      (err) => setState({
        position: null,
        error: err.code === 1
          ? 'Location permission is blocked. Allow it in your browser’s site settings, then try again.'
          : 'Could not get your location. Turn on GPS and try again.',
      }),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [attempt]);
  return { ...state, retry: () => setAttempt((n) => n + 1) };
};

const duration = (r) => {
  if (!r.clockOut?.at) return r.isOpen ? 'On shift' : 'Missed clock-out';
  const mins = Math.round((new Date(r.clockOut.at) - new Date(r.clockIn.at)) / 60000);
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
};

const Records = ({ title, rows, showName }) => (
  <section className="bg-white rounded-2xl card-shadow p-5">
    <h2 className="font-semibold mb-3">{title}</h2>
    {!rows?.length ? <p className="text-sm text-gray-500">No attendance recorded yet.</p> : (
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left whitespace-nowrap">
          <thead className="text-gray-500">
            <tr>{[showName && 'Name', 'Date', 'Clock in', 'Clock out', 'Hours'].filter(Boolean).map((h) => <th key={h} className="py-2 pr-4 font-medium">{t(h)}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r._id} className="border-t border-gray-100">
                {showName && <td className="py-2 pr-4">{r.userId?.name || '—'}</td>}
                <td className="py-2 pr-4">{formatDate(r.clockIn.at)}</td>
                <td className="py-2 pr-4">{formatDateTime(r.clockIn.at).split(', ')[1]}</td>
                <td className="py-2 pr-4">{r.clockOut?.at ? formatDateTime(r.clockOut.at).split(', ')[1] : '—'}</td>
                <td className="py-2">{duration(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </section>
);

const Attendance = () => {
  const { user } = useAuthStore();
  const allowed = user?.role === 'admin' || user?.role === 'staff';
  const isAdmin = user?.role === 'admin';
  const queryClient = useQueryClient();
  const { position, error, retry } = useLocation();
  const [busy, setBusy] = useState(false);
  const [coords, setCoords] = useState({ lat: '', lng: '' });

  // User id in the keys stops one account seeing another's cached records
  const me = useQuery({ queryKey: ['attendance', 'me', user?._id || user?.id], queryFn: () => api.get('/attendance/me'), enabled: allowed });
  const team = useQuery({ queryKey: ['attendance', 'team', user?._id || user?.id], queryFn: () => api.get('/attendance/team'), enabled: isAdmin });

  if (!allowed) return <Navigate to="/" replace />;

  const data = me.data?.data;
  const { site, radius = 50, maxAccuracy = 50, open } = data || {};
  const distance = site && position ? Math.round(distanceM(site, position)) : null;
  const vague = position && position.accuracy > maxAccuracy;
  const inRange = distance !== null && !vague && distance <= radius;

  let status = 'Finding your location…';
  if (me.isLoading) status = 'Loading…';
  else if (me.isError) status = me.error?.message || 'Could not load attendance.';
  else if (!site) status = isAdmin ? 'Set the pharmacy location below to start.' : 'Your admin has not set the pharmacy location yet.';
  else if (error) status = error;
  else if (vague) status = `GPS is only accurate to ${Math.round(position.accuracy)} m. Move near a window or use your phone.`;
  else if (position) status = `You are ${distance} m from the pharmacy (±${Math.round(position.accuracy)} m). ${inRange ? '' : `Come within ${radius} m.`}`;

  const run = async (request, message) => {
    try {
      setBusy(true);
      await request();
      toast.success(message);
    } catch (err) {
      toast.error(err.message || 'Something went wrong');
    } finally {
      await queryClient.invalidateQueries({ queryKey: ['attendance'] });
      setBusy(false);
    }
  };

  const punch = () => run(() => api.post(`/attendance/${open ? 'clock-out' : 'clock-in'}`, position), open ? 'Clocked out' : 'Clocked in');
  const saveSite = () => run(async () => {
    await api.put('/attendance/location', { lat: Number(coords.lat || NaN), lng: Number(coords.lng || NaN) });
    setCoords({ lat: '', lng: '' });
  }, 'Pharmacy location saved');

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t('Attendance')}</h1>

      <section className="bg-white rounded-2xl card-shadow p-6 flex flex-col items-center text-center gap-4">
        <div className={`w-36 h-36 rounded-full border-4 flex flex-col items-center justify-center ${inRange ? 'border-teal-500 bg-teal-50' : 'border-dashed border-gray-300'}`}>
          <span className="text-3xl font-semibold">{distance === null ? '—' : distance < 1000 ? `${distance} m` : `${(distance / 1000).toFixed(1)} km`}</span>
          <span className="text-xs text-gray-500">limit {radius} m</span>
        </div>
        <p className="text-sm text-gray-600 max-w-md" role="status">{status}</p>
        {open && <p className="text-sm font-medium">Clocked in since {formatDateTime(open.clockIn.at)}</p>}
        <div className="flex flex-wrap justify-center gap-3">
          <Button size="lg" variant={open ? 'danger' : 'primary'} isLoading={busy} disabled={!inRange || busy} onClick={punch}>
            {t(open ? 'Clock out' : 'Clock in')}
          </Button>
          {error && <Button variant="secondary" onClick={retry}>Try location again</Button>}
        </div>
      </section>

      {isAdmin && data && (
        <section className="bg-white rounded-2xl card-shadow p-5 space-y-3">
          <h2 className="font-semibold">Pharmacy location</h2>
          <p className="text-sm text-gray-500">
            {site ? `Current: ${site.lat.toFixed(6)}, ${site.lng.toFixed(6)}. ` : 'Not set. '}
            Stand inside the pharmacy and use your current location, or paste coordinates from a map.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Latitude" inputMode="decimal" value={coords.lat} onChange={(e) => setCoords({ ...coords, lat: e.target.value })} />
            <Input label="Longitude" inputMode="decimal" value={coords.lng} onChange={(e) => setCoords({ ...coords, lng: e.target.value })} />
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" disabled={!position} onClick={() => setCoords({ lat: String(position.lat), lng: String(position.lng) })}>Use my current location</Button>
            <Button disabled={busy || !coords.lat || !coords.lng} onClick={saveSite}>Save location</Button>
          </div>
          {vague && <p className="text-sm text-amber-600">Your current GPS reading is imprecise. Set this from a phone for accuracy.</p>}
        </section>
      )}

      <Records title="My attendance" rows={data?.history} />
      {isAdmin && <Records title="Team attendance" rows={team.data?.data} showName />}
    </div>
  );
};

export default Attendance;
