import { useRouter } from 'expo-router';
import {
  MoreScreen,
  useMobileShell,
  type MobileShellDestination,
} from '../../features/workspace-module';

/**
 * More route (#623 slice 1), thin wrapper: hidden from the tab
 * bar until the App Mode shell model is visible, and renders
 * nothing while it is not — no fixture modes, ever.
 */
export default function MoreRoute() {
  const router = useRouter();
  const { model, copy, isStalePresentation } = useMobileShell();
  if (!model.visible) return null;
  const openDestination = (destination: MobileShellDestination) => {
    if (destination.locked) return;
    router.push(destination.expoRoute as never);
  };
  return (
    <MoreScreen
      copy={copy}
      sections={model.moreSections}
      globals={model.globals}
      staleLabel={isStalePresentation ? copy.staleLabel : undefined}
      onSelectDestination={openDestination}
    />
  );
}
