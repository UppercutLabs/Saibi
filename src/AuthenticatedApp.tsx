import { StoreProvider } from './state/store';
import Workspace from './Workspace';

export default function AuthenticatedApp() {
  return (
    <StoreProvider>
      <Workspace />
    </StoreProvider>
  );
}
