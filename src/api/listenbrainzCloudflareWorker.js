const RECORDING_MBID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const releaseIdByRecording = new Map();
const releaseLookup = new Map();

function releaseCacheRequest(request, recordingMbid) {
  const url = new URL(request.url);
  url.search = `cover-recording=${recordingMbid}`;
  return new Request(url.toString(), { method: 'GET' });
}

async function cachedReleaseId(request, recordingMbid) {
  const remembered = releaseIdByRecording.get(recordingMbid);
  if (remembered) return remembered;
  if (typeof caches === 'undefined') return null;

  try {
    const hit = await caches.default.match(
      releaseCacheRequest(request, recordingMbid),
    );
    if (!hit) return null;
    const data = await hit.json();
    if (!data?.release_mbid) return null;
    releaseIdByRecording.set(recordingMbid, data.release_mbid);
    return data.release_mbid;
  } catch (error) {
    console.error('Error reading cover art cache:', error);
    return null;
  }
}

async function rememberReleaseId(request, recordingMbid, releaseMbid) {
  releaseIdByRecording.set(recordingMbid, releaseMbid);
  if (typeof caches === 'undefined') return;

  try {
    await caches.default.put(
      releaseCacheRequest(request, recordingMbid),
      new Response(JSON.stringify({ release_mbid: releaseMbid }), {
        headers: { 'Cache-Control': 'public, max-age=604800' },
      }),
    );
  } catch (error) {
    console.error('Error writing cover art cache:', error);
  }
}

async function fetchReleaseId(recordingMbid, releaseName) {
  const response = await fetch(
    `https://musicbrainz.org/ws/2/recording/${recordingMbid}?inc=releases&fmt=json`,
    {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ConcertCalendar/1.0 ( https://www.calgod.com )',
      },
    },
  );
  if (!response.ok) return null;

  const recording = await response.json();
  const releases = recording.releases || [];
  const wanted = (releaseName || '').trim().toLowerCase();
  const match =
    releases.find(
      release => (release.title || '').trim().toLowerCase() === wanted,
    ) ||
    releases.find(release => release.status === 'Official') ||
    releases[0];
  return match?.id || null;
}

async function addReleaseMapping(body, request) {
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

  let releaseMbid = await cachedReleaseId(request, recordingMbid);
  if (!releaseMbid) {
    let pending = releaseLookup.get(recordingMbid);
    if (!pending) {
      pending = fetchReleaseId(recordingMbid, metadata.release_name);
      releaseLookup.set(recordingMbid, pending);
      pending.finally(() => releaseLookup.delete(recordingMbid));
    }
    releaseMbid = await pending;
    if (releaseMbid)
      await rememberReleaseId(request, recordingMbid, releaseMbid);
  }
  if (!releaseMbid) return;

  metadata.mbid_mapping = {
    ...metadata.mbid_mapping,
    release_mbid: releaseMbid,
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
      await addReleaseMapping(body, request);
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
