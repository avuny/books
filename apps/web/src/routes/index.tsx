import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { Navbar } from "@workspace/ui/blocks/layout/navbar"
import ModeSwitcherBtn from "@workspace/ui/blocks/buttons/mode-switcher-btn"
import { UserButtonContainer } from "@/components/buttons/user-button"

import DashboardButton from "@/components/buttons/dashboard-button"
import { HomeButton } from "@/components/buttons/home-button"
import { LanguageSwitcherButton } from "@/components/buttons/language-button"
import { useAuthenticatedHandler } from "@/features/auth"

export const Route = createFileRoute("/")({
  component: Index,
})

function Index() {
  const { t } = useTranslation("common")

  const { data, isLoading } = useAuthenticatedHandler()
  const navigate = useNavigate()

  return (
    <>
      <Navbar
        start={
          <>
            <HomeButton />
            <DashboardButton />
          </>
        }
        end={
          <>
            <UserButtonContainer user={data?.data} isLoading={isLoading} />

            <ModeSwitcherBtn />
            <LanguageSwitcherButton />
          </>
        }
      />

      <main className="flex min-h-svh items-center justify-center p-6">
        <div className="flex max-w-xl flex-col items-start gap-6">
          <h1 className="text-4xl font-semibold tracking-tight">
            {t("landing.title")}
          </h1>
          <p className="text-base leading-relaxed text-muted-foreground">
            {t("landing.subtitle")}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => void navigate({ to: "/auth/sign-in" })}>
              {t("landing.signIn")}
            </Button>
            <Button
              variant="outline"
              onClick={() => void navigate({ to: "/auth/sign-up" })}
            >
              {t("landing.signUp")}
            </Button>
          </div>
        </div>
      </main>
    </>
  )
}
