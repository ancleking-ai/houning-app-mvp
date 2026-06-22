import type { ImportColumnDef, ImportKind, ImportTableRow } from "../../utils/adminImportTable";
import {
  IMPORT_COLUMNS,
  createEmptyRow,
} from "../../utils/adminImportTable";

interface AdminImportTableEditorProps {
  kind: ImportKind;
  rows: ImportTableRow[];
  shelfZones?: string[];
  readOnly?: boolean;
  onChange: (rows: ImportTableRow[]) => void;
}

export default function AdminImportTableEditor({
  kind,
  rows,
  shelfZones = [],
  readOnly = false,
  onChange,
}: AdminImportTableEditorProps) {
  const columns = IMPORT_COLUMNS[kind];

  const updateCell = (rowIndex: number, key: string, value: string) => {
    onChange(
      rows.map((row, index) =>
        index === rowIndex ? { ...row, [key]: value } : row
      )
    );
  };

  const addRow = () => {
    onChange([...rows, createEmptyRow(kind)]);
  };

  const removeRow = (rowIndex: number) => {
    if (rows.length <= 1) {
      onChange([createEmptyRow(kind)]);
      return;
    }
    onChange(rows.filter((_, index) => index !== rowIndex));
  };

  const renderInput = (
    column: ImportColumnDef,
    row: ImportTableRow,
    rowIndex: number
  ) => {
    const value = row[column.key] ?? "";
    const commonClass =
      "w-full min-w-[88px] rounded border border-gray-200 px-2 py-1.5 text-sm";

    if (column.key === "shelf_zone" && shelfZones.length > 0) {
      return (
        <select
          value={value}
          disabled={readOnly}
          onChange={(event) => updateCell(rowIndex, column.key, event.target.value)}
          className={commonClass}
        >
          <option value="">请选择</option>
          {shelfZones.map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </select>
      );
    }

    if (column.key === "is_on_sale") {
      return (
        <select
          value={value}
          disabled={readOnly}
          onChange={(event) => updateCell(rowIndex, column.key, event.target.value)}
          className={commonClass}
        >
          <option value="">否</option>
          <option value="是">是</option>
          <option value="否">否</option>
          <option value="1">是（1）</option>
          <option value="0">否（0）</option>
        </select>
      );
    }

    if (column.key === "steps") {
      return (
        <textarea
          value={value}
          readOnly={readOnly}
          onChange={(event) => updateCell(rowIndex, column.key, event.target.value)}
          placeholder={column.placeholder}
          rows={2}
          className={`${commonClass} min-w-[160px]`}
        />
      );
    }

    return (
      <input
        value={value}
        readOnly={readOnly}
        onChange={(event) => updateCell(rowIndex, column.key, event.target.value)}
        placeholder={column.placeholder}
        className={commonClass}
      />
    );
  };

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border border-gray-200">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-gray-50 text-xs text-gray-600">
            <tr>
              <th className="sticky left-0 z-10 bg-gray-50 px-2 py-2 font-medium">#</th>
              {columns.map((column) => (
                <th key={column.key} className="px-2 py-2 font-medium whitespace-nowrap">
                  {column.label}
                  {column.required && <span className="text-red-500"> *</span>}
                </th>
              ))}
              <th className="px-2 py-2 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="border-t border-gray-100 align-top">
                <td className="sticky left-0 z-10 bg-white px-2 py-2 text-xs text-gray-400">
                  {rowIndex + 1}
                </td>
                {columns.map((column) => (
                  <td key={column.key} className="px-2 py-2">
                    {renderInput(column, row, rowIndex)}
                  </td>
                ))}
                <td className="px-2 py-2">
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => removeRow(rowIndex)}
                      className="text-xs text-gray-500 underline"
                    >
                      删除
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!readOnly && (
        <button
          type="button"
          onClick={addRow}
          className="rounded-lg border border-dashed border-emerald-300 px-4 py-2 text-sm text-emerald-700"
        >
          + 再加一行
        </button>
      )}

      <ul className="space-y-1 text-xs text-gray-500">
        {columns
          .filter((column) => column.hint)
          .map((column) => (
            <li key={column.key}>
              <strong>{column.label}：</strong>
              {column.hint}
            </li>
          ))}
      </ul>
    </div>
  );
}
