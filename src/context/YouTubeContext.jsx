import { createContext, useCallback, useContext, useState } from 'react';
import { youtubeSearch } from '../utils/videoCheck.js';

const YouTubeContext = createContext(null);

export function YouTubeProvider({ children }) {
  const [url, setUrl]             = useState(null);
  const [title, setTitle]         = useState('');
  // Where to look for another video of the song, when this one won't play.
  const [searchUrl, setSearchUrl] = useState('');
  const [collapsed, setCollapsed] = useState(false);

  const openPlayer = useCallback((newUrl, metadata) => {
    setUrl(newUrl);
    setTitle(metadata?.title || '');
    setSearchUrl(youtubeSearch(metadata));
    setCollapsed(false);
  }, []);

  const closePlayer    = useCallback(() => setUrl(null), []);
  const collapsePlayer = useCallback(() => setCollapsed(true), []);
  const expandPlayer   = useCallback(() => setCollapsed(false), []);

  return (
    <YouTubeContext.Provider value={{ url, title, searchUrl, collapsed, openPlayer, closePlayer, collapsePlayer, expandPlayer }}>
      {children}
    </YouTubeContext.Provider>
  );
}

export function useYouTube() {
  return useContext(YouTubeContext);
}
