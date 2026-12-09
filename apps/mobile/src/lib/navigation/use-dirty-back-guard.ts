import { useEffect } from 'react';
import { Alert } from 'react-native';
import { useNavigation } from 'expo-router';

/**
 * Dirty-form back guard. Warns before discarding an unsaved draft
 * when the user leaves the screen — Android hardware back AND the
 * in-app header back both go through the stack's `beforeRemove`
 * event, so one listener covers both. No warning when the form is
 * clean, and no warning after a successful submit (the form
 * unmounts on navigation, and `isDirty` is false by then — the
 * submit path navigates away itself).
 *
 * Labels arrive already translated from the caller (containers call
 * `t()`; this hook never invents copy). The guard uses the platform
 * `Alert` — the minimal standard approach — rather than the
 * design-system `Dialog`, which needs to be rendered in the view.
 *
 * `isDirty` is the form's own definition of "unsaved changes":
 * `form.formState.isDirty` for react-hook-form forms (item,
 * inventory adjustment, inventory transfer), or "any field differs
 * from its empty default" for the local-state forms (party, sales
 * order, vendor bill, purchase order, payments, account, journal,
 * purchase return). Defaults (today's date, `allowPosting: true`,
 * the two empty journal lines) do not count as dirty.
 */
export interface DirtyBackGuardLabels {
  title: string;
  message: string;
  discardLabel: string;
  cancelLabel: string;
}

export function useDirtyBackGuard(
  isDirty: boolean,
  labels: DirtyBackGuardLabels,
): void {
  const navigation = useNavigation();
  const { title, message, discardLabel, cancelLabel } = labels;

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      if (!isDirty) return;
      e.preventDefault();
      Alert.alert(title, message, [
        { text: cancelLabel, style: 'cancel' },
        {
          text: discardLabel,
          style: 'destructive',
          onPress: () => navigation.dispatch(e.data.action),
        },
      ]);
    });
    return unsubscribe;
  }, [navigation, isDirty, title, message, discardLabel, cancelLabel]);
}
