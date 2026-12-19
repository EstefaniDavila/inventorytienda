import {
  flexRender,
  tableFeatures,
  useTable,
  type ColumnDef as TanStackColumnDef,
  type RowData,
} from '@tanstack/react-table';

const baseFeatures = tableFeatures({});

export type DataTableColumnDef<TData extends RowData, TValue = unknown> = TanStackColumnDef<
  typeof baseFeatures,
  TData,
  TValue
>;

interface DataTableProps<TData extends RowData> {
  data: TData[];
  columns: DataTableColumnDef<TData, any>[];
  tableClassName?: string;
  wrapClassName?: string;
  isLoading?: boolean;
  emptyMessage?: string;
  getRowClassName?: (row: TData) => string;
}

export function DataTable<TData extends RowData>({
  data,
  columns,
  tableClassName = 'inv-table',
  wrapClassName = 'inv-table-wrap',
  isLoading = false,
  emptyMessage = 'No se encontraron registros.',
  getRowClassName,
}: DataTableProps<TData>) {
  const table = useTable<typeof baseFeatures, TData>({
    features: baseFeatures,
    data,
    columns,
  });

  if (isLoading && data.length === 0) {
    return (
      <div className={wrapClassName} style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
        Cargando datos...
      </div>
    );
  }

  return (
    <div className={wrapClassName}>
      <table className={tableClassName}>
        <thead>
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map((header) => {
                const meta = header.column.columnDef.meta as
                  | { thClassName?: string; tdClassName?: string }
                  | undefined;
                return (
                  <th key={header.id} className={meta?.thClassName}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header as any, header.getContext())}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="text-center" style={{ padding: '2rem', color: '#64748b' }}>
                {emptyMessage}
              </td>
            </tr>
          ) : (
            table.getRowModel().rows.map((row) => (
              <tr key={row.id} className={getRowClassName ? getRowClassName(row.original) : undefined}>
                {row.getAllCells().map((cell) => {
                  const meta = cell.column.columnDef.meta as
                    | { thClassName?: string; tdClassName?: string }
                    | undefined;
                  return (
                    <td key={cell.id} className={meta?.tdClassName}>
                      {flexRender(cell.column.columnDef.cell as any, cell.getContext())}
                    </td>
                  );
                })}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
