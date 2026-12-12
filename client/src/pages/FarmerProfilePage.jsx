import { useEffect, useState } from 'react';
import { LocateFixed } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';
import { detectAddress } from '../utils/location';

function messageFrom(error) {
  return error.response?.data?.message || 'Could not load or save your profile. Please try again.';
}

export default function FarmerProfilePage() {
  const { updateUserDetails } = useAuth();
  const [form, setForm] = useState({
    name: '', phone: '', fatherOrSpouseName: '',
    line1: '', village: '', district: '', state: '', pinCode: '',
  });
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [locationNotice, setLocationNotice] = useState('');
  const [coordinatesText, setCoordinatesText] = useState('');
  const [coordinates, setCoordinates] = useState(null);

  useEffect(() => {
    let active = true;
    api.get('/api/v1/farmer/profile')
      .then(({ data }) => {
        if (!active) return;
        setProfile(data.profile);
        const savedCoordinates = data.profile.location?.coordinates;
        if (
          Array.isArray(savedCoordinates) &&
          savedCoordinates.length === 2 &&
          savedCoordinates.every(Number.isFinite)
        ) {
          setCoordinates({
            longitude: savedCoordinates[0],
            latitude: savedCoordinates[1],
          });
          setCoordinatesText(`Saved coordinates: ${savedCoordinates[1].toFixed(5)}, ${savedCoordinates[0].toFixed(5)}`);
        }
        setForm({
          name: data.user.name,
          phone: data.user.phone,
          fatherOrSpouseName: data.profile.personal?.fatherOrSpouseName || '',
          line1: data.profile.address?.line1 || '',
          village: data.profile.address?.village || '',
          district: data.profile.address?.district || '',
          state: data.profile.address?.state || '',
          pinCode: data.profile.address?.pinCode || '',
        });
      })
      .catch((requestError) => { if (active) setError(messageFrom(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function change(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function detectMyLocation() {
    setDetectingLocation(true);
    setLocationNotice('');
    setCoordinatesText('');
    setError('');
    try {
      const result = await detectAddress();
      const { latitude, longitude } = result.coordinates;
      setCoordinates({ latitude, longitude });
      const coordinateLabel = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
      setCoordinatesText(`Coordinates: ${coordinateLabel}`);
      if (result.lookupFailed) {
        setLocationNotice('Address lookup could not provide address details. Coordinates will be saved with your profile when you save it.');
      } else {
        setForm((current) => ({ ...current, ...result.address }));
        setLocationNotice('Available address fields were filled. Review them; coordinates will also be saved with your profile.');
      }
    } catch (locationError) {
      setError(locationError.message || 'Could not detect your location. Please try again.');
    } finally {
      setDetectingLocation(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const { data } = await api.patch('/api/v1/farmer/profile', {
        name: form.name,
        phone: form.phone,
        personal: {
          ...profile.personal,
          fatherOrSpouseName: form.fatherOrSpouseName,
        },
        address: {
          ...profile.address,
          line1: form.line1,
          village: form.village,
          district: form.district,
          state: form.state,
          pinCode: form.pinCode,
        },
        ...(coordinates
          ? { location: { type: 'Point', coordinates: [coordinates.longitude, coordinates.latitude] } }
          : {}),
      });
      setProfile(data.profile);
      const savedCoordinates = data.profile.location?.coordinates;
      if (
        Array.isArray(savedCoordinates) &&
        savedCoordinates.length === 2 &&
        savedCoordinates.every(Number.isFinite)
      ) {
        setCoordinates({
          longitude: savedCoordinates[0],
          latitude: savedCoordinates[1],
        });
      }
      setForm((current) => ({ ...current, name: data.user.name, phone: data.user.phone }));
      updateUserDetails(data.user);
      setSuccess('Your profile has been saved.');
    } catch (requestError) {
      setError(messageFrom(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">Farmer account</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">My Profile</h1>
      <p className="mt-2 text-sm text-muted">Update your contact and address details. Your role and account security settings cannot be changed here.</p>
      <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
        {loading ? <p className="text-sm text-muted" role="status">Loading your profile…</p> : profile && (
          <form onSubmit={saveProfile} className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-medium text-ink">Full name
              <input required name="name" value={form.name} onChange={change} maxLength="120" autoComplete="name"
                className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
            </label>
            <label className="text-sm font-medium text-ink">Phone number
              <input required name="phone" type="tel" value={form.phone} onChange={change}
                pattern="[6-9][0-9]{9}" maxLength="10" autoComplete="tel"
                title="Enter a valid 10-digit Indian mobile number"
                className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
            </label>
            <label className="text-sm font-medium text-ink sm:col-span-2">Father or spouse name
              <input name="fatherOrSpouseName" value={form.fatherOrSpouseName} onChange={change} maxLength="120"
                className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
            </label>

            <div className="sm:col-span-2">
              <h2 className="text-lg font-semibold text-forest">Address details</h2>
              <p className="mt-1 text-sm text-muted">Detect a suggested address or enter the fields yourself.</p>
              <button type="button" onClick={detectMyLocation} disabled={detectingLocation}
                className="mt-4 inline-flex items-center gap-2 rounded-xl border border-emerald-700 px-4 py-2.5 text-sm font-semibold text-forest hover:bg-emerald-50 disabled:cursor-wait disabled:opacity-70">
                <LocateFixed size={18} />
                {detectingLocation ? 'Detecting location…' : 'Detect My Location'}
              </button>
              <p className="mt-2 text-xs text-muted">
                Location is requested only when you click. Reverse geocoding by{' '}
                <a className="font-medium text-leaf underline" href="https://www.openstreetmap.org/copyright"
                  target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>.
              </p>
              {coordinatesText && <p className="mt-3 text-sm text-muted" role="status">{coordinatesText}</p>}
              {locationNotice && <p className="mt-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">{locationNotice}</p>}
            </div>
            <label className="text-sm font-medium text-ink sm:col-span-2">Address / street
              <input name="line1" value={form.line1} onChange={change} maxLength="200" autoComplete="street-address"
                className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
            </label>
            <label className="text-sm font-medium text-ink">Village / town
              <input required name="village" value={form.village} onChange={change} maxLength="120" autoComplete="address-level3"
                className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
            </label>
            <label className="text-sm font-medium text-ink">District
              <input required name="district" value={form.district} onChange={change} maxLength="120" autoComplete="address-level2"
                className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
            </label>
            <label className="text-sm font-medium text-ink">State
              <input required name="state" value={form.state} onChange={change} maxLength="120" autoComplete="address-level1"
                className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
            </label>
            <label className="text-sm font-medium text-ink">PIN code
              <input required name="pinCode" value={form.pinCode} onChange={change} inputMode="numeric"
                pattern="[0-9]{6}" maxLength="6" autoComplete="postal-code"
                title="Enter a 6-digit PIN code"
                className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
            </label>
            {error && <p className="sm:col-span-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
            {success && <p className="sm:col-span-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{success}</p>}
            <div className="sm:col-span-2">
              <button disabled={saving || detectingLocation}
                className="rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-70">
                {saving ? 'Saving…' : 'Save profile'}
              </button>
            </div>
          </form>
        )}
        {!loading && error && !profile && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
      </section>
    </div>
  );
}
