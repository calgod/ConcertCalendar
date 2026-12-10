import { useQuery } from '@tanstack/react-query';
import { fetchListenBrainz } from '../api/api';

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
      };
    },
    staleTime: 10000,
    refetchInterval: 10000,
  });
}
