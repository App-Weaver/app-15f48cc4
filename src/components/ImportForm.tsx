"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { importCards, previewImport } from "@/app/actions";
import { CardImage } from "@/components/CardImage";
import type { ImportPreview } from "@/lib/tcgplayer-import";
import { variantLabel } from "@/lib/variants";

type Row = { key: number; include: boolean; quantity: number; variant: string };
type List = "have" | "want";

const LIST_LABEL: Record<List, string> = { have: "Cards I want to trade", want: "Cards I want" };

export function ImportForm() {
  const [text, setText] = useState("");
  const [list, setList] = useState<List>("have");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ imported: number; copies: number; list: List } | null>(null);
  const [pending, startTransition] = useTransition();

  function runPreview() {
    setError(null);
    setDone(null);
    startTransition(async () => {
      try {
        const p = await previewImport(text);
        // Repeated lines for the same card usually mean different printings: default each repeat to the next variant.
        const seen = new Map<string, number>();
        setRows(
          p.lines.map((l, i) => {
            const opts = l.match?.variants ?? [];
            const n = l.match ? (seen.get(l.match.cardId) ?? 0) : 0;
            if (l.match) seen.set(l.match.cardId, n + 1);
            return { key: i, include: !!l.match, quantity: l.quantity, variant: opts[Math.min(n, opts.length - 1)] ?? "normal" };
          }),
        );
        setPreview(p);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not read that list");
      }
    });
  }

  function update(i: number, patch: Partial<Row>) {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  }

  const selected = preview ? rows.filter((r, i) => r.include && preview.lines[i].match) : [];

  function runImport() {
    if (!preview) return;
    setError(null);
    const items = rows.flatMap((r, i) => {
      const m = preview.lines[i].match;
      return r.include && m ? [{ cardId: m.cardId, variant: r.variant, quantity: r.quantity }] : [];
    });
    startTransition(async () => {
      try {
        const res = await importCards(list, items);
        if (!res.ok) throw new Error(res.error);
        setDone({ imported: res.imported, copies: res.copies, list });
        setPreview(null);
        setRows([]);
        setText("");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Import failed");
      }
    });
  }

  return (
    <div className="space-y-5">
      {done && (
        <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
          Imported {done.copies} {done.copies === 1 ? "copy" : "copies"} ({done.imported} {done.imported === 1 ? "entry" : "entries"}) into{" "}
          <Link href={`/collection?list=${done.list}`} className="font-semibold underline">{LIST_LABEL[done.list]}</Link>.
        </p>
      )}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="card space-y-3 p-4">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={8}
          className="input font-mono text-sm"
          placeholder={"6 Grubbin [PBL] 002/084\n4 Poltchageist [PBL] 005/084\n1 Armarouge - 012/084 [PBL] 012/084"}
          aria-label="TCGPlayer card list"
        />
        <div className="flex flex-wrap items-center gap-3">
          <fieldset className="flex rounded-lg bg-white p-1 ring-1 ring-slate-200">
            <legend className="sr-only">Import into</legend>
            {(["have", "want"] as const).map((l) => (
              <label key={l} className={`cursor-pointer rounded-md px-3 py-1.5 text-sm font-semibold ${list === l ? "bg-slate-900 text-white" : "text-slate-600"}`}>
                <input type="radio" name="list" value={l} checked={list === l} onChange={() => setList(l)} className="sr-only" />
                {LIST_LABEL[l]}
              </label>
            ))}
          </fieldset>
          <button type="button" className="btn btn-secondary" disabled={pending || !text.trim()} onClick={runPreview}>
            {pending && !preview ? "Reading…" : "Preview"}
          </button>
        </div>
      </div>

      {preview && (
        <div className="space-y-3">
          {preview.errors.length > 0 && (
            <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <p className="font-semibold">Skipped {preview.errors.length} line(s) that couldn&apos;t be read:</p>
              <ul className="mt-1 list-disc pl-5">
                {preview.errors.map((e) => (
                  <li key={e.line}>Line {e.line}: <code>{e.raw}</code></li>
                ))}
              </ul>
            </div>
          )}
          <ul className="space-y-2">
            {preview.lines.map((l, i) => {
              const r = rows[i];
              const m = l.match;
              return (
                <li key={r.key} className={`card flex items-center gap-3 p-2 ${m && r.include ? "" : "opacity-60"}`}>
                  <input
                    type="checkbox"
                    checked={r.include}
                    disabled={!m}
                    onChange={(e) => update(i, { include: e.target.checked })}
                    aria-label={`Import line ${l.line}`}
                    className="h-4 w-4"
                  />
                  <div className="w-12 shrink-0">{m && <CardImage src={m.image} alt={m.name} />}</div>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="truncate font-semibold">{m ? m.name : l.name}</p>
                    <p className="truncate text-xs text-slate-500">
                      {m ? `${m.setName} · #${m.localId}` : l.error}
                      <span className="ml-2 font-mono text-slate-400">{l.raw}</span>
                    </p>
                  </div>
                  {m && (
                    <>
                      <select
                        value={r.variant}
                        onChange={(e) => update(i, { variant: e.target.value })}
                        className="input w-auto py-1 text-sm"
                        aria-label={`Variant for line ${l.line}`}
                      >
                        {m.variants.map((v) => (
                          <option key={v} value={v}>{variantLabel(v)}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={r.quantity}
                        onChange={(e) => update(i, { quantity: Math.max(1, Math.min(999, Math.floor(Number(e.target.value) || 1))) })}
                        className="input w-20 py-1 text-sm"
                        aria-label={`Quantity for line ${l.line}`}
                      />
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="flex items-center gap-3">
            <button type="button" className="btn btn-primary" disabled={pending || selected.length === 0} onClick={runImport}>
              {pending ? "Importing…" : `Import ${selected.length} line${selected.length === 1 ? "" : "s"} into ${LIST_LABEL[list]}`}
            </button>
            <button type="button" className="text-sm text-slate-500 hover:text-slate-900" onClick={() => setPreview(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
