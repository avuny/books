import * as Network from 'expo-network';

/** Online check. Background sync is a bonus — foreground +
 * reconnect triggers are the reliable ones (Android min 15 min,
 * iOS system-chosen, swiping away stops iOS tasks). */
export async function isOnline(): Promise<boolean> {
  const state = await Network.getNetworkStateAsync();
  return Boolean(state.isConnected && state.isInternetReachable);
}
