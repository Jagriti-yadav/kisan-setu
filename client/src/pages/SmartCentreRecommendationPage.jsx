import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Clock3, Compass, LocateFixed, MapPinned, Users } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import { getCurrentCoordinates } from '../utils/location';
import { formatBookingDate, formatWaitTime, recommendationBookingUrl } from '../utils/bookings';
import { localizedName } from '../utils/localizedNames';

function locationFromProfile(profile) {
  const coordinates = profile?.location?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length !== 2) return null;
  const [longitude, latitude] = coordinates;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { latitude: String(latitude), longitude: String(longitude) };
}

function centreAddress(centre, fallback) {
  return [
    centre.address?.line1,
    centre.address?.village,
    centre.district,
    centre.state,
  ].filter(Boolean).join(', ') || fallback;
}

export default function SmartCentreRecommendationPage() {
  const navigate = useNavigate();
  const { language, t } = useLanguage();
  const copy = t.farmer.recommendations;
  const copyRef = useRef({ language, copy });
  useEffect(() => { copyRef.current = { language, copy }; }, [language, copy]);
  const locale = language === 'hi' ? 'hi-IN' : 'en-IN';
  const [crops, setCrops] = useState([]);
  const [savedLocation, setSavedLocation] = useState(null);
  const [cropId, setCropId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [recommendations, setRecommendations] = useState([]);
  const [capacityNote, setCapacityNote] = useState('');
  const [warnings, setWarnings] = useState([]);
  const [emptyMessage, setEmptyMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [detecting, setDetecting] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState('');
  const [locationNotice, setLocationNotice] = useState('');

  function clearRecommendations() {
    setRecommendations([]);
    setCapacityNote('');
    setWarnings([]);
    setEmptyMessage('');
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get('/api/v1/farmer/crops'),
      api.get('/api/v1/farmer/profile'),
    ]).then(([cropResponse, profileResponse]) => {
      if (!active) return;
      setCrops(cropResponse.data.crops);
      const location = locationFromProfile(profileResponse.data.profile);
      setSavedLocation(location);
      if (location) {
        setLatitude(location.latitude);
        setLongitude(location.longitude);
        setLocationNotice(copyRef.current.copy.savedLocationNotice);
      }
    }).catch((requestError) => {
      if (active) setError(translateApiMessage(
        requestError.response?.data?.message,
        copyRef.current.language,
        copyRef.current.copy.loadError,
      ));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  async function detectLocation() {
    setDetecting(true);
    setError('');
    setLocationNotice('');
    try {
      const coordinates = await getCurrentCoordinates();
      setLatitude(String(coordinates.latitude));
      setLongitude(String(coordinates.longitude));
      setLocationNotice(copy.currentLocationNotice);
      clearRecommendations();
    } catch (locationError) {
      setError(translateApiMessage(locationError.message, language, copy.locationDetectError));
    } finally {
      setDetecting(false);
    }
  }

  function useSavedLocation() {
    if (!savedLocation) return;
    setLatitude(savedLocation.latitude);
    setLongitude(savedLocation.longitude);
    setLocationNotice(copy.savedLocationNotice);
    setError('');
    clearRecommendations();
  }

  function changeCoordinates(setCoordinate, value) {
    setCoordinate(value);
    setLocationNotice(copy.manualLocationNotice);
    clearRecommendations();
  }

  async function requestRecommendations(event) {
    event.preventDefault();
    setError('');
    clearRecommendations();

    const latitudeValue = Number(latitude);
    const longitudeValue = Number(longitude);
    if (!cropId) {
      setError(copy.selectCropError);
      return;
    }
    if (!Number.isFinite(Number(quantity)) || Number(quantity) <= 0) {
      setError(copy.quantityError);
      return;
    }
    if (
      latitude.trim() === '' ||
      longitude.trim() === '' ||
      !Number.isFinite(latitudeValue) ||
      !Number.isFinite(longitudeValue) ||
      latitudeValue < -90 ||
      latitudeValue > 90 ||
      longitudeValue < -180 ||
      longitudeValue > 180
    ) {
      setError(copy.coordinatesError);
      return;
    }

    setRequesting(true);
    try {
      const { data } = await api.post('/api/v1/farmer/recommend-centres', {
        cropId,
        quantity: Number(quantity),
        latitude: latitudeValue,
        longitude: longitudeValue,
      });
      setRecommendations(data.recommendations || []);
      setCapacityNote(data.capacityNote || '');
      setWarnings(data.warnings || []);
      setEmptyMessage(data.message || '');
    } catch (requestError) {
      setError(translateApiMessage(requestError.response?.data?.message, language, copy.calculateError));
    } finally {
      setRequesting(false);
    }
  }

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{t.farmer.farmerServices}</p>
      <h1 className="mt-2 flex items-center gap-3 text-3xl font-semibold tracking-tight text-forest">
        <Compass size={30} /> {copy.title}
      </h1>
      <p className="mt-2 text-sm text-muted">{copy.intro}</p>

      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        {translateApiMessage(error, language, copy.calculateError)}
      </p>}

      {loading ? <p className="mt-6 text-sm text-muted" role="status">{copy.loading}</p> : (
        <form onSubmit={requestRecommendations} className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-ink">{copy.crop}
              <select required value={cropId} onChange={(event) => {
                setCropId(event.target.value);
                clearRecommendations();
              }}
                className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3">
                <option value="">{copy.selectCrop}</option>
                {crops.map((crop) => <option key={crop._id} value={crop._id}>{localizedName(crop, language)}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-ink">{copy.quantity}
              <input required type="number" min="0.01" step="0.01" value={quantity}
                onChange={(event) => {
                  setQuantity(event.target.value);
                  clearRecommendations();
                }}
                className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3" />
            </label>
          </div>

          <section className="mt-6 rounded-xl border border-stone-200 bg-stone-50 p-4" aria-labelledby="recommend-location-heading">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="recommend-location-heading" className="font-semibold text-forest">{copy.location}</h2>
                <p className="mt-1 text-sm text-muted">{copy.locationHelp}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {savedLocation && (
                  <button type="button" onClick={useSavedLocation}
                    className="rounded-xl border border-emerald-700 px-3 py-2 text-sm font-semibold text-forest hover:bg-emerald-50">
                    {copy.useSavedLocation}
                  </button>
                )}
                <button type="button" onClick={detectLocation} disabled={detecting}
                  className="inline-flex items-center gap-2 rounded-xl bg-forest px-3 py-2 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-70">
                  <LocateFixed size={17} /> {detecting ? copy.detecting : copy.detectLocation}
                </button>
              </div>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium text-ink">{copy.latitude}
                <input type="number" min="-90" max="90" step="any" value={latitude}
                  onChange={(event) => changeCoordinates(setLatitude, event.target.value)} placeholder={`${copy.coordinateExample} 28.98`}
                  className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3" />
              </label>
              <label className="text-sm font-medium text-ink">{copy.longitude}
                <input type="number" min="-180" max="180" step="any" value={longitude}
                  onChange={(event) => changeCoordinates(setLongitude, event.target.value)} placeholder={`${copy.coordinateExample} 77.70`}
                  className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3" />
              </label>
            </div>
            {locationNotice && <p className="mt-3 text-sm text-emerald-800" role="status">
              {translateApiMessage(locationNotice, language, copy.locationDetectError)}
            </p>}
            {!latitude || !longitude ? (
              <p className="mt-3 text-sm text-amber-900" role="status">
                {copy.noLocation}{' '}
                <Link className="font-semibold underline" to="/dashboard/farmer/centres">{copy.browseListing}</Link>.
              </p>
            ) : null}
          </section>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button type="submit" disabled={requesting || loading || !crops.length}
              className="rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white hover:bg-leaf disabled:cursor-not-allowed disabled:opacity-60">
              {requesting ? copy.finding : copy.getRecommendations}
            </button>
            <Link to="/dashboard/farmer/centres" className="inline-flex items-center gap-2 text-sm font-semibold text-leaf hover:underline">
              <MapPinned size={17} /> {copy.viewListing}
            </Link>
          </div>
        </form>
      )}
      {!loading && crops.length === 0 && !error && (
        <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950" role="status">
          {copy.noCrops}
        </p>
      )}

      {emptyMessage && !recommendations.length && (
        <section className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-5" role="status">
          <h2 className="font-semibold text-amber-950">{copy.noResults}</h2>
          <p className="mt-2 text-sm text-amber-900">{translateApiMessage(emptyMessage, language, copy.noResults)}</p>
          <Link to="/dashboard/farmer/centres" className="mt-3 inline-block text-sm font-semibold text-forest underline">
            {copy.browseCentres}
          </Link>
        </section>
      )}

      {recommendations.length > 0 && (
        <section className="mt-7" aria-labelledby="recommendation-results-heading">
          <h2 id="recommendation-results-heading" className="text-xl font-semibold text-forest">{copy.rankedCentres}</h2>
          <p className="mt-2 text-sm text-muted">{copy.rankingHelp}</p>
          {capacityNote && <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950">{translateApiMessage(capacityNote, language, copy.rankingHelp)}</p>}
          {warnings.map((warning) => (
            <p key=            {translateApiMessage(warning, language, copy.rankingHelp)} className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950" role="status">
              {translateApiMessage(warning, language, warning)}
            </p>
          ))}
          <div className="mt-4 grid gap-4">
            {recommendations.map((recommendation, index) => (
              <article key={recommendation.centre._id}
                className={`rounded-2xl border bg-white p-5 shadow-sm ${index === 0 ? 'border-emerald-500 ring-2 ring-emerald-100' : 'border-stone-200'}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    {index === 0 && <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold tracking-wide text-forest">{copy.bestMatch}</span>}
                    <h3 className="mt-2 text-lg font-semibold text-forest">{localizedName(recommendation.centre, language)}</h3>
                    <p className="mt-1 text-sm text-muted">{centreAddress(recommendation.centre, copy.addressUnavailable)}</p>
                  </div>
                  <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-forest">
                    {copy.score} {recommendation.score}/100
                  </p>
                </div>

                <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-3">
                  <p className="text-ink">{copy.selectedCrop} <b>{localizedName(crops.find((crop) => crop._id === cropId), language) || copy.selectedCropFallback}</b></p>
                  <p className="text-ink">{copy.applicableRate} <b>{recommendation.applicableCropRate ? `₹${recommendation.applicableCropRate} ${copy.perQuintal}` : copy.unavailable}</b></p>
                  <p className="flex items-center gap-2 text-ink"><MapPinned size={17} />                   {recommendation.distanceKm} {copy.away}</p>
                  <p className="flex items-center gap-2 text-ink">
                    <Users size={17} />
                    {recommendation.queue.available
                      ? `${recommendation.queue.waitingCount}${copy.queueWorkload}${recommendation.queue.processingCount}${copy.processing}`
                      : copy.workloadUnavailable}
                  </p>
                  <p className="flex items-center gap-2 text-ink">
                    <Clock3 size={17} />
                    {recommendation.queue.available
                      ? `${copy.estimatedWait} ${formatWaitTime(recommendation.queue.estimatedWaitingMinutes, t.booking.waitTimeUnits)}`
                      : copy.waitUnavailable}
                  </p>
                  <p className="flex items-center gap-2 text-ink">
                    <CalendarDays size={17} />
                    {recommendation.slot.season.name} · {formatBookingDate(recommendation.slot.date, locale)} · {recommendation.slot.startTime}–{recommendation.slot.endTime}
                  </p>
                  <p className="text-ink">{recommendation.slot.remainingBookingPlaces} {copy.bookingPlaces}</p>
                  <p className="text-ink">{copy.verifiedRate}</p>
                </div>

                <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-muted">
                  {recommendation.reasons.map((reason) => (
                    <li key={reason}>{translateApiMessage(reason, language, copy.rankingHelp)}</li>
                  ))}
                </ul>
                <button type="button" onClick={() => navigate(recommendationBookingUrl({
                  centreId: recommendation.centre._id,
                  cropId,
                  quantity,
                }))}
                  className="mt-5 rounded-xl border border-emerald-700 px-4 py-2.5 text-sm font-semibold text-forest hover:bg-emerald-50">
                  {copy.bookAtCentre}
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
