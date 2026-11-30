import { Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { createRecord, deleteRecord, updateRecord } from "../../lib/api/crud";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";
import { int, str } from "../reference/refs";
import { useMirror } from "../sync/useMirror";
import { useRestAction } from "../sync/useRestAction";

const PATH = "/api/categories";

interface CategoryRow {
  id: string;
  name: string;
  kind: string;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
}

export function CategoriesSection() {
  const online = useOnlineStatus();
  const mirror = useMirror("categories");
  const { busy, error, run } = useRestAction();
  const [name, setName] = useState("");
  const [kind, setKind] = useState("expense");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(
    null,
  );

  const rows = useMemo(
    () =>
      mirror.records
        .flatMap((r): CategoryRow[] => {
          const n = str(r.data, "name");

          return n === null
            ? []
            : [
                {
                  id: r.id,
                  name: n,
                  kind: str(r.data, "kind") ?? "expense",
                  isDefault: r.data.is_default === true,
                  isActive: r.data.is_active !== false,
                  sortOrder: int(r.data, "sort_order") ?? 0,
                },
              ];
        })
        .sort(
          (a, b) =>
            a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "th"),
        ),
    [mirror.records],
  );

  const body = (
    row: CategoryRow,
    patch: Partial<Pick<CategoryRow, "name" | "isActive">>,
  ) => ({
    name: patch.name ?? row.name,
    kind: row.kind,
    sort_order: row.sortOrder,
    is_active: patch.isActive ?? row.isActive,
  });

  async function add(event: FormEvent) {
    event.preventDefault();
    if (name.trim() === "") return;

    const ok = await run(() => createRecord(PATH, { name: name.trim(), kind }));
    if (ok) setName("");
  }

  async function rename(row: CategoryRow) {
    if (editing === null || editing.name.trim() === "") return;

    const ok = await run(() =>
      updateRecord(PATH, row.id, body(row, { name: editing.name.trim() })),
    );
    if (ok) setEditing(null);
  }

  function remove(row: CategoryRow) {
    if (
      !window.confirm(
        `ลบหมวดหมู่ "${row.name}" ใช่หรือไม่? รายการเดิมจะไม่แสดงหมวดนี้ แนะนำให้ปิดใช้งานแทน`,
      )
    )
      return;

    void run(() => deleteRecord(PATH, row.id));
  }

  return (
    <Card title="หมวดหมู่">
      <div className="space-y-4">
        <form
          onSubmit={(e) => void add(e)}
          noValidate
          aria-label="เพิ่มหมวดหมู่"
          className="flex flex-wrap items-end gap-3"
        >
          <TextField
            label="ชื่อหมวดหมู่ใหม่"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Select
            label="ประเภท"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            <option value="expense">รายจ่าย</option>
            <option value="income">รายรับ</option>
          </Select>
          <Button
            type="submit"
            variant="secondary"
            className="gap-1"
            loading={busy}
            disabled={!online}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            เพิ่ม
          </Button>
        </form>
        {!online ? (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            ออฟไลน์อยู่ การจัดการหมวดหมู่ต้องเชื่อมต่ออินเทอร์เน็ต
          </p>
        ) : null}
        {error ? (
          <p
            role="alert"
            className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
          >
            {error}
          </p>
        ) : null}

        <ul
          aria-label="หมวดหมู่ทั้งหมด"
          className="divide-y divide-slate-100 dark:divide-slate-800"
        >
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
            >
              {editing?.id === row.id ? (
                <span className="flex flex-wrap items-end gap-2">
                  <TextField
                    label="ชื่อใหม่"
                    value={editing.name}
                    onChange={(e) =>
                      setEditing({ id: row.id, name: e.target.value })
                    }
                  />
                  <Button onClick={() => void rename(row)} loading={busy}>
                    บันทึก
                  </Button>
                  <Button variant="ghost" onClick={() => setEditing(null)}>
                    ยกเลิก
                  </Button>
                </span>
              ) : (
                <>
                  <span>
                    {row.name}{" "}
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {row.kind === "income" ? "รายรับ" : "รายจ่าย"}
                      {row.isDefault ? " · ค่าเริ่มต้น" : ""}
                      {!row.isActive ? " · ปิดใช้งาน" : ""}
                    </span>
                  </span>
                  <span className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`เปลี่ยนชื่อ ${row.name}`}
                      disabled={!online || busy}
                      onClick={() => setEditing({ id: row.id, name: row.name })}
                      className="rounded-lg p-1.5 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <Button
                      variant="ghost"
                      className="px-2 py-1"
                      aria-label={`${row.isActive ? "ปิดใช้งาน" : "เปิดใช้งาน"} ${row.name}`}
                      disabled={!online || busy}
                      onClick={() =>
                        void run(() =>
                          updateRecord(
                            PATH,
                            row.id,
                            body(row, { isActive: !row.isActive }),
                          ),
                        )
                      }
                    >
                      {row.isActive ? "ปิดใช้งาน" : "เปิดใช้งาน"}
                    </Button>
                    {!row.isDefault ? (
                      <button
                        type="button"
                        aria-label={`ลบ ${row.name}`}
                        disabled={!online || busy}
                        onClick={() => remove(row)}
                        className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : null}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
