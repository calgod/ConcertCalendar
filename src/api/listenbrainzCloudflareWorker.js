const MB_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'ConcertCalendar/1.0 ( https://www.calgod.com )',
};

async function musicBrainz(url) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, { headers: MB_HEADERS });
      if (response.ok) return await response.json();
      if (response.status !== 503 && response.status !== 429) return null;
    } catch (error) {
      console.error('Error fetching MusicBrainz:', error);
    }
    if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 1000));
  }
  return null;
}

function pickRelease(releases, releaseName) {
  const list = releases || [];
  const wanted = (releaseName || '').trim().toLowerCase();
  return (
    list.find(
      release => (release.title || '').trim().toLowerCase() === wanted,
    ) ||
    list.find(release => release.status === 'Official') ||
    list[0]
  );
}

async function addReleaseMapping(body) {
  const metadata = body?.payload?.listens?.[0]?.track_metadata;
  if (!metadata) return;
  if (
    metadata.mbid_mapping?.caa_release_mbid ||
    metadata.mbid_mapping?.release_mbid
  ) {
    return;
  }

  const submittedRecording = metadata.additional_info?.recording_mbid;
  let recordingId = submittedRecording || null;
  let releases = [];
  if (recordingId) {
    const recording = await musicBrainz(
      `https://musicbrainz.org/ws/2/recording/${recordingId}?inc=releases&fmt=json`,
    );
    releases = recording?.releases || [];
  }

  if (!releases.length && metadata.artist_name && metadata.track_name) {
    const quote = value => String(value).replaceAll('"', '');
    const query = [
      `recording:"${quote(metadata.track_name)}"`,
      `artist:"${quote(metadata.artist_name)}"`,
      metadata.release_name ? `release:"${quote(metadata.release_name)}"` : '',
    ]
      .filter(Boolean)
      .join(' AND ');
    const found = await musicBrainz(
      `https://musicbrainz.org/ws/2/recording?query=${encodeURIComponent(query)}&fmt=json&limit=1`,
    );
    const hit = found?.recordings?.[0];
    releases = hit?.releases || [];
    if (!recordingId && hit?.id) {
      recordingId = hit.id;
    }
  }

  const match = pickRelease(releases, metadata.release_name);
  if (!match?.id && !recordingId) return;
  metadata.mbid_mapping = {
    ...metadata.mbid_mapping,
    ...(recordingId ? { recording_mbid: recordingId } : {}),
    ...(match?.id ? { release_mbid: match.id } : {}),
  };
}

async function readSettled(result, label) {
  if (result.status !== 'fulfilled') {
    console.error(`Error fetching ${label}:`, result.reason);
    return null;
  }

  const response = result.value;
  if (!response.ok) {
    const errorText = await response.text();
    console.error(
      `Error fetching ${label}: Status ${response.status}, Message: ${errorText}`,
    );
    return null;
  }

  try {
    return await response.json();
  } catch (error) {
    console.error(`Error fetching ${label}:`, error);
    return null;
  }
}

async function handleRequest(event) {
  const request = event.request;
  const cacheKey = new Request(request.url, { method: 'GET' });

  try {
    if (request.method === 'GET') {
      const cached = await caches.default.match(cacheKey);
      if (cached) return cached;
    }

    const username = 'c-_-g';
    const encodedUser = encodeURIComponent(username);
    const headers = {
      Accept: 'application/json',
      'User-Agent': 'ConcertCalendar/1.0 ( https://www.calgod.com )',
    };

    const [playingResult, listensResult] = await Promise.allSettled([
      fetch(`https://api.listenbrainz.org/1/user/${encodedUser}/playing-now`, {
        method: 'GET',
        headers,
      }),
      fetch(
        `https://api.listenbrainz.org/1/user/${encodedUser}/listens?count=1`,
        { method: 'GET', headers },
      ),
    ]);

    const playing = await readSettled(playingResult, 'playing now');
    let body = playing?.payload?.listens?.length ? playing : null;

    if (!body) {
      body = await readSettled(listensResult, 'listens');
    }

    if (!body) {
      const failed =
        listensResult.status === 'fulfilled' ? listensResult.value : null;
      const status = failed && !failed.ok ? failed.status : 500;
      return new Response(`Failed to fetch listens: ${status}`, { status });
    }

    try {
      await addReleaseMapping(body);
    } catch (error) {
      console.error('Error fetching cover art mapping:', error);
    }

    const response = new Response(JSON.stringify(body, null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Cache-Control': 'public, max-age=20, s-maxage=20',
      },
    });

    if (request.method === 'GET') {
      event.waitUntil(caches.default.put(cacheKey, response.clone()));
    }

    return response;
  } catch (error) {
    console.error('Error fetching data:', error);
    return new Response(`Error fetching data: ${error.message}`, {
      status: 500,
    });
  }
}

addEventListener('fetch', event => {
  event.respondWith(handleRequest(event));
});
