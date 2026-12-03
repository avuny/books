import { StrictMode, useState } from "react"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import "@workspace/ui/globals.css"
import i18n from "./i18n/i18n"
import { LanguageProvider } from "@/providers/langauge-provider"
import { NewSale, SaleHistory } from "@/features/pos-sale-module"

const params = new URLSearchParams(location.search)
void i18n.changeLanguage(params.get("lang") ?? "en")
const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
const ORG = "11111111-1111-1111-1111-111111111111"

function App() {
  const [view, setView] = useState(params.get("view") ?? "new")
  return view === "history" ? <SaleHistory orgId={ORG} onNewSale={() => setView("new")} /> : <NewSale orgId={ORG} onOpenHistory={() => setView("history")} />
}
createRoot(document.getElementById("root")!).render(
  <StrictMode><QueryClientProvider client={qc}><LanguageProvider><App /></LanguageProvider></QueryClientProvider></StrictMode>
)
