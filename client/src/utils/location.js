function locationError(error) {
  const messages = {
    1: 'Location permission was denied. Allow location access in your browser and try again.',
    2: 'Your location is unavailable right now. Check your device location settings and try again.',
    3: 'Location detection timed out. Please try again.',
  };
  return Object.assign(
    new Error(messages[error?.code] || 'Could not detect your location. Please try again.'),
    { code: error?.code },
  );
}

export function getCurrentCoordinates(geolocation = globalThis.navigator?.geolocation) {
  if (!geolocation?.getCurrentPosition) {
    return Promise.reject(new Error('Location detection is not supported by this browser.'));
  }

  return new Promise((resolve, reject) => {
    try {
      geolocation.getCurrentPosition(
        ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
        (error) => reject(locationError(error)),
        { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 },
      );
    } catch (error) {
      reject(locationError(error));
    }
  });
}

function addressFields(address) {
  const result = {};
  const village = address.village || address.hamlet || address.town || address.city || address.municipality;
  const district = address.county || address.state_district || address.district;
  const line1 = [address.house_number, address.road].filter(Boolean).join(' ');
  if (line1) result.line1 = line1;
  if (village) result.village = village;
  if (district) result.district = district;
  if (address.state) result.state = address.state;
  if (address.postcode) result.pinCode = address.postcode;
  return result;
}

export async function detectAddress({
  geolocation = globalThis.navigator?.geolocation,
  fetchImpl = globalThis.fetch,
} = {}) {
  const coordinates = await getCurrentCoordinates(geolocation);
  const query = new URLSearchParams({
    format: 'jsonv2',
    addressdetails: '1',
    lat: String(coordinates.latitude),
    lon: String(coordinates.longitude),
  });

  try {
    if (typeof fetchImpl !== 'function') throw new Error('Fetch is unavailable');
    const response = await fetchImpl(
      `https://nominatim.openstreetmap.org/reverse?${query.toString()}`,
      { headers: { 'Accept-Language': 'en' } },
    );
    if (!response.ok) throw new Error('Address lookup failed');
    const result = await response.json();
    const address = result?.address && typeof result.address === 'object'
      ? addressFields(result.address)
      : {};
    return {
      coordinates,
      address,
      lookupFailed: Object.keys(address).length === 0,
    };
  } catch {
    return { coordinates, address: {}, lookupFailed: true };
  }
}
