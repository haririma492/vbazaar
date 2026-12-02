"use client";

/**
 * «Remove all uploads» (owner's choice 2026-12-02, option 2). The operator's key on any store's page: counts the
 * uploaded source files (video, sheet, photos, door, logo, raw, shelf, gigapan), asks first, then deletes them from
 * the private bucket and takes them off the record. The walk and what the crew built stay. Not the shelf kit's photos.
 */

import { useCallback, useEffect, useState } from "react";
import { postJson } from "./upload";
import { Bi, Card, QUIET, Said } from "./ui";

type Count = { count: number; bytes: number; names: string[] };
type Done = { removed: number; failed: string[] };

const mb = (n: number) => (n / 1048576).toFixed(n >= 1048576 * 100 ? 0 : 1);

export default function UploadsCard({ api, onChange }: { api: string; onChange: () => Promise<void> | void }) {
  const [count, setCount] = useState<Count | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => {
    try { setCount(await postJson<Count>(api, { action: "uploadsClear" })); } catch (e) { setSaid({ ok: false, text: (e as Error).message }); }
  }, [api]);
  useEffect(() => { void load(); }, [load]);

  async function remove() {
    if (!count?.count) return;
    const few = count.names.length ? ` For example: ${count.names.join(", ")}.` : "";
    if (!confirm(`Delete ${count.count} uploaded file(s), ${mb(count.bytes)} MB, from this store? They are removed from storage and cannot be got back.${few} The walk, the shelf kit and what the crew made stay.`)) return;
    setBusy(true);
    try {
      const j = await postJson<Done>(api, { action: "uploadsClear", apply: true });
      setSaid(j.failed.length
        ? { ok: false, text: `Removed ${j.removed}. Not removed: ${j.failed.join(", ")}. · حذف نشد` }
        : { ok: true, text: `✓ Removed ${j.removed} uploaded file(s). · حذف شد` });
      await load(); await onChange();
    } catch (e) { setSaid({ ok: false, text: `Not removed: ${(e as Error).message}` }); }
    setBusy(false);
  }

  return (
    <Card>
      <Bi fa="حذف همه بارگذاری‌ها" en="Remove all uploads" className="text-[16px] font-bold" />
      <p dir="ltr" className="mt-1 text-left text-[13px] text-white/60">
        {count
          ? count.count
            ? `${count.count} uploaded file(s), ${mb(count.bytes)} MB, are on this store. Deleting them removes the source files; the walk and the crew's results stay.`
            : "No uploaded files on this store."
          : "Counting…"}
      </p>
      <div className="mt-3">
        <button type="button" className={QUIET} disabled={busy || !count?.count} onClick={() => void remove()}>🗑 Remove all uploads ({count?.count ?? 0}) · حذف همه</button>
      </div>
      {said && <Said ok={said.ok} text={said.text} />}
    </Card>
  );
}
