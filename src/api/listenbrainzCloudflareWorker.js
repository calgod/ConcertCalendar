const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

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
  if (!metadata) return 'skipped';
  if (
    metadata.mbid_mapping?.caa_release_mbid ||
    metadata.mbid_mapping?.release_mbid
  ) {
    return 'skipped';
  }

  const submittedRecording = metadata.additional_info?.recording_mbid;
  let recordingId = submittedRecording || null;
  let releases = [];
  let completed = false;
  if (recordingId) {
    const recording = await musicBrainz(
      `https://musicbrainz.org/ws/2/recording/${recordingId}?inc=releases&fmt=json`,
    );
    if (recording) {
      completed = true;
      releases = recording.releases || [];
    }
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
    if (!found) return 'failed';
    completed = true;
    const hit = found.recordings?.[0];
    releases = hit?.releases || [];
    if (!recordingId && hit?.id) {
      recordingId = hit.id;
    }
  }

  if (!completed) return 'failed';
  const match = pickRelease(releases, metadata.release_name);
  if (!match?.id && !recordingId) return 'ready';
  metadata.mbid_mapping = {
    ...metadata.mbid_mapping,
    ...(recordingId ? { recording_mbid: recordingId } : {}),
    ...(match?.id ? { release_mbid: match.id } : {}),
  };
  return 'ready';
}

function mbCacheKey(artist, track, recordingId) {
  const url = new URL('https://www.calgod.com/listenbrainz-api/mb-cover');
  url.searchParams.set('artist', artist.trim().toLowerCase());
  url.searchParams.set('track', track.trim().toLowerCase());
  if (recordingId) url.searchParams.set('recording', recordingId);
  return new Request(url.toString(), { method: 'GET' });
}

async function addCachedReleaseMapping(body) {
  const metadata = body?.payload?.listens?.[0]?.track_metadata;
  if (!metadata) return;
  if (
    metadata.mbid_mapping?.caa_release_mbid ||
    metadata.mbid_mapping?.release_mbid
  ) {
    return;
  }

  const artist = metadata.artist_name || '';
  const track = metadata.track_name || '';
  const recordingId = metadata.additional_info?.recording_mbid || '';
  const cache = artist && track ? await caches.open('mb-cover') : null;
  const key = cache ? mbCacheKey(artist, track, recordingId) : null;
  if (key) {
    const hit = await cache.match(key);
    if (hit) {
      const saved = await hit.json();
      if (saved?.release_mbid || saved?.recording_mbid) {
        metadata.mbid_mapping = {
          ...metadata.mbid_mapping,
          ...(saved.recording_mbid
            ? { recording_mbid: saved.recording_mbid }
            : {}),
          ...(saved.release_mbid ? { release_mbid: saved.release_mbid } : {}),
        };
      }
      return;
    }
  }

  const outcome = await addReleaseMapping(body);
  if (outcome !== 'ready' || !key) return;
  const mapping = metadata.mbid_mapping || {};
  await cache.put(
    key,
    new Response(
      JSON.stringify({
        release_mbid: mapping.release_mbid || null,
        recording_mbid: mapping.recording_mbid || null,
      }),
      {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=86400',
        },
      },
    ),
  );
}

function coverSource(mapping) {
  if (!mapping) return null;
  const caaReleaseMbid = mapping.caa_release_mbid;
  const releaseMbid = caaReleaseMbid || mapping.release_mbid;
  if (!releaseMbid) return null;
  if (caaReleaseMbid && mapping.caa_id) {
    return `https://coverartarchive.org/release/${caaReleaseMbid}/${mapping.caa_id}-250.jpg`;
  }
  return `https://coverartarchive.org/release/${releaseMbid}/front-250`;
}

function allowedCoverUrl(value) {
  if (typeof value !== 'string' || !value) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase();
  const allowed =
    host === 'coverartarchive.org' ||
    host.endsWith('.coverartarchive.org') ||
    host === 'archive.org' ||
    host.endsWith('.archive.org');
  if (!allowed) return null;
  return url.toString();
}

function coverCacheKey(sourceUrl) {
  const url = new URL('https://www.calgod.com/listenbrainz-api/cover');
  url.searchParams.set('url', sourceUrl);
  return new Request(url.toString(), { method: 'GET' });
}

