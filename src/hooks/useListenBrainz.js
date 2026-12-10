import { useQuery } from '@tanstack/react-query';
import { fetchListenBrainz } from '../api/api';

const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

function listenUrl(metadata) {
  const info = metadata.additional_info || {};
  const mapping = metadata.mbid_mapping || {};
  const origin = httpUrl(info.origin_url);
  if (origin) return origin;

  const rels = Array.isArray(mapping.url_rels) ? mapping.url_rels : [];
  for (const rel of rels) {
    const url = httpUrl(rel?.url);
    if (url && url.includes('tidal.com/')) return url;
  }

  const recording = info.recording_mbid || mapping.recording_mbid;
  if (MBID.test(recording || '')) {
    return `https://musicbrainz.org/recording/${recording}`;
  }

  const release =
    mapping.caa_release_mbid || mapping.release_mbid || info.release_mbid;
  if (MBID.test(release || '')) {
    return `https://musicbrainz.org/release/${release}`;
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
