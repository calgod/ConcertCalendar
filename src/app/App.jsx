import './App.css';
import { Component, Suspense } from 'react';
import { useSearchParams } from 'react-router';
import '@fontsource/roboto/300.css';
import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@fontsource/roboto/700.css';
import ConcertGrid from '../features/ConcertGrid/ConcertGrid';
import ResponsiveHeader from '../features/ResponsiveHeader/ResponsiveHeader';
import ConcertHistory from '../features/ConcertHistory/ConcertHistory';
import MostRecentTrack, {
  MostRecentTrackSkeleton,
} from '../features/MostRecentTrack/MostRecentTrack';
import { Space, Tabs, Text, rem } from '@mantine/core';
import { IconMusicPin, IconHistory, IconHeadphones } from '@tabler/icons-react';

class TrackErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return <Text>Error: {this.state.error.message}</Text>;
    }
    return this.props.children;
  }
}

function App() {
  const [searchParams] = useSearchParams();
  const iconStyle = { width: rem(16), height: rem(16) };
  const tab = searchParams.get('tab');
  const defaultTab = tab === 'history' || tab === 'recent' ? tab : 'upcoming';

  return (
    <div className='App'>
      <Space h={30}></Space>
      <div className='headerDiv'>
        <ResponsiveHeader></ResponsiveHeader>

        <Tabs
          className='concertTabs'
          defaultValue={defaultTab}
          keepMountedMode='display-none'
        >
          <Tabs.List justify='center'>
            <Tabs.Tab
              value='upcoming'
              leftSection={<IconMusicPin style={iconStyle} />}
            >
              Upcoming
            </Tabs.Tab>
            <Tabs.Tab
              value='history'
              leftSection={<IconHistory style={iconStyle} />}
            >
              History
            </Tabs.Tab>
            <Tabs.Tab
              value='recent'
              leftSection={<IconHeadphones style={iconStyle} />}
            >
              Now Playing
            </Tabs.Tab>
          </Tabs.List>
          <div className='contentDiv'>
            <Tabs.Panel value='upcoming'>
              <div>
                <ConcertGrid></ConcertGrid>
              </div>
            </Tabs.Panel>

            <Tabs.Panel value='history'>
              <div>
                <ConcertHistory></ConcertHistory>
              </div>
            </Tabs.Panel>

            <Tabs.Panel value='recent'>
              <div>
                <TrackErrorBoundary>
                  <Suspense fallback={<MostRecentTrackSkeleton />}>
                    <MostRecentTrack />
                  </Suspense>
                </TrackErrorBoundary>
              </div>
            </Tabs.Panel>
          </div>
        </Tabs>
      </div>
    </div>
  );
}

export default App;
