export const fetchCalendarEvents = async () => {
  const response = await fetch('https://www.calgod.com/api');

  if (!response.ok) {
    throw new Error('Failed to fetch calendar events');
  }

  return response.json();
};

export const fetchListenBrainz = async () => {
  const response = await fetch('https://www.calgod.com/listenbrainz-api', {
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error('Failed to fetch listenbrainz data');
  }

  return response.json();
};
