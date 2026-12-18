/**
 * Normalised mobile App Mode shell model (#623 slice 1).
 *
 * The shell components consume only this model, never a transport
 * DTO: `workspace-api.ts` is the one endpoint-aware file and
 * `lib/mobile-shell-state.ts` is the one derivation. A destination
 * may enter the model only through the slice-0 dual gate
 * (`advertisedMobileDestinations()`): catalog `ready.mobile` AND a
 * `ready` Expo route. The server response alone never advertises a
 * scaffold route, so on today's real response (no mobile-ready
 * destination) the model is `{ visible: false }` and the legacy
 * tabs render unchanged. That emptiness is the deliverable.
 */
export interface MobileShellDestination {
  /** Catalog destination id, e.g. `inventory.items`. */
  id: string;
  label: string;
  icon?: string;
  /** Expo Router href from the slice-0 route map, never the web route. */
  expoRoute: string;
  sectionKey?: string;
  sectionLabel?: string;
  /**
   * Present when the plan does not include the module: shown as a
   * signpost, never navigable.
   */
  locked?: { module: string; plan?: string };
}

export interface MobileShellModeOption {
  modeId: string;
  label: string;
  icon?: string;
  applicationKey: string;
  active: boolean;
}

export interface MobileShellMoreSection {
  key: string;
  label: string;
  destinations: MobileShellDestination[];
}

export type MobileShellModel =
  | { visible: false }
  | {
      visible: true;
      modes: MobileShellModeOption[];
      selectedModeId: string;
      /** Declared primaries only, capped at MODE_MOBILE_PRIMARY_MAX. */
      primaries: MobileShellDestination[];
      /** Everything else in the selected mode, section-grouped. */
      moreSections: MobileShellMoreSection[];
      /** Global destinations, kept outside modes. */
      globals: MobileShellDestination[];
      fallbackApplied: boolean;
    };

/** Strings the pure components render; containers own `t()`. */
export interface MobileShellCopy {
  selectorLabel: string;
  moreLabel: string;
  lockedLabel: string;
}
