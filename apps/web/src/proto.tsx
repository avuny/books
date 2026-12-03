import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "@workspace/ui/globals.css"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Camera, ScanBarcode, Search, Plus, Zap, Check, X, Package } from "lucide-react"

const p = new URLSearchParams(location.search)
const lang = p.get("lang") ?? "en"
const scene = p.get("scene") ?? "empty"
const ar = lang === "ar"
document.documentElement.dir = ar ? "rtl" : "ltr"
document.documentElement.lang = lang

const T = ar
  ? { title: "بيع سريع", omni: "امسح الباركود أو اكتب الاسم أو رمز الصنف", hint: "وجّه الماسح إلى الحقل. يُضاف الصنف تلقائيًا عند المسح.", cam: "مسح بالكاميرا", empty: "لم تُضف أصنافًا بعد. امسح باركود للبدء.",
      sku: "رمز", stock: "المخزون", added: "تمت الإضافة", qty: "الكمية", price: "السعر", remove: "حذف", total: "الإجمالي", charge: "تحصيل", cash: "نقدًا", card: "بطاقة",
      nf: "لم يتم العثور على الصنف", nfBody: "لا يوجد صنف بالرمز", createItem: "إنشاء صنف جديد", quick: "بيع سريع بمبلغ", chooseUnit: "اختر الوحدة", chooseUnitBody: "هذا الصنف له أكثر من وحدة. اختر الوحدة المباعة.", scanning: "وجّه الكاميرا إلى الباركود", close: "إغلاق", typeCode: "أو اكتب الرمز يدويًا", sub: "بيع", cart: "السلة", pcs: "قطعة", box: "علبة", pack: "عبوة", carton: "كرتونة", bc: "باركود", units: ["قطعة", "عبوة ×6", "كرتونة ×24"],
      n1: "شاي عربي ٥٠٠ جم", n2: "قهوة تركي ٢٥٠ جم", n3: "شاي أخضر نعناع" }
  : { title: "Quick sale", omni: "Scan a barcode, or type a name or SKU", hint: "Point the scanner at the field. The item is added automatically on scan.", cam: "Scan with camera", empty: "No items yet. Scan a barcode to start.",
      sku: "SKU", stock: "In stock", added: "Added", qty: "Qty", price: "Price", remove: "Remove", total: "Total", charge: "Charge", cash: "Cash", card: "Card",
      nf: "Item not found", nfBody: "No item has the code", createItem: "Create item", quick: "Quick sale for an amount", chooseUnit: "Which unit?", chooseUnitBody: "This item is sold in more than one unit. Pick the one being sold.", scanning: "Point the camera at the barcode", close: "Close", typeCode: "Or type the code", sub: "Subtotal", cart: "Cart", pcs: "pcs", box: "box", pack: "pack", carton: "carton", bc: "Barcode", units: ["Piece", "Pack of 6", "Carton of 24"],
      n1: "Arabic Tea 500g", n2: "Turkish Coffee 250g", n3: "Mint Green Tea" }
const num = (s: string) => (ar ? s.replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[+d]) : s)

const items = [
  { n: T.n1, sku: "TEA-500", price: "125.50", stock: "48" },
  { n: T.n3, sku: "TEA-MINT-20", price: "42.00", stock: "130" },
  { n: T.n2, sku: "COF-250", price: "80.00", stock: "12" },
]

function Omni({ value, focused = true, mobile, showHint = true }: { value?: string; focused?: boolean; mobile: boolean; showHint?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-2">
        <div className={`flex flex-1 items-center gap-2 rounded-lg border bg-background px-3 ${focused ? "ring-[3px] ring-ring/40 border-ring" : ""}`}>
          <ScanBarcode className="size-5 text-muted-foreground" />
          <Input readOnly value={value ?? ""} placeholder={T.omni} dir="auto" className="h-12 flex-1 border-0 bg-transparent px-0 text-base shadow-none focus-visible:ring-0" />
          {value ? <X className="size-4 text-muted-foreground" /> : <Search className="size-4 text-muted-foreground" />}
        </div>
        {mobile ? <Button size="lg" className="h-12" aria-label={T.cam}><Camera className="size-5" /></Button> : <Button variant="outline" size="lg" className="h-12 gap-2"><Camera className="size-4" />{T.cam}</Button>}
      </div>
      {showHint ? <p className="text-xs text-muted-foreground">{T.hint}</p> : null}
    </div>
  )
}

function Cart({ rows, hi }: { rows: { n: string; unit: string; qty: string; price: string; hi?: boolean }[]; hi?: boolean }) {
  if (!rows.length) return <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">{T.empty}</div>
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r, i) => (
        <div key={i} className={`flex items-center justify-between gap-3 rounded-md border p-3 transition ${r.hi ? "border-green-500 bg-green-500/10" : ""}`}>
          <div className="min-w-0"><div className="truncate font-medium">{r.n}</div><div className="text-xs text-muted-foreground">{r.unit} · {num(r.price)}</div></div>
          <div className="flex items-center gap-3"><span className="rounded border px-3 py-1 text-sm" dir="ltr">{num(r.qty)}</span><span className="w-20 text-end font-semibold" dir="ltr">{num((+r.qty * +r.price).toFixed(2))}</span></div>
        </div>
      ))}
    </div>
  )
}

function Summary({ total }: { total: string }) {
  return (
    <div className="flex flex-col gap-3 rounded-md border p-4 lg:sticky lg:top-4 lg:self-start">
      <div className="grid grid-cols-2 gap-2"><Button>{T.cash}</Button><Button variant="outline">{T.card}</Button></div>
      <div className="flex justify-between border-t pt-3 text-lg font-bold"><span>{T.total}</span><span dir="ltr">{num(total)} EGP</span></div>
      <Button size="lg">{T.charge} {num(total)} EGP</Button>
    </div>
  )
}

