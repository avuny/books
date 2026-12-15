import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useCSSVariable } from 'uniwind';
import {
  BottomSheet,
  EmptyState,
  ErrorState,
  ListRow,
  LoadingSkeleton,
} from '../../design-system';
import { useOrg } from '../../providers/org-context';
import { useMyPermissions } from '../../features/permissions-module/permissions-api';
import {
  createActionHref,
  getVisibleCreateActions,
  type CreateActionId,
} from '../../lib/navigation/create-actions';
import { resolveTabBarTheme } from '../../lib/navigation/tab-bar-theme';

/**
 * Tab bar. Web has a sidebar (packages/ui sidebar); mobile has four tabs
 * - Home, Inventory, Sales, Purchases - with the Create action in the
 * middle slot, and More as a header action on every tab screen (it used to
 * be a fifth tab; see features/more-module/more-action.tsx).
 *
 * - Tabs are navigation only — permission checks stay on the server.
 * - Tab state is preserved by default: Expo Router keeps tab screens
 *   mounted, so switching tabs does not lose scroll position or form
 *   state. Do NOT set `unmountOnBlur`.
 * - Safe area: the tab bar handles the bottom inset; the design-system
 *   `Screen` handles top/left/right inside each tab.
 * - Android back handling is Expo Router's default (back pops the
 *   stack inside a tab, then exits); no custom handling is added.
 * - Labels are translated strings (containers call `t()`; views get
 *   copy). Icons are text glyphs — no new icon dependency, no emoji.
 *   They are non-directional geometric shapes, so they need no RTL
 *   mirroring. A proper icon set is a follow-up, not a new dependency
 *   smuggled into this change.
 * - Tab-bar colours come from the Uniwind semantic tokens
 *   (`useCSSVariable` resolves `--color-*` for the current theme):
 *   tints AND bar background/border, because react-navigation's
 *   default bar is white in both themes and the dark active tint
 *   is near-white (#1280). When a token cannot be resolved the
 *   navigator's default applies — the bar never crashes on a
 *   missing token.
 * - The middle tab is the Create action, not a destination: its
 *   `tabBarButton` is a raised circular button that opens the Create
 *   sheet instead of navigating. The `create` route exists only so
 *   the tab can be registered (`(tabs)/create.tsx` redirects home).
 *   The default tab-bar variant is `uikit`, whose tab items use
 *   `overflow: visible`, so the raised circle is not clipped on
 *   either platform.
 */
const TAB_GLYPHS = {
  home: '⌂',
  inventory: '▦',
  sales: '◆',
  purchases: '▣',
  more: '•••',
} as const;

