import { useTranslation } from "react-i18next"

type Props = {
  /** The reason the charge failed, already localized. */
  error: string | null
  /** The permission a refused step named as missing (#1888). */
  missingPermission: string | null
  /** The sale was reversed and cannot be retried. */
  terminal: boolean
  /** The next press resumes the same sale instead of making a new one. */
  retry: boolean
}

/**
 * What the register says under the total after a failed charge. Kept out of the register so every state it
 * can be in is rendered and read directly (#1888): the terminal copy used to tell the cashier to read the
 * reason above while nothing was drawn above it, so the permission the API names never reached the screen.
 */
export function ChargeFailure({
  error,
  missingPermission,
  terminal,
  retry,
}: Props) {
  const { t } = useTranslation("pos-sale")
  // The named permission is the reason, so it replaces the generic line instead of sitting under it:
  // "you do not have permission" twice tells the cashier nothing the second time.
  const reason = missingPermission
    ? t("ui.permissionDenied", { permission: missingPermission })
    : error
  if (!reason && !terminal && !retry) return null
  return (
    <>
      {reason ? (
        <p className="text-sm text-destructive" role="alert">
          {reason}
        </p>
      ) : null}
      {terminal ? (
        <p className="text-xs text-muted-foreground">{t("ui.terminalHint")}</p>
      ) : retry ? (
        <p
          className={
            reason
              ? "text-xs text-muted-foreground"
              : "text-sm text-muted-foreground"
          }
        >
          {t("ui.retryHint")}
        </p>
      ) : null}
    </>
  )
}
