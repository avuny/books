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
  const { model, copy, selectMode } = useMobileShell();

  const tabs = (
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
  );

  if (!model.visible) return tabs;

  const openDestination = (destination: MobileShellDestination) => {
    if (destination.locked) return;
    router.push(destination.expoRoute as never);
  };

  if (layoutForWidth(width) === 'tablet') {
    return (
      <View className="flex-1 flex-row">
        <TabletRail
          copy={copy}
          modes={model.modes}
          destinations={[
            ...model.primaries,
            ...model.moreSections.flatMap((section) => section.destinations),
          ]}
          globals={model.globals}
          onSelectMode={selectMode}
          onSelectDestination={openDestination}
        />
        <View className="flex-1">{tabs}</View>
      </View>
    );
  }

  return (
    <View className="flex-1">
      <View className="px-4 pt-4">
        <ModeSelector copy={copy} modes={model.modes} onSelectMode={selectMode} />
      </View>
      <View className="flex-1">{tabs}</View>
      <ModeTabBar
        copy={copy}
        primaries={model.primaries}
        onSelectDestination={openDestination}
        onSelectMore={() => router.push('/(tabs)/more' as never)}
      />
    </View>
  );
}
