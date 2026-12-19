import { APP_MODES, MODE_MOBILE_PRIMARY_MAX } from '@avuny/contracts/modes';
import type { ModeWorkspaceResponse } from '@avuny/contracts/navigation';
import {
  advertisedMobileDestinations,
  type MobileDestinationRoute,
} from '../../../lib/navigation/mobile-destinations';
import type {
  MobileShellDestination,
  MobileShellModel,
  MobileShellMoreSection,
  MobileShellPresentation,
} from '../types';
import { POS_MODE_ID } from './mode-preference';

/**
 * Pure shell-state derivation (#623 slice 1): workspace response ->
 * normalised model. No transport, i18n or navigation knowledge.
 *
 * Rules, each pinned by a test:
 * - No response, no available mode, or no destination passing BOTH
 *   slice-0 gates (catalog `ready.mobile` + `ready` Expo route)
 *   => `{ visible: false }`. The response alone never advertises a
 *   scaffold route; today that makes the shell inert by truth.
 * - The server-selected mode wins, including an explicit POS
 *   selection. Only when the selected id is not offered does the
 *   client pick — and then never POS (by id or `pos` layout) while
 *   derivation is doing the choosing: a malformed response must not
 *   invent a register landing. POS-only with no server selection
 *   stays invisible rather than deriving the register.
 * - Primaries are the catalog's declared `mobilePrimaryDestinationIds`
 *   for the selected mode, intersected with advertised destinations
 *   present in the response, deduplicated, capped at
 *   MODE_MOBILE_PRIMARY_MAX (#623 slice 6, criterion 1: no more
 *   than five real primaries per mode, the remainder in More).
 *   Never invent primaries by slicing the first destinations: none
 *   declared means primaries is empty and everything sits in More.
 * - Locked destinations are carried as signposts in More, never as
 *   primaries and never navigable.
 * - Globals stay outside modes and survive a mode switch.
 *
 * Destination-id alignment note: the workspace DTO keys mode
 * destinations by app-catalog `moduleKey` today, while the slice-0
 * map keys by catalog destination id (`inventory.items`). Only an
 * exact id match enters the model, so an unaligned key is excluded
 * rather than guessed at — aligning the DTO is the #736 follow-up,
 * and until then this exclusion is the safe side to fail on.
 */
export interface MobileShellDerivationOptions {
  /** Dual-gate advertised routes; defaults to the real slice-0 set. */
  advertised?: readonly MobileDestinationRoute[];
  /** Declared primaries per mode; defaults to the catalog registry. */
  declaredPrimariesByMode?: Readonly<Record<string, readonly string[]>>;
  /**
   * Explicit selection to derive from this response (#623 slice 2
   * offline switching): the response carries every mode, so an
   * offline switch derives the chosen mode locally. Honoured only
   * when the response actually offers that mode — including POS,
   * which is then presentation of a server-offered mode, never an
   * invention. An unoffered override falls back to the normal
   * server-selection rules below.
   */
  selectedModeIdOverride?: string;
  /** Defaults to live; cache derivations label themselves stale. */
  presentation?: MobileShellPresentation;
}

function catalogDeclaredPrimaries(): Record<string, readonly string[]> {
  return Object.fromEntries(
    APP_MODES.map((mode) => [mode.id, mode.mobilePrimaryDestinationIds]),
  );
}

function isPosMode(mode: { modeId: string; layout: string }): boolean {
  return mode.modeId === POS_MODE_ID || mode.layout === 'pos';
}

export function deriveMobileShellModel(
  data: ModeWorkspaceResponse | undefined,
  options: MobileShellDerivationOptions = {},
): MobileShellModel {
  if (!data || data.availableModes.length === 0) return { visible: false };

  const selected =
    (options.selectedModeIdOverride
      ? data.availableModes.find(
          (mode) => mode.modeId === options.selectedModeIdOverride,
        )
      : undefined) ??
    data.availableModes.find((mode) => mode.modeId === data.selectedModeId) ??
    data.availableModes.find((mode) => !isPosMode(mode));
  if (!selected) return { visible: false };

  const advertisedById = new Map(
    (options.advertised ?? advertisedMobileDestinations()).map((route) => [
      route.destinationId,
      route,
    ]),
  );
  const toDestination = (
    entry: {
      key: string;
      label: string;
      icon: string;
      locked?: { module: string; plan?: string };
    },
    section?: { key: string; label: string },
  ): MobileShellDestination | undefined => {
    const route = advertisedById.get(entry.key);
    if (!route) return undefined;
    return {
      id: entry.key,
      label: entry.label,
      ...(entry.icon ? { icon: entry.icon } : {}),
      expoRoute: route.expoRoute,
      ...(section
        ? { sectionKey: section.key, sectionLabel: section.label }
        : {}),
      ...(entry.locked ? { locked: entry.locked } : {}),
    };
  };

  const seen = new Set<string>();
  const modeDestinations: MobileShellDestination[] = [];
  for (const section of selected.sections) {
    for (const entry of section.destinations) {
      if (seen.has(entry.key)) continue;
      const destination = toDestination(entry, section);
      if (!destination) continue;
      seen.add(entry.key);
      modeDestinations.push(destination);
    }
  }

  const globals: MobileShellDestination[] = [];
  for (const entry of data.globals) {
    if (seen.has(entry.key)) continue;
    const destination = toDestination(entry);
    if (!destination) continue;
    seen.add(entry.key);
    globals.push(destination);
  }

  if (modeDestinations.length === 0 && globals.length === 0) {
    return { visible: false };
  }

  const declared =
    options.declaredPrimariesByMode?.[selected.modeId] ??
    catalogDeclaredPrimaries()[selected.modeId] ??
    [];
  const byId = new Map(modeDestinations.map((d) => [d.id, d]));
  const primaries = [...new Set(declared)]
    .map((id) => byId.get(id))
    .filter(
      (d): d is MobileShellDestination => !!d && !d.locked,
    )
    .slice(0, MODE_MOBILE_PRIMARY_MAX);
  const primaryIds = new Set(primaries.map((d) => d.id));

  const moreSections: MobileShellMoreSection[] = [];
  for (const destination of modeDestinations) {
    if (primaryIds.has(destination.id)) continue;
    const key = destination.sectionKey ?? '';
    let section = moreSections.find((s) => s.key === key);
    if (!section) {
      section = { key, label: destination.sectionLabel ?? '', destinations: [] };
      moreSections.push(section);
    }
    section.destinations.push(destination);
  }

  return {
    visible: true,
    modes: data.availableModes.map((mode) => ({
      modeId: mode.modeId,
      label: mode.label,
      ...(mode.icon ? { icon: mode.icon } : {}),
      applicationKey: mode.applicationKey,
      active: mode.modeId === selected.modeId,
    })),
    selectedModeId: selected.modeId,
    primaries,
    moreSections,
    globals,
    fallbackApplied: data.fallbackApplied,
    presentation: options.presentation ?? { source: 'live' },
  };
}
