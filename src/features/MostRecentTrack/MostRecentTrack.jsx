import { useRef } from 'react';
import { Card, Group, Image, Text } from '@mantine/core';
import './MostRecentTrack.css';
import { useListenBrainz } from '../../hooks/useListenBrainz';

const MostRecentTrack = () => {
  const { data: track, isLoading, isError, error } = useListenBrainz();
  const coverRef = useRef({ key: '', src: null });
  const trackKey = track ? `${track.name}|${track.artist}` : '';

  if (trackKey !== coverRef.current.key) {
    coverRef.current = { key: trackKey, src: track?.image || null };
  } else if (track?.image) {
    coverRef.current = { key: trackKey, src: track.image };
  }

  if (isLoading) return <Text>Loading...</Text>;
  if (isError) return <Text>Error: {error.message}</Text>;
  if (!track) return <Text>No recent listens</Text>;

  return (
    <div className='cardDiv'>
      <Card
        className={track.url ? 'trackLink' : undefined}
        component={track.url ? 'a' : 'div'}
        href={track.url || undefined}
        target={track.url ? '_blank' : undefined}
        rel={track.url ? 'noopener noreferrer' : undefined}
        shadow='sm'
        padding='lg'
        radius='md'
        withBorder
      >
        <Group wrap='nowrap'>
          <Image
            className='albumArt'
            src={coverRef.current.src}
            alt='Album Art'
            width={100}
            height={100}
            radius='md'
          />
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
