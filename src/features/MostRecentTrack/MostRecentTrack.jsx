import { useEffect, useRef, useState } from 'react';
import { Card, Group, Skeleton, Text } from '@mantine/core';
import { IconMusic } from '@tabler/icons-react';
import './MostRecentTrack.css';
import { useListenBrainz } from '../../hooks/useListenBrainz';

function AlbumArt({ src }) {
  const [status, setStatus] = useState(src ? 'loading' : 'empty');
  const imageRef = useRef(null);

  useEffect(() => {
    const image = imageRef.current;
    if (!image?.complete) return;
    setStatus(image.naturalWidth > 0 ? 'loaded' : 'error');
  }, [src]);

  const showImage = Boolean(src) && status !== 'error' && status !== 'empty';

  return (
    <div className='albumArt'>
      {status !== 'loaded' && (
        <div className='albumPlaceholder'>
          <IconMusic className='albumPlaceholderIcon' />
        </div>
      )}
      {showImage && (
        <img
          ref={imageRef}
          className={
            status === 'loaded' ? 'albumImage' : 'albumImage albumImagePending'
          }
          src={src}
          alt='Album Art'
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('error')}
        />
      )}
    </div>
  );
}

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
    <AlbumArt
      key={coverRef.current.src || 'empty'}
      src={coverRef.current.src}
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
