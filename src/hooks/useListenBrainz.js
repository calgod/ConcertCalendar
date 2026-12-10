import { useQuery } from '@tanstack/react-query';
import { fetchListenBrainz } from '../api/api';

function isMbid(value) {
  if (typeof value !== 'string') return false;
  const parts = value.split('-');
  return (
    parts.length === 5 &&
    parts[0].length === 8 &&
    parts[1].length === 4 &&
    parts[2].length === 4 &&
    parts[3].length === 4 &&
    parts[4].length === 12
  );
}

function isDigits(value) {
  return (
    value.length > 0 && [...value].every(char => char >= '0' && char <= '9')
  );
}

function httpUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

function songUrl(value) {
  const url = httpUrl(value);
  if (!url) return null;
  const parsed = new URL(url);
  const host = parsed.hostname;
  const parts = parsed.pathname.split('/');
  const trackIndex = parts.indexOf('track');
  const trackId = parts[trackIndex + 1];
  if (
    trackIndex !== -1 &&
    isDigits(trackId || '') &&
    (host === 'tidal.com' || host.endsWith('.tidal.com'))
  ) {
    return `https://tidal.com/track/${trackId}/u`;
  }
  return url;
}

function listenUrl(metadata) {
  const info = metadata.additional_info || {};
  const mapping = metadata.mbid_mapping || {};
  const origin = songUrl(info.origin_url);
  if (origin) return origin;

  const rels = Array.isArray(mapping.url_rels) ? mapping.url_rels : [];
  const urls = rels.map(rel => songUrl(rel?.url)).filter(Boolean);
  const tidal = urls.find(url => url.includes('tidal.com/track/'));
  if (tidal) return tidal;
  if (urls[0]) return urls[0];

  const recording = info.recording_mbid || mapping.recording_mbid;
  if (isMbid(recording)) {
    return `https://listenbrainz.org/recording/${recording}/`;
  }

  const release =
    mapping.caa_release_mbid || mapping.release_mbid || info.release_mbid;
  if (isMbid(release)) {
    return `https://listenbrainz.org/release/${release}/`;
  }

  return null;
}

function coverArtUrl(mapping) {
  if (!mapping) return null;
  const caaReleaseMbid = mapping.caa_release_mbid;
  const releaseMbid = caaReleaseMbid || mapping.release_mbid;
  if (!releaseMbid) return null;
  if (caaReleaseMbid && mapping.caa_id) {
    return `https://coverartarchive.org/release/${caaReleaseMbid}/${mapping.caa_id}-250.jpg`;
  }
  return `https://coverartarchive.org/release/${releaseMbid}/front-250`;
}

export function useListenBrainz() {
  return useQuery({
    queryKey: ['listenbrainz'],
    queryFn: async () => {
      const data = await fetchListenBrainz();
      const metadata = data.payload?.listens?.[0]?.track_metadata;
      if (!metadata) return null;
      return {
        name: metadata.track_name,
        artist: metadata.artist_name,
        album: metadata.release_name,
        image: coverArtUrl(metadata.mbid_mapping),
        url: listenUrl(metadata),
      };
    },
    staleTime: 10000,
    refetchInterval: 10000,
  });
}
