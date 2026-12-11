import { useRef } from 'react';
import { Card, Group, Image, Skeleton, Text } from '@mantine/core';
import './MostRecentTrack.css';
import { useListenBrainz } from '../../hooks/useListenBrainz';

export function MostRecentTrackSkeleton() {
  return (
    <div className='cardDiv'>
      <Card shadow='sm' padding='lg' radius='md' withBorder>
        <Group wrap='nowrap'>
          <Skeleton className='albumSkeleton' />
          <div className='trackSkeletonText'>
            <Skeleton className='trackSkeletonLine' />
            <Skeleton className='trackSkeletonLine' />
            <Skeleton className='trackSkeletonLine' />
          </div>
        </Group>
      </Card>
    </div>
  );
}

const MostRecentTrack = () => {
  const { data: track } = useListenBrainz();
  const coverRef = useRef({ key: '', src: null });
  const trackKey = track ? `${track.name}|${track.artist}` : '';

  if (trackKey !== coverRef.current.key) {
    coverRef.current = { key: trackKey, src: track?.image || null };
  } else if (track?.image) {
    coverRef.current = { key: trackKey, src: track.image };
  }

  if (!track) return <Text>No recent listens</Text>;

  const art = (
    <Image
      className='albumArt'
      src={coverRef.current.src}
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
          {track.url ? (
            <a
              className='trackLink'
              href={track.url}
              target='_blank'
              rel='noopener noreferrer'
            >
              {art}
            </a>
          ) : (
            art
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