async function fetchCover(startUrl) {
  let current = startUrl;
  for (let hop = 0; hop < 4; hop += 1) {
    const response = await fetch(current, {
      redirect: 'manual',
      headers: {
        Accept: 'image/avif,image/webp,image/*,*/*',
        'User-Agent': 'ConcertCalendar/1.0 ( https://www.calgod.com )',
      },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      await response.body?.cancel?.();
      if (!location) return null;
      const next = allowedCoverUrl(new URL(location, current).toString());
      if (!next) return null;
      current = next;
      continue;
    }
    return response;
  }
  return null;
}

async function loadCover(sourceUrl) {
  const allowed = allowedCoverUrl(sourceUrl);
  if (!allowed) return null;
  const key = coverCacheKey(allowed);
  const hit = await caches.default.match(key);
  if (hit) return hit;

  const upstream = await fetchCover(allowed);
  if (!upstream?.ok) return null;
  const type = upstream.headers.get('content-type') || '';
  if (!type.toLowerCase().startsWith('image/')) return null;
  const bytes = await upstream.arrayBuffer();
  const response = new Response(bytes, {
    headers: {
      ...CORS,
      'Content-Type': type,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
  await caches.default.put(key, response.clone());
  return response;
}

async function warmCover(sourceUrl) {
  try {
    await loadCover(sourceUrl);
  } catch (error) {
    console.error('Error warming cover:', error);
  }
}

async function readSettled(result, label) {
  if (result.status !== 'fulfilled') {
    console.error(`Error fetching ${label}:`, result.reason);
    return null;
  }

  const response = result.value;
  if (!response.ok) {
    const errorText = (await response.text()).slice(0, 180);
    console.error(
      `Error fetching ${label}: Status ${response.status}, Message: ${errorText}`,
    );
    return null;
  }

  const type = (response.headers.get('content-type') || '').toLowerCase();
  if (type && !type.includes('json')) {
    const errorText = (await response.text()).slice(0, 180);
    console.error(
      `Error fetching ${label}: non-JSON ${response.status} ${errorText}`,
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

function textResponse(message, status) {
  return new Response(message, {
    status,
    headers: {
      ...CORS,
      'Content-Type': 'text/plain;charset=UTF-8',
      'Cache-Control': 'no-store',
    },
  });
}

function jsonResponse(body) {
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      ...CORS,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function lastGoodKey() {
  return new Request('https://www.calgod.com/listenbrainz-api/last-good', {
    method: 'GET',
  });
}

async function readLastGood() {
  try {
    const cached = await caches.default.match(lastGoodKey());
    if (!cached) return null;
    const text = await cached.text();
    JSON.parse(text);
    return new Response(text, {
      headers: {
        ...CORS,
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('Error reading last listen:', error);
    return null;
  }
}

async function rememberLastGood(body) {
  if (!body?.payload?.listens?.length) return;
  await caches.default.put(
    lastGoodKey(),
    new Response(JSON.stringify(body, null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=86400',
      },
    }),
  );
}

async function handleListen(event) {
  try {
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
      return (
        (await readLastGood()) ||
        textResponse(`Failed to fetch listens: ${status}`, status)
      );
    }

    try {
      await addCachedReleaseMapping(body);
    } catch (error) {
      console.error('Error fetching cover art mapping:', error);
    }

    const source = coverSource(
      body?.payload?.listens?.[0]?.track_metadata?.mbid_mapping,
    );
    event.waitUntil(
      Promise.all([
        rememberLastGood(body),
        source ? warmCover(source) : Promise.resolve(),
      ]).catch(error => {
        console.error('Error storing listen:', error);
      }),
    );

    return jsonResponse(body);
  } catch (error) {
    console.error('Error fetching data:', error);
    return (
      (await readLastGood()) ||
      textResponse(`Error fetching data: ${error.message}`, 500)
    );
  }
}

async function handleCover(sourceUrl) {
  if (!allowedCoverUrl(sourceUrl))
    return textResponse('Cover not allowed', 400);
  try {
    const response = await loadCover(sourceUrl);
    if (!response) return textResponse('Cover not found', 404);
    return response;
  } catch (error) {
    console.error('Error fetching cover:', error);
    return textResponse('Cover not found', 502);
  }
}

async function handleRequest(event) {
  const request = event.request;
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: { ...CORS, 'Cache-Control': 'no-store' },
    });
  }

  const url = new URL(request.url);
  if (url.pathname.replace(/\/+$/, '').endsWith('/cover')) {
    return handleCover(url.searchParams.get('url'));
  }
  return handleListen(event);
}

addEventListener('fetch', event => {
  event.respondWith(handleRequest(event));
});
