import { useState } from 'react';
import { Card, Group, Image, Text } from '@mantine/core';
import './MostRecentTrack.css';
import { useListenBrainz } from '../../hooks/useListenBrainz';

const MostRecentTrack = () => {
  const { data: track, isLoading, isError, error } = useListenBrainz();
  const [failedSrc, setFailedSrc] = useState(null);

  if (isLoading) return <Text>Loading...</Text>;
  if (isError) return <Text>Error: {error.message}</Text>;
  if (!track) return <Text>No recent listens</Text>;

  const showArt = Boolean(track.image) && failedSrc !== track.image;

  return (
    <div className='cardDiv'>
      <Card shadow='sm' padding='lg' radius='md' withBorder>
        <Group wrap='nowrap'>
          {showArt && (
            <Image
              className='albumArt'
              src={track.image}
              alt='Album Art'
              width={100}
              height={100}
              radius='md'
              onError={() => setFailedSrc(track.image)}
            />
          )}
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
