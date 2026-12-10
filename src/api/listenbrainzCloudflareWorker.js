const MB_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'ConcertCalendar/1.0 ( https://www.calgod.com )',
};
const savedMatches = new Map();

function songKey(metadata) {
  return [
    metadata.artist_name,
    metadata.track_name,
    metadata.release_name,
  ].join('\n');
}

async function musicBrainz(url) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const response = await fetch(url, { headers: MB_HEADERS });
      if (response.ok) return await response.json();
      if (response.status !== 503 && response.status !== 429) return null;
    } catch (error) {
      console.error('Error fetching MusicBrainz:', error);
    }
    if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 1000));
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

  const saved = savedMatches.get(songKey(metadata));
  if (saved) {
    metadata.mbid_mapping = { ...metadata.mbid_mapping, ...saved };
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
  const mapping = {
    ...(recordingId ? { recording_mbid: recordingId } : {}),
    ...(match?.id ? { release_mbid: match.id } : {}),
  };
  savedMatches.set(songKey(metadata), mapping);
  metadata.mbid_mapping = { ...metadata.mbid_mapping, ...mapping };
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