export default function TabsLayout() {
  const { t } = useTranslation();
  const { orgId } = useOrg();
  const router = useRouter();
  const [sheetVisible, setSheetVisible] = useState(false);

  const tabBarTheme = resolveTabBarTheme({
    primary: useCSSVariable('--color-primary'),
    mutedForeground: useCSSVariable('--color-muted-foreground'),
    background: useCSSVariable('--color-background'),
    border: useCSSVariable('--color-border'),
  });

  // The Create sheet is gated per-key by `useMyPermissions` (GET
  // /roles/me/organizations/{orgId}/permissions) — an action is
  // offered iff the caller holds `create:<module>`. It fails CLOSED:
  // while permissions load the sheet skeletons, on failure it shows
  // an error with retry, and with no create permission it shows the
  // empty state. It never offers creates it cannot verify (the old
  // sidebar-visibility inference failed open here). `useMyPermissions`
  // also refuses an empty org id.
  const permissions = useMyPermissions(orgId ?? '');
  const actions = getVisibleCreateActions(permissions.data);

  const createLabel = t('common:actions.create');
  const moreLabel = t('more.title');

  const actionLabels: Record<CreateActionId, string> = {
    // Real contracts keys; the wording is the key's own ("Create
    // bill", "New Customer", "New inventory adjustment",
    // "Record payment").
    'new-bill': t('vendor-bill:ui.newFromReceipt'),
    'new-customer': t('party:create.CUSTOMER.title'),
    'stock-adjustment': t('inventory-adjustment:create.title'),
    'record-payment': t('customer-payment:ui.dialog.open'),
  };

  const glyphIcon = (glyph: string) => ({
    tabBarIcon: ({ color, size }: { color: string; size: number }) => (
      <Text aria-hidden style={{ color, fontSize: size }}>
        {glyph}
      </Text>
    ),
  });

  const handleActionPress = (actionId: CreateActionId) => {
    // Every sheet action has a real Phase 3 destination
    // (`createActionHref`); tapping navigates there. Without an org
    // there is no destination, so the sheet stays open and nothing
    // happens — the shell normally always has an org selected. The
    // sheet never submits anything itself — offline creates go
    // through the sync outbox as captures, never a direct POST of a
    // domain endpoint.
    if (!orgId) return;
    const href = createActionHref(actionId, orgId);
    if (!href) return;
    setSheetVisible(false);
    router.push(href);
  };

  return (
    <>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: tabBarTheme.activeTint,
          tabBarInactiveTintColor: tabBarTheme.inactiveTint,
          tabBarStyle: {
            backgroundColor: tabBarTheme.backgroundColor,
            borderTopColor: tabBarTheme.borderTopColor,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: t('common:headers.home'),
            tabBarButtonTestID: 'tab-home',
            ...glyphIcon(TAB_GLYPHS.home),
          }}
        />
        <Tabs.Screen
          name="items"
          options={{
            title: t('item:list.title'),
            tabBarButtonTestID: 'tab-items',
            ...glyphIcon(TAB_GLYPHS.inventory),
          }}
        />
        <Tabs.Screen
          name="create"
          options={{
            title: createLabel,
            // The label is not drawn (the bar clips it under the raised
            // circle), so the button carries it as its accessibility label:
            // assistive tech reads it, and the capture flow taps "Create".
            tabBarButton: (props) => (
              <Pressable
                onPress={() => setSheetVisible(true)}
                onLongPress={props.onLongPress}
                testID={props.testID}
                accessibilityLabel={createLabel}
                accessibilityRole="button"
                style={props.style}
                className="items-center justify-center"
              >
                {/*
                  `props.children` (the tab's icon + label) is
                  intentionally not rendered: the raised button draws
                  its own "+" and label. `props.onPress` is intentionally
                  not called: tapping opens the sheet, it never focuses
                  the `create` route.
                */}
                {/*
                  The circle sits in the middle slot with a ring in the
                  screen background colour: the ring covers the bar's top
                  edge around the button, so the button reads as sitting in
                  a notch cut out of the bar rather than floating over it.
                  No SVG and no new dependency.
                */}
                <View className="mt-[-26px] h-16 w-16 items-center justify-center rounded-full border-[6px] border-background bg-primary shadow-lg">
                  <Text
                    aria-hidden
                    className="text-2xl font-semibold text-primary-foreground"
                  >
                    +
                  </Text>
                </View>
                {/*
                  No label under the button: the bar clips it, so it read as a
                  half-cut "Create" in both captures of run 48551320760. The
                  "+" is the affordance and the sheet it opens is titled.
                */}
              </Pressable>
            ),
          }}
        />
        <Tabs.Screen
          name="sales-orders"
          options={{
            tabBarButtonTestID: 'tab-sales-orders',
            // The scaffold used the wrong namespace (`salesOrder:`);
            // the contracts namespace is `sales-order`.
            title: t('sales-order:list.title'),
            ...glyphIcon(TAB_GLYPHS.sales),
          }}
        />
        <Tabs.Screen
          name="purchases"
          options={{
            tabBarButtonTestID: 'tab-purchases',
            // No `purchases` tab label exists in contracts; the
            // dashboard chart-series label is the same word in both
            // languages. A dedicated navigation key is a contracts
            // follow-up.
            title: t('dashboard:ui.series.purchases'),
            ...glyphIcon(TAB_GLYPHS.purchases),
          }}
        />
        {/*
          `settings` is a route inside this directory that is not a tab:
          Expo Router registers every file in the group as a tab, so
          without this entry the bar grew an extra tab labelled "settings"
          (capture run 48551320760). `href: null` keeps the route and takes
          it out of the bar.

          Shared code does not belong under `app/` for the same reason: a
          `lib/create-actions.ts` beside these screens was registered as a
          route and the bar carried an eighth tab labelled
          "lib/create-actions". The module now lives at
          `src/lib/navigation/create-actions.ts`, outside the route tree.
        */}
        <Tabs.Screen name="settings" options={{ href: null }} />
        <Tabs.Screen
          name="more"
          options={{
            // More is a header action on every tab screen, not a tab: it
            // holds secondary entry points, so it does not deserve one of
            // the four slots. The route stays registered (the header action
            // pushes it) and `href: null` keeps it out of the bar.
            href: null,
            // No `more` namespace exists in contracts yet; the More
            // screen uses the same `t('more.title', 'More')`
            // default-value fallback (see more-screen.tsx), so the tab
            // and the screen always agree. It renders in English in
            // Arabic until a contracts `more` namespace lands.
            title: moreLabel,
            ...glyphIcon(TAB_GLYPHS.more),
          }}
        />
      </Tabs>

      <BottomSheet
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
        title={createLabel}
        testID="create-sheet"
      >
        {permissions.isPending ? (
          <View aria-busy>
            <LoadingSkeleton className="h-11 w-full" />
            <LoadingSkeleton className="mt-3 h-11 w-full" />
            <LoadingSkeleton className="mt-3 h-11 w-2/3" />
          </View>
        ) : permissions.isError ? (
          <ErrorState
            message={t('common:alertMsgs.unknownError')}
            retryLabel={t('common:combobox.retry', 'Retry')}
            onRetry={() => void permissions.refetch()}
          />
        ) : actions.length === 0 ? (
          <EmptyState title={t('dashboard:ui.noWidgets')} />
        ) : (
          actions.map((actionId) => (
            <ListRow
              key={actionId}
              title={actionLabels[actionId]}
              onPress={() => handleActionPress(actionId)}
              testID={`create-action-${actionId}`}
            />
          ))
        )}
      </BottomSheet>
    </>
  );
}
