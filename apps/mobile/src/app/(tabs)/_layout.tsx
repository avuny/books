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
import {
  advertisedMobileDestinations,
  tabHrefForDestination,
} from '../../lib/navigation/mobile-destinations';

/**
 * Tab bar. Web has a sidebar (packages/ui sidebar); mobile has tabs.
 * Tabs are navigation only — permission checks stay on the server.
 *
 * App Mode shell (#623 slice 1): renders only when the normalised
 * model is visible — a destination passing both slice-0 gates in
 * a server-selected mode. Today no destination is mobile-ready
 * and there is no session on dev, so the model is invisible.
 *
 * No scaffold tab is advertised (#623 slice 5, criterion 7): each
 * legacy tab's `href` is gated on the same dual-gate advertised
 * set as the shell, so the four scaffold tabs (overview, items,
 * sales orders, settings) stay hidden until their screen is real
 * AND the catalog flips `ready.mobile`. Their routes stay
 * registered; only the tab-bar advertising is removed. The More
 * route stays hidden (`href: null`) until the shell is visible,
 * and the tab bar itself hides while nothing may be advertised.
 *
 * One primary surface (#623 slice 6, criterion 1): while the shell
 * model is visible, the mode tab bar (phone: at most five real
 * primaries plus More) or the tablet rail is THE primary
 * navigation, so the legacy Expo tab bar hides — otherwise an
 * advertised primary would appear twice (legacy tab + mode tab,
 * More twice) and the phone surface would not be the single
 * <=5-plus-More bar the criterion names. Legacy tabs show only
 * when the shell is invisible but a destination is advertised.
 * Routes stay registered either way; the shell navigates by push.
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
  const advertised = advertisedMobileDestinations();
  const showTabBar = !model.visible && advertised.length > 0;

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
        <Tabs
          screenOptions={{
            headerShown: false,
            ...(showTabBar ? {} : { tabBarStyle: { display: 'none' } }),
          }}
        >
          <Tabs.Screen
            name="index"
            options={{
              title: t('dashboard:title'),
              href: tabHrefForDestination('global.overview', advertised),
            }}
          />
          <Tabs.Screen
            name="items"
            options={{
              title: t('item:list.title'),
              href: tabHrefForDestination('inventory.items', advertised),
            }}
          />
          <Tabs.Screen
            name="sales-orders"
            options={{
              title: t('salesOrder:list.title'),
              href: tabHrefForDestination('sales.orders', advertised),
            }}
          />
          <Tabs.Screen
            name="settings"
            options={{
              title: t('settings:title'),
              href: tabHrefForDestination('global.settings', advertised),
            }}
          />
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
