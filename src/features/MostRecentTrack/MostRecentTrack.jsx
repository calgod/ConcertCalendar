import { useEffect, useState } from 'react';
import { Card, Group, Image, Text } from '@mantine/core';
import './MostRecentTrack.css';
import { useListenBrainz } from '../../hooks/useListenBrainz';

function useShownCover(src, trackKey) {
  const [shown, setShown] = useState(null);
  const [failedKey, setFailedKey] = useState(null);

  useEffect(() => {
    if (!src) {
      setFailedKey(null);
      setShown(current =>
        current?.key === trackKey ? current : { key: trackKey, src: null },
      );
      return undefined;
    }

    let active = true;
    const img = document.createElement('img');
    img.onload = () => {
      if (active) setShown({ key: trackKey, src });
    };
    img.onerror = () => {
      if (active) setFailedKey(trackKey);
    };
    img.src = src;
    return () => {
      active = false;
    };
  }, [src, trackKey]);

  const current = shown?.key === trackKey ? shown.src : shown?.src || null;
  return { src: current, failed: !current && failedKey === trackKey };
}

const MostRecentTrack = () => {
  const { data: track, isLoading, isError, error } = useListenBrainz();
  const trackKey = track
    ? `${track.name}|${track.artist}|${track.album || ''}`
    : '';
  const shownCover = useShownCover(track?.image || null, trackKey);
  const shownSrc = shownCover.src;

  if (!track && isLoading) return <Text>Loading...</Text>;
  if (!track && isError) return <Text>Error: {error.message}</Text>;
  if (!track) return <Text>No recent listens</Text>;

  const cover = shownSrc ? (
    <Image
      className='albumArt'
      src={shownSrc}
      alt='Album Art'
      width={100}
      height={100}
      radius='md'
    />
  ) : track.image && !shownCover.failed ? (
    <div className='albumArt' />
  ) : (
    <Image
      className='albumArt'
      alt='Album Art'
      width={100}
      height={100}
      radius='md'
    />
  );

  return (
    <div className='cardDiv'>
      <Card shadow='sm' padding='lg' radius='md' withBorder>
        <Group wrap='nowrap'>
          {cover}
          <div className='textDiv'>
            <Text weight={500}>
              <strong>Track:</strong> {track.name}
            </Text>
            <Text>
              <strong>Artist:</strong> {track.artist}
            </Text>
            {track.album && (
              <Text>
                <strong>Album:</strong> {track.album}
              </Text>
            )}
          </div>
        </Group>
      </Card>
    </div>
  );
};

export default MostRecentTrack;
