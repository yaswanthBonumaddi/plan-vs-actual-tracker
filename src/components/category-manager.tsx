"use client";

import { useState } from "react";

import { post } from "@/lib/client";
import type { CategoryDto } from "@/lib/dto";
import { Banner, Button, Card, Input } from "./ui";

export function CategoryManager({
  categories,
  onCreated,
}: {
  categories: CategoryDto[];
  onCreated: () => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      await post("/api/categories", { name });
      setName("");
      onCreated();
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-4">
      <h2 className="text-sm font-semibold">Categories</h2>
      <p className="mt-0.5 text-xs text-muted">
        Targets and spend are both assigned to a category. Names are unique per account.
      </p>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {categories.map((category) => (
          <span
            key={category.id}
            className="rounded-md border border-line bg-canvas px-2 py-1 text-xs font-medium"
          >
            {category.name}
          </span>
        ))}
        {categories.length === 0 ? (
          <span className="text-xs text-muted">None yet — add one to get started.</span>
        ) : null}
      </div>

      <form onSubmit={submit} className="mt-3 flex gap-2">
        <Input
          value={name}
          maxLength={60}
          placeholder="New category name"
          aria-label="New category name"
          onChange={(e) => setName(e.target.value)}
          className="max-w-xs"
        />
        <Button type="submit" disabled={busy || name.trim() === ""}>
          {busy ? "Adding…" : "Add"}
        </Button>
      </form>

      {error ? (
        <div className="mt-2">
          <Banner tone="error">{error}</Banner>
        </div>
      ) : null}
    </Card>
  );
}