function Suggest({ q, mobile }: { q: string; mobile: boolean }) {
  return (
    <div className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-lg border bg-popover shadow-lg">
      {items.map((it, i) => (
        <div key={i} className={`flex items-center justify-between gap-3 px-3 py-2.5 ${i === 0 ? "bg-accent" : ""} ${i ? "border-t" : ""}`}>
          <div className="flex min-w-0 items-center gap-3"><Package className="size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0"><div className="truncate text-sm font-medium">{it.n}</div><div className="text-xs text-muted-foreground" dir="ltr" style={{ textAlign: ar ? "right" : "left" }}>{T.sku} {it.sku}</div></div></div>
          <div className="shrink-0 text-end"><div className="text-sm font-semibold" dir="ltr">{num(it.price)}</div><div className={`text-xs ${+it.stock < 20 ? "text-amber-600" : "text-muted-foreground"}`}>{T.stock}: {num(it.stock)}</div></div>
        </div>
      ))}
      {!mobile ? <div className="border-t bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">↑↓ ⏎</div> : null}
    </div>
  )
}

function Scene({ mobile }: { mobile: boolean }) {
  const one = [{ n: T.n1, unit: T.box, qty: "1", price: "125.50" }]
  let content: React.ReactNode
  let rows: any[] = []
  let total = "0.00"
  let overlay: React.ReactNode = null
  let top: React.ReactNode
  if (scene === "empty") top = <Omni mobile={mobile} />
  else if (scene === "suggest") top = <div className="relative"><Omni mobile={mobile} value={ar ? "شاي" : "tea"} showHint={false} /><div className="relative"><Suggest q="tea" mobile={mobile} /></div></div>
  else if (scene === "scan") {
    rows = [{ n: T.n1, unit: T.box, qty: "2", price: "125.50", hi: true }, { n: T.n2, unit: T.pcs, qty: "1", price: "80.00" }]; total = "331.00"
    top = <div className="relative"><Omni mobile={mobile} showHint={false} />
      <div className="absolute inset-x-0 -bottom-14 z-10 flex items-center gap-2 rounded-lg bg-green-600 px-4 py-3 text-sm font-medium text-white shadow-lg"><Check className="size-4" />{T.added}: {T.n1} ×{num("2")}</div></div>
  } else if (scene === "notfound") {
    top = <div className="flex flex-col gap-3"><Omni mobile={mobile} value="6223001234567" showHint={false} />
      <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-4">
        <div className="font-semibold">{T.nf}</div><div className="mt-0.5 text-sm text-muted-foreground">{T.nfBody} <span dir="ltr" className="font-mono">6223001234567</span></div>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row"><Button className="gap-2"><Plus className="size-4" />{T.createItem}</Button><Button variant="outline" className="gap-2"><Zap className="size-4" />{T.quick}</Button></div></div></div>
  } else if (scene === "variants") {
    top = <Omni mobile={mobile} showHint={false} value="TEA-500" />
    overlay = (
      <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/50 sm:items-center">
        <div className="w-full max-w-md rounded-t-2xl bg-background p-5 shadow-xl sm:rounded-2xl">
          <div className="text-lg font-semibold">{T.chooseUnit}</div><p className="mb-3 text-sm text-muted-foreground">{T.chooseUnitBody}</p>
          <div className="mb-3 text-sm font-medium">{T.n1}</div>
          <div className="flex flex-col gap-2">
            {[["1", "125.50", "6223001000011"], ["6", "690.00", "6223001000028"], ["24", "2640.00", "6223001000035"]].map(([, pr, bc], i) => (
              <button key={i} className={`flex items-center justify-between rounded-lg border p-3 text-start ${i === 1 ? "border-primary bg-primary/5" : ""}`}>
                <div><div className="font-medium">{T.units[i]}</div><div className="text-xs text-muted-foreground">{T.bc} <span dir="ltr" className="font-mono">{bc}</span></div></div>
                <div className="font-semibold" dir="ltr">{num(pr)}</div></button>))}
          </div></div></div>)
  } else if (scene === "camera") {
    top = <Omni mobile={mobile} />
    overlay = (
      <div className="fixed inset-0 z-20 flex flex-col bg-black text-white">
        <div className="flex items-center justify-between p-4"><span className="text-sm">{T.scanning}</span><button className="rounded-full bg-white/15 p-2" aria-label={T.close}><X className="size-5" /></button></div>
        <div className="relative flex flex-1 items-center justify-center bg-gradient-to-b from-neutral-800 to-neutral-900">
          <div className="relative h-44 w-[78%] max-w-sm rounded-xl border-2 border-white/90">
            <div className="absolute inset-x-3 top-1/2 h-0.5 bg-red-500 shadow-[0_0_12px_#ef4444]" />
            <div className="absolute inset-0 flex items-center justify-center opacity-25"><ScanBarcode className="size-24" /></div></div></div>
        <div className="flex flex-col gap-2 p-4"><Input readOnly placeholder={T.typeCode} dir="auto" className="h-11 bg-white/10 text-white placeholder:text-white/60" /></div>
      </div>)
  }
  if (scene === "empty" || scene === "suggest" || scene === "notfound" || scene === "variants" || scene === "camera") rows = rows
  const spaceTop = scene === "scan" ? "pb-14" : scene === "suggest" ? "pb-60" : ""
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4">
      <h1 className="text-xl font-semibold">{T.title}</h1>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2"><div className={spaceTop}>{top}</div><Cart rows={rows} /></div>
        <Summary total={total} />
      </div>
      {overlay}
    </div>
  )
}
createRoot(document.getElementById("root")!).render(<StrictMode><Scene mobile={window.innerWidth < 640} /></StrictMode>)
