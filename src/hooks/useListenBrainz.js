import { useSuspenseQuery } from '@tanstack/react-query';
import { fetchListenBrainz } from '../api/api';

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

function listenBrainzMapped(mapping) {
  return Boolean(
    mapping.recording_name ||
    mapping.release_group_mbid ||
    mapping.caa_id ||
    mapping.caa_release_mbid ||
    mapping.artist_mbids?.length,
  );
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
  if (recording) {
    if (mapping.recording_mbid && listenBrainzMapped(mapping)) {
      return `https://listenbrainz.org/track/${mapping.recording_mbid}/`;
    }
    return `https://musicbrainz.org/recording/${recording}`;
  }

  const release =
    mapping.caa_release_mbid || mapping.release_mbid || info.release_mbid;
  if (release) {
    if (mapping.release_group_mbid) {
      return `https://listenbrainz.org/album/${mapping.release_group_mbid}/`;
    }
    if (listenBrainzMapped(mapping)) {
      return `https://listenbrainz.org/release/${release}/`;
    }
    return `https://musicbrainz.org/release/${release}`;
  }

  return null;
}

function directCoverUrl(mapping) {
  if (!mapping) return null;
  const caaReleaseMbid = mapping.caa_release_mbid;
  const releaseMbid = caaReleaseMbid || mapping.release_mbid;
  if (!releaseMbid) return null;
  if (caaReleaseMbid && mapping.caa_id) {
    return `https://coverartarchive.org/release/${caaReleaseMbid}/${mapping.caa_id}-250.jpg`;
  }
  return `https://coverartarchive.org/release/${releaseMbid}/front-250`;
}

function coverArtUrl(mapping) {
  const direct = directCoverUrl(mapping);
  if (!direct) return null;
  return `https://www.calgod.com/listenbrainz-api/cover?url=${encodeURIComponent(direct)}`;
}

function trackFromListen(data) {
  const metadata = data.payload?.listens?.[0]?.track_metadata;
  if (!metadata) return null;
  return {
    name: metadata.track_name,
    artist: metadata.artist_name,
    album: metadata.release_name,
    image: coverArtUrl(metadata.mbid_mapping),
    url: listenUrl(metadata),
  };
}

export function useListenBrainz() {
  return useSuspenseQuery({
    queryKey: ['listenbrainz'],
    queryFn: async ({ client, queryKey }) => {
      try {
        return trackFromListen(await fetchListenBrainz());
      } catch (error) {
        const previous = client.getQueryData(queryKey);
        if (previous) return previous;
        throw error;
      }
    },
    staleTime: 10000,
    refetchInterval: 10000,
  });
}
