import { Redirect } from 'expo-router';

/**
 * Create tab placeholder. "Create" is an action, not a destination:
 * the tab bar's custom `tabBarButton` opens the Create sheet and never
 * navigates here. This route exists only because a `Tabs.Screen`
 * must correspond to a route file — if it is ever reached directly
 * (deep link), it sends the user home instead of rendering a dead
 * screen. There is deliberately no UI here.
 */
export default function CreateScreen() {
  return <Redirect href="/(tabs)" />;
}
