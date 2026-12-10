"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Product } from "@/lib/splats/catalogue";
import type { ShopShelf } from "@/lib/stores/kitRules";
import type { LaunchShop } from "@/lib/iphone/release";
import { request } from "./client";

type Catalogue = { products: Product[]; shelves: ShopShelf[] };
const itemName = (p: Product) => [p.en, p.fa].filter(Boolean).join(" · ") || `Product ${p.n}`;

async function jpeg(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 2200 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The photo could not be opened.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("The photo could not be prepared.")), "image/jpeg", .9));
  } finally { URL.revokeObjectURL(url); }
}

export default function ShopMaintenance({ shop, reviewing }: { shop: LaunchShop; reviewing: boolean }) {
  const [tab, setTab] = useState<"products" | "shelves" | "tour">("products");
  const [catalogue, setCatalogue] = useState<Catalogue>({ products: [], shelves: [] });
  const [productNumber, setProductNumber] = useState(0);
  const [nameEn, setNameEn] = useState("");
  const [nameFa, setNameFa] = useState("");
  const [price, setPrice] = useState("");
  const [shelfId, setShelfId] = useState("");
  const [selection, setSelection] = useState<number[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [tour, setTour] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const product = catalogue.products.find((item) => item.n === productNumber);
  const shelf = catalogue.shelves.find((item) => item.id === shelfId);
  const mobileApi = reviewing ? `/api/iphone/review?section=catalogue&shop=${shop}` : `/api/iphone/shop/${shop}`;
  const ownerApi = reviewing ? mobileApi : `/api/stores/${shop}`;

  const load = useCallback(async () => { setCatalogue(await request<Catalogue>(mobileApi)); }, [mobileApi]);
  useEffect(() => { void load().catch((error) => setError(error.message)); }, [load]);
  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const source = URL.createObjectURL(file);
    setPreview(source);
    return () => URL.revokeObjectURL(source);
  }, [file]);

  async function submit(event: FormEvent, action: () => Promise<void>, done: string) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(""); setResult("");
    try { await action(); setResult(done); }
    catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }

  async function photoData(kind: "product" | "shelf") {
    if (!file) throw new Error("Choose a photo first.");
    const form = new FormData();
    form.set("kind", kind);
    form.set("photo", await jpeg(file), "photo.jpg");
    return form;
  }

  return <section>
    <h2>Maintain your storefront</h2>
    <div className="vb-iphone-actions">
      {([ ["products", "Products"], ["shelves", "Shelves"], ["tour", "Request a tour update"] ] as const).map(([id, label]) => <button key={id} type="button" className={tab === id ? "" : "secondary"} aria-pressed={tab === id} onClick={() => { setTab(id); setFile(null); setError(""); setResult(""); }}>{label}</button>)}
    </div>
    {error && <p role="alert" className="vb-iphone-error">{error}</p>}
    {result && <p role="status">{result}</p>}
    {tab === "products" && <>
      <label>Product<select value={productNumber} onChange={(e) => {
        const n = Number(e.target.value), next = catalogue.products.find((item) => item.n === n);
        setProductNumber(n); setNameEn(next?.en ?? ""); setNameFa(next?.fa ?? ""); setPrice(next?.priceCents == null ? "" : (next.priceCents / 100).toFixed(2)); setFile(null); setResult("");
      }}><option value={0}>Choose a product</option>{catalogue.products.map((item) => <option value={item.n} key={item.n}>{itemName(item)}</option>)}</select></label>
      {product && <>
        <form onSubmit={(event) => submit(event, async () => {
          await request(ownerApi, { action: "product", n: product.n, price, en: nameEn.trim(), fa: nameFa.trim() });
          await load();
        }, "Product updated.")}>
          <label>English product title<input required maxLength={120} value={nameEn} onChange={(e) => setNameEn(e.target.value)} /></label>
          <label lang="fa">نام فارسی محصول<input required dir="rtl" lang="fa" maxLength={120} value={nameFa} onChange={(e) => setNameFa(e.target.value)} /></label>
          <label>Price in CAD per {product.unit}<input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
          <button disabled={busy || !nameEn.trim() || !nameFa.trim()}>Save product</button>
        </form>
        <form onSubmit={(event) => submit(event, async () => {
          const form = await photoData("product");
          form.set("product", String(product.n));
          await request(mobileApi, form);
          setFile(null);
          await load();
        }, "Product photo published.")}>
          {preview && <img src={preview} alt="New product photo preview" />}
          {!preview && product.photo && <img src={product.photo} alt={itemName(product)} />}
          <label>New product photo<input key={product.n} type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
          <button disabled={busy || !file}>Publish product photo</button>
        </form>
      </>}
    </>}
    {tab === "shelves" && <>
      <label>Shelf<select value={shelfId} onChange={(e) => {
        const id = e.target.value, next = catalogue.shelves.find((item) => item.id === id);
        setShelfId(id); setQuery(""); setFile(null); setResult("");
        setSelection([...new Set(next?.sections.flatMap((part) => part.products.flatMap((item) => item.catalogueNumber === undefined ? [] : [item.catalogueNumber])) ?? [])]);
      }}><option value="">Choose an existing shelf</option>{catalogue.shelves.map((item) => <option value={item.id} key={item.id}>{item.n ? `#${item.n} · ` : ""}{item.label.en}</option>)}</select></label>
      {shelf && <form onSubmit={(event) => submit(event, async () => {
        const form = await photoData("shelf");
        form.set("shelf", shelf.id); form.set("products", JSON.stringify(selection));
        await request(mobileApi, form);
        setFile(null);
        await load();
      }, "Shelf photo and product list published.")}>
        {shelf.photo && <div><small>Current shelf</small><img src={shelf.photo.thumb} alt={shelf.label.en} /></div>}
        {preview && <div><small>New photo preview</small><img src={preview} alt="New shelf photo" /></div>}
        <label>New shelf photo<input key={shelf.id} type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
        <fieldset><legend>Products on this shelf ({selection.length})</legend>
          <input type="search" aria-label="Find a catalogue product" placeholder="Find a catalogue product" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="vb-iphone-products">{catalogue.products.filter((item) => `${item.en ?? ""} ${item.fa ?? ""} ${item.sku ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())).map((item) =>
            <label key={item.n}><input type="checkbox" checked={selection.includes(item.n)} onChange={(e) => setSelection((current) => e.target.checked ? [...current, item.n] : current.filter((n) => n !== item.n))} />{itemName(item)}</label>)}</div>
        </fieldset>
        <button disabled={busy || !file}>Publish shelf photo and products</button>
      </form>}
    </>}
    {tab === "tour" && <form onSubmit={(event) => submit(event, async () => {
      await request(ownerApi, { action: "message", text: `Tour update requested: ${tour.trim()}` });
      setTour("");
    }, reviewing ? "Demo tour request saved." : "Request sent to the VBazaar team.")}>
      <label>What changed in the shop?<textarea required maxLength={440} value={tour} onChange={(e) => setTour(e.target.value)} /></label>
      <button disabled={busy || !tour.trim()}>Request tour update</button>
    </form>}
  </section>;
}
