const RECORDING_MBID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function addReleaseMapping(body) {
  const metadata = body?.payload?.listens?.[0]?.track_metadata;
  if (!metadata) return;
  if (
    metadata.mbid_mapping?.caa_release_mbid ||
    metadata.mbid_mapping?.release_mbid
  ) {
    return;
  }

  const recordingMbid = metadata.additional_info?.recording_mbid;
  if (!RECORDING_MBID.test(recordingMbid || '')) return;

  const response = await fetch(
    `https://musicbrainz.org/ws/2/recording/${recordingMbid}?inc=releases&fmt=json`,
    {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ConcertCalendar/1.0 ( https://www.calgod.com )',
      },
    },
  );
  if (!response.ok) return;

  const recording = await response.json();
  const releases = recording.releases || [];
  const wanted = (metadata.release_name || '').trim().toLowerCase();
  const match =
    releases.find(
      release => (release.title || '').trim().toLowerCase() === wanted,
    ) ||
    releases.find(release => release.status === 'Official') ||
    releases[0];
  if (!match?.id) return;

  metadata.mbid_mapping = {
    ...metadata.mbid_mapping,
    release_mbid: match.id,
  };
}

async function handleRequest(request) {
  const username = 'c-_-g';
  const encodedUser = encodeURIComponent(username);
  const headers = {
    Accept: 'application/json',
    'User-Agent': 'ConcertCalendar/1.0 ( https://www.calgod.com )',
  };

  try {
    const playingResponse = await fetch(
      `https://api.listenbrainz.org/1/user/${encodedUser}/playing-now`,
      { method: 'GET', headers },
    );

    if (!playingResponse.ok) {
      const errorText = await playingResponse.text();
      console.error(
        `Error fetching playing now: Status ${playingResponse.status}, Message: ${errorText}`,
      );
      return new Response(
        `Failed to fetch playing now: ${playingResponse.status}`,
        { status: playingResponse.status },
      );
    }

    let body = await playingResponse.json();

    if (!body?.payload?.listens?.length) {
      const listensResponse = await fetch(
        `https://api.listenbrainz.org/1/user/${encodedUser}/listens?count=1`,
        { method: 'GET', headers },
      );

      if (!listensResponse.ok) {
        const errorText = await listensResponse.text();
        console.error(
          `Error fetching listens: Status ${listensResponse.status}, Message: ${errorText}`,
        );
        return new Response(
          `Failed to fetch listens: ${listensResponse.status}`,
          { status: listensResponse.status },
        );
      }

      body = await listensResponse.json();
    }

    try {
      await addReleaseMapping(body);
    } catch (error) {
      console.error('Error fetching cover art mapping:', error);
    }

    return new Response(JSON.stringify(body, null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  } catch (error) {
    console.error('Error fetching data:', error);
    return new Response(`Error fetching data: ${error.message}`, {
      status: 500,
    });
  }
}

addEventListener('fetch', event => {
  event.respondWith(handleRequest(event.request));
});
