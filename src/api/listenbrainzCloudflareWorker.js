async function handleRequest(request) {
  const username = 'c-_-g';
  const encodedUser = encodeURIComponent(username);
  const headers = {
    Accept: 'application/json',
    'User-Agent': 'ConcertCalendar/1.0 ( https://www.calgod.com )',
  };

  try {
    const playingResponse = await fetch(
      `https://api.listenbrainz.org/1/user/${encodedUser}/playing-now`,
      { method: 'GET', headers },
    );

    if (!playingResponse.ok) {
      const errorText = await playingResponse.text();
      console.error(
        `Error fetching playing now: Status ${playingResponse.status}, Message: ${errorText}`,
      );
      return new Response(
        `Failed to fetch playing now: ${playingResponse.status}`,
        { status: playingResponse.status },
      );
    }

    let body = await playingResponse.json();

    if (!body?.payload?.listens?.length) {
      const listensResponse = await fetch(
        `https://api.listenbrainz.org/1/user/${encodedUser}/listens?count=1`,
        { method: 'GET', headers },
      );

      if (!listensResponse.ok) {
        const errorText = await listensResponse.text();
        console.error(
          `Error fetching listens: Status ${listensResponse.status}, Message: ${errorText}`,
        );
        return new Response(
          `Failed to fetch listens: ${listensResponse.status}`,
          { status: listensResponse.status },
        );
      }

      body = await listensResponse.json();
    }

    return new Response(JSON.stringify(body, null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  } catch (error) {
    console.error('Error fetching data:', error);
    return new Response(`Error fetching data: ${error.message}`, {
      status: 500,
    });
  }
}

addEventListener('fetch', event => {
  event.respondWith(handleRequest(event.request));
});
