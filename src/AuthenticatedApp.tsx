import { InboxProvider } from './components/inbox/InboxProvider';
import { StoreProvider } from './state/store';
import Workspace from './Workspace';

export default function AuthenticatedApp({demo=false}:{demo?:boolean}) {
  return (
    <StoreProvider demo={demo}>
      <InboxProvider>{demo ? <div className="demo-shell"><div className="demo-notice">Orbit demo · Sample content and local interactions <a href="/">Back to Saibi</a></div><Workspace /></div> : <Workspace />}</InboxProvider>
    </StoreProvider>
  );
}
