import { Tabs, useRouter } from 'expo-router';
import { useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  ModeSelector,
  ModeTabBar,
  TabletRail,
  layoutForWidth,
  useMobileShell,
  type MobileShellDestination,
} from '../../features/workspace-module';

/**
 * Tab bar. Web has a sidebar (packages/ui sidebar); mobile has tabs.
 * Tabs are navigation only — permission checks stay on the server.
 *
 * App Mode shell (#623 slice 1): renders only when the normalised
 * model is visible — a destination passing both slice-0 gates in
 * a server-selected mode. Today no destination is mobile-ready
 * and there is no session on dev, so the model is invisible and
 * the legacy four tabs below render exactly as before. The More
 * route stays hidden (`href: null`) until the shell is visible.
 */
export default function TabsLayout() {
  const { t } = useTranslation();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { model, copy, selectMode, isStalePresentation } = useMobileShell();
  const staleLabel = isStalePresentation ? copy.staleLabel : undefined;

  const openDestination = (destination: MobileShellDestination) => {
    if (destination.locked) return;
    router.push(destination.expoRoute as never);
  };

  const tablet = model.visible && layoutForWidth(width) === 'tablet';

  // Same wrapper tree whether the shell is visible or not
  // (#623 slice 2): chrome is conditional INSIDE the tree and the
  // tab navigator always sits in the same child position, so a
  // visible<->invisible flip (first fetch, shell emptying) does
  // not remount <Tabs> and lose route state. A phone<->tablet
  // resize still changes the chrome shape — a named residual.
  return (
    <View className={tablet ? 'flex-1 flex-row' : 'flex-1'}>
      {model.visible ? (
        tablet ? (
          <TabletRail
            copy={copy}
            modes={model.modes}
            destinations={[
              ...model.primaries,
              ...model.moreSections.flatMap((section) => section.destinations),
            ]}
            globals={model.globals}
            staleLabel={staleLabel}
            onSelectMode={selectMode}
            onSelectDestination={openDestination}
          />
        ) : (
          <View className="px-4 pt-4">
            <ModeSelector
              copy={copy}
              modes={model.modes}
              onSelectMode={selectMode}
              staleLabel={staleLabel}
            />
          </View>
        )
      ) : null}
      <View className="flex-1">
        <Tabs screenOptions={{ headerShown: false }}>
          <Tabs.Screen name="index" options={{ title: t('dashboard:title') }} />
          <Tabs.Screen name="items" options={{ title: t('item:list.title') }} />
          <Tabs.Screen name="sales-orders" options={{ title: t('salesOrder:list.title') }} />
          <Tabs.Screen name="settings" options={{ title: t('settings:title') }} />
          <Tabs.Screen
            name="more"
            options={{
              title: copy.moreLabel,
              href: model.visible ? undefined : null,
            }}
          />
        </Tabs>
      </View>
      {model.visible && !tablet ? (
        <ModeTabBar
          copy={copy}
          primaries={model.primaries}
          onSelectDestination={openDestination}
          onSelectMore={() => router.push('/(tabs)/more' as never)}
        />
      ) : null}
    </View>
  );
}
